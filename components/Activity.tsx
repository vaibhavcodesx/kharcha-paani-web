"use client";

import { useState } from "react";
import { dayLabel, DEMO_TODAY, monthName, monthOf, shortDate } from "@/lib/dates";
import { balanceTotals, monthExpenses, myShare, personName, totalSpent } from "@/lib/ledger";
import { formatRupees } from "@/lib/money";
import { type Expense, type Ledger, ME, type Settlement } from "@/lib/types";
import { ExpenseRow } from "./EntryList";
import { Icon, Sheet } from "./ui";

type Entry = { kind: "expense"; value: Expense } | { kind: "settlement"; value: Settlement };

export default function Activity({ ledger, quickAdd, onReset, onDelete }: {
  ledger: Ledger;
  quickAdd: React.ReactNode;
  onReset: () => void;
  onDelete: (kind: Entry["kind"], id: string) => void;
}) {
  const [open, setOpen] = useState<Entry | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "reset" | null>(null);
  const month = monthOf(DEMO_TODAY);
  const { owedToMe, iOwe } = balanceTotals(ledger);

  const entries: Entry[] = [
    ...ledger.expenses.map((value) => ({ kind: "expense" as const, value })),
    ...ledger.settlements.map((value) => ({ kind: "settlement" as const, value })),
  ].sort((a, b) => b.value.date.localeCompare(a.value.date) || b.value.createdAt - a.value.createdAt);
  const days = [...new Set(entries.map((e) => e.value.date))];

  const close = () => { setOpen(null); setConfirm(null); };

  return (
    <div className="screen">
      <header className="top">
        <div>
          <h1>Kharcha-Paani</h1>
          <p className="sub">Demo ledger · today is {shortDate(DEMO_TODAY)}</p>
        </div>
        <button type="button" className="icon-button" onClick={() => setConfirm("reset")} aria-label="Reset the demo"><Icon name="reset" /></button>
      </header>

      <div className="stats">
        <div>
          <p className="eyebrow">Spent in {monthName(month).split(" ")[0]}</p>
          <p className="num big" data-testid="spent">{formatRupees(totalSpent(monthExpenses(ledger, month)))}</p>
        </div>
        <div>
          <p className="eyebrow">You owe</p>
          <p className={`num mid ${iOwe ? "out" : ""}`} data-testid="i-owe">{formatRupees(iOwe)}</p>
          <p className="sub">Owed to you <span className={`num ${owedToMe ? "in" : ""}`}>{formatRupees(owedToMe)}</span></p>
        </div>
      </div>

      {quickAdd}

      <section aria-labelledby="activity-title">
        <h2 id="activity-title" style={{ marginBottom: 12 }}>Activity</h2>
        {days.length === 0 && <p className="muted">Nothing yet. Add your first expense above.</p>}
        {days.map((date) => {
          const onDay = entries.filter((e) => e.value.date === date);
          const spent = onDay.reduce((sum, e) => sum + (e.kind === "expense" ? myShare(e.value) : 0), 0);
          return (
            <div key={date} style={{ marginBottom: 16 }}>
              <div className="day"><span>{dayLabel(date)}</span><span className="muted num">{formatRupees(spent)} spent</span></div>
              <div className="list">
                {onDay.map((entry) => entry.kind === "expense" ? (
                  <ExpenseRow key={entry.value.id} expense={entry.value} ledger={ledger} onOpen={() => setOpen(entry)} />
                ) : (
                  <button type="button" key={entry.value.id} className="item" onClick={() => setOpen(entry)}>
                    <span className="tile" style={{ color: "var(--lime)", background: "#c6f24c26" }}><Icon name="swap" /></span>
                    <span className="grow">
                      <span className="title" style={{ display: "block" }}>
                        {entry.value.fromId === ME ? `You paid ${personName(ledger, entry.value.toId)}` : `${personName(ledger, entry.value.fromId)} paid you`}
                      </span>
                      <span className="sub">Repayment · not spending</span>
                    </span>
                    <span className="num mid">{formatRupees(entry.value.amount)}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {open && (
        <Sheet label="Entry details" onClose={close} head={
          <div className="row spread">
            <h2>{open.kind === "expense" ? open.value.title : "Repayment"}</h2>
            <button type="button" className="icon-button" onClick={close} aria-label="Close"><Icon name="close" /></button>
          </div>
        }>
          <p className="num big">{formatRupees(open.value.amount)}</p>
          {open.kind === "expense" ? (
            <>
              <p className="muted">{open.value.category} · {dayLabel(open.value.date)} · paid by {personName(ledger, open.value.payerId)}</p>
              <div className="card">
                {Object.entries(open.value.shares).map(([id, share]) => (
                  <div key={id} className="row spread"><span>{personName(ledger, id)}</span><span className="num">{formatRupees(share)}</span></div>
                ))}
              </div>
              {open.value.note && <blockquote>{open.value.note}</blockquote>}
            </>
          ) : (
            <p className="muted">{personName(ledger, open.value.fromId)} → {personName(ledger, open.value.toId)} · {dayLabel(open.value.date)}</p>
          )}
          <button type="button" className="danger" onClick={() => {
            if (confirm !== "delete") return setConfirm("delete");
            onDelete(open.kind, open.value.id);
            close();
          }}>{confirm === "delete" ? "Tap again to delete" : "Delete"}</button>
        </Sheet>
      )}

      {confirm === "reset" && !open && (
        <Sheet label="Reset the demo" onClose={close} head={<h2>Start the demo over?</h2>}>
          <p className="muted">Everything you added in this browser is removed and the three sample expenses come back.</p>
          <button type="button" className="primary" onClick={() => { onReset(); close(); }}>Reset demo</button>
          <button type="button" className="secondary" onClick={close}>Keep my entries</button>
        </Sheet>
      )}
    </div>
  );
}
