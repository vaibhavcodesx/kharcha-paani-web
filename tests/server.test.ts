import { afterEach, describe, expect, it, vi } from "vitest";
import { encodeWav, base64 } from "@/lib/audio";
import { toDraft } from "@/lib/drafts";
import { amountsAreSaid } from "@/lib/parser";
import { seedLedger } from "@/lib/seed";
import { readReply, readText } from "@/lib/server/ai";
import { createLimiter, MAX_AUDIO_BASE64 } from "@/lib/server/limits";
import { readRequest, sameOrigin } from "@/lib/server/request";

const today = "2026-11-28";
const context = { today, friends: ["Aryan"], groups: [] };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("what the browser may send", () => {
  it("accepts text and a full-length recording, and nothing oversized", () => {
    expect(readRequest({ text: "chai 40", today })?.kind).toBe("text");
    expect(readRequest({ text: "x".repeat(1001), today })).toBeNull();
    expect(readRequest({ text: "chai 40" })).toBeNull();
    const thirtySeconds = base64(encodeWav(new Float32Array(30 * 16000)));
    expect(thirtySeconds.length).toBeLessThanOrEqual(MAX_AUDIO_BASE64);
    expect(readRequest({ audio: thirtySeconds, today })?.kind).toBe("audio");
    expect(readRequest({ audio: base64(encodeWav(new Float32Array(31 * 16000))), today })).toBeNull();
    expect(readRequest({ audio: "A".repeat(500), today })).toBeNull();
  });

  it("only takes requests from its own pages", () => {
    expect(sameOrigin("https://kp.example", "kp.example")).toBe(true);
    expect(sameOrigin("https://evil.example", "kp.example")).toBe(false);
    expect(sameOrigin(null, "kp.example")).toBe(false);
  });

  it("caps a visitor per minute and everyone per day", () => {
    const perMinute = createLimiter(100);
    expect(Array.from({ length: 10 }, () => perMinute.take("a", 0)).filter(Boolean)).toHaveLength(8);
    expect(perMinute.take("a", 61_000)).toBe(true);
    const daily = createLimiter(2);
    expect([daily.take("a", 0), daily.take("b", 0), daily.take("c", 0)]).toEqual([true, true, false]);
    expect(daily.take("c", 86_400_000)).toBe(true);
  });
});

describe("model replies are untrusted", () => {
  it("reads fenced JSON and rejects other shapes", () => {
    expect(readReply('<think>hm</think>```json\n{"entries":[{"amount":40},"x",null]}\n```')?.entries).toEqual([{ amount: 40 }]);
    expect(readReply("sorry")).toBeNull();
    expect(readReply('{"entries":"all of them"}')).toBeNull();
  });

  it("cleans a hostile entry before it becomes a card", () => {
    const draft = toDraft(
      { title: "x".repeat(500), amount: -5, category: "Weapons", method: 7, date: "2099-01-01", payer: "Mallory", splitWith: [{}, "Aryan"] },
      seedLedger(), today, "k",
    );
    expect(draft).toMatchObject({ amountText: "", category: "Other", method: "UPI", date: today, payerId: null });
    expect(draft.title).toHaveLength(60);
    expect(draft.participantIds).toEqual(["me", "aryan"]);
  });
});

describe("routing", () => {
  const entries = JSON.stringify({ entries: [{ amount: 40 }] });

  it("asks Groq first and falls back to Gemini", async () => {
    vi.stubEnv("GROQ_API_KEY", "g");
    vi.stubEnv("GEMINI_API_KEY", "m");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return url.includes("groq")
        ? new Response("busy", { status: 429 })
        : Response.json({ candidates: [{ content: { parts: [{ text: entries }] } }] });
    });
    expect((await readText("chai 40", context))?.source).toBe("gemini");
    expect(urls[0]).toContain("groq");
    expect(urls[1]).toContain("gemini-3.1-flash-lite");
  });

  it("does not trust an amount the message never said", async () => {
    vi.stubEnv("GROQ_API_KEY", "g");
    vi.stubEnv("GEMINI_API_KEY", "m");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const reply = (amount: number) => JSON.stringify({ entries: [{ amount }] });
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("groq")
        ? Response.json({ choices: [{ message: { content: reply(300) } }] })
        : Response.json({ candidates: [{ content: { parts: [{ text: reply(600) }] } }] }));
    expect(await readText("600 ka khana, half-half", context)).toMatchObject({ source: "gemini", entries: [{ amount: 600 }] });
    expect(await readText("999 ka khana", context)).toBeNull();
    expect(amountsAreSaid([200, 1200, 1299], "do sau, 1.2k and 1,299")).toBe(true);
    expect(amountsAreSaid([600], "six hundred for dinner")).toBe(true);
  });

  it("returns nothing with no keys, without calling anyone", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await readText("chai 40", context)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
