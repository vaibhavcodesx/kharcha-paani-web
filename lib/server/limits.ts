// Best-effort caps for a public demo that spends a free AI quota. The counts live in memory, so
// each running server instance keeps its own; the keys should be free-tier keys with no billing.

const PER_MINUTE = 8;
const PER_VISITOR_DAY = 60;
const DEFAULT_DAILY = 400;
const MAX_VISITORS = 5000;

export const MAX_TEXT = 1000;
export const MAX_QUESTION = 200;
export const MAX_FACTS = 8000;
/** 30 seconds of 16 kHz 16-bit mono WAV is 960,044 bytes, a little under this once base64. */
export const MAX_AUDIO_BASE64 = 1_300_000;
export const MAX_BODY = MAX_AUDIO_BASE64 + 10_000;

export interface Limiter {
  take(visitor: string, now: number): boolean;
}

export function createLimiter(daily = Number(process.env.AI_DAILY_LIMIT) || DEFAULT_DAILY): Limiter {
  let day = "";
  let total = 0;
  const visitors = new Map<string, { day: number; minute: number[] }>();
  return {
    take(visitor, now) {
      const today = new Date(now).toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        total = 0;
        visitors.clear();
      }
      if (total >= daily) return false;
      if (!visitors.has(visitor) && visitors.size >= MAX_VISITORS) return false;
      const seen = visitors.get(visitor) ?? { day: 0, minute: [] };
      seen.minute = seen.minute.filter((t) => now - t < 60_000);
      if (seen.day >= PER_VISITOR_DAY || seen.minute.length >= PER_MINUTE) return false;
      seen.day += 1;
      seen.minute.push(now);
      total += 1;
      visitors.set(visitor, seen);
      return true;
    },
  };
}
