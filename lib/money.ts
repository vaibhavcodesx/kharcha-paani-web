// Money is whole paise everywhere, so shares always add up exactly.
// Ported from the Android app: domain/Money.kt and domain/SplitRounding.kt.

/** The largest amount the Android app accepts (₹9,99,99,99,999.99), in paise. */
export const MAX_PAISE = 999_999_999_999;

export function isSavablePaise(paise: number): boolean {
  return Number.isSafeInteger(paise) && paise > 0 && paise <= MAX_PAISE;
}

/** "1,299.50" or "₹ 600" as paise; null for anything that isn't a plain amount with at most 2 decimals. */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, "");
  const match = /^(\d{1,10})(?:\.(\d{0,2}))?$/.exec(clean);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return isSavablePaise(paise) ? paise : null;
}

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,00,000 or ₹33.34: Indian grouping, paise only when there are some. */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const format = abs % 100 === 0 ? whole : exact;
  return `${sign}₹${format.format(abs / 100)}`;
}

/** Paise as the text an amount field holds: "600" or "33.34". */
export function rupeesText(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/** Equal shares rounded down to a paisa; the leftover goes on the payer, else on the first person. */
export function splitEqual(paise: number, participantIds: string[], payerId: string): Record<string, number> {
  if (participantIds.length === 0) throw new Error("a split needs at least one person");
  if (new Set(participantIds).size !== participantIds.length) throw new Error("a person is listed twice");
  const each = Math.floor(paise / participantIds.length);
  const shares: Record<string, number> = {};
  for (const id of participantIds) shares[id] = each;
  const absorber = participantIds.includes(payerId) ? payerId : participantIds[0];
  shares[absorber] += paise - each * participantIds.length;
  return shares;
}
