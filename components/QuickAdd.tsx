"use client";

import { useEffect, useRef, useState } from "react";
import { DEMO_TODAY } from "@/lib/dates";
import { interpretAudio, interpretText } from "@/lib/interpret";
import { SAMPLE_TRANSCRIPT } from "@/lib/seed";
import type { Interpretation, Ledger } from "@/lib/types";
import Mic from "./Mic";
import { Icon } from "./ui";

export interface AiStatus {
  text: boolean;
  audio: boolean;
}

export default function QuickAdd({ ledger, ai, text, onText, onRead, onManual, onIou }: {
  ledger: Ledger;
  ai: AiStatus;
  text: string;
  onText: (text: string) => void;
  onRead: (result: Interpretation) => void;
  onManual: () => void;
  onIou: () => void;
}) {
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const abort = useRef<AbortController | null>(null);
  const isSample = text === SAMPLE_TRANSCRIPT;

  // The box is one line until there is more to show.
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const element = box.current!;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [text]);

  function deliver(result: Interpretation) {
    if (!result.candidates?.length) setMessage("No expense found in that. Say what it was and how much, like “chai 40”. Money paid back goes in Splits → Settle.");
    else onRead(result);
  }

  async function review() {
    if (!text.trim() || reading) return;
    const controller = new AbortController();
    abort.current = controller;
    setReading(true);
    setMessage("");
    try {
      const result = await interpretText(text.trim(), ledger, DEMO_TODAY, ai.text, controller.signal);
      if (!controller.signal.aborted) deliver(result);
    } catch {
      // Cancelled: the words stay in the box.
    }
    if (abort.current === controller) setReading(false);
  }

  function stop() {
    abort.current?.abort();
    abort.current = null;
    setReading(false);
  }

  return (
    <section className="card quick" aria-label="Quick Add">
      <div className="row quick-input">
        <label htmlFor="quick-add" className="sr-only">Type, paste or dictate your expenses</label>
        <textarea id="quick-add" ref={box} rows={1} value={text} maxLength={1000} disabled={reading}
          placeholder="What did you spend on?"
          onChange={(event) => { onText(event.target.value); setMessage(""); }}
          onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) review(); }} />
        <Mic available={ai.audio} onAudio={async (wav, signal) => {
          setMessage("");
          const result = await interpretAudio(wav, ledger, DEMO_TODAY, signal);
          if (signal.aborted) return;
          if (result.transcript) onText(result.transcript);
          deliver(result);
        }} />
      </div>
      {isSample && <p className="eyebrow">Sample transcript</p>}
      {text.trim() && (
        <div className="row">
          <span className="grow" />
          {reading && <button type="button" className="link" onClick={stop}>Cancel</button>}
          <button type="button" className="primary" onClick={review} disabled={reading}>
            {reading ? "Reading…" : "Review"}
          </button>
        </div>
      )}
      {message && <p className="warn" role="alert">{message}</p>}
      <div className="quick-actions">
        <button type="button" onClick={() => { onText(SAMPLE_TRANSCRIPT); setMessage(""); }} disabled={reading}><Icon name="Bills" size={20} />Try sample</button>
        <button type="button" onClick={onManual}><Icon name="plus" size={20} />By hand</button>
        <button type="button" onClick={onIou}><Icon name="swap" size={20} />IOU</button>
      </div>
    </section>
  );
}
