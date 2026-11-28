"use client";

import { shortDate } from "@/lib/dates";
import { isShared, myShare, personName } from "@/lib/ledger";
import { formatRupees } from "@/lib/money";
import { type Expense, type Ledger, ME } from "@/lib/types";
import { Avatar, CategoryTile } from "./ui";

export function ExpenseRow({ expense, ledger, onOpen, showDate }: {
  expense: Expense;
  ledger: Ledger;
  onOpen?: (expense: Expense) => void;
  showDate?: boolean;
}) {
  const others = ledger.people.filter((p) => p.id !== ME && expense.shares[p.id] !== undefined);
  const content = (
    <>
      <CategoryTile category={expense.category} />
      <span className="grow">
        <span className="title" style={{ display: "block" }}>{expense.title}</span>
        <span className="row sub" style={{ gap: 6 }}>
          {showDate && <span>{shortDate(expense.date)}</span>}
          {expense.payerId === ME ? <span className="tag">{expense.method}</span> : <span>{personName(ledger, expense.payerId)} paid</span>}
          {others.map((p) => <Avatar key={p.id} person={p} small />)}
        </span>
      </span>
      <span className="amount">
        <span className="num mid" style={{ display: "block" }}>-{formatRupees(myShare(expense))}</span>
        {isShared(expense) && <span className="sub num">of {formatRupees(expense.amount)}</span>}
      </span>
    </>
  );
  return onOpen ? (
    <button type="button" className="item" onClick={() => onOpen(expense)}>{content}</button>
  ) : (
    <div className="item">{content}</div>
  );
}
