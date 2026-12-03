import test from "node:test";
import assert from "node:assert/strict";
import { passkeyFailure } from "./passkeys.ts";

test("a closed passkey prompt reads as cancelled, not as a failure", () => {
  assert.equal(
    passkeyFailure({ code: "ERROR_CEREMONY_ABORTED" }, "sign-in"),
    "Passkey sign-in was cancelled.",
  );
  assert.equal(
    passkeyFailure(
      {
        code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
        cause: { name: "NotAllowedError" },
      },
      "add",
    ),
    "Adding the passkey was cancelled.",
  );
});

test("known passkey errors get their own words; the rest a general one", () => {
  assert.equal(
    passkeyFailure(
      { code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" },
      "add",
    ),
    "This device already has a passkey for your account.",
  );
  assert.equal(
    passkeyFailure({ code: "webauthn_challenge_expired" }, "sign-in"),
    "That took too long. Try again.",
  );
  assert.match(
    passkeyFailure({ code: "something_else" }, "sign-in"),
    /email and password/,
  );
});
