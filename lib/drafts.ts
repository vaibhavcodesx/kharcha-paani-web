// The one gate between "what the parser or model said" and the ledger. Both the on-device reader
// and the AI go through toDraft, and nothing is written without passing checkDraft.

import { isDate } from "./dates";
import { parseRupees, rupeesText, splitEqual } from "./money";
import { type Candidate, CATEGORIES, type Draft, type Expense, type Ledger, ME, METHODS } from "./types";

export const MAX_ENTRIES = 10;
const MAX_TITLE = 60;
const MAX_NOTE = 400;

const text = (value: unknown, limit: number) => (typeof value === "string" ? value.trim().slice(0, limit) : "");

function oneOf<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  const wanted = text(value, 40).toLowerCase();
  return choices.find((c) => c.toLowerCase() === wanted) ?? fallback;
}

const SELF = new Set(["me", "i", "myself", "you", "self", "main", "maine"]);

/** A spoken name as a person id: exact name first, then a first name only one friend has. */
export function resolvePerson(ledger: Ledger, name: string): string | null {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return null;
  if (SELF.has(wanted)) return ME;
  const friends = ledger.people.filter((p) => p.id !== ME);
  const exact = friends.filter((p) => p.name.toLowerCase() === wanted);
  if (exact.length === 1) return exact[0].id;
  const first = friends.filter((p) => p.name.toLowerCase().split(" ")[0] === wanted);
  return first.length === 1 ? first[0].id : null;
}

export function toDraft(candidate: Candidate, ledger: Ledger, today: string, key: string): Draft {
  const unknownNames: string[] = [];
  const resolve = (name: string) => {
    const id = resolvePerson(ledger, name);
    if (!id && !unknownNames.includes(name)) unknownNames.push(name);
    return id;
  };

  const payerName = text(candidate.payer, 40);
  const payerId = payerName ? resolve(payerName) : null;

  const others = Array.isArray(candidate.splitWith)
    ? candidate.splitWith.slice(0, 20).map((n) => text(n, 40)).filter(Boolean)
    : [];
  const groupName = text(candidate.group, 40).toLowerCase();
  const group = ledger.groups.find((g) => g.name.toLowerCase() === groupName);

  const participants = new Set<string>([ME]);
  if (group) group.memberIds.forEach((id) => participants.add(id));
  for (const name of others) {
    const id = resolve(name);
    if (id) participants.add(id);
  }
  const isSplit = participants.size > 1 || unknownNames.some((n) => others.includes(n));
  // A friend who paid is part of a bill that is being split.
  if (isSplit && payerId) participants.add(payerId);

  const amount = typeof candidate.amount === "number" ? candidate.amount : Number(String(candidate.amount ?? "").replace(/[₹,\s]/g, ""));
  const paise = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
  const date = isDate(candidate.date) && candidate.date <= today && candidate.date >= `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` ? candidate.date : today;

  return {
    key,
    title: text(candidate.title, MAX_TITLE) || "Expense",
    amountText: paise ? rupeesText(paise) : "",
    category: oneOf(candidate.category, CATEGORIES, "Other"),
    method: oneOf(candidate.method, METHODS, "UPI"),
    date,
    note: text(candidate.note, MAX_NOTE),
    payerId,
    participantIds: [...participants],
    groupId: group?.id,
    unknownNames,
  };
}

export const emptyDraft = (today: string, key: string): Draft => ({
  key, title: "", amountText: "", category: "Food", method: "UPI", date: today, note: "",
  payerId: ME, participantIds: [ME], unknownNames: [],
});

/** Why this card can't be saved yet, in words for the person, or null when it can. */
export function checkDraft(draft: Draft, ledger: Ledger, today: string): string | null {
  const known = (id: string) => ledger.people.some((p) => p.id === id);
  if (parseRupees(draft.amountText) === null) return "Enter an amount above zero, with at most two decimals.";
  if (!draft.title.trim()) return "Say what it was for.";
  if (!draft.payerId || !known(draft.payerId)) return "Choose who paid.";
  if (!draft.participantIds.length) return "Choose who it was for.";
  if (!draft.participantIds.every(known)) return "Someone in this split isn't in your friends.";
  if (!isDate(draft.date) || draft.date > today) return "Pick a date that isn't in the future.";
  return null;
}

export function toExpense(draft: Draft, id: string, createdAt: number): Expense {
  const amount = parseRupees(draft.amountText)!;
  const payerId = draft.payerId!;
  const members = draft.participantIds;
  return {
    id,
    title: draft.title.trim().slice(0, MAX_TITLE),
    amount,
    category: draft.category,
    method: draft.method,
    date: draft.date,
    createdAt,
    note: draft.note.trim().slice(0, MAX_NOTE),
    payerId,
    shares: splitEqual(amount, members, payerId),
    groupId: draft.groupId,
  };
}
