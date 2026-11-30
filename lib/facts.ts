// The ledger summed up in words, for the model that answers open questions. The arithmetic is done
// here, with "above" and "below" spelt out, so the model only has to read it.

import { coach } from "./coach";
import { addDays, addMonths, monthName, monthOf } from "./dates";
import { categoryTotals, friendBalance, monthExpenses, myShare, personName, totalSpent } from "./ledger";
import { formatRupees } from "./money";
import { type Ledger, ME } from "./types";

const MAX_ENTRY_LINES = 60;

export function ledgerFacts(ledger: Ledger, today: string): string {
  const month = monthOf(today);
  const months = [0, 1, 2, 3].map((n) => addMonths(month, -n));
  const earlier = months.slice(1).filter((m) => monthExpenses(ledger, m).length);
  const daysLeft = Number(addDays(`${addMonths(month, 1)}-01`, -1).slice(8)) - Number(today.slice(8));
  const lines = [`Today is ${today}. Days left in this month: ${daysLeft}.`, "Spending means the person's own share."];

  for (const m of months) {
    const entries = monthExpenses(ledger, m);
    if (!entries.length) continue;
    const split = categoryTotals(ledger, m).map((t) => `${t.category} ${formatRupees(t.paise)}`).join(", ");
    lines.push(`${monthName(m)}: spent ${formatRupees(totalSpent(entries))} in ${entries.length} entries (${split}).`);
  }

  if (earlier.length) {
    lines.push("This month against the usual (average of earlier months):");
    for (const t of categoryTotals(ledger, month)) {
      const past = earlier.reduce((sum, m) => sum + totalSpent(monthExpenses(ledger, m, t.category)), 0);
      const usual = Math.round(past / earlier.length / 100) * 100;
      const gap = t.paise - usual;
      lines.push(`- ${t.category}: ${formatRupees(t.paise)}, usual ${formatRupees(usual)}, ${gap > 0 ? `${formatRupees(gap)} ABOVE` : gap < 0 ? `${formatRupees(-gap)} below` : "same as"} usual.`);
    }
  }
  lines.push("What the app itself finds:", coach(ledger, "overspend", today).text, coach(ledger, "avoid", today).text);

  lines.push("Balances with friends:");
  for (const person of ledger.people.filter((p) => p.id !== ME)) {
    const balance = friendBalance(ledger, person.id);
    lines.push(`- ${person.name}: ${balance === 0 ? "settled up" : balance > 0 ? `owes the person ${formatRupees(balance)}` : `the person owes them ${formatRupees(-balance)}`}.`);
  }
  for (const s of ledger.settlements.slice(-10)) {
    lines.push(`Repayment ${s.date}: ${personName(ledger, s.fromId)} paid ${personName(ledger, s.toId)} ${formatRupees(s.amount)} (not spending).`);
  }

  lines.push("Entries, newest first (date | title | category | own share | full bill | paid by | method):");
  const newest = [...ledger.expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  for (const e of newest.slice(0, MAX_ENTRY_LINES)) {
    lines.push(`${e.date} | ${e.title.replace(/[\r\n|]/g, " ")} | ${e.category} | ${formatRupees(myShare(e))} | ${formatRupees(e.amount)} | ${personName(ledger, e.payerId)} | ${e.method}`);
  }
  return lines.join("\n").slice(0, 8000);
}

/** The rupee figures a text states. */
export const figuresIn = (text: string) =>
  [...text.matchAll(/(?:₹|\brs\.?\s?)\s?([\d,]+(?:\.\d+)?)/gi)].map((m) => Number(m[1].replace(/,/g, "")));

/** False when the answer states a figure the facts never did: the page then says to check it. */
export function saysOnly(answer: string, facts: string): boolean {
  const known = new Set(figuresIn(facts));
  return figuresIn(answer).every((n) => known.has(n));
}
