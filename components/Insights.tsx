"use client";

import { useEffect, useRef, useState } from "react";
import { answerQuestion, type Answer } from "@/lib/ask";
import { addMonths, DEMO_TODAY, monthName, monthOf } from "@/lib/dates";
import { COACH_KINDS, COACH_QUESTIONS } from "@/lib/coach";
import { adviseFrom, transcribeQuestion } from "@/lib/interpret";
import { categoryTotals, monthExpenses, totalSpent } from "@/lib/ledger";
import { formatRupees } from "@/lib/money";
import type { Category, Ledger } from "@/lib/types";
import { ExpenseRow } from "./EntryList";
import Mic from "./Mic";
import type { AiStatus } from "./QuickAdd";
import { CATEGORY_COLOUR, Icon } from "./ui";

const R = 54;
const C = 2 * Math.PI * R;

export default function Insights({ ledger, ai }: { ledger: Ledger; ai: AiStatus }) {
  const current = monthOf(DEMO_TODAY);
  const [month, setMonth] = useState(current);
  const [picked, setPicked] = useState<Category | null>(null);
  const [question, setQuestion] = useState("");
  // The question is kept, not the answer, so the figures follow the ledger.
  const [asked, setAsked] = useState("");

  const result = useRef<HTMLDivElement>(null);
  // The answer appears below the question, under the dock on a phone: bring it into view.
  useEffect(() => {
    if (asked) result.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [asked]);

  const totals = categoryTotals(ledger, month);
  const spent = totalSpent(monthExpenses(ledger, month));
  const answer: Answer | null = asked ? answerQuestion(ledger, asked, DEMO_TODAY) : null;
  let before = 0;

  // The computed answer shows at once; the AI's wording replaces it if it arrives.
  const kind = answer?.kind;
  const facts = answer?.facts ?? "";
  const [written, setWritten] = useState<{ facts: string; kind: string; text: string } | null>(null);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (!ai.text || !kind || !facts) return;
    const controller = new AbortController();
    setWriting(true);
    adviseFrom(kind, facts, controller.signal).then((text) => {
      if (controller.signal.aborted) return;
      setWriting(false);
      if (text) setWritten({ facts, kind, text });
    });
    return () => { controller.abort(); setWriting(false); };
  }, [ai.text, kind, facts]);
  const worded = written && written.kind === kind && written.facts === facts ? written.text : null;

  function ask(words: string) {
    setQuestion(words);
    setAsked(words);
  }

  return (
    <div className="screen">
      <header>
        <h1>Insights</h1>
        <p className="muted">Your share of every bill, month by month</p>
      </header>
      <div className="month">
        <button type="button" className="icon-button" aria-label="Previous month" onClick={() => { setMonth(addMonths(month, -1)); setPicked(null); }}><Icon name="left" /></button>
        <span>{monthName(month)}</span>
        <button type="button" className="icon-button" aria-label="Next month" disabled={month >= current} onClick={() => { setMonth(addMonths(month, 1)); setPicked(null); }}><Icon name="right" /></button>
      </div>
      <div>
        <p className="eyebrow">Spent</p>
        <p className="num big" data-testid="month-total">{formatRupees(spent)}</p>
      </div>

      {totals.length === 0 ? <p className="muted">Nothing recorded this month.</p> : (
        <div className="card ring">
          <svg width="128" height="128" viewBox="0 0 128 128" role="img" aria-label={totals.map((t) => `${t.category} ${formatRupees(t.paise)}`).join(", ")}>
            {totals.map((t) => {
              const length = (t.paise / spent) * C;
              const offset = -before;
              before += length;
              return <circle key={t.category} cx="64" cy="64" r={R} fill="none" stroke={CATEGORY_COLOUR[t.category]} strokeWidth="16"
                strokeDasharray={`${Math.max(length - (totals.length > 1 ? 2 : 0), 0.5)} ${C}`} strokeDashoffset={offset} transform="rotate(-90 64 64)" />;
            })}
            <text x="64" y="58" textAnchor="middle" fill="var(--sub)" fontSize="10" fontWeight="700" letterSpacing="1">SPENT</text>
            <text x="64" y="78" textAnchor="middle" fill="var(--text)" className="num" fontSize={formatRupees(spent).length > 8 ? 12 : 17}>{formatRupees(spent)}</text>
          </svg>
          <div className="legend">
            {totals.map((t) => (
              <button type="button" key={t.category} aria-pressed={picked === t.category} onClick={() => setPicked(picked === t.category ? null : t.category)}>
                <span className="swatch" style={{ background: CATEGORY_COLOUR[t.category] }} />
                <span className="grow" style={{ textAlign: "left" }}>{t.category}</span>
                <span className="num">{formatRupees(t.paise)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {picked && (
        <div className="list">
          {monthExpenses(ledger, month, picked).map((e) => <ExpenseRow key={e.id} expense={e} ledger={ledger} showDate />)}
        </div>
      )}

      <section className="card capture" aria-labelledby="ask-title">
        <h2 id="ask-title">Ask your ledger</h2>
        <p className="note">What went over, where to save and what to change. Figures come straight from your entries.</p>
        <div className="row" role="group" aria-label="Suggested questions">
          {COACH_KINDS.map((k) => (
            <button type="button" key={k} className="pill" aria-pressed={kind === k} onClick={() => ask(COACH_QUESTIONS[k])}>{COACH_QUESTIONS[k]}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setAsked(question); }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label htmlFor="ask" className="sr-only">Your question</label>
          <input id="ask" className="field-input" value={question} maxLength={200} placeholder="Or ask: food pe kitna hua?"
            onChange={(e) => { setQuestion(e.target.value); setAsked(""); }} />
          <div className="row">
            <Mic available={ai.audio} onAudio={async (wav, signal) => {
              const heard = await transcribeQuestion(wav, signal);
              if (signal.aborted) return;
              if (!heard) throw new Error("Nothing was heard");
              ask(heard);
            }} />
            <span className="grow" />
            <button type="submit" className="primary" disabled={!question.trim()}>Ask</button>
          </div>
        </form>
        <div aria-live="polite" ref={result} style={{ scrollMarginTop: 16 }}>
          {asked && !answer && <p className="warn">Ask where you overspent or can save, spending by category or month, or what you and a friend owe.</p>}
          {answer && (
            <>
              <p style={{ fontWeight: 600, fontSize: kind ? 16 : 20, whiteSpace: "pre-line" }} data-testid="answer">{worded ?? answer.text}</p>
              {kind && <p className="sub" style={{ marginTop: 6 }}>{worded ? "Written by AI from your figures" : writing ? "Computed from your entries · AI is rewording…" : "Computed from your entries"}</p>}
            </>
          )}
        </div>
        {answer && answer.entries.length > 0 && (
          <div className="list" data-testid="answer-entries">
            {answer.entries.map((e) => <ExpenseRow key={e.id} expense={e} ledger={ledger} showDate />)}
          </div>
        )}
      </section>
    </div>
  );
}
