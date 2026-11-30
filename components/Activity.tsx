"use client";

import { useState } from "react";
import { dayLabel, DEMO_TODAY, monthOf, shortDate } from "@/lib/dates";
import { balanceTotals, isShared, loggingStreak, monthExpenses, myShare, personName, totalSpent } from "@/lib/ledger";
import { formatRupees } from "@/lib/money";
import { type Expense, type Ledger, ME, type Settlement } from "@/lib/types";
import { ExpenseRow } from "./EntryList";
import { Icon, Sheet } from "./ui";

type Entry = { kind: "expense"; value: Expense } | { kind: "settlement"; value: Settlement };

const FILTERS = ["All", "Expenses", "Splits", "Repaid"] as const;
type Filter = (typeof FILTERS)[number];

function matches(entry: Entry, filter: Filter, words: string, ledger: Ledger) {
  if (filter === "Expenses" && entry.kind !== "expense") return false;
  if (filter === "Splits" && !(entry.kind === "expense" && isShared(entry.value))) return false;
  if (filter === "Repaid" && entry.kind !== "settlement") return false;
  if (!words) return true;
  const text = entry.kind === "expense"
    ? `${entry.value.title} ${entry.value.category} ${Object.keys(entry.value.shares).map((id) => personName(ledger, id)).join(" ")}`
    : `repayment ${personName(ledger, entry.value.fromId)} ${personName(ledger, entry.value.toId)}`;
  return text.toLowerCase().includes(words);
}

export default function Activity({ ledger, quickAdd, onReset, onDelete, onSplits }: {
  ledger: Ledger;
  quickAdd: React.ReactNode;
  onReset: () => void;
  onDelete: (kind: Entry["kind"], id: string) => void;
  onSplits: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("All");
  const [search, setSearch] = useState<string | null>(null);
  const [open, setOpen] = useState<Entry | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "reset" | null>(null);
  const month = monthOf(DEMO_TODAY);
  const { owedToMe, iOwe } = balanceTotals(ledger);

  const entries: Entry[] = [
    ...ledger.expenses.map((value) => ({ kind: "expense" as const, value })),
    ...ledger.settlements.map((value) => ({ kind: "settlement" as const, value })),
  ].sort((a, b) => b.value.date.localeCompare(a.value.date) || b.value.createdAt - a.value.createdAt);
  const words = (search ?? "").trim().toLowerCase();
  const shown = entries.filter((e) => matches(e, filter, words, ledger));
  const days = [...new Set(shown.map((e) => e.value.date))];
  const streak = loggingStreak(ledger, DEMO_TODAY);

  const close = () => { setOpen(null); setConfirm(null); };

  return (
    <div className="screen">
      <header>
        <div className="top">
          <p className="eyebrow">Spent this month</p>
          <button type="button" className="icon-button round" onClick={() => setConfirm("reset")} aria-label="Reset the demo"><Icon name="reset" /></button>
        </div>
        <p className="num hero" data-testid="spent">{formatRupees(totalSpent(monthExpenses(ledger, month)))}</p>
        <p className="sub">{streak > 1 ? `Logged ${streak} days in a row · ` : ""}Demo ledger, {shortDate(DEMO_TODAY)}</p>
      </header>

      <div className="stats">
        <div>
          <p className="eyebrow">Owed to you</p>
          <p className="num mid in">{formatRupees(owedToMe)}</p>
        </div>
        <div>
          <p className="eyebrow">You owe</p>
          <p className="num mid out" data-testid="i-owe">{formatRupees(iOwe)}</p>
          <button type="button" className="link tight" onClick={onSplits}>Simplify who pays whom</button>
        </div>
      </div>

      {quickAdd}

      <section aria-labelledby="activity-title">
        <div className="row spread">
          <h2 id="activity-title">Activity</h2>
          <button type="button" className="icon-button plain" aria-label="Search" aria-expanded={search !== null}
            onClick={() => setSearch(search === null ? "" : null)}><Icon name={search === null ? "search" : "close"} /></button>
        </div>
        {search !== null && (
          <input className="field-input" type="search" autoFocus aria-label="Search entries" placeholder="Title, category or friend"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        )}
        <div className="filters" role="group" aria-label="Show">
          {FILTERS.map((f) => <button type="button" key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
        </div>
        {days.length === 0 && <p className="muted">{entries.length ? "Nothing matches." : "Nothing yet. Add your first expense above."}</p>}
        {days.map((date) => {
          const onDay = shown.filter((e) => e.value.date === date);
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
