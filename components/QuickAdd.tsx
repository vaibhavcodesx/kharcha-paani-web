"use client";

import { useRef, useState } from "react";
import { DEMO_TODAY } from "@/lib/dates";
import { interpretAudio, interpretText } from "@/lib/interpret";
import { SAMPLE_TRANSCRIPT } from "@/lib/seed";
import type { Interpretation, Ledger } from "@/lib/types";
import Mic from "./Mic";

export interface AiStatus {
  text: boolean;
  audio: boolean;
}

export default function QuickAdd({ ledger, ai, text, onText, onRead }: {
  ledger: Ledger;
  ai: AiStatus;
  text: string;
  onText: (text: string) => void;
  onRead: (result: Interpretation) => void;
}) {
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const abort = useRef<AbortController | null>(null);
  const isSample = text === SAMPLE_TRANSCRIPT;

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
    <section className="card capture" aria-labelledby="quick-add-title">
      <div className="row spread">
        <h2 id="quick-add-title">Quick Add</h2>
        <span className="sub">{ai.text ? "AI reading on" : "No keys: read on device"}</span>
      </div>
      <label htmlFor="quick-add" className="sr-only">Type, paste or dictate your expenses</label>
      <textarea id="quick-add" value={text} maxLength={1000} disabled={reading}
        placeholder="chai 40, auto 120… or tell the whole story, several expenses at once"
        onChange={(event) => { onText(event.target.value); setMessage(""); }}
        onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) review(); }} />
      {isSample && <p className="eyebrow">Sample transcript</p>}
      <div className="row">
        <Mic available={ai.audio} onAudio={async (wav, signal) => {
          setMessage("");
          const result = await interpretAudio(wav, ledger, DEMO_TODAY, signal);
          if (signal.aborted) return;
          if (result.transcript) onText(result.transcript);
          deliver(result);
        }} />
        <span className="grow" />
        {reading && <button type="button" className="link" onClick={stop}>Cancel</button>}
        <button type="button" className="primary" onClick={review} disabled={reading || !text.trim()}>
          {reading ? "Reading…" : "Review"}
        </button>
      </div>
      {message && <p className="warn" role="alert">{message}</p>}
      <div className="row spread">
        <button type="button" className="link" onClick={() => { onText(SAMPLE_TRANSCRIPT); setMessage(""); }} disabled={reading}>
          Try the sample
        </button>
        <span className="sub">Wispr Flow: tap the box, then dictate</span>
      </div>
    </section>
  );
}
