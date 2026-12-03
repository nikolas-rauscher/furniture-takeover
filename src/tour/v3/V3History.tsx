import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTourLanguage, useTourText } from "../i18n/TourLanguage";
import type { TourText } from "../i18n/en";
import { withdrawStudy } from "../studyApi";
import {
  completedAt,
  historyV3,
  removeV3,
  watchFinished,
  type StoredV3,
} from "./v3Progress";
import { amountOf, DRAFT_DAY_STEP, V3_STEPS } from "./v3Script";
import { amountLabel } from "./v3Words";

function reviewAnswers(text: TourText, stored: StoredV3) {
  return Object.entries(stored.progress.answers).flatMap(([id, answer]) => {
    if (!answer.chosen.length && !answer.text.trim()) return [];
    const step = V3_STEPS.find((candidate) => candidate.id === id);
    let question = id;
    let options: Record<string, string> = {};
    if (step?.kind === "choice") {
      const words = text.v3.steps[step.id];
      question = words.question;
      options = words.options;
    } else if (step?.kind === "amount") {
      const words = text.v3.amounts[step.id];
      question = words.question;
      for (const choice of answer.chosen) {
        if (/^chf-\d+(?:\.\d+)?$/.test(choice))
          options[choice] = amountLabel(words, amountOf(choice));
      }
    } else if (id === DRAFT_DAY_STEP) {
      question = text.v3.draft.pickDay;
      options = text.v3.draft.days;
    } else if (step?.kind === "draft") {
      const draft = text.v3.draft;
      question = draft.question;
      options = {
        "sent-unchanged": draft.sendAsIs,
        "sent-changed": draft.change,
        "sent-own": draft.own,
        "not-sent": draft.dontSend,
      };
    }
    return [
      {
        id,
        question,
        values: answer.chosen.map((id) => options[id] ?? id),
        note: answer.text.trim(),
      },
    ];
  });
}

export default function V3History({
  onRemoved,
}: {
  onRemoved?: (session: string) => void;
}) {
  const text = useTourText();
  const { language } = useTourLanguage();
  const words = text.v3.history;
  const [entries, setEntries] = useState(historyV3);
  const [removing, setRemoving] = useState<string | null>(null);
  const [status, setStatus] = useState<"removed" | "failed" | null>(null);
  useEffect(() => watchFinished(() => setEntries(historyV3())), []);
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  async function remove(session: string) {
    if (removing || !window.confirm(words.confirm)) return;
    setRemoving(session);
    setStatus(null);
    try {
      await withdrawStudy(session);
      removeV3(session);
      setEntries(historyV3());
      setStatus("removed");
      onRemoved?.(session);
    } catch {
      setStatus("failed");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="tour-history">
      <p>{words.hint}</p>
      {status && (
        <p role={status === "failed" ? "alert" : "status"}>{words[status]}</p>
      )}
      {!entries.length && <p>{words.empty}</p>}
      {entries.map((stored) => {
        const { session } = stored.progress;
        const at = completedAt(stored);
        return (
          <details className="tour-card tour-history-entry" key={session}>
            <summary>
              {at ? (
                <time dateTime={at}>{date.format(new Date(at))}</time>
              ) : (
                words.undated
              )}
            </summary>
            <dl>
              {reviewAnswers(text, stored).map(
                ({ id, question, values, note }) => (
                  <div key={id}>
                    <dt>{question}</dt>
                    <dd>
                      {values.join(", ")}
                      {note && <div>{note}</div>}
                    </dd>
                  </div>
                ),
              )}
            </dl>
            <Button
              className="button secondary"
              disabled={removing !== null}
              onClick={() => void remove(session)}
            >
              {removing === session ? words.removing : words.remove}
            </Button>
          </details>
        );
      })}
    </div>
  );
}
