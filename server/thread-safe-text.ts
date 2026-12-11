import { OTHER_TOKEN } from "../shared/threadTurn.ts";

/** Word edges that know accented letters: \b would let "zéro" or "überweisen" through. */
const START = String.raw`(?<![\p{L}\p{N}_])`;
const END = String.raw`(?![\p{L}\p{N}_])`;
const anyOf = (alternatives: string, flags = "iu") =>
  new RegExp(`${START}(?:${alternatives})${END}`, flags);

// Each pattern starts only where a word starts, so a long message stays fast to scan.
const EMAIL = /(?<![^\s@])[^\s@]+@[^\s@]+\.[a-z]{2,}/gi;
const inBrackets = (words: string) =>
  String.raw`\s*[[({<]\s*(?:${words})\s*[\])}>]\s*`;
const DOT_WORDS = "dot|point|punkt|punto";
const SPELLED_DOT = String.raw`(?:${inBrackets(DOT_WORDS)}|\s+(?:${DOT_WORDS})\s+)`;
const MAIL_NAME = String.raw`(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+(?:${SPELLED_DOT}[\p{L}\p{N}_%+-]+)*`;

/** "lea [at] epfl [dot] ch", "lea(at)epfl.ch", "lea arobase epfl point ch". */
const DISGUISED_EMAIL = new RegExp(
  String.raw`${MAIL_NAME}(?:${inBrackets("at|@|arobase|ät")}|\s+arobase\s+)[\p{L}\p{N}-]+(?:(?:${SPELLED_DOT}|\.)[\p{L}\p{N}-]+)+`,
  "giu",
);

// "at the point" and "at meeting point" describe a place, even when "point" precedes a word like "de".
const SPACED_AT = String.raw`(?:\s+at\s+(?!(?:the|meeting|pick-?up|collection)\s+point\b)|\s*@\s+)`;
const SPACED_EMAIL = new RegExp(
  String.raw`${MAIL_NAME}${SPACED_AT}[\p{L}\p{N}-]+(?:(?:${SPELLED_DOT}|\.)[\p{L}\p{N}-]+)*(?:\.(?:ch|com|net|org|fr|de|it|eu|li|io|edu|info|me)|${SPELLED_DOT}\p{L}{2,})${END}`,
  "giu",
);

/** Links that open a chat or a profile outside the app: t.me/…, wa.me/…, instagram.com/… */
const CHAT_LINK =
  /(?<![\w.-])(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.(?:me|dog)|wa\.me|(?:api|chat)\.whatsapp\.com|m\.me|fb\.me|instagr\.am|(?:instagram|facebook|snapchat|tiktok|twitter|x|linkedin|threads)\.(?:com|net)|signal\.(?:me|group)|discord\.(?:gg|com))\/[^\s,;!?)\]]*/gi;

/**
 * International (+41 79 …, 0041 …, +41 (0)79 …), Swiss ((079) 123 45 67,
 * 79 123 45 67, 41791234567), French (06 12 34 56 78), German (0151 23456789)
 * and Italian (347 123 4567) numbers. Dates and prices never match: a date breaks
 * after two digits, and the French pairs must share one separator.
 */
const PHONE_NUMBERS = [
  // The minutes in "18:00 12.12.2026" are not an international prefix.
  /(?:\+|(?<!\d:)\b00)\s?[1-9](?:[\s.\-/]?(?:\(\d{1,4}\)|\d)){6,13}/g,
  /(?<!\d)\(?0\d{2}\)?(?:[\s.\-/]{0,3}\d){7}(?!\d)/g,
  /(?<![\d+])(?:41[\s.\-/]?)?7[5-9](?:[\s.\-/]?\d){7}(?!\d)/g,
  /(?<!\d)\(?01[5-7]\d\)?(?:[\s.\-/]{0,3}\d){7,8}(?!\d)/g,
  /(?<![\d+])3[1-9]\d(?:[\s.\-/]{0,3}\d){7}(?!\d)/g,
  /(?<!\d)0[1-9]([\s.-]?)\d{2}(?:\1\d{2}){3}(?!\d)/g,
];

/** Digits and the numbers people read a phone number with, in English, French, German and Italian. */
const NUMBER_WORD = [
  String.raw`\d`,
  "zero|oh|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve",
  String.raw`\p{L}+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred`,
  "z[ée]ro|une?|deux|trois|quatre|cinq|sept|huit|neuf|dix|onze|douze|treize",
  "quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|septante",
  "huitante|octante|nonante|cent",
  "null|eins?|zwei|zwo|drei|vier|f(?:ü|ue)nf|sechs|sieben|acht|neun|zehn|elf",
  String.raw`zw(?:ö|oe)lf|\p{L}+zehn|\p{L}+zig|\p{L}+(?:ß|ss)ig|hundert`,
  "uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|cento",
  String.raw`(?:vent|trent|quarant|cinquant|sessant|settant|ottant|novant)\p{L}*`,
].join("|");

/** Seven or more digits spelled out or spaced one by one: "zero seven nine …", "0 7 9 1 2 3 4 5 6 7". */
const SPELLED_NUMBER = new RegExp(
  String.raw`${START}(?:${NUMBER_WORD})(?:[\s,.\-/]+(?:${NUMBER_WORD})){6,}${END}`,
  "giu",
);

const SOCIAL = String.raw`insta(?:gram)?|ig|snap(?:chat)?|telegram|tg|tiktok|twitter|threads|discord|signal|facebook|fb|messenger|linkedin|whats ?app`;

/** "@jana_sells" or "@jana.sells" (not "@epfl.ch"), any "@jana" after insta or snap, and "insta: jana_sells". */
const HANDLES = [
  /(?<![\w@.])@(?=[a-z_])(?=\w*(?:[\d_]|\.\w))(?![\w.]*\.(?:ch|com|net|org|fr|de|it|eu|li|io|edu|info)\b)\w[\w.]*\w/gi,
  new RegExp(
    String.raw`(?<=${START}(?:${SOCIAL})${END}[^.!?,;\n]{0,15})@[a-z_][\w.]*\w`,
    "giu",
  ),
  new RegExp(
    String.raw`(?<=${START}(?:${SOCIAL})${END}\s*(?:[:=,-]|is|est|ist)?\s*)(?=[a-z_])(?=\w*(?:[\d_]|\.\w))\w[\w.]*\w`,
    "giu",
  ),
];

/** Contact details in the forms students type them. Dates, prices, room and student numbers never match. */
const PRIVATE_CONTACT = [
  EMAIL,
  DISGUISED_EMAIL,
  SPACED_EMAIL,
  CHAT_LINK,
  ...PHONE_NUMBERS,
  SPELLED_NUMBER,
  ...HANDLES,
];

/** A student's message without the contact details they typed, before it leaves the app. */
export function withoutContactDetails(text: string) {
  return PRIVATE_CONTACT.reduce(
    (redacted, pattern) => redacted.replace(pattern, "[contact removed]"),
    text,
  );
}

/** Web addresses, with or without www: "ricardo.ch" is a link too. */
const LINKS = [
  /https?:\/\//i,
  /\bwww\./i,
  /(?<![a-z0-9-])[a-z0-9-]+\.(?:ch|com|net|org|fr|de|it|eu|li|io|info|app|me|ly|gl)\b/i,
];

/** Pako may write a date ("Saturday 12.12.2026"), so dates leave the text before the digit check. */
const DATES =
  /\b(?:0?[1-9]|[12]\d|3[01])([./-])(?:0?[1-9]|1[0-2])\1(?:\d{4}|\d{2})\b(?![./-]\d)|\b\d{4}-\d{2}-\d{2}\b/g;
const LONG_NUMBER = /\+?\d(?:[\s\-/().]?\d){6,}/;

function hasContactDetails(text: string) {
  return (
    LINKS.some((pattern) => pattern.test(text)) ||
    // search() ignores the g flag's lastIndex, so the shared patterns stay reusable.
    PRIVATE_CONTACT.some((pattern) => text.search(pattern) !== -1) ||
    LONG_NUMBER.test(text.replace(DATES, "date"))
  );
}

/** Students settle in person: Pako names no payment method. */
const PAYMENT_METHOD = anyOf(
  String.raw`twint\p{L}*|paypal|iban|revolut|bank transfer|wire transfer|gift cards?|crypto\p{L}*|virement|(?:ü|ue)berweisung|bonifico`,
);

const PAY = String.raw`pay\p{L}*|paid|paie\p{L}*|transf[eé]r\p{L}*|deposit\p{L}*|vers(?:e[rz]?|ement|[ée]e?s?)|vir(?:e[rz]?|ement|[ée]e?s?)|(?:be)?zahl\p{L}*|(?:ü|ue)berweis\p{L}*|twint\p{L}*|pag(?:a|o|hi)\p{L}*`;
/** "send" is a payment only with money close by: "send me CHF 20" or "send me 20", not "send you 3 photos". */
const PRICE_SHARE = String.raw`(?:half|part|\d+ ?%)(?: of)? (?:the )?price`;
const SEND_MONEY = String.raw`(?:send|envo[iy]|schick)\p{L}*(?:[^.!?;]{0,20}?${START}(?:money|cash|payment|${PRICE_SHARE}|amount|balance|chf|fr|francs?|franken|euros?|argent|geld|soldi|\d+(?:[.,]\d+)?\s*(?:chf|fr|francs?|franken|euros?|€|\.-))|\s+(?:(?:me|us|mir|uns)\s+)?\d+(?:[.,]\d+)?(?=\s*(?:$|[^\s\p{L}]|(?:before|now|first|up|in|ahead|via|by|on|for|and|so|to|avant|vorher|zuerst|maintenant|d['’]avance)${END})))`;
const PAYING = String.raw`${START}(?:${PAY}|${SEND_MONEY})${END}`;

/** Before the handover, in English, French, German and Italian. */
const BEFORE_HANDOVER = [
  String.raw`in advance|up ?front|ahead of time|beforehand`,
  String.raw`before (?:the )?(?:pick-?up|collect\p{L}*|meet\p{L}*|we meet|i come|you come|i pick|you pick|hand-?over|delivery|shipping)`,
  String.raw`(?<!merci )d['’]avance|[àa] l['’]avance`,
  String.raw`avant (?:(?:le|la|l['’]|notre|ton|votre|de|d['’]|qu['’]on|que)\s*)?(?:(?:te|vous|se|nous)\s+)?(?:rendez-vous|rdv|remise|r[ée]cup\p{L}*|retrait|livraison|envoi|rencontr\p{L}*|[ée]change|venir|passer|voi\p{L}*)`,
  String.raw`im voraus|vorab|vor (?:der|dem) (?:abholung|(?:ü|ue)bergabe|treffen|termin|lieferung|versand)`,
  String.raw`in anticipo|prima del(?:l['’]|la)?\s*(?:ritiro|incontro|consegna|appuntamento)`,
].join("|");

/** "Now" or "first", which count only within two words of the payment. */
const NOW = String.raw`now|first|right away|immediately|maintenant|tout de suite|d['’]abord|en avance|jetzt|sofort|vorher|zuerst|subito|adesso`;
const NEARBY = String.raw`(?:\s+[^\s.,;:!?]+){0,2}?\s+`;

/** Paying before the handover, however it is worded. */
const ADVANCE_PAYMENT = [
  anyOf(
    String.raw`pre-?pa(?:y|i)\p{L}*|pr[ée]-?paiement|up-?front payment|advance payment|payment in advance|down payment|reservation fee|paiement (?:d['’]avance|anticip[ée])|acomptes?|arrhes|vor(?:aus)?kasse|voraus(?:be)?zahlung|anzahlung|pagamento anticipato|acconto|caparra`,
  ),
  // "transfer the deposit before pickup", "payé avant le rendez-vous"
  new RegExp(
    String.raw`${PAYING}[^.!?;]*${START}(?:${BEFORE_HANDOVER})${END}`,
    "iu",
  ),
  // "pay half now", "payez maintenant", "zahl zuerst"
  new RegExp(String.raw`${PAYING}${NEARBY}(?:${NOW})${END}`, "iu"),
  // "First send me CHF 20", "Up front, please pay"
  new RegExp(
    String.raw`${START}(?:first|beforehand|up ?front|in advance)${END}[,:]?\s+(?:please\s+)?${PAYING}`,
    "iu",
  ),
  // German and Italian put the verb last: "vorher überweisen", "im Voraus zahlen"
  new RegExp(
    String.raw`${START}(?:im voraus|vorab|vorher|zuerst|jetzt|sofort|in anticipo|subito)${END}${NEARBY}(?:${PAY})${END}`,
    "iu",
  ),
  // A share can refer to the furniture when it follows a pickup verb (or precedes one in German).
  anyOf(
    String.raw`(?<!(?:pick up|collect|r[ée]cup[ée]rer|chercher|ritirare)\s+(?:(?:one|the first)\s+)?)(?:half|\d+ ?%|la moiti[ée]|une partie|die h(?:ä|ae)lfte|einen teil|la met[àa])\s+(?:now|up ?front|in advance|first|maintenant|d['’]avance|tout de suite|jetzt|sofort|vorab|im voraus|subito|adesso)(?!\s+(?:abholen|mitnehmen)\b)`,
  ),
];

/** Pako's words carry no links or contact details, and no placeholder but the other student's. */
export function checkSafeText(text: string, where: string) {
  if (hasContactDetails(text))
    throw new Error(
      `${where}: remove links, email addresses and phone numbers.`,
    );
  if (
    PAYMENT_METHOD.test(text) ||
    ADVANCE_PAYMENT.some((pattern) => pattern.test(text))
  )
    throw new Error(
      `${where}: leave payment methods and advance payment out of the reply.`,
    );
  if (/[{}]/.test(text.replaceAll(OTHER_TOKEN, "")))
    throw new Error(
      `${where}: the only placeholder allowed is ${OTHER_TOKEN}.`,
    );
}
