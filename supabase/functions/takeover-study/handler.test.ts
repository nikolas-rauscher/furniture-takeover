import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudyEdgeHandler } from "./handler.ts";

const origin = "https://takeover-survey.pages.dev";
const publishableKey = "sb_publishable_test";
const session = "c17cb7af-022b-4d65-8610-1823340cf598";
const start = {
  session,
  survey: "v3",
  version: "v4-3",
  language: "de",
  source: "edge-test",
  device: "desktop",
  consent: true,
};

function setup(day = "2026-12-03") {
  const stored = new Set<string>();
  const handler = createStudyEdgeHandler({
    origin,
    publishableKey,
    config: {
      open: true,
      contact: "study@example.com",
      deleteBy: "2026-12-20",
    },
    now: () => new Date(day),
    store: {
      start: ({ session }) => {
        stored.add(session);
      },
      saveAnswer: () => {},
      saveEvents: () => {},
      saveContact: () => {},
      savePilot: () => {},
      withdraw: ({ session }) => {
        stored.delete(session);
      },
    },
  });
  const request = (
    path: string,
    body?: unknown,
    requestOrigin = origin,
    key = publishableKey,
  ) =>
    handler(
      new Request(
        `https://example.supabase.co/functions/v1/takeover-study/api/study/${path}`,
        {
          method: body === undefined ? "GET" : "POST",
          headers: {
            Origin: requestOrigin,
            apikey: key,
            "Content-Type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        },
      ),
    );
  return { stored, request };
}

test("only the public survey routes are available to the Pages origin", async () => {
  const { request } = setup();
  assert.equal((await request("report")).status, 404);
  assert.equal(
    (await request("sessions", start, "https://other.example")).status,
    403,
  );
  assert.equal((await request("sessions", start, origin, "wrong")).status, 401);
  assert.equal(
    (await request("sessions", { ...start, consent: false })).status,
    400,
  );
  assert.equal(
    (await request("sessions", { ...start, junk: "x".repeat(8200) })).status,
    413,
  );
});

test("sessions can be stored and withdrawn without exposing an admin API", async () => {
  const { request, stored } = setup();
  const config = await request("config");
  assert.equal(config.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal((await config.json()).open, true);
  assert.deepEqual(await (await request("sessions", start)).json(), {
    saved: true,
  });
  assert.ok(stored.has(session));
  assert.deepEqual(await (await request("withdrawals", { session })).json(), {
    removed: true,
  });
  assert.ok(!stored.has(session));
});

test("the existing deletion date closes collection but allows withdrawal", async () => {
  const { request } = setup("2026-12-20");
  assert.deepEqual(await (await request("config")).json(), { open: false });
  assert.equal((await request("sessions", start)).status, 403);
  assert.equal((await request("withdrawals", { session })).status, 200);
});
