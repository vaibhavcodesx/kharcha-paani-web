// The demo story end to end through the real functions: sample words in, balances out.

import { describe, expect, it } from "vitest";
import { deleteExpense, recordRepayment, saveBatch } from "@/lib/actions";
import { answerQuestion } from "@/lib/ask";
import { DEMO_TODAY } from "@/lib/dates";
import { toDraft } from "@/lib/drafts";
import { balanceTotals, friendBalance, monthExpenses, totalSpent } from "@/lib/ledger";
import { parseExpenses } from "@/lib/parser";
import { SAMPLE_TRANSCRIPT, seedLedger } from "@/lib/seed";
import type { Ledger } from "@/lib/types";

const context = { today: DEMO_TODAY, friends: ["Aryan", "Meera"], groups: [{ name: "Campus Crew" }] };
const spent = (ledger: Ledger) => totalSpent(monthExpenses(ledger, "2026-11"));
const sampleDrafts = (ledger: Ledger) =>
  parseExpenses(SAMPLE_TRANSCRIPT, context).map((c, i) => toDraft(c, ledger, DEMO_TODAY, `k${i}`));

describe("the demo", () => {
  it("starts with ₹300 spent and no debts", () => {
    const ledger = seedLedger();
    expect(spent(ledger)).toBe(30000);
    expect(balanceTotals(ledger)).toEqual({ owedToMe: 0, iOwe: 0 });
  });

  it("reads the sample as dinner paid by Aryan and an auto of my own", () => {
    const [dinner, auto, ...rest] = sampleDrafts(seedLedger());
    expect(rest).toEqual([]);
    expect(dinner).toMatchObject({ title: "Domino's", amountText: "600", category: "Food", date: "2026-11-27", payerId: "aryan" });
    expect([...dinner.participantIds].sort()).toEqual(["aryan", "me"]);
    expect(auto).toMatchObject({ title: "Auto", amountText: "120", category: "Transport", date: "2026-11-27", payerId: "me" });
    expect(auto.participantIds).toEqual(["me"]);
    expect(dinner.unknownNames.concat(auto.unknownNames)).toEqual([]);
  });

  it("saves once, then a repayment clears the debt without changing spending", () => {
    const seed = seedLedger();
    let ledger = saveBatch(seed, "batch", sampleDrafts(seed), DEMO_TODAY, 1);
    expect(spent(ledger)).toBe(72000);
    expect(friendBalance(ledger, "aryan")).toBe(-30000);

    expect(saveBatch(ledger, "batch", sampleDrafts(seed), DEMO_TODAY, 2)).toBe(ledger);

    ledger = recordRepayment(ledger, "pay", "aryan", 30000, DEMO_TODAY, 3);
    expect(recordRepayment(ledger, "pay", "aryan", 30000, DEMO_TODAY, 4)).toBe(ledger);
    expect(friendBalance(ledger, "aryan")).toBe(0);
    expect(spent(ledger)).toBe(72000);

    const food = answerQuestion(ledger, "Iss mahine food pe kitna kharcha hua?", DEMO_TODAY)!;
    expect(food.text).toContain("₹520");
    expect(food.entries.map((e) => e.title).sort()).toEqual(["Canteen", "Chai", "Domino's"]);
  });

  it("writes nothing when one card is invalid", () => {
    const seed = seedLedger();
    const drafts = sampleDrafts(seed);
    drafts[1] = { ...drafts[1], amountText: "0" };
    expect(() => saveBatch(seed, "batch", drafts, DEMO_TODAY, 1)).toThrow(/amount/i);
    expect(seed.expenses).toEqual(seedLedger().expenses);
  });

  it("refuses to overpay and lets an entry be deleted", () => {
    const seed = seedLedger();
    const ledger = saveBatch(seed, "batch", sampleDrafts(seed), DEMO_TODAY, 1);
    expect(() => recordRepayment(ledger, "p", "aryan", 30001, DEMO_TODAY, 2)).toThrow();
    expect(() => recordRepayment(ledger, "p", "meera", 1, DEMO_TODAY, 2)).toThrow();
    expect(friendBalance(deleteExpense(ledger, "batch-0"), "aryan")).toBe(0);
  });
});
