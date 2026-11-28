import { describe, expect, it } from "vitest";
import { groupPositions, simplify } from "@/lib/ledger";
import { formatRupees, parseRupees, splitEqual } from "@/lib/money";
import { seedLedger } from "@/lib/seed";

describe("money", () => {
  it("reads amounts to the paisa and refuses everything else", () => {
    expect(parseRupees("1,299.5")).toBe(129950);
    expect(parseRupees("0.01")).toBe(1);
    for (const bad of ["", "0", "-5", "1.234", "Infinity", "1e5", "twelve"]) expect(parseRupees(bad)).toBeNull();
  });

  it("formats with Indian grouping", () => {
    expect(formatRupees(10000000)).toBe("₹1,00,000");
    expect(formatRupees(3334)).toBe("₹33.34");
    expect(formatRupees(-30000)).toBe("-₹300");
  });

  it("splits so the shares add up, with the leftover on the payer", () => {
    expect(splitEqual(10000, ["a", "b", "c"], "b")).toEqual({ a: 3333, b: 3334, c: 3333 });
    expect(splitEqual(10000, ["a", "b", "c"], "outsider")).toEqual({ a: 3334, b: 3333, c: 3333 });
    expect(() => splitEqual(100, ["a", "a"], "a")).toThrow();
    expect(() => splitEqual(100, [], "a")).toThrow();
  });

  it("keeps group positions at zero sum and clears them with the fewest payments", () => {
    const ledger = seedLedger();
    ledger.expenses.push({
      id: "g", title: "Cab", amount: 10000, category: "Transport", method: "UPI", date: "2026-11-27", createdAt: 1, note: "",
      payerId: "meera", shares: splitEqual(10000, ["me", "aryan", "meera"], "meera"), groupId: "campus-crew",
    });
    const positions = groupPositions(ledger, "campus-crew");
    expect(Object.values(positions).reduce((a, b) => a + b, 0)).toBe(0);
    expect(simplify(positions)).toEqual([
      { fromId: "me", toId: "meera", paise: 3333 },
      { fromId: "aryan", toId: "meera", paise: 3333 },
    ]);
  });
});
