import test from "node:test";
import assert from "node:assert/strict";
import { checkSafeText, withoutContactDetails } from "./thread-safe-text.ts";

test("safe text passes, with the other student's placeholder", () => {
  assert.doesNotThrow(() =>
    checkSafeText("Thanks {other}, Thursday works.", "label"),
  );
});

test("links, email addresses and phone numbers are refused", () => {
  for (const text of [
    "See https://example.com",
    "Write to me@example.com",
    "Call +41 79 123 45 67",
  ])
    assert.throws(() => checkSafeText(text, "label"), /^Error: label: remove/);
});

test("payment methods, advance payment and other placeholders are refused", () => {
  assert.throws(() => checkSafeText("Pay by TWINT", "x"), /payment/);
  assert.throws(
    () => checkSafeText("Send the money before pickup", "x"),
    /payment/,
  );
  assert.throws(() => checkSafeText("Hi {name}", "x"), /placeholder/);
});

test("contact details are removed from a message before it reaches the model", () => {
  assert.equal(
    withoutContactDetails(
      "Text me on 079 123 45 67 or +41 79 123 45 67, or mail lea@epfl.ch.",
    ),
    "Text me on [contact removed] or [contact removed], or mail [contact removed].",
  );
  const terms =
    "CHF 30, Fri 20 Nov, 18:00 at Atrium, on 2026-11-20 or 20.11.2026";
  assert.equal(withoutContactDetails(terms), terms);
});

test("contact details are removed however they are written", () => {
  for (const text of [
    "(079) 123 45 67",
    "+41 (0)79 123 45 67",
    "00 41 79 123 45 67",
    "Call me on 79 123 45 67",
    "06 12 34 56 78",
    "zero seven nine one two three four five six seven",
    "0 7 9 1 2 3 4 5 6 7",
    "null sieben neun eins zwei drei vier fünf sechs sieben",
    "zéro sept neuf, cent vingt-trois, quarante-cinq, soixante-sept",
    "jana [at] epfl [dot] ch",
    "lea at epfl dot ch",
    "lea at epfl point ch",
    "lea at example dot co dot uk",
    "lea arobase gmail point com",
    "my insta is @jana_sells",
    "insta @leasells",
    "snap: lea.sells",
    "text me on telegram t.me/janasells",
    "wa.me/41791234567",
  ])
    assert.match(withoutContactDetails(text), /\[contact removed\]/, text);
});

test("dates, prices, rooms and student numbers stay in the message", () => {
  for (const text of [
    "Pickup on 06.12.2026 at 18:00",
    "Pickup 06.12.2026 18:00-19:30",
    "Free from 01.02.2027 to 15.02.2027",
    "Je peux venir le 12/12 à 18h30, chambre 412",
    "Abholung am 12.12. um 18 Uhr, Zimmer 1234",
    "Desk 120x60x75 cm, CHF 1'200 new, now 450.-",
    "Room 1234 at FMEL Triaudes",
    "Student number 345678 for the card",
    "UNIL student number 20123456",
    "Meet @Rolex at 18:00",
    "See you at the BC. Thanks!",
    "Rendez-vous au point de rencontre à 18h",
    "Sign up with your @epfl.ch address",
    "two chairs, one table and four lamps for 30 francs",
  ])
    assert.equal(withoutContactDetails(text), text);
});

test("pickup details survive both message redaction and draft checks", () => {
  for (const text of [
    "Meet at the point we agreed on.",
    "See you at the point de rencontre",
    "Meet at pickup point tomorrow at 18:00",
    "See you at meeting point Vortex at 18:00",
    "Pickup 18:00 12.12.2026 at Atrium",
    "Pickup 18:00 2026-12-12 at Atrium",
    "Pickup 12.12.2026 18:00 at Atrium",
  ]) {
    assert.equal(withoutContactDetails(text), text);
    assert.doesNotThrow(() => checkSafeText(text, "x"), text);
  }
});

test("drafts carry no disguised contact details or bare links", () => {
  for (const text of [
    "Text me at 06 12 34 56 78",
    "Find me on insta @lea.sells",
    "Message me on t.me/leasells",
    "Write to lea [at] epfl [dot] ch",
    "The listing is on ricardo.ch",
  ])
    assert.throws(() => checkSafeText(text, "x"), /remove links/, text);
});

test("advance payment is refused in English, French, German and Italian", () => {
  for (const text of [
    "Pay half now and half later",
    "Could you send half the price before pickup?",
    "Could you send 50% of the price before pickup?",
    "Could you send the full amount before pickup?",
    "Please send 20 before pickup.",
    "First send me CHF 20",
    "50% up front, rest at pickup",
    "Payez d'avance svp",
    "Je préfère être payé avant le rendez-vous",
    "Payez la moitié maintenant svp",
    "Bitte vorher überweisen",
    "Kannst du im Voraus zahlen?",
    "Puoi pagare in anticipo?",
  ])
    assert.throws(() => checkSafeText(text, "x"), /payment/, text);
});

test("drafts may arrange a split pickup", () => {
  for (const text of [
    "Can I pick up half now and the rest tomorrow?",
    "Could I collect the first half now?",
    "Kann ich die Hälfte jetzt abholen?",
    "Je peux récupérer une partie maintenant et le reste demain.",
    "Posso ritirare la metà adesso?",
  ])
    assert.doesNotThrow(() => checkSafeText(text, "x"), text);
});

test("drafts may name a date, cash at pickup or a photo before pickup", () => {
  for (const text of [
    "Would Saturday 12.12.2026 at 18:00 work for you?",
    "You can pay in cash at pickup",
    "Can you send me a photo before pickup?",
    "Can you send 3 photos before pickup?",
    "Can you send me the price tag before pickup?",
    "Let me check first, then you can pay at pickup",
    "Merci d'avance, tu pourras payer sur place",
    "Du kannst bei der Abholung bar zahlen",
    "Room 1234 at FMEL Triaudes works for me",
  ])
    assert.doesNotThrow(() => checkSafeText(text, "x"), text);
});
