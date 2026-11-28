"use client";

import { useState } from "react";
import { balanceTotals, friendBalance, groupPositions, personName, simplify } from "@/lib/ledger";
import { formatRupees, parseRupees, rupeesText } from "@/lib/money";
import { type Ledger, ME, type Person } from "@/lib/types";
import { Avatar, Icon, Sheet } from "./ui";

export default function Splits({ ledger, onRepay, onAddFriend }: {
  ledger: Ledger;
  onRepay: (id: string, friendId: string, paise: number) => Promise<void>;
  onAddFriend: (name: string) => Promise<string | null>;
}) {
  const [settling, setSettling] = useState<{ friend: Person; id: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [nameProblem, setNameProblem] = useState("");
  const { owedToMe, iOwe } = balanceTotals(ledger);
  const friends = ledger.people.filter((p) => p.id !== ME);
  const balance = settling ? friendBalance(ledger, settling.friend.id) : 0;
  const paise = parseRupees(amount);
  const valid = paise !== null && paise <= Math.abs(balance);

  return (
    <div className="screen">
      <header>
        <h1>Splits</h1>
        <p className="muted">Who owes whom, with friends and groups</p>
      </header>
      <div className="stats">
        <div><p className="eyebrow">Owed to you</p><p className="num big in">{formatRupees(owedToMe)}</p></div>
        <div><p className="eyebrow">You owe</p><p className={`num big ${iOwe ? "out" : ""}`}>{formatRupees(iOwe)}</p></div>
      </div>

      <section>
        <h2 style={{ marginBottom: 12 }}>Friends</h2>
        <div className="list">
          {friends.map((friend) => {
            const value = friendBalance(ledger, friend.id);
            return (
              <div key={friend.id} className="item" data-testid={`friend-${friend.id}`}>
                <Avatar person={friend} />
                <span className="grow">
                  <span className="title" style={{ display: "block" }}>{friend.name}</span>
                  <span className={`sub ${value > 0 ? "in" : value < 0 ? "out" : ""}`}>
                    {value > 0 ? `owes you ${formatRupees(value)}` : value < 0 ? `you owe ${formatRupees(-value)}` : "settled up"}
                  </span>
                </span>
                {value !== 0 && (
                  <button type="button" className="chip" onClick={() => {
                    setAmount(rupeesText(Math.abs(value)));
                    setSettling({ friend, id: crypto.randomUUID() });
                  }}>Settle</button>
                )}
              </div>
            );
          })}
        </div>
        <form className="row" style={{ marginTop: 12, flexWrap: "nowrap" }} onSubmit={async (event) => {
          event.preventDefault();
          const clean = name.trim().replace(/\s+/g, " ");
          if (!clean) return;
          if (["you", "me"].includes(clean.toLowerCase())) return setNameProblem("That one is you. Use your friend's name.");
          const existing = ledger.people.find((p) => p.name.toLowerCase() === clean.toLowerCase());
          if (existing) return setNameProblem(`${existing.name} is already in your friends.`);
          if (await onAddFriend(clean)) setName("");
        }}>
          <label htmlFor="friend-name" className="sr-only">Friend's name</label>
          <input id="friend-name" className="field-input grow" value={name} maxLength={24} placeholder="Add a friend" onChange={(e) => { setName(e.target.value); setNameProblem(""); }} />
          <button type="submit" className="secondary" disabled={!name.trim()}>Add</button>
        </form>
        {nameProblem && <p className="warn" role="alert" style={{ marginTop: 8 }}>{nameProblem}</p>}
      </section>

      <section>
        <h2 style={{ marginBottom: 12 }}>Groups</h2>
        {ledger.groups.map((group) => {
          const expenses = ledger.expenses.filter((e) => e.groupId === group.id);
          const payments = simplify(groupPositions(ledger, group.id));
          return (
            <div key={group.id} className="card">
              <div className="row spread">
                <h3>{group.name}</h3>
                <span className="row" style={{ gap: 4 }}>
                  {ledger.people.filter((p) => group.memberIds.includes(p.id)).map((p) => <Avatar key={p.id} person={p} small />)}
                </span>
              </div>
              <p className="sub">
                {expenses.length} group {expenses.length === 1 ? "expense" : "expenses"} · {formatRupees(expenses.reduce((s, e) => s + e.amount, 0))}
              </p>
              {payments.length > 0 && (
                <>
                  <p className="eyebrow" style={{ marginTop: 12 }}>From group expenses</p>
                  {payments.map((p) => (
                    <p key={`${p.fromId}-${p.toId}`} className="row spread">
                      <span>{personName(ledger, p.fromId)} → {personName(ledger, p.toId)}</span>
                      <span className="num">{formatRupees(p.paise)}</span>
                    </p>
                  ))}
                  <p className="note">Repayments are recorded per friend above.</p>
                </>
              )}
            </div>
          );
        })}
      </section>

      {settling && balance !== 0 && (
        <Sheet label="Record repayment" onClose={() => setSettling(null)} head={
          <div className="row spread">
            <div>
              <p className="eyebrow">Record repayment</p>
              <h2>{balance < 0 ? `You paid ${settling.friend.name}` : `${settling.friend.name} paid you`}</h2>
            </div>
            <button type="button" className="icon-button" onClick={() => setSettling(null)} aria-label="Close"><Icon name="close" /></button>
          </div>
        }>
          <label className="amount-entry">
            <b>₹</b><span className="sr-only">Repayment amount</span>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} />
          </label>
          {!valid && <p className="error">Enter an amount up to {formatRupees(Math.abs(balance))}.</p>}
          <p className="note">This only records money you've already handed over. It changes the balance, not your spending.</p>
          <button type="button" className="primary" disabled={!valid || busy} onClick={async () => {
            setBusy(true);
            await onRepay(settling.id, settling.friend.id, paise!);
            setBusy(false);
            setSettling(null);
          }}>Record repayment</button>
        </Sheet>
      )}
    </div>
  );
}
