// The questions a chart can't answer by itself: where it went over, where to save, what to change.
// The questions and the writing rules come from the Android app's domain/AiPrompts.kt. Every
// figure is computed here; the AI, when there is one, only words an answer from these facts.

import { addDays, addMonths, monthName, monthOf, shortDate } from "./dates";
import { categoryTotals, friendBalance, monthExpenses, myShare, totalSpent } from "./ledger";
import { formatRupees } from "./money";
import { type Category, type Expense, type Ledger, ME } from "./types";

export const COACH_KINDS = ["overspend", "save", "avoid", "review"] as const;
export type CoachKind = (typeof COACH_KINDS)[number];

export const COACH_QUESTIONS: Record<CoachKind, string> = {
  overspend: "Where did I overspend?",
  save: "Where can I save?",
  avoid: "How do I avoid overspending?",
  review: "How did my month go?",
};

/** Which coaching question these words ask, if any. "Avoid overspending" is advice, not diagnosis. */
export function coachKind(question: string): CoachKind | null {
  const q = question.toLowerCase();
  if (/\b(avoid|control|reduce|stop|budget|what should|what can i do|kya kar\w*|kaise (?:kam|rok)\w*|kam (?:kaise|kar\w*))\b|कम कर|रोक/.test(q)) return "avoid";
  if (/\b(save|saving|savings|bacha\w*|bachat|cut (?:down|back))\b|बचा|बचत/.test(q)) return "save";
  if (/over ?sp[ea]n|\b(too much|zyada|jyada|extra|above (?:normal|usual)|kahan gaya|where did .* go)\b|ज़्यादा|ज्यादा/.test(q)) return "overspend";
  if (/\b(how (?:was|did|is) (?:my|the|this) month|review|summary|kaisa (?:raha|tha|chal))\b|कैसा/.test(q)) return "review";
  return null;
}

interface CategoryChange {
  category: Category;
  now: number;
  usual: number;
}

function figures(ledger: Ledger, month: string) {
  const entries = monthExpenses(ledger, month).sort((a, b) => myShare(b) - myShare(a));
  const earlier = [1, 2, 3].map((n) => addMonths(month, -n)).filter((m) => monthExpenses(ledger, m).length > 0);
  const history = earlier.flatMap((m) => categoryTotals(ledger, m));
  const usualOf = (category: Category) =>
    earlier.length ? Math.round(history.filter((t) => t.category === category).reduce((s, t) => s + t.paise, 0) / earlier.length / 100) * 100 : 0;
  const changes: CategoryChange[] = categoryTotals(ledger, month).map((t) => ({ category: t.category, now: t.paise, usual: usualOf(t.category) }));
  const over = changes.filter((c) => earlier.length && c.now > c.usual).sort((a, b) => b.now - b.usual - (a.now - a.usual));
  const repeats = [...new Set(entries.map((e) => e.title))]
    .map((title) => {
      const same = entries.filter((e) => e.title === title);
      return { title, times: same.length, paise: totalSpent(same) };
    })
    .filter((r) => r.times > 1)
    .sort((a, b) => b.paise - a.paise);
  const owe = ledger.people.filter((p) => p.id !== ME).map((p) => ({ name: p.name, paise: -friendBalance(ledger, p.id) })).filter((p) => p.paise > 0);
  return { entries, earlier, changes, over, repeats, owe, total: totalSpent(entries) };
}

const percent = (part: number, whole: number) => Math.round((part / whole) * 100);

export interface Coaching {
  /** One finding per line, ready to show with no AI at all. */
  text: string;
  entries: Expense[];
  /** The figures an AI may word its answer from, and nothing else. */
  facts: string;
}

export function coach(ledger: Ledger, kind: CoachKind, today: string): Coaching {
  const month = monthOf(today);
  const { entries, earlier, changes, over, repeats, owe, total } = figures(ledger, month);
  const name = monthName(month).split(" ")[0];
  if (!entries.length) return { text: `Nothing is recorded for ${name} yet, so there is nothing to compare.`, entries: [], facts: "" };

  const daysLeft = Number(addDays(`${addMonths(month, 1)}-01`, -1).slice(8)) - Number(today.slice(8));
  const top = changes[0];
  const biggest = entries[0];
  const history = earlier.length
    ? `usual is the average of the previous ${earlier.length} month${earlier.length > 1 ? "s" : ""}`
    : "there are no earlier months to compare against";

  const facts = [
    `Month: ${name}, still in progress, ${daysLeft} days left. Today is ${shortDate(today)}.`,
    `Spent so far: ${formatRupees(total)} in ${entries.length} entries.`,
    `By category (${history}):`,
    ...changes.map((c) => `- ${c.category}: ${formatRupees(c.now)}, ${percent(c.now, total)}% of the month${earlier.length ? `, usual ${formatRupees(c.usual)}${c.now > c.usual ? `, ${formatRupees(c.now - c.usual)} above` : `, ${formatRupees(c.usual - c.now)} below`}` : ""}`),
    "Largest entries:",
    ...entries.slice(0, 5).map((e) => `- ${e.title} (${e.category}): ${formatRupees(myShare(e))} on ${shortDate(e.date)}`),
    ...(repeats.length ? ["Bought more than once:", ...repeats.slice(0, 4).map((r) => `- ${r.title}: ${r.times} times, ${formatRupees(r.paise)}`)] : []),
    // Only advice needs the debts; in other answers a model drifts into mentioning them.
    ...(kind === "avoid" && owe.length ? ["Money the person has to pay back (not yet paid):", ...owe.map((o) => `- to ${o.name}: ${formatRupees(o.paise)}`)] : []),
  ].join("\n");

  const overLines = over.slice(0, 3).map((c) => `${c.category} is ${formatRupees(c.now)}, ${formatRupees(c.now - c.usual)} above your usual ${formatRupees(c.usual)}.`);
  const lines: string[] = [];
  let behind: Expense[] = entries.slice(0, 3);

  if (kind === "overspend") {
    if (!earlier.length) lines.push("There's no earlier month to compare against yet.", `${top.category} is your largest at ${formatRupees(top.now)}.`);
    else if (!over.length) lines.push(`Nothing is above its usual level yet in ${name}.`, `${top.category} is the largest at ${formatRupees(top.now)}, against a usual ${formatRupees(top.usual)}.`);
    else {
      lines.push(...overLines);
      behind = entries.filter((e) => e.category === over[0].category);
    }
    if (daysLeft > 0) lines.push(`${daysLeft} day${daysLeft > 1 ? "s are" : " is"} still left in ${name}.`);
  } else if (kind === "save") {
    lines.push(`${top.category} takes the most: ${formatRupees(top.now)}, ${percent(top.now, total)}% of ${name}.`);
    lines.push(`Your largest single spend is ${biggest.title} at ${formatRupees(myShare(biggest))}.`);
    if (repeats[0]) lines.push(`${repeats[0].title} came up ${repeats[0].times} times, ${formatRupees(repeats[0].paise)} in all.`);
    behind = entries.filter((e) => e.category === top.category);
  } else if (kind === "avoid") {
    if (over[0]) {
      lines.push(`Pause extra ${over[0].category} spends: it is already ${formatRupees(over[0].now - over[0].usual)} past its usual ${formatRupees(over[0].usual)}.`);
      behind = entries.filter((e) => e.category === over[0].category);
    } else if (earlier.length && top.usual > top.now) {
      lines.push(`Keep ${top.category} within ${formatRupees(top.usual - top.now)} more this month to stay at your usual ${formatRupees(top.usual)}.`);
    }
    lines.push(`Think twice before another spend like ${biggest.title} (${formatRupees(myShare(biggest))}).`);
    if (owe[0]) lines.push(`Set aside ${formatRupees(owe[0].paise)} for ${owe[0].name} before new spending.`);
  } else {
    lines.push(`${formatRupees(total)} so far in ${name}, across ${entries.length} entries.`);
    lines.push(`${top.category} carried it with ${formatRupees(top.now)}; the largest spend was ${biggest.title} on ${shortDate(biggest.date)}.`);
    lines.push(...(overLines.length ? overLines.slice(0, 1) : earlier.length ? ["Nothing is above its usual level."] : []));
  }
  return { text: lines.join("\n"), entries: behind, facts };
}

const numbers = (text: string) => (text.replace(/(?<=\d),(?=\d)/g, "").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** Whether every figure in a written answer appears in the facts it was written from. */
export function figuresAreGiven(answer: string, facts: string): boolean {
  const given = new Set(numbers(facts));
  return numbers(answer).every((n) => given.has(n));
}
