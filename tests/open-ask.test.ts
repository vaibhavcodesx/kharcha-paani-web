import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_TODAY } from "@/lib/dates";
import { figuresIn, ledgerFacts, saysOnly } from "@/lib/facts";
import { seedLedger } from "@/lib/seed";
import { answerOpen } from "@/lib/server/ai";
import { MAX_FACTS } from "@/lib/server/limits";
import { readRequest } from "@/lib/server/request";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("asking anything", () => {
  const facts = ledgerFacts(seedLedger(), DEMO_TODAY);

  it("sums the ledger up for the model, within the size the server takes", () => {
    expect(facts).toContain("November 2026: spent ₹300");
    expect(facts).toContain("Aryan: settled up");
    expect(facts.length).toBeLessThanOrEqual(MAX_FACTS);
    expect(readRequest({ ask: "why so much food?", facts })?.kind).toBe("ask");
    expect(readRequest({ ask: "x".repeat(201), facts })).toBeNull();
    expect(readRequest({ ask: "hi", facts: "x".repeat(MAX_FACTS + 1) })).toBeNull();
  });

  it("notices a figure the facts never gave", () => {
    expect(figuresIn("₹1,299.50 and Rs 40")).toEqual([1299.5, 40]);
    expect(saysOnly("You spent ₹300.", facts)).toBe(true);
    expect(saysOnly("You could keep ₹98,765.", facts)).toBe(false);
  });

  it("falls back to Gemini when Groq gives no answer", async () => {
    vi.stubEnv("GROQ_API_KEY", "g");
    vi.stubEnv("GEMINI_API_KEY", "m");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("groq")
        ? Response.json({ choices: [{ message: { content: '{"answer":""}' } }] })
        : Response.json({ candidates: [{ content: { parts: [{ text: '{"answer":"**Food** leads."}' }] } }] }));
    expect(await answerOpen("what leads?", facts)).toBe("Food leads.");
  });
});
