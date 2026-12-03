import type { z } from "zod";
import {
  STUDY_ROUTES,
  studyAnswerSchema,
  studyContactSchema,
  studyEventsSchema,
  studyPilotSchema,
  studyStartSchema,
  studyWithdrawalSchema,
  type StudyConfig,
} from "../../../shared/study.ts";
import { AgentError } from "../../../server/errors.ts";
import type { StudyStore } from "../../../server/study-store.ts";

const BODY_LIMIT = 8 * 1024;
const WRITES_PER_MINUTE = 300;
const FUNCTION_PREFIX = /^\/(?:functions\/v1\/)?takeover-study(?=\/)/;

async function readJsonBody(request: Request): Promise<unknown> {
  if (
    !/^application\/json(?:\s*;|$)/i.test(
      request.headers.get("content-type") ?? "",
    )
  ) {
    throw new AgentError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send the request as application/json.",
    );
  }
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;
  try {
    if (reader) {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > BODY_LIMIT) {
          await reader.cancel();
          throw new AgentError(
            413,
            "BODY_TOO_LARGE",
            "This request is too large.",
          );
        }
        body += decoder.decode(chunk.value, { stream: true });
      }
    }
    return JSON.parse(body + decoder.decode());
  } catch (error) {
    if (error instanceof AgentError) throw error;
    throw new AgentError(
      400,
      "INVALID_JSON",
      "The request body must be valid JSON.",
    );
  } finally {
    reader?.releaseLock();
  }
}

export function createStudyEdgeHandler({
  origin,
  publishableKey,
  config,
  store,
  now = () => new Date(),
}: {
  origin: string;
  publishableKey: string;
  config: StudyConfig;
  store: Omit<StudyStore, "reportRows">;
  now?: () => Date;
}) {
  const cors = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "apikey, content-type",
    "Access-Control-Expose-Headers": "Retry-After",
    "Access-Control-Max-Age": "600",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  let windowEnd = 0;
  let writes = 0;

  const write =
    <T>(
      schema: z.ZodType<T>,
      save: (input: T) => void | Promise<void>,
      withdrawal = false,
    ) =>
    async (request: Request) => {
      const parsed = schema.safeParse(await readJsonBody(request));
      if (!parsed.success) {
        const needsConsent = parsed.error.issues.some(
          ({ path }) => path[0] === "consent",
        );
        throw needsConsent
          ? new AgentError(
              400,
              "STUDY_CONSENT_REQUIRED",
              "Agree before taking part.",
            )
          : new AgentError(
              400,
              "INVALID_STUDY_REQUEST",
              "The study request is not valid.",
            );
      }
      await save(parsed.data);
      return withdrawal ? { removed: true } : { saved: true };
    };

  const writesByPath = new Map<string, ReturnType<typeof write>>([
    [STUDY_ROUTES.sessions, write(studyStartSchema, store.start)],
    [STUDY_ROUTES.answers, write(studyAnswerSchema, store.saveAnswer)],
    [STUDY_ROUTES.events, write(studyEventsSchema, store.saveEvents)],
    [STUDY_ROUTES.contacts, write(studyContactSchema, store.saveContact)],
    [STUDY_ROUTES.pilot, write(studyPilotSchema, store.savePilot)],
    [
      STUDY_ROUTES.withdrawals,
      write(studyWithdrawalSchema, store.withdraw, true),
    ],
  ] as const);

  return async (request: Request): Promise<Response> => {
    if (request.headers.get("origin") !== origin) {
      return new Response(null, { status: 403, headers: { Vary: "Origin" } });
    }
    const path = new URL(request.url).pathname.replace(FUNCTION_PREFIX, "");
    const save = writesByPath.get(path);
    const isConfig = path === STUDY_ROUTES.config;
    if (!isConfig && !save)
      return new Response(null, { status: 404, headers: cors });
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cors });
    if (request.headers.get("apikey") !== publishableKey) {
      return new Response(null, { status: 401, headers: cors });
    }

    const date = now();
    const open =
      config.open && config.deleteBy > date.toISOString().slice(0, 10);
    if (isConfig && request.method === "GET") {
      return Response.json(open ? config : { open: false }, { headers: cors });
    }
    if (!save || request.method !== "POST") {
      return new Response(null, { status: 405, headers: cors });
    }
    if (!config.open || (!open && path !== STUDY_ROUTES.withdrawals)) {
      return Response.json(
        { code: "STUDY_CLOSED", message: "The study is not open." },
        { status: 403, headers: cors },
      );
    }

    // The limit covers all writes handled by this Edge isolate, including invalid ones.
    const time = date.getTime();
    if (time >= windowEnd) {
      windowEnd = time + 60_000;
      writes = 0;
    }
    if (writes >= WRITES_PER_MINUTE) {
      return Response.json(
        {
          code: "STUDY_BUSY",
          message:
            "The study is receiving many answers. Please retry in a minute.",
        },
        {
          status: 429,
          headers: {
            ...cors,
            "Retry-After": String(Math.ceil((windowEnd - time) / 1000)),
          },
        },
      );
    }
    writes++;
    try {
      return Response.json(await save(request), { headers: cors });
    } catch (error) {
      if (error instanceof AgentError) {
        return Response.json(
          { code: error.code, message: error.message },
          { status: error.status, headers: cors },
        );
      }
      return Response.json(
        {
          code: "STUDY_UNAVAILABLE",
          message: "The study is temporarily unavailable. Please try again.",
        },
        { status: 503, headers: cors },
      );
    }
  };
}
