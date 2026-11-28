import { addDays, DEMO_TODAY } from "./dates";
import { type Expense, type Ledger, ME, type Category } from "./types";

/** The sample said or pasted in the demo. Labelled as a sample everywhere it appears. */
export const SAMPLE_TRANSCRIPT =
  "Kal Aryan ke saath Domino's mein ₹600 ka khana khaya. Usne poora bill pay kiya tha, hum dono ka half-half hai. Phir ghar aane ke liye maine auto ke ₹120 diye.";

function personal(id: string, title: string, rupees: number, category: Category, daysAgo: number): Expense {
  const date = addDays(DEMO_TODAY, -daysAgo);
  return {
    id, title, category, date, amount: rupees * 100, method: "UPI", note: "",
    createdAt: Date.parse(`${date}T09:00:00Z`), payerId: ME, shares: { [ME]: rupees * 100 },
  };
}

/** Three friends' worth of starting data: ₹300 spent this month and no debts. */
export function seedLedger(): Ledger {
  return {
    version: 1,
    people: [
      { id: ME, name: "You", hue: "#FF7A3D" },
      { id: "aryan", name: "Aryan", hue: "#70C1FF" },
      { id: "meera", name: "Meera", hue: "#8BE3B4" },
    ],
    groups: [{ id: "campus-crew", name: "Campus Crew", memberIds: [ME, "aryan", "meera"] }],
    expenses: [
      personal("seed-chai", "Chai", 40, "Food", 0),
      personal("seed-bus", "Bus", 80, "Transport", 3),
      personal("seed-canteen", "Canteen", 180, "Food", 6),
    ],
    settlements: [],
    savedIds: [],
  };
}
