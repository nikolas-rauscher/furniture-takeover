import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Button } from "../components/ui/button";
import { passkeyFailure, passkeysSupported } from "./passkeys";

type Passkey = {
  id: string;
  friendly_name?: string;
  created_at: string;
  last_used_at?: string;
};

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Passkeys of the signed-in student: sign in with Face ID, a fingerprint or a security key. */
export default function AccountPasskeys({
  client,
}: {
  client: SupabaseClient;
}) {
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    client.auth.passkey
      .list()
      .then(({ data, error: failure }) => {
        if (!alive) return;
        if (failure) throw failure;
        setPasskeys(data);
      })
      .catch((failure: unknown) => {
        if (!alive) return;
        console.error(failure);
        setError("Couldn't load your passkeys. Try again.");
      });
    return () => {
      alive = false;
    };
  }, [client, attempt]);

  async function add() {
    setBusy(true);
    setError("");
    setNotice("");
    const { error: failure } = await client.auth.registerPasskey();
    setBusy(false);
    if (failure) {
      console.error(failure);
      setError(passkeyFailure(failure, "add"));
      return;
    }
    setNotice("Passkey added. Next time, sign in with it.");
    setAttempt((n) => n + 1);
  }

  async function remove(passkey: Passkey) {
    setBusy(true);
    setError("");
    setNotice("");
    const { error: failure } = await client.auth.passkey.delete({
      passkeyId: passkey.id,
    });
    setBusy(false);
    if (failure) {
      console.error(failure);
      setError("Couldn't remove the passkey. Try again.");
      return;
    }
    setNotice("Passkey removed.");
    setAttempt((n) => n + 1);
  }

  return (
    <section>
      <h2>Passkeys</h2>
      <p className="quiet-caption">
        Sign in with Face ID, a fingerprint or a security key instead of your
        password.
      </p>
      {passkeysSupported() ? (
        <>
          {passkeys && passkeys.length > 0 && (
            <ul className="account-passkeys">
              {passkeys.map((passkey) => (
                <li key={passkey.id}>
                  <span>
                    <strong>{passkey.friendly_name || "Passkey"}</strong>
                    <small className="quiet-caption">
                      Added {day.format(new Date(passkey.created_at))}
                      {passkey.last_used_at &&
                        ` · last used ${day.format(new Date(passkey.last_used_at))}`}
                    </small>
                  </span>
                  <Button
                    className="button quiet"
                    disabled={busy}
                    onClick={() => void remove(passkey)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            className="button secondary"
            disabled={busy}
            onClick={() => void add()}
          >
            {busy ? "Waiting for your device…" : "Add a passkey"}
          </Button>
        </>
      ) : (
        <p className="quiet-caption">This browser doesn't support passkeys.</p>
      )}
      {error && (
        <p className="account-auth-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="account-auth-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
