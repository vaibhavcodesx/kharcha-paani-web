export const ME = "me";

export const CATEGORIES = [
  "Food", "Transport", "Shopping", "Bills", "Entertainment", "Health", "Rent", "Investment", "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const METHODS = [
  "UPI", "GPay", "PhonePe", "Paytm", "Debit Card", "Credit Card", "Cash", "Bank Transfer", "Other",
] as const;
export type Method = (typeof METHODS)[number];

export interface Person {
  id: string;
  name: string;
  hue: string;
}

export interface Group {
  id: string;
  name: string;
  memberIds: string[];
}

export interface Expense {
  id: string;
  title: string;
  amount: number; // paise
  category: Category;
  method: Method;
  date: string; // YYYY-MM-DD
  createdAt: number;
  note: string;
  payerId: string;
  /** What each person's part of the bill is, in paise. Adds up to [amount]. Personal = only "me". */
  shares: Record<string, number>;
  groupId?: string;
}

export interface Settlement {
  id: string;
  fromId: string;
  toId: string;
  amount: number; // paise
  date: string;
  createdAt: number;
}

export interface Ledger {
  version: 2;
  people: Person[];
  groups: Group[];
  expenses: Expense[];
  settlements: Settlement[];
  /** Ids of review batches and repayments already written, so none is written twice. */
  savedIds: string[];
}

/** What a parser or a model suggests for one expense. Untrusted until [toDraft] has checked it. */
export interface Candidate {
  title?: unknown;
  amount?: unknown; // rupees
  category?: unknown;
  method?: unknown;
  date?: unknown;
  payer?: unknown; // "me", a name, or null when unclear
  splitWith?: unknown; // names of the others sharing
  group?: unknown;
  note?: unknown;
}

/** One card on the review sheet. */
export interface Draft {
  key: string;
  title: string;
  amountText: string;
  category: Category;
  method: Method;
  date: string;
  note: string;
  /** null until someone says who paid. */
  payerId: string | null;
  /** Who shares the bill, "me" included when I'm in it. */
  participantIds: string[];
  groupId?: string;
  /** Names heard that match nobody. */
  unknownNames: string[];
}

export type Source = "groq" | "gemini" | "device";

export interface Interpretation {
  candidates: Candidate[];
  source: Source;
  transcript?: string;
  notice?: string;
}
