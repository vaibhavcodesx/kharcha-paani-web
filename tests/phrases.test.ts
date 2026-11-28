// The on-device reader against 40 sentences written without looking at its code. Every ordinary
// sentence must read exactly; the ones tagged hard are the AI's job and only counted.

import { describe, expect, it } from "vitest";
import { parseExpenses } from "@/lib/parser";
import cases from "./fixtures/phrases.json";

interface Expected { amount: number; payer: string | null; splitWith: string[]; category: string; date: string }

const shape = (e: Record<string, unknown>) =>
  ({ amount: e.amount, payer: e.payer, splitWith: [...(e.splitWith as string[])].sort(), category: e.category, date: e.date });

/** Known gaps in the keyless reader, listed so a new one can't slip in unnoticed. */
const KNOWN: string[] = [];

describe("40 spoken and typed sentences", () => {
  const read = (c: (typeof cases)[number]) =>
    parseExpenses(c.text, { today: c.today, friends: c.friends, groups: [{ name: "Campus Crew" }] }).map((e) => shape({ ...e }));
  const ordinary = cases.filter((c) => !("hard" in c && c.hard) && !KNOWN.includes(c.id));

  it.each(ordinary)("$id", (c) => {
    expect(read(c)).toEqual((c.expected as Expected[]).map((e) => shape({ ...e })));
  });

  it("reads at least nine of the eleven hard ones, or says which not", () => {
    const hard = cases.filter((c) => "hard" in c && c.hard);
    const passed = hard.filter((c) => JSON.stringify(read(c)) === JSON.stringify((c.expected as Expected[]).map((e) => shape({ ...e }))));
    expect(passed.length).toBeGreaterThanOrEqual(9);
  });
});
