// Reads typed or dictated text into expense candidates with no network and no key.
// The amount reader, category keywords and payment words are ported from the Android app's
// domain/LocalHeuristicParser.kt. Splitting one message into several expenses, who paid, and
// pronouns are new for the web edition.

import { addDays } from "./dates";
import { type Candidate, type Category, type Method } from "./types";

export interface ParseContext {
  today: string;
  friends: string[];
  groups?: { name: string }[];
}

// ---------- amounts ----------

const SHORTHAND = /(\d+(?:\.\d+)?)\s*(k|lakh|lac|sau|hazaar|hazar|hajar|thousand)(?![\p{L}])/iu;
/** Said, not written: "do sau", "dedh sau", "paanch hazaar". */
const SAID = /\b(ek|do|teen|char|chaar|paanch|panch|chhe|chhah|saat|aath|nau|das|dedh|dhai)\s+(sau|hazaar|hazar|hajar|thousand)\b/i;
const SAID_VALUE: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, dedh: 1.5, dhai: 2.5,
};
const WITH_CURRENCY = /(?:₹|\brs\.?|\binr)\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*(?:rupees?|rupaye|rupay|rupya|rs\b|bucks|\/-)/i;
/** Numbers that count something else: people, times, distances, dates. */
const NOT_MONEY =
  /\d+(?:\.\d+)?\s*(?:log|logon|people|persons?|friends?|dost|baje|am|pm|km|kms|min|mins|minutes?|ghante|hours?|days?|din|st|nd|rd|th|tarikh|jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)\b|\d{1,2}:\d{2}/gi;

const ungroup = (text: string) => text.replace(/(?<=\d),(?=\d)/g, "");

/** The amount in rupees, or null. Shorthand wins, then a figure marked as money, then the largest number. */
export function amountIn(text: string): number | null {
  const clean = ungroup(text);
  const short = SHORTHAND.exec(clean);
  if (short) {
    const unit = short[2].toLowerCase();
    const scale = unit === "sau" ? 100 : unit === "lakh" || unit === "lac" ? 100_000 : 1000;
    return Math.round(Number(short[1]) * scale * 100) / 100;
  }
  const said = SAID.exec(clean);
  if (said) return SAID_VALUE[said[1].toLowerCase()] * (said[2].toLowerCase() === "sau" ? 100 : 1000);
  const marked = WITH_CURRENCY.exec(clean);
  if (marked) return Number(marked[1] ?? marked[2]) || null;
  const numbers = (clean.replace(NOT_MONEY, " ").match(/(?<![\d.])\d+(?:\.\d{1,2})?(?!\d)/g) ?? [])
    .map(Number)
    .filter((n) => n > 0);
  return numbers.length ? Math.max(...numbers) : null;
}

/**
 * Whether every amount is one the message actually says. Used to catch a model that does the
 * splitting itself (returning ₹300 for a ₹600 bill). A message with no digits can't be checked.
 */
export function amountsAreSaid(amounts: number[], text: string): boolean {
  const clean = ungroup(text);
  const digits = clean.match(/\d+(?:\.\d+)?/g);
  if (!digits) return true;
  const said = new Set(digits.map(Number));
  for (const pattern of [SHORTHAND, SAID]) {
    for (const match of clean.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))) {
      const value = amountIn(match[0]);
      if (value !== null) said.add(value);
    }
  }
  return amounts.every((amount) => said.has(amount));
}

// ---------- words ----------

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Lower case with apostrophes dropped, so "Domino's" matches "dominos". */
const normal = (text: string) => text.toLowerCase().replace(/['’]/g, "");
const hasWord = (text: string, word: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "u").test(text);

const CATEGORY_WORDS: [Category, string[]][] = [
  ["Food", ["burger", "pizza", "mcd", "mcdonalds", "kfc", "starbucks", "coffee", "tea", "chai", "lunch", "dinner", "breakfast", "swiggy", "zomato", "restaurant", "food", "snack", "snacks", "subway", "dominos", "biryani", "samosa", "nashta", "khana", "khaana", "khaya", "paratha", "dosa", "idli", "thali", "vada", "pav", "bhaji", "momos", "popcorn", "sandwich", "pani puri", "golgappe", "chaat", "juice", "coke", "pepsi", "soda", "lassi", "shake", "maggi", "chips", "biscuit", "chocolate", "canteen", "mess", "cafe", "ice cream"]],
  ["Health", ["haircut", "salon", "barber", "parlour", "spa", "gym", "fitness", "yoga", "pharmacy", "medicine", "dawai", "doctor", "hospital", "dental", "clinic"]],
  ["Transport", ["uber", "ola", "rapido", "cab", "taxi", "auto", "rickshaw", "metro", "bus", "train", "flight", "petrol", "diesel", "fuel", "toll", "parking", "travel", "ticket"]],
  ["Shopping", ["amazon", "flipkart", "myntra", "zara", "nike", "clothes", "shoes", "shopping", "mall", "electronics", "blinkit", "zepto", "instamart", "grocery", "groceries", "sabzi", "sabji", "doodh", "kirana", "fruits", "vegetables", "atta", "stationery"]],
  ["Entertainment", ["movie", "cinema", "pvr", "game", "gaming", "steam", "party", "club", "drinks", "beer", "concert"]],
  ["Bills", ["wifi", "broadband", "electricity", "bijli", "water bill", "bill", "recharge", "airtel", "jio", "subscription", "netflix", "spotify", "youtube"]],
  ["Rent", ["rent", "kiraya", "maintenance", "pg", "hostel", "landlord"]],
  ["Investment", ["sip", "mutual fund", "stocks", "investment"]],
];

export function categoryIn(text: string): Category {
  const lower = normal(text);
  return CATEGORY_WORDS.find(([, words]) => words.some((w) => hasWord(lower, w)))?.[0] ?? "Other";
}

const METHOD_WORDS: [string, Method][] = [
  ["google pay", "GPay"], ["credit card", "Credit Card"], ["debit card", "Debit Card"],
  ["bank transfer", "Bank Transfer"], ["gpay", "GPay"], ["phonepe", "PhonePe"], ["paytm", "Paytm"],
  ["cash", "Cash"], ["card", "Debit Card"], ["upi", "UPI"], ["neft", "Bank Transfer"],
];

function dateIn(text: string, today: string): string | null {
  const lower = normal(text);
  if (hasWord(lower, "day before yesterday") || hasWord(lower, "parso") || hasWord(lower, "parson")) return addDays(today, -2);
  if (hasWord(lower, "yesterday") || hasWord(lower, "kal") || hasWord(lower, "last night")) return addDays(today, -1);
  if (hasWord(lower, "today") || hasWord(lower, "aaj") || hasWord(lower, "abhi")) return today;
  return null;
}

// ---------- splitting a message into expenses ----------

/** Words that open a new expense: a clause starting with one belongs to what follows it. */
const NEW_ITEM = /^(?:and\s+|aur\s+)?(?:phir|fir|then|also|after that|uske baad|uske bad|later|plus)\b/i;

/** Pieces of the message, each holding exactly one amount where the text allows it. */
export function segments(text: string): string[] {
  const clauses = ungroup(text)
    .split(/(?:[.!?;।](?!\d))+|\n+|,|(?=\b(?:phir|fir|then|uske baad|uske bad|after that)\b)/i)
    .flatMap((clause) => splitOnAnd(clause))
    .map((c) => c.trim())
    .filter(Boolean);

  const result: string[] = [];
  let waiting = ""; // words that belong to the next amount
  for (const clause of clauses) {
    if (amountIn(clause) !== null) {
      result.push(waiting ? `${waiting}, ${clause}` : clause);
      waiting = "";
    } else if (result.length === 0 || waiting || NEW_ITEM.test(clause)) {
      waiting = waiting ? `${waiting}, ${clause}` : clause;
    } else {
      result[result.length - 1] += `. ${clause}`;
    }
  }
  if (waiting) {
    if (result.length) result[result.length - 1] += `. ${waiting}`;
    else result.push(waiting);
  }
  return result;
}

/** "chai 40 and bus 80" is two expenses; "split with Aryan and Meera" is one. */
function splitOnAnd(clause: string): string[] {
  const parts = clause.split(/\s+(?:and|aur|\+|&)\s+/i);
  const result = [parts[0]];
  for (const part of parts.slice(1)) {
    const last = result[result.length - 1];
    if (amountIn(last) !== null && amountIn(part) !== null) result.push(part);
    else result[result.length - 1] = `${last} and ${part}`;
  }
  return result;
}

// ---------- who paid, and who shares ----------

const NOT_NAMES = new Set(["maine", "mene", "main", "usne", "unhone", "isne", "humne", "hamne", "aapne", "tumne", "kisne", "he", "she", "they", "we", "i", "it", "then", "and", "phir", "paid", "bill", "usse", "apne"]);

const mentioned = (segment: string, friends: string[]) =>
  friends.filter((f) => hasWord(normal(segment), normal(f)) || hasWord(normal(segment), normal(f.split(" ")[0])));

/**
 * Who paid this one: "me", a name, or null when the text says someone else did but not who.
 * [earlier] is the friends named so far, which is what "usne" points back to.
 */
export function payerIn(segment: string, friends: string[], earlier: string[] = []): { payer: string | null; heard?: string } {
  const lower = normal(segment);
  // "yaad nahi kisne pay kiya": they say they don't know, so the card asks.
  if (/\b(?:kisne|who paid|dont remember who|not sure who)\b/.test(lower)) return { payer: null };
  for (const friend of friends) {
    for (const name of [normal(friend), normal(friend.split(" ")[0])]) {
      const n = escape(name);
      if (new RegExp(`\\b${n}\\s+ne\\b|\\b${n}\\s+(?:has\\s+|had\\s+)?(?:paid|pays)\\b|\\b(?:paid|payment)\\s+by\\s+${n}\\b`).test(lower)) {
        return { payer: friend };
      }
    }
  }
  if (/\b(?:maine|mene|main ne|humne maine)\b|\bi\s+(?:have\s+)?(?:paid|gave|spent|bought)\b|\bpaid\s+by\s+me\b/.test(lower)) {
    return { payer: "me" };
  }
  if (/\b(?:usne|us ne|unhone|unhonne)\b|\b(?:he|she|they)\s+(?:has\s+|had\s+)?paid\b/.test(lower)) {
    const here = mentioned(segment, friends);
    const candidates = here.length ? here : earlier;
    return { payer: candidates.length === 1 ? candidates[0] : null };
  }
  // A name that isn't a friend: "Rahul ne diya", "paid by Rahul".
  const stranger =
    /\b([A-Z][a-z]{2,})\s+(?:ne\b|paid\b)/.exec(segment)?.[1] ?? /\bpaid\s+by\s+([A-Z][a-z]{2,})/i.exec(segment)?.[1];
  if (stranger && !NOT_NAMES.has(stranger.toLowerCase())) return { payer: null, heard: stranger };
  return { payer: "me" };
}

const SPLIT_WORDS = /\b(?:split|splitting|half|aadha|adha|baant|bant|share|shared|sharing|dono|saath|sath|with|between|among|divide|divided|equally)\b/;
const ALONE = /\b(?:sirf mera|sirf apn[aie]|only mine|just mine|only for me|just for me|not split|no split|split nahi|split nahin)\b/;
/** Capitalised words in a name's place that aren't anyone's name. */
const NOT_PEOPLE = new Set(["dosto", "dost", "friends", "friend", "family", "roommate", "roommates", "everyone", "sab"]);

function splitIn(segment: string, context: ParseContext, payer: string | null, earlier: string[]) {
  const lower = normal(segment);
  const group = context.groups?.find((g) => hasWord(lower, normal(g.name)));
  const named = mentioned(segment, context.friends);
  const unknown: string[] = [];
  const after = /\b(?:split(?:\s+it)?\s+with|with)\s+([A-Z][a-z]{2,})/.exec(segment)?.[1];
  const stranger = (name: string) =>
    !NOT_PEOPLE.has(name.toLowerCase()) && !context.friends.some((f) => normal(f).startsWith(normal(name))) && !group;
  if (after && stranger(after)) unknown.push(after);
  const beforeSaath = /\b([A-Z][a-z]{2,})\s+ke\s+(?:saath|sath)\b/.exec(segment)?.[1];
  if (beforeSaath && stranger(beforeSaath)) unknown.push(beforeSaath);

  if (ALONE.test(lower)) return { splitWith: [] as string[], group: undefined };
  const wantsSplit = SPLIT_WORDS.test(lower);
  let others = named;
  if (!others.length && /\b(?:dono|half)\b/.test(lower) && earlier.length === 1) others = earlier;
  // A friend paying for something that names nobody else and no split is paying for me alone.
  if (!wantsSplit) others = [];
  return { splitWith: [...new Set([...others, ...unknown])], group: group?.name, payer };
}

// ---------- title ----------

const FILLER = new Set(
  ("split with gpay phonepe paytm upi cash card paid pay pays rs inr for to at the and lent a an of on in from by me my i we us it was is had has have just also then " +
    "ka ke ki ko se me mein par pe rupaye rupee rupees rupya kal aaj parso today yesterday mila mili mile saath sath sau hazaar hazar thousand dedh dhai " +
    "maine mene main usne unhone ne liye diya diye di tha the thi hai hain hum dono half aadha poora pura phir fir ghar aane jaane kiya kiye kharcha kharch laga lage gaya gaye spent bought gave equally between among after that uske baad").split(" "),
);

const TITLE_WORDS = ["dinner", "lunch", "breakfast", "chai", "coffee", "tea", "auto", "cab", "uber", "ola", "rapido", "metro", "bus", "train", "petrol", "canteen", "movie", "pizza", "burger", "momos", "dosa", "maggi", "biryani", "groceries", "recharge", "rent", "juice", "snacks", "medicine", "shopping"];
const PLACES = ["Domino's", "Swiggy", "Zomato", "Starbucks", "McDonald's", "KFC", "Subway", "Amazon", "Flipkart", "Blinkit", "Zepto", "Netflix", "Spotify", "PVR"];

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export function titleIn(segment: string, friends: string[]): string {
  const lower = normal(segment);
  const place = PLACES.find((p) => hasWord(lower, normal(p)));
  if (place) return place;
  const word = TITLE_WORDS.find((w) => hasWord(lower, w));
  if (word) return capital(word);
  const names = new Set(friends.flatMap((f) => normal(f).split(" ")));
  const left = segment
    .split(/[^\p{L}\p{N}'’&]+/u)
    .filter((t) => t && !/\d/.test(t) && !FILLER.has(normal(t)) && !names.has(normal(t)));
  if (left.length) return left.slice(0, 3).map(capital).join(" ");
  const category = categoryIn(segment);
  return category === "Other" ? "Expense" : category;
}

const REPAYMENT = /\b(?:wapas|vapas|waapas|lauta\w*|returned|repaid|paid\s+(?:me\s+|him\s+|her\s+|them\s+)?back|udhaar chuka\w*)\b|वापस|लौटा/;

// ---------- the whole message ----------

export function parseExpenses(text: string, context: ParseContext): Candidate[] {
  const result: Candidate[] = [];
  let carriedDate = context.today; // "phir ..." happened the same day as what came before it
  const earlier: string[] = [];
  // Money handed back is a repayment (recorded in Splits), not spending.
  const spending = segments(text.trim()).filter((s) => !REPAYMENT.test(normal(s)));
  for (const segment of spending.slice(0, 10)) {
    const { payer, heard } = payerIn(segment, context.friends, earlier);
    const split = splitIn(segment, context, payer, earlier);
    carriedDate = dateIn(segment, context.today) ?? carriedDate;
    const lower = normal(segment);
    result.push({
      title: titleIn(segment, context.friends),
      amount: amountIn(segment) ?? 0,
      category: categoryIn(segment),
      method: METHOD_WORDS.find(([word]) => hasWord(lower, word))?.[1] ?? "UPI",
      date: carriedDate,
      payer: payer ?? heard ?? null,
      splitWith: split.splitWith,
      group: split.group,
      note: segment,
    });
    for (const friend of mentioned(segment, context.friends)) if (!earlier.includes(friend)) earlier.push(friend);
  }
  return result;
}
