// Calendar dates as "YYYY-MM-DD" strings, worked in UTC so no time zone can move a day.

/**
 * The demo ledger's "today". It is pinned so the sample always reads the same: "kal" is the 27th,
 * in the same month as the seeded entries, whenever the demo is opened.
 */
export const DEMO_TODAY = "2026-11-28";

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function isDate(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const value = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(value.getTime()) && value.toISOString().slice(0, 10) === text;
}

export const monthOf = (date: string) => date.slice(0, 7);

export function addMonths(month: string, months: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7);
}

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export const monthName = (month: string) => format(`${month}-01`, { month: "long", year: "numeric" });

export function dayLabel(date: string, today: string = DEMO_TODAY): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return format(date, { weekday: "short", day: "numeric", month: "short" });
}

export const shortDate = (date: string) => format(date, { day: "numeric", month: "short" });
