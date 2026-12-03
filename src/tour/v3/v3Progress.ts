import type {
  StudyEvents,
  StudyLanguage,
  StudyPilot,
  StudyStart,
} from "../../../shared/study.ts";
import { resumeFromTab, tabStorage, type Resumed } from "../tabStorage.ts";
import { V3_RESUMABLE_VERSIONS } from "./v3Script.ts";

export type V3Answer = {
  chosen: string[];
  /** The options of the first answer to the step; going back does not change them. */
  firstChosen: string[];
  shown: string[];
  text: string;
  elapsedMs: number;
  /** Raised with every save of this answer; the server keeps the newest. */
  revision: number;
};

type StudyEvent = StudyEvents["events"][number];

/** Where a v3 participant is, kept for the tab's life so a reload continues the session. */
export type V3Progress = {
  session: string;
  /** The wording version the session started in; it never continues in another one. */
  version: string;
  /** Incremented when another editing visit takes over this finished session. */
  editPass: number;
  source: string;
  device: StudyStart["device"];
  /** The page's language when the session started; switches are recorded as events. */
  language: StudyLanguage;
  stepId: string;
  answers: Record<string, V3Answer>;
  /** Option orders as first shown, for steps that shuffle them. */
  orders: Record<string, string[]>;
  /** Everything recorded so far, in order; `seq` is the position. */
  events: StudyEvent[];
  /** Events already handed to the save queue. */
  queuedEvents: number;
  pilot: StudyPilot | null;
  /**
   * The offer being written in the draft task and not sent yet. Only this tab keeps
   * it, so a reload brings the typed words back; the server gets the message once sent.
   */
  unsentDraft: string | null;
};

/** As kept in session storage, with the saves the server has not confirmed yet. */
export type StoredV3 = { progress: V3Progress; unsaved: string[] };

export const PILOT_KEY = "pilot";
const STORAGE_KEY = "takeover-study-v3";
const FINISHED_KEY = "takeover-study-finished";
const ENTRY_PREFIX = `${FINISHED_KEY}:`;
const REMOVED = "removed";

export function loadV3(source: string): Resumed<StoredV3> {
  const resumed = resumeFromTab<StoredV3>(
    STORAGE_KEY,
    source,
    ...V3_RESUMABLE_VERSIONS,
  );
  return resumed.stored && wasRemoved(resumed.stored.progress.session)
    ? { stored: null, updated: false }
    : resumed;
}

/**
 * Local storage is missing in some private windows; there the browser cannot remember
 * a finished survey, which the consent text allows for, so the problem is only reported.
 */
function deviceStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch (error) {
    console.warn(
      "Local storage is unavailable; a finished survey is not remembered.",
      error,
    );
    return null;
  }
}

function legacyFinished(storage: Storage | null): StoredV3 | null {
  const raw = storage?.getItem(FINISHED_KEY);
  if (!raw || /^\d{4}-\d{2}-\d{2}T/.test(raw)) return null;
  return JSON.parse(raw) as StoredV3;
}

export function completedAt({ progress }: StoredV3) {
  return progress.events.find((event) => event.kind === "end")?.at ?? "";
}

export function historyV3(): StoredV3[] {
  const storage = deviceStorage();
  if (!storage) return [];
  const entries = new Map<string, StoredV3>();
  const legacy = legacyFinished(storage);
  if (legacy && !wasRemoved(legacy.progress.session)) {
    entries.set(legacy.progress.session, legacy);
  }
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(ENTRY_PREFIX)) continue;
    const raw = storage.getItem(key);
    if (!raw || raw === REMOVED) continue;
    const stored = JSON.parse(raw) as StoredV3;
    entries.set(stored.progress.session, stored);
  }
  return [...entries.values()].sort((a, b) =>
    completedAt(b).localeCompare(completedAt(a)),
  );
}

export function wasRemoved(session: string) {
  return deviceStorage()?.getItem(ENTRY_PREFIX + session) === REMOVED;
}

export function clearV3(session?: string) {
  const storage = tabStorage();
  const raw = storage?.getItem(STORAGE_KEY);
  if (
    raw &&
    (!session || (JSON.parse(raw) as StoredV3).progress.session === session)
  ) {
    storage?.removeItem(STORAGE_KEY);
  }
}

export function removeV3(session: string) {
  const storage = deviceStorage();
  storage?.setItem(ENTRY_PREFIX + session, REMOVED);
  if (legacyFinished(storage)?.progress.session === session) {
    storage?.removeItem(FINISHED_KEY);
  }
  clearV3(session);
}

export function superseded(progress: V3Progress, newer?: V3Progress) {
  return (
    newer?.session === progress.session && newer.editPass > progress.editPass
  );
}

export function watchFinished(listener: () => void) {
  const changed = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === FINISHED_KEY ||
      event.key.startsWith(ENTRY_PREFIX)
    ) {
      listener();
    }
  };
  window.addEventListener("storage", changed);
  return () => window.removeEventListener("storage", changed);
}

export function storeV3(stored: StoredV3) {
  const { progress } = stored;
  if (wasRemoved(progress.session)) return;
  try {
    tabStorage()?.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch (error) {
    console.warn("This tab could not keep the survey progress.", error);
  }
  if (
    !progress.events.some((event) => event.kind === "end") ||
    superseded(
      progress,
      historyV3().find((entry) => entry.progress.session === progress.session)
        ?.progress,
    )
  )
    return;
  // Only this tab needs a contact submission or unsent chat text. Neither belongs
  // in the device copy alongside the survey answers.
  const finished: StoredV3 = {
    progress: { ...progress, pilot: null, unsentDraft: null },
    unsaved: stored.unsaved.filter((key) => key !== PILOT_KEY),
  };
  try {
    deviceStorage()?.setItem(
      ENTRY_PREFIX + progress.session,
      JSON.stringify(finished),
    );
  } catch (error) {
    console.warn("This browser could not keep the finished answers.", error);
  }
}
