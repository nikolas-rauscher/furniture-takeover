import { useCallback, useEffect, useState } from "react";
import { randomUuid } from "../../randomUuid";
import { deviceClass } from "../deviceClass";
import { useTourLanguage, useTourText } from "../i18n/TourLanguage";
import { useRecorder, type Recorder } from "../study/useRecorder";
import { reopenFinished, withEvent, withV3Order } from "./v3Flow";
import { SESSION_KEY, eventJobs, v3Job } from "./v3Jobs";
import {
  clearV3,
  historyV3,
  wasRemoved,
  loadV3,
  storeV3,
  superseded,
  watchFinished,
  type V3Progress,
} from "./v3Progress";
import { V3_RESUMABLE_VERSIONS, V3_STEPS, V3_VERSION } from "./v3Script";
import { FinishedNotice } from "../study/StudyNotice";
import { Button } from "@/components/ui/button";
import StudyShell from "../study/StudyShell";
import V3History from "./V3History";
import V3Start from "./V3Start";
import V3Steps from "./V3Steps";
import type { StudyLanguage } from "../../../shared/study.ts";

/** Events wait until this many are recorded, or until the page goes quiet or hidden. */
const EVENTS_PER_FLUSH = 12;
const EVENTS_QUIET_MS = 4000;
/** These events end a part of the survey, so they are sent at once. */
const SEND_AT_ONCE = new Set(["core-complete", "end"]);

function firstProgress(source: string, language: StudyLanguage): V3Progress {
  const first = V3_STEPS[0];
  const started: V3Progress = {
    session: randomUuid(),
    version: V3_VERSION,
    editPass: 0,
    source,
    device: deviceClass(),
    language,
    stepId: first.id,
    answers: {},
    orders: {},
    events: [],
    queuedEvents: 0,
    pilot: null,
    unsentDraft: null,
  };
  return withEvent(withV3Order(started, first), "shown", first.id);
}

/** Hands recorded events to the save queue in batches. */
function useEventFlush(
  progress: V3Progress | null,
  setProgress: (
    update: (current: V3Progress | null) => V3Progress | null,
  ) => void,
  recorder: Recorder,
) {
  useEffect(() => {
    if (!progress) return;
    const end = progress.events.length;
    if (end === progress.queuedEvents) return;
    const flush = () => {
      eventJobs(progress).forEach(recorder.add);
      setProgress(
        (current) =>
          current && {
            ...current,
            queuedEvents: Math.max(current.queuedEvents, end),
          },
      );
    };
    const last = progress.events[end - 1];
    if (
      end - progress.queuedEvents >= EVENTS_PER_FLUSH ||
      SEND_AT_ONCE.has(last.kind)
    ) {
      flush();
      return;
    }
    const timer = window.setTimeout(flush, EVENTS_QUIET_MS);
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", flushWhenHidden);
    };
  }, [progress, setProgress, recorder.add]);
}

type SurveyProps = {
  source: string;
  contact: string;
  deleteBy: string;
  onShowPitch: () => void;
};

/** A fresh run gets its own session and save queue. */
export default function V3Study(props: SurveyProps) {
  const [attempt, setAttempt] = useState(0);

  const restart = useCallback(() => {
    clearV3();
    const url = new URL(window.location.href);
    url.searchParams.set("s", props.source);
    window.history.replaceState(null, "", url);
    setAttempt((current) => current + 1);
  }, [props.source]);

  return (
    <V3Attempt key={attempt} {...props} fresh={attempt > 0} restart={restart} />
  );
}

function V3Attempt({
  source,
  contact,
  deleteBy,
  onShowPitch,
  fresh,
  restart,
}: SurveyProps & { fresh: boolean; restart: () => void }) {
  const { language } = useTourLanguage();
  const text = useTourText();
  const words = text.v3.history;
  const [review, setReview] = useState(false);
  const [history, setHistory] = useState(historyV3);
  const [{ stored, updated }] = useState(() => loadV3(source));
  const [resumed] = useState(() =>
    stored ? stored.unsaved.map((key) => v3Job(stored.progress, key)) : [],
  );
  const [progress, setProgress] = useState<V3Progress | null>(
    stored?.progress ?? null,
  );
  const recorder = useRecorder(resumed);
  const current = progress?.session;
  useEffect(
    () =>
      watchFinished(() => {
        setHistory(historyV3());
        if (current && wasRemoved(current)) restart();
      }),
    [current, restart],
  );
  useEventFlush(progress, setProgress, recorder);

  useEffect(() => {
    if (progress) storeV3({ progress, unsaved: recorder.save.unsaved });
  }, [progress, recorder.save.unsaved]);

  function agree() {
    const started = firstProgress(source, language);
    setProgress(started);
    recorder.add(v3Job(started, SESSION_KEY));
  }

  function edit() {
    const entries = historyV3();
    const latest = progress
      ? entries.find((entry) => entry.progress.session === progress.session)
      : entries[0];
    const current =
      progress?.stepId === "end" && !superseded(progress, latest?.progress)
        ? { progress, unsaved: recorder.save.unsaved }
        : null;
    const saved = current ?? latest;
    if (!saved) throw new Error("No finished answers to edit.");
    const reopened = reopenFinished(saved);
    storeV3(reopened);
    // The invitation may now have a different tag. Reloads keep the original source.
    const url = new URL(window.location.href);
    url.searchParams.set("s", reopened.progress.source);
    window.history.replaceState(null, "", url);
    setProgress(reopened.progress);
    if (!current)
      reopened.unsaved.forEach((key) =>
        recorder.add(v3Job(reopened.progress, key)),
      );
  }

  const openHistory = () => setReview(true);
  if (review) {
    return (
      <StudyShell
        stepKey="history"
        label={words.title}
        layout="hero"
        mood="idle"
        direction={0}
        languageSwitch
        focusFirst
        footer={
          <Button
            className="button primary large"
            onClick={() => setReview(false)}
          >
            {text.common.back}
          </Button>
        }
      >
        <h2 className="ob-title">{words.title}</h2>
        <V3History
          onRemoved={(session) => {
            setHistory(historyV3());
            if (session === current) restart();
          }}
        />
      </StudyShell>
    );
  }
  const finished = progress
    ? history.find((entry) => entry.progress.session === progress.session)
    : history[0];
  if (
    finished &&
    ((!progress && !fresh) ||
      (progress && superseded(progress, finished.progress)))
  ) {
    return (
      <FinishedNotice
        version={finished.progress.version}
        onEdit={
          V3_RESUMABLE_VERSIONS.includes(finished.progress.version)
            ? edit
            : undefined
        }
        onHistory={openHistory}
        onRestart={restart}
      />
    );
  }
  if (!progress)
    return (
      <V3Start
        contact={contact}
        deleteBy={deleteBy}
        updated={updated}
        onAgree={agree}
        onHistory={history.length ? openHistory : undefined}
        onShowPitch={onShowPitch}
      />
    );
  return (
    <V3Steps
      key={progress.editPass}
      onEdit={edit}
      onHistory={openHistory}
      onRestart={restart}
      progress={progress}
      setProgress={(update) =>
        setProgress((current) => {
          if (!current) throw new Error("The survey has not started.");
          return update(current);
        })
      }
      recorder={recorder}
      contact={contact}
      onShowPitch={onShowPitch}
    />
  );
}
