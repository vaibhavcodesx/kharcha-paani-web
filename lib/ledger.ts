import { addDays } from "./dates";
// Balances and totals. Group positions and debt simplifying follow the Android app's
// domain/GroupBalances.kt and domain/DebtSimplifier.kt.

import { monthOf } from "./dates";
import { type Category, type Expense, type Ledger, ME } from "./types";

/** What an expense cost me: my share only, whoever paid. */
export const myShare = (expense: Expense) => expense.shares[ME] ?? 0;

export const isShared = (expense: Expense) => Object.keys(expense.shares).some((id) => id !== expense.payerId);

export function monthExpenses(ledger: Ledger, month: string, category?: Category): Expense[] {
  return ledger.expenses.filter(
    (e) => monthOf(e.date) === month && myShare(e) > 0 && (!category || e.category === category),
  );
}

export const totalSpent = (expenses: Expense[]) => expenses.reduce((sum, e) => sum + myShare(e), 0);

export function categoryTotals(ledger: Ledger, month: string): { category: Category; paise: number }[] {
  const totals = new Map<Category, number>();
  for (const e of monthExpenses(ledger, month)) totals.set(e.category, (totals.get(e.category) ?? 0) + myShare(e));
  return [...totals].map(([category, paise]) => ({ category, paise })).sort((a, b) => b.paise - a.paise);
}

/** Between me and one friend: positive means they owe me, negative means I owe them. */
export function friendBalance(ledger: Ledger, friendId: string): number {
  let balance = 0;
  for (const e of ledger.expenses) {
    if (e.payerId === ME) balance += e.shares[friendId] ?? 0;
    else if (e.payerId === friendId) balance -= e.shares[ME] ?? 0;
  }
  for (const s of ledger.settlements) {
    if (s.fromId === friendId && s.toId === ME) balance -= s.amount;
    if (s.fromId === ME && s.toId === friendId) balance += s.amount;
  }
  return balance;
}

export function balanceTotals(ledger: Ledger): { owedToMe: number; iOwe: number } {
  let owedToMe = 0;
  let iOwe = 0;
  for (const person of ledger.people) {
    if (person.id === ME) continue;
    const balance = friendBalance(ledger, person.id);
    if (balance > 0) owedToMe += balance;
    else iOwe -= balance;
  }
  return { owedToMe, iOwe };
}

/** Everyone's position inside one group: positive means the group owes them. Sums to zero. */
export function groupPositions(ledger: Ledger, groupId: string): Record<string, number> {
  const net: Record<string, number> = {};
  const add = (id: string, paise: number) => (net[id] = (net[id] ?? 0) + paise);
  for (const e of ledger.expenses.filter((x) => x.groupId === groupId)) {
    add(e.payerId, e.amount);
    for (const [id, share] of Object.entries(e.shares)) add(id, -share);
  }
  return net;
}

export interface Payment {
  fromId: string;
  toId: string;
  paise: number;
}

/** The fewest payments that clear a set of positions: biggest debtor pays biggest creditor. */
export function simplify(positions: Record<string, number>): Payment[] {
  const side = (sign: 1 | -1) =>
    Object.entries(positions)
      .filter(([, v]) => v * sign > 0)
      .map(([id, v]) => ({ id, left: v * sign }));
  const creditors = side(1);
  const debtors = side(-1);
  const payments: Payment[] = [];
  while (creditors.length && debtors.length) {
    creditors.sort((a, b) => b.left - a.left);
    debtors.sort((a, b) => b.left - a.left);
    const paise = Math.min(creditors[0].left, debtors[0].left);
    payments.push({ fromId: debtors[0].id, toId: creditors[0].id, paise });
    creditors[0].left -= paise;
    debtors[0].left -= paise;
    if (creditors[0].left === 0) creditors.shift();
    if (debtors[0].left === 0) debtors.shift();
  }
  return payments;
}

export const personName = (ledger: Ledger, id: string) =>
  id === ME ? "You" : (ledger.people.find((p) => p.id === id)?.name ?? "Friend");

/** Days in a row, ending today or yesterday, that have an expense. */
export function loggingStreak(ledger: Ledger, today: string): number {
  const logged = new Set(ledger.expenses.map((e) => e.date));
  let day = logged.has(today) ? today : addDays(today, -1);
  let days = 0;
  for (; logged.has(day); day = addDays(day, -1)) days += 1;
  return days;
}
