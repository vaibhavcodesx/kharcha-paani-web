import { addDays, addMonths, DEMO_TODAY, monthOf } from "./dates";
import { type Expense, type Ledger, ME, type Category } from "./types";

/** The sample said or pasted in the demo. Labelled as a sample everywhere it appears. */
export const SAMPLE_TRANSCRIPT =
  "Kal Aryan ke saath Domino's mein ₹600 ka khana khaya. Usne poora bill pay kiya tha, hum dono ka half-half hai. Phir ghar aane ke liye maine auto ke ₹120 diye.";

function personal(id: string, title: string, rupees: number, category: Category, date: string): Expense {
  return {
    id, title, category, date, amount: rupees * 100, method: "UPI", note: "",
    createdAt: Date.parse(`${date}T09:00:00Z`), payerId: ME, shares: { [ME]: rupees * 100 },
  };
}

/** The three months before, so "where did I overspend?" has a usual level to compare against. */
function history(): Expense[] {
  const usual: [string, number, Category][] = [
    ["Canteen", 210, "Food"], ["Chai", 70, "Food"], ["Pizza", 110, "Food"],
    ["Bus", 160, "Transport"], ["Auto", 110, "Transport"],
    ["Stationery", 150, "Shopping"], ["Movie", 220, "Entertainment"],
  ];
  return [1, 2, 3].flatMap((back) => {
    const month = addMonths(monthOf(DEMO_TODAY), -back);
    return usual.map(([title, rupees, category], i) =>
      personal(`seed-${back}-${i}`, title, rupees + (back - 2) * 10, category, `${month}-${String(4 + i * 3).padStart(2, "0")}`));
  });
}

/** Starting data: ₹300 spent this month, three ordinary months before it, and no debts. */
export function seedLedger(): Ledger {
  return {
    version: 2,
    people: [
      { id: ME, name: "You", hue: "#FF7A3D" },
      { id: "aryan", name: "Aryan", hue: "#70C1FF" },
      { id: "meera", name: "Meera", hue: "#8BE3B4" },
    ],
    groups: [{ id: "campus-crew", name: "Campus Crew", memberIds: [ME, "aryan", "meera"] }],
    expenses: [
      personal("seed-chai", "Chai", 40, "Food", DEMO_TODAY),
      personal("seed-bus", "Bus", 80, "Transport", addDays(DEMO_TODAY, -3)),
      personal("seed-canteen", "Canteen", 180, "Food", addDays(DEMO_TODAY, -6)),
      ...history(),
    ],
    settlements: [],
    savedIds: [],
  };
}
