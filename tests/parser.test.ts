import { describe, expect, it } from "vitest";
import { toDraft } from "@/lib/drafts";
import { amountIn, parseExpenses, segments } from "@/lib/parser";
import { seedLedger } from "@/lib/seed";

const today = "2026-11-28";
const context = { today, friends: ["Aryan", "Meera"], groups: [{ name: "Campus Crew" }] };
const read = (text: string) => parseExpenses(text, context);
const one = (text: string) => read(text)[0];

describe("amounts", () => {
  it.each([
    ["dinner 1,299 gpay", 1299], ["₹1.2k rent", 1200], ["do 2 coffees ₹300", 300], ["do sau ka petrol", 200], ["paanch hazaar rent", 5000],
    ["dedh sau auto", 150], ["2 sau chai", 200], ["1,00,000 bonus", 100000], ["hum 4 log the, 900 laga", 900],
    ["5 baje auto 80", 80], ["no money here", null],
  ])("%s", (text, expected) => expect(amountIn(text)).toBe(expected));
});

describe("several expenses in one message", () => {
  it("splits on commas and on 'and' between two amounts", () => {
    expect(read("chai 40, bus 80 and canteen 180").map((c) => c.amount)).toEqual([40, 80, 180]);
  });

  it("keeps 'split with Aryan and Meera' as one expense", () => {
    expect(read("pizza 900 split with Aryan and Meera")).toHaveLength(1);
    expect(one("pizza 900 split with Aryan and Meera").splitWith).toEqual(["Aryan", "Meera"]);
  });

  it("attaches a lead-in to the amount that follows it", () => {
    expect(segments("Lunch 200. Phir ghar aane ke liye, auto liya 90 ka")).toHaveLength(2);
  });

  it("leaves repayments out: they are not spending", () => {
    expect(read("Aryan ko 300 wapas diye")).toEqual([]);
    expect(read("Meera paid me back 200")).toEqual([]);
    expect(read("chai 40, phir Aryan ko 300 wapas kiye").map((c) => c.amount)).toEqual([40]);
  });

  it("carries a day forward until another day is said", () => {
    expect(read("parso movie 300, phir popcorn 150, aaj chai 20").map((c) => c.date)).toEqual(["2026-11-26", "2026-11-26", today]);
  });
});

describe("who paid and who shares", () => {
  it.each([
    ["Aryan ne 500 ka pizza khilaya, split", "Aryan"],
    ["Meera paid 400 for cab, split with Meera", "Meera"],
    ["lunch 250 paid by Aryan, half half", "Aryan"],
    ["maine Meera ke saath 200 ki chai pi", "me"],
    ["auto 60", "me"],
  ])("%s", (text, payer) => expect(one(text).payer).toBe(payer));

  it("leaves 'usne' open when two friends could be meant", () => {
    const [entry] = read("Aryan aur Meera ke saath dinner 900, usne pay kiya");
    expect(entry.payer).toBeNull();
    expect(toDraft(entry, seedLedger(), today, "k").payerId).toBeNull();
  });

  it("asks about a payer who is not a friend", () => {
    const draft = toDraft(one("Rahul ne 300 diye lunch ke, split"), seedLedger(), today, "k");
    expect(draft.payerId).toBeNull();
    expect(draft.unknownNames).toContain("Rahul");
  });

  it("flags an unknown person in a split", () => {
    expect(toDraft(one("dinner 800 split with Kabir"), seedLedger(), today, "k").unknownNames).toEqual(["Kabir"]);
  });

  it("includes the whole group when it is named", () => {
    const draft = toDraft(one("Campus Crew ke saath pizza 900"), seedLedger(), today, "k");
    expect(draft.groupId).toBe("campus-crew");
    expect([...draft.participantIds].sort()).toEqual(["aryan", "me", "meera"]);
  });

  it("is personal when nobody is named", () => {
    expect(one("Netflix 199 card se")).toMatchObject({ splitWith: [], payer: "me", method: "Debit Card", category: "Bills" });
  });
});
