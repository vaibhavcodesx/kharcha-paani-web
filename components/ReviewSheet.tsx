"use client";

import { useRef, useState } from "react";
import { DEMO_TODAY } from "@/lib/dates";
import { checkDraft } from "@/lib/drafts";
import { personName } from "@/lib/ledger";
import { formatRupees, parseRupees, splitEqual } from "@/lib/money";
import { CATEGORIES, type Category, type Draft, type Ledger, ME, METHODS, type Method, type Source } from "@/lib/types";
import { Icon, Sheet } from "./ui";

const READ_BY: Record<Source | "manual", string> = {
  groq: "Read by Groq AI", gemini: "Read by Gemini", device: "Read on this device", manual: "By hand",
};

/** One review surface for everything in a message: one editable card at a time, saved once. */
export default function ReviewSheet({ ledger, initial, source, notice, onAddFriend, onSave, onCancel }: {
  ledger: Ledger;
  initial: Draft[];
  source: Source | "manual";
  notice?: string;
  onAddFriend: (name: string) => Promise<string | null>;
  onSave: (drafts: Draft[]) => Promise<void>;
  onCancel: () => void;
}) {
  // Every card lives here, so moving between them keeps each edit.
  const [drafts, setDrafts] = useState(initial);
  const [index, setIndex] = useState(0);
  const [splitting, setSplitting] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState("");
  const [saving, setSaving] = useState(false);
  const saveStarted = useRef(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const draft = drafts[Math.min(index, drafts.length - 1)];
  const many = drafts.length > 1;
  const problems = drafts.map((d) => checkDraft(d, ledger, DEMO_TODAY));
  const total = drafts.reduce((sum, d) => sum + (parseRupees(d.amountText) ?? 0), 0);
  const isSplit = splitting[draft.key] ?? draft.participantIds.some((id) => id !== ME);
  const paise = parseRupees(draft.amountText);
  const shares = paise && draft.participantIds.length ? splitEqual(paise, draft.participantIds, draft.payerId ?? ME) : {};

  const change = (patch: Partial<Draft>) =>
    setDrafts((all) => all.map((d) => (d.key === draft.key ? { ...d, ...patch } : d)));
  const go = (to: number) => setIndex(Math.max(0, Math.min(drafts.length - 1, to)));

  function remove() {
    if (!many) return onCancel();
    setDrafts((all) => all.filter((d) => d.key !== draft.key));
    setIndex((i) => Math.min(i, drafts.length - 2));
  }

  async function addUnknown(name: string) {
    const id = await onAddFriend(name);
    if (!id) return;
    change({
      unknownNames: draft.unknownNames.filter((n) => n !== name),
      participantIds: draft.participantIds.includes(id) ? draft.participantIds : [...draft.participantIds, id],
    });
    setSplitting((s) => ({ ...s, [draft.key]: true }));
  }

  async function save() {
    const bad = problems.findIndex(Boolean);
    if (bad >= 0) {
      setTried(true);
      return go(bad);
    }
    if (saveStarted.current) return; // a second tap while writing does nothing
    saveStarted.current = true;
    setSaving(true);
    try {
      await onSave(drafts);
    } catch (error) {
      saveStarted.current = false;
      setSaving(false);
      setFailure(error instanceof Error && error.message ? error.message : "Couldn't save. Try again.");
    }
  }

  const head = (
    <>
      <div className="row spread">
        <div>
          <p className="eyebrow">{many ? "Review entries" : "New entry"}</p>
          <p className="sub">{READ_BY[source]}</p>
        </div>
        <button type="button" className="icon-button" onClick={onCancel} aria-label="Cancel without saving"><Icon name="close" /></button>
      </div>
      {many && (
        <nav className="pager" aria-label="Entries">
          <button type="button" className="icon-button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous entry"><Icon name="left" /></button>
          <div className="grow" style={{ textAlign: "center" }}>
            <p className="num" aria-live="polite" data-testid="position">{index + 1} of {drafts.length}</p>
            <div className="dots">
              {drafts.map((d, i) => (
                <button type="button" key={d.key} onClick={() => go(i)} data-bad={Boolean(problems[i])}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Entry ${i + 1}: ${d.title}${problems[i] ? ", needs attention" : ""}`}><span /></button>
              ))}
            </div>
          </div>
          <button type="button" className="icon-button" onClick={() => go(index + 1)} disabled={index === drafts.length - 1} aria-label="Next entry"><Icon name="right" /></button>
        </nav>
      )}
    </>
  );

  const foot = (
    <>
      <div className="grow">
        <p className="num mid" data-testid="batch-total">{formatRupees(total)}</p>
        <p className="sub">{drafts.length} {many ? "entries" : "entry"} · nothing saved yet</p>
      </div>
      <button type="button" className="secondary" onClick={onCancel} disabled={saving}>Cancel</button>
      <button type="button" className="primary" onClick={save} disabled={saving}>
        {saving ? "Saving…" : many ? `Save all ${drafts.length}` : "Save"}
      </button>
    </>
  );

  const problem = problems[drafts.indexOf(draft)];

  return (
    <Sheet label="Review expenses" onClose={onCancel} head={head} foot={foot}>
      {notice && <p className="warn">{notice}</p>}
      {failure && <p className="error" role="alert">{failure}</p>}
      <div key={draft.key} data-testid="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}
        onTouchStart={(e) => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          const from = swipe.current;
          swipe.current = null;
          if (!from) return;
          const dx = e.changedTouches[0].clientX - from.x;
          const dy = e.changedTouches[0].clientY - from.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
        }}>
        <label className="amount-entry">
          <b>₹</b><span className="sr-only">Amount in rupees</span>
          <input inputMode="decimal" value={draft.amountText} placeholder="0" maxLength={14}
            onChange={(e) => change({ amountText: e.target.value.replace(/[^\d.,]/g, "") })} />
        </label>
        {(isSplit || draft.payerId !== ME) && (
          <p className="summary" data-testid="summary">
            {draft.payerId ? `${personName(ledger, draft.payerId)} paid` : "Who paid?"}
            {draft.participantIds.map((id) => ` · ${personName(ledger, id)} ${shares[id] !== undefined ? formatRupees(shares[id]) : "–"}`).join("")}
          </p>
        )}

        {draft.unknownNames.map((name) => (
          <div key={name} className="warn row spread">
            <span>“{name}” isn’t in your friends. Check who paid and who shares.</span>
            <button type="button" className="link" onClick={() => addUnknown(name)}>Add {name}</button>
          </div>
        ))}
        {(tried || draft.amountText !== "") && problem && <p className="error" role="alert">{problem}</p>}

        <div className="fields">
          <label className="field"><span>What for</span>
            <input value={draft.title} maxLength={60} onChange={(e) => change({ title: e.target.value })} />
          </label>
          <label className="field"><span>Category</span>
            <select value={draft.category} onChange={(e) => change({ category: e.target.value as Category })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="field"><span>Paid with</span>
            <select value={draft.method} onChange={(e) => change({ method: e.target.value as Method })}>
              {METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="field"><span>When</span>
            <input type="date" value={draft.date} max={DEMO_TODAY} onChange={(e) => change({ date: e.target.value })} />
          </label>
          <label className="field"><span>Group</span>
            <select value={draft.groupId ?? ""} onChange={(e) => {
              const group = ledger.groups.find((g) => g.id === e.target.value);
              change({ groupId: group?.id, ...(group ? { participantIds: group.memberIds } : {}) });
              if (group) setSplitting((s) => ({ ...s, [draft.key]: true }));
            }}>
              <option value="">None</option>
              {ledger.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
        </div>

        <div role="group" aria-label="Paid by">
          <p className="eyebrow" style={{ marginBottom: 8 }}>Paid by</p>
          <div className="row">
            {ledger.people.map((p) => (
              <button type="button" key={p.id} className="pill" aria-pressed={draft.payerId === p.id}
                onClick={() => change({ payerId: p.id })}>{p.name}</button>
            ))}
          </div>
        </div>

        <p className="eyebrow">Who’s it for</p>
        <div className="segment">
          <button type="button" aria-pressed={!isSplit} onClick={() => {
            change({ participantIds: [ME], groupId: undefined });
            setSplitting((s) => ({ ...s, [draft.key]: false }));
          }}>Just me</button>
          <button type="button" aria-pressed={isSplit} onClick={() => setSplitting((s) => ({ ...s, [draft.key]: true }))}>Split it</button>
        </div>
        {isSplit && (
          <div className="card" role="group" aria-label="Split equally between">
            <p className="eyebrow">Split equally between</p>
            {ledger.people.map((p) => (
              <label key={p.id} className="check">
                <input type="checkbox" checked={draft.participantIds.includes(p.id)} onChange={(e) =>
                  change({
                    participantIds: e.target.checked ? [...draft.participantIds, p.id] : draft.participantIds.filter((id) => id !== p.id),
                  })} />
                <span className="grow">{p.name}</span>
                <span className="num" data-testid={`share-${p.id}`}>{shares[p.id] !== undefined ? formatRupees(shares[p.id]) : "–"}</span>
              </label>
            ))}
          </div>
        )}

        <label className="fields"><span className="sr-only">Note</span>
          <span className="field"><span>Note</span>
            <input value={draft.note} maxLength={400} placeholder="Optional" onChange={(e) => change({ note: e.target.value })} />
          </span>
        </label>
        <button type="button" className="danger" onClick={remove}>{many ? "Remove this entry" : "Discard this entry"}</button>
      </div>
    </Sheet>
  );
}
