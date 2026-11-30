"use client";

import { useEffect, useState } from "react";
import { addFriend, deleteExpense, deleteSettlement, recordRepayment, saveBatch } from "@/lib/actions";
import { DEMO_TODAY } from "@/lib/dates";
import { emptyDraft, MAX_ENTRIES, resolvePerson, toDraft } from "@/lib/drafts";
import { loadLedger, resetLedger, updateLedger } from "@/lib/store";
import type { Draft, Interpretation, Ledger, Source } from "@/lib/types";
import Activity from "./Activity";
import Insights from "./Insights";
import QuickAdd, { type AiStatus } from "./QuickAdd";
import ReviewSheet from "./ReviewSheet";
import Splits from "./Splits";
import { Icon } from "./ui";

type Tab = "activity" | "splits" | "insights";

interface Review {
  batchId: string;
  drafts: Draft[];
  source: Source | "manual";
  notice?: string;
}

export default function App() {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [broken, setBroken] = useState(false);
  const [ai, setAi] = useState<AiStatus>({ text: false, audio: false });
  const [tab, setTab] = useState<Tab>("activity");
  const [text, setText] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    loadLedger().then(setLedger).catch(() => setBroken(true));
    fetch("/api/status").then((r) => r.json()).then(setAi).catch(() => {});
    // Another tab may have saved something while this one was in the background.
    const refresh = () => { if (!document.hidden) loadLedger().then(setLedger).catch(() => {}); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  if (broken) return <main className="shell"><div className="screen"><h1>Kharcha-Paani</h1><p className="error">This browser wouldn’t open local storage. Leave private mode, or try another browser.</p></div></main>;
  if (!ledger) return <main className="shell"><div className="screen"><h1>Kharcha-Paani</h1><p className="muted">Opening your ledger…</p></div></main>;

  async function apply(change: (current: Ledger) => Ledger) {
    const next = await updateLedger(change);
    setLedger(next);
    return next;
  }

  async function newFriend(name: string) {
    const next = await apply((l) => addFriend(l, name, crypto.randomUUID()));
    return resolvePerson(next, name.trim().replace(/\s+/g, " ").slice(0, 24));
  }

  const show = (name: Tab) => { setTab(name); window.scrollTo(0, 0); };
  const addByHand = () => setReview({ batchId: crypto.randomUUID(), drafts: [emptyDraft(DEMO_TODAY, crypto.randomUUID())], source: "manual" });

  function openReview(result: Interpretation) {
    const drafts = result.candidates.slice(0, MAX_ENTRIES).map((c) => toDraft(c, ledger!, DEMO_TODAY, crypto.randomUUID()));
    setReview({ batchId: crypto.randomUUID(), drafts, source: result.source, notice: result.notice });
  }

  return (
    <main className="shell">
      {tab === "activity" && (
        <Activity ledger={ledger}
          quickAdd={<QuickAdd ledger={ledger} ai={ai} text={text} onText={setText} onRead={openReview} onManual={addByHand} onIou={() => show("splits")} />}
          onSplits={() => show("splits")}
          onReset={() => resetLedger().then((l) => { setLedger(l); setText(""); setToast("Demo reset"); })}
          onDelete={(kind, id) => apply((l) => (kind === "expense" ? deleteExpense(l, id) : deleteSettlement(l, id))).then(() => setToast("Deleted"))} />
      )}
      {tab === "splits" && (
        <Splits ledger={ledger} onAddFriend={newFriend}
          onRepay={async (id, friendId, paise) => {
            await apply((l) => recordRepayment(l, id, friendId, paise, DEMO_TODAY, Date.now()));
            setToast("Repayment recorded");
          }} />
      )}
      {tab === "insights" && <Insights ledger={ledger} ai={ai} />}

      {review && (
        <ReviewSheet key={review.batchId} ledger={ledger} initial={review.drafts} source={review.source} notice={review.notice}
          onAddFriend={newFriend}
          onCancel={() => { setReview(null); setToast("Nothing saved"); }}
          onSave={async (drafts) => {
            await apply((l) => saveBatch(l, review.batchId, drafts, DEMO_TODAY, Date.now()));
            if (review.source !== "manual") setText("");
            setReview(null);
            setToast(drafts.length === 1 ? "Saved" : `Saved ${drafts.length} entries`);
          }} />
      )}

      {toast && <div className="toast" role="status">{toast}</div>}

      <div className="dock-wrap">
        <div className="dock-row">
          <nav className="dock" aria-label="Main">
            {(["activity", "splits", "insights"] as const).map((name) => (
              <button type="button" key={name} aria-current={tab === name ? "page" : undefined}
                onClick={() => show(name)}>
                <Icon name={name} />{name.charAt(0).toUpperCase() + name.slice(1)}
              </button>
            ))}
          </nav>
          <button type="button" className="fab" aria-label="Add by hand"
            onClick={addByHand}>
            <Icon name="plus" size={28} />
          </button>
        </div>
      </div>
    </main>
  );
}
