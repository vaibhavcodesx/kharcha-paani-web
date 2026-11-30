"use client";

import { useEffect, useRef, useState } from "react";
import { answerQuestion, type Answer } from "@/lib/ask";
import { addMonths, DEMO_TODAY, monthName, monthOf } from "@/lib/dates";
import { COACH_KINDS, COACH_QUESTIONS } from "@/lib/coach";
import { askAi, transcribeQuestion } from "@/lib/interpret";
import { ledgerFacts, saysOnly } from "@/lib/facts";
import { categoryTotals, monthExpenses, totalSpent } from "@/lib/ledger";
import { formatRupees } from "@/lib/money";
import type { Category, Ledger } from "@/lib/types";
import { ExpenseRow } from "./EntryList";
import Mic from "./Mic";
import type { AiStatus } from "./QuickAdd";
import { CATEGORY_COLOUR, Icon } from "./ui";

const R = 54;
const C = 2 * Math.PI * R;

const SUGGESTED = [...COACH_KINDS.map((k) => COACH_QUESTIONS[k]), "Who do I owe?", "Can I afford a ₹500 outing?"];

interface Reply {
  question: string;
  text?: string;
  checked?: boolean;
  failed?: string;
}

export default function Insights({ ledger, ai }: { ledger: Ledger; ai: AiStatus }) {
  const current = monthOf(DEMO_TODAY);
  const [month, setMonth] = useState(current);
  const [picked, setPicked] = useState<Category | null>(null);
  const [question, setQuestion] = useState("");
  // The question is kept, not the answer, so the figures follow the ledger.
  const [asked, setAsked] = useState("");

  const [reply, setReply] = useState<Reply | null>(null);

  useEffect(() => {
    if (!asked || !ai.text) return;
    const controller = new AbortController();
    const facts = ledgerFacts(ledger, DEMO_TODAY);
    askAi(asked, facts, controller.signal)
      .then((text) => setReply({ question: asked, text, checked: saysOnly(text, `${facts}\n${asked}`) }))
      .catch((error: Error) => { if (!controller.signal.aborted) setReply({ question: asked, failed: error.message }); });
    return () => controller.abort();
  }, [asked, ai.text, ledger]);

  const result = useRef<HTMLDivElement>(null);
  // The answer appears below the question, under the dock on a phone: bring it into view.
  useEffect(() => {
    if (asked) result.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [asked, reply]);

  const totals = categoryTotals(ledger, month);
  const spent = totalSpent(monthExpenses(ledger, month));
  // The app's own arithmetic: the entries behind an answer, and the answer itself without AI.
  const answer: Answer | null = asked ? answerQuestion(ledger, asked, DEMO_TODAY) : null;
  const latest = reply?.question === asked ? reply : null;
  const thinking = Boolean(asked) && ai.text && !latest;
  const said = latest?.text ?? (thinking ? undefined : answer?.text);
  const label = latest?.text
    ? latest.checked ? "AI answer from your entries" : "AI answer with its own estimates. Check the figures."
    : latest?.failed ? `${latest.failed}. Computed from your entries.` : "Computed from your entries";
  let before = 0;

  function ask(words: string) {
    // Asking the same thing again asks afresh.
    setReply(null);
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
        <p className="note">
          {ai.text ? "Ask anything about your money. Your question and a summary of this ledger go to an AI service."
            : "Ask where you overspent, where to save, spending by category, or what you and a friend owe."}
        </p>
        <form className="row ask-box" onSubmit={(e) => { e.preventDefault(); ask(question.trim()); }}>
          <label htmlFor="ask" className="sr-only">Your question</label>
          <input id="ask" value={question} maxLength={200} placeholder="Ask anything…"
            onChange={(e) => { setQuestion(e.target.value); setAsked(""); }} />
          <Mic available={ai.audio} onAudio={async (wav, signal) => {
            const heard = await transcribeQuestion(wav, signal);
            if (signal.aborted) return;
            if (!heard) throw new Error("Nothing was heard");
            ask(heard.slice(0, 200));
          }} />
          <button type="submit" className="primary" disabled={!question.trim() || thinking}>Ask</button>
        </form>
        <div className="suggestions" role="group" aria-label="Suggested questions">
          {SUGGESTED.slice(0, ai.text ? SUGGESTED.length : COACH_KINDS.length).map((text) => (
            <button type="button" key={text} className="pill" aria-pressed={asked === text} onClick={() => ask(text)}>{text}</button>
          ))}
        </div>
        <div aria-live="polite" ref={result} style={{ scrollMarginTop: 16 }}>
          {thinking && <p className="muted">Looking through your entries…</p>}
          {asked && !thinking && !said && (
            <p className="warn">{latest?.failed ? `${latest.failed}. ` : ""}Ask where you overspent or can save, spending by category or month, or what you and a friend owe.</p>
          )}
          {said && (
            <div className="reply">
              <p data-testid="answer">{said}</p>
              <p className="sub">{label}</p>
            </div>
          )}
        </div>
        {!thinking && answer && answer.entries.length > 0 && (
          <div className="list" data-testid="answer-entries">
            {answer.entries.map((e) => <ExpenseRow key={e.id} expense={e} ledger={ledger} showDate />)}
          </div>
        )}
      </section>
    </div>
  );
}
