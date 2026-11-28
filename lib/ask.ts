// Bounded questions about the ledger, in English or Hinglish. The words only pick which figure is
// wanted; every number comes from the ledger functions, never from a model.

import { coach, coachKind, type CoachKind } from "./coach";
import { addMonths, monthName, monthOf } from "./dates";
import { friendBalance, monthExpenses, myShare, totalSpent } from "./ledger";
import { formatRupees } from "./money";
import { categoryIn } from "./parser";
import { type Category, CATEGORIES, type Expense, type Ledger, ME } from "./types";

export interface Answer {
  text: string;
  entries: Expense[];
  /** Set for a coaching question: the AI may reword the answer from [facts]. */
  kind?: CoachKind;
  facts?: string;
}

const HINDI: [RegExp, Category][] = [
  [/खाना|खाने|फूड/, "Food"], [/ट्रांसपोर्ट|ऑटो|बस|सफर/, "Transport"], [/शॉपिंग/, "Shopping"],
];

function categoryAsked(question: string): Category | undefined {
  const lower = question.toLowerCase();
  const named = CATEGORIES.find((c) => c !== "Other" && lower.includes(c.toLowerCase()));
  if (named) return named;
  const hindi = HINDI.find(([pattern]) => pattern.test(question));
  if (hindi) return hindi[1];
  // "bill" alone is too loose in a question ("total bill").
  const guessed = categoryIn(lower.replace(/\bbill\b/g, ""));
  return guessed === "Other" ? undefined : guessed;
}

export function answerQuestion(ledger: Ledger, question: string, today: string): Answer | null {
  const lower = question.toLowerCase();
  if (!lower.trim()) return null;

  const kind = coachKind(question);
  if (kind) return { ...coach(ledger, kind, today), kind };

  const friend = ledger.people.find((p) => p.id !== ME && lower.includes(p.name.toLowerCase()));
  if (friend && /\b(owe|owes|udhaar|udhar|dene|lene|balance|hisaab|hisab)\b/.test(lower)) {
    const balance = friendBalance(ledger, friend.id);
    const text =
      balance === 0 ? `You and ${friend.name} are settled up.`
      : balance > 0 ? `${friend.name} owes you ${formatRupees(balance)}.`
      : `You owe ${friend.name} ${formatRupees(-balance)}.`;
    const entries = ledger.expenses.filter((e) => e.shares[friend.id] !== undefined || e.payerId === friend.id);
    return { text, entries };
  }

  const category = categoryAsked(question);
  const asksSpend = /\b(kitna|kitne|how much|total|spend|spent|kharcha|kharch)\b|कितना|खर्च/i.test(question);
  if (!category && !asksSpend) return null;

  const previous = /\b(pichle|pichhle|last|previous)\s+(mahine|month)\b/.test(lower);
  const month = previous ? addMonths(monthOf(today), -1) : monthOf(today);
  const entries = monthExpenses(ledger, month, category).sort((a, b) => b.date.localeCompare(a.date) || myShare(b) - myShare(a));
  const name = monthName(month);
  const what = category ? ` on ${category}` : "";
  const text = entries.length
    ? `You spent ${formatRupees(totalSpent(entries))}${what} in ${name}, across ${entries.length} ${entries.length === 1 ? "entry" : "entries"}.`
    : `Nothing${what} is recorded for ${name}.`;
  return { text, entries };
}
