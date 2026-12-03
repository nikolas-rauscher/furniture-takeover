/** Whether this browser can create and use passkeys at all. */
export const passkeysSupported = () =>
  typeof window !== "undefined" && "PublicKeyCredential" in window;

type PasskeyError = { code?: string; name?: string; cause?: unknown };

/** The person closed the browser's passkey prompt or it timed out. */
function cancelled(error: PasskeyError) {
  if (error.code === "ERROR_CEREMONY_ABORTED") return true;
  const cause = error.cause as { name?: string } | undefined;
  return error.name === "NotAllowedError" || cause?.name === "NotAllowedError";
}

/** A failed passkey step in the student's words. */
export function passkeyFailure(
  error: PasskeyError,
  step: "sign-in" | "add",
): string {
  if (cancelled(error))
    return step === "sign-in"
      ? "Passkey sign-in was cancelled."
      : "Adding the passkey was cancelled.";
  if (error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED")
    return "This device already has a passkey for your account.";
  if (error.code === "webauthn_challenge_expired")
    return "That took too long. Try again.";
  return step === "sign-in"
    ? "Couldn't sign in with a passkey. Use your email and password, or try again."
    : "Couldn't add the passkey. Try again.";
}
