// Checks on what a browser sends to /api/interpret before any of it reaches a provider.

import { COACH_KINDS, type CoachKind } from "../coach";
import { isDate } from "../dates";
import { MAX_AUDIO_BASE64, MAX_TEXT } from "./limits";
import type { PromptContext } from "./ai";

export type Interpret =
  | { kind: "text"; text: string; context: PromptContext }
  | { kind: "audio"; audio: string; context: PromptContext }
  | { kind: "question"; audio: string }
  | { kind: "advice"; advice: CoachKind; facts: string };

export const MAX_FACTS = 3000;

const names = (value: unknown) =>
  Array.isArray(value)
    ? value.slice(0, 30).filter((n): n is string => typeof n === "string").map((n) => n.replace(/[\r\n]/g, " ").trim().slice(0, 40)).filter(Boolean)
    : [];

/** A WAV file in base64: "RIFF" encodes as "UklGR". */
const isWav = (value: unknown): value is string =>
  typeof value === "string" && value.length > 100 && value.length <= MAX_AUDIO_BASE64 && value.startsWith("UklGR") && /^[A-Za-z0-9+/]+={0,2}$/.test(value);

export function readRequest(body: unknown): Interpret | null {
  if (typeof body !== "object" || body === null) return null;
  const { text, audio, question, advice, facts, today, friends, groups } = body as Record<string, unknown>;
  if (advice !== undefined) {
    const kind = COACH_KINDS.find((k) => k === advice);
    return kind && typeof facts === "string" && facts.trim() && facts.length <= MAX_FACTS ? { kind: "advice", advice: kind, facts } : null;
  }
  if (question === true) return isWav(audio) ? { kind: "question", audio } : null;
  if (!isDate(today)) return null;
  const context = { today, friends: names(friends), groups: names(groups) };
  if (audio !== undefined) return isWav(audio) ? { kind: "audio", audio, context } : null;
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) return null;
  return { kind: "text", text: text.trim(), context };
}

/** Only this app's own pages may spend the quota from a browser. */
export function sameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
