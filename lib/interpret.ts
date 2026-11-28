// The browser's side of reading input. Typed text always produces a reading: the server's AI when
// it answers, otherwise the on-device parser.

import { parseExpenses } from "./parser";
import { type Interpretation, type Ledger, ME } from "./types";

const CLIENT_TIMEOUT_MS = 45_000;

export const contextOf = (ledger: Ledger, today: string) => ({
  today,
  friends: ledger.people.filter((p) => p.id !== ME).map((p) => p.name),
  groups: ledger.groups.map((g) => g.name),
});

const WHY: Record<string, string> = {
  no_key: "This copy has no AI key",
  limit: "The demo's AI limit is used up for now",
  provider: "The AI didn't answer",
  too_large: "That recording is too long",
};

async function post(body: object, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(CLIENT_TIMEOUT_MS);
  const response = await fetch("/api/interpret", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(WHY[data.error as string] ?? "The AI didn't answer");
  return data;
}

export async function interpretText(
  text: string, ledger: Ledger, today: string, useAi: boolean, signal?: AbortSignal,
): Promise<Interpretation> {
  const context = contextOf(ledger, today);
  const onDevice = (notice?: string): Interpretation => ({
    candidates: parseExpenses(text, { today, friends: context.friends, groups: ledger.groups }),
    source: "device",
    notice,
  });
  if (!useAi) return onDevice();
  try {
    const data = await post({ text, ...context }, signal);
    return { candidates: data.candidates, source: data.source };
  } catch (error) {
    if (signal?.aborted) throw error;
    const why = error instanceof Error && Object.values(WHY).includes(error.message) ? error.message : "Couldn't reach the AI";
    return onDevice(`${why}, so this was read on your device. Check each card.`);
  }
}

/** Audio has no on-device fallback: the browser never heard words, only sound. */
export async function interpretAudio(
  audio: string, ledger: Ledger, today: string, signal?: AbortSignal,
): Promise<Interpretation> {
  const data = await post({ audio, ...contextOf(ledger, today) }, signal);
  return { candidates: data.candidates, source: data.source, transcript: data.transcript };
}

/** The AI's wording of a coaching answer, or null: the computed answer is already on screen. */
export async function adviseFrom(kind: string, facts: string, signal: AbortSignal): Promise<string | null> {
  try {
    const data = await post({ advice: kind, facts }, signal);
    return typeof data.answer === "string" ? data.answer : null;
  } catch {
    return null;
  }
}

export async function transcribeQuestion(audio: string, signal?: AbortSignal): Promise<string> {
  const data = await post({ audio, question: true }, signal);
  return String(data.transcript ?? "");
}
