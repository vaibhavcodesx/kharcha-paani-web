// Every change to the ledger, as pure functions. The store runs each one inside a single
// database transaction, so a change is written whole or not at all.

import { checkDraft, toExpense } from "./drafts";
import { friendBalance } from "./ledger";
import { type Draft, type Ledger, ME, type Person } from "./types";

const remember = (ledger: Ledger, id: string) => [...ledger.savedIds, id].slice(-200);

/** Saves a reviewed batch. All cards must be valid; the same batch id is never written twice. */
export function saveBatch(ledger: Ledger, batchId: string, drafts: Draft[], today: string, now: number): Ledger {
  if (ledger.savedIds.includes(batchId) || drafts.length === 0) return ledger;
  const problem = drafts.map((d) => checkDraft(d, ledger, today)).find(Boolean);
  if (problem) throw new Error(problem);
  const added = drafts.map((d, i) => toExpense(d, `${batchId}-${i}`, now + i));
  return { ...ledger, expenses: [...ledger.expenses, ...added], savedIds: remember(ledger, batchId) };
}

/** Records money handed over between me and a friend, in whichever direction clears the balance. */
export function recordRepayment(ledger: Ledger, id: string, friendId: string, paise: number, today: string, now: number): Ledger {
  if (ledger.savedIds.includes(id)) return ledger;
  const balance = friendBalance(ledger, friendId);
  if (!Number.isSafeInteger(paise) || paise <= 0 || paise > Math.abs(balance)) {
    throw new Error("Enter an amount up to what is owed.");
  }
  const [fromId, toId] = balance > 0 ? [friendId, ME] : [ME, friendId];
  const settlement = { id, fromId, toId, amount: paise, date: today, createdAt: now };
  return { ...ledger, settlements: [...ledger.settlements, settlement], savedIds: remember(ledger, id) };
}

const HUES = ["#BB93F2", "#FFD08A", "#FF8FB8", "#66D4EA", "#A6E58A"];

export function addFriend(ledger: Ledger, name: string, id: string): Ledger {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 24);
  if (!clean || ["you", "me"].includes(clean.toLowerCase())) return ledger;
  if (ledger.people.some((p) => p.name.toLowerCase() === clean.toLowerCase())) return ledger;
  const person: Person = { id, name: clean, hue: HUES[ledger.people.length % HUES.length] };
  return { ...ledger, people: [...ledger.people, person] };
}

export const deleteExpense = (ledger: Ledger, id: string): Ledger => ({
  ...ledger,
  expenses: ledger.expenses.filter((e) => e.id !== id),
});

export const deleteSettlement = (ledger: Ledger, id: string): Ledger => ({
  ...ledger,
  settlements: ledger.settlements.filter((s) => s.id !== id),
});
