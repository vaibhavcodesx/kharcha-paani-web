"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_SECONDS, toWavBase64 } from "@/lib/audio";
import { Icon } from "./ui";

type Phase = "idle" | "asking" | "recording" | "reading";

function microphoneProblem(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access is blocked. Allow it in your browser's site settings, or type instead.";
  if (name === "NotFoundError") return "No microphone was found. Type or paste instead.";
  return "The microphone couldn't start. Type or paste instead.";
}

/**
 * The built-in Gemini mic. Records only after a tap, for at most 30 seconds, and nothing is sent
 * if the person cancels.
 */
export default function Mic({ available, onAudio }: {
  available: boolean;
  onAudio: (wavBase64: string, signal: AbortSignal) => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const abort = useRef<AbortController | null>(null);

  /** Stops the hardware and forgets the recording. */
  function release() {
    const active = recorder.current;
    recorder.current = null;
    if (!active) return;
    active.onstop = null;
    if (active.state !== "inactive") active.stop();
    active.stream.getTracks().forEach((track) => track.stop());
  }

  function cancel() {
    abort.current?.abort();
    abort.current = null;
    release();
    setPhase("idle");
  }

  useEffect(() => cancel, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase === "recording" && seconds >= MAX_SECONDS) done();
  });

  async function start() {
    setMessage("");
    if (!available) return setMessage("The in-app mic needs a Gemini key, which this copy doesn't have. Type, paste or dictate with Wispr Flow.");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setMessage("This browser can't record here (the mic needs HTTPS or localhost). Type or paste instead.");
    }
    const controller = new AbortController();
    abort.current = controller;
    setPhase("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) return stream.getTracks().forEach((track) => track.stop());
      const chunks: Blob[] = [];
      const active = new MediaRecorder(stream);
      active.ondataavailable = (event) => chunks.push(event.data);
      active.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        setPhase("reading");
        try {
          const wav = await toWavBase64(new Blob(chunks, { type: active.mimeType }));
          if (!controller.signal.aborted) await onAudio(wav, controller.signal);
        } catch (error) {
          if (!controller.signal.aborted) {
            setMessage(`${error instanceof Error ? error.message : "That recording couldn't be read"}. Try again, or type it.`);
          }
        }
        if (abort.current === controller) setPhase("idle");
      };
      recorder.current = active;
      setSeconds(0);
      active.start();
      setPhase("recording");
    } catch (error) {
      if (controller.signal.aborted) return;
      setMessage(microphoneProblem(error));
      setPhase("idle");
    }
  }

  function done() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  if (phase === "idle") {
    return (
      <>
        <button type="button" className="mic" data-off={!available} onClick={start}>
          <Icon name="mic" /> Gemini mic
        </button>
        {message && <p className="warn" role="alert" style={{ order: 9, width: "100%" }}>{message}</p>}
      </>
    );
  }
  return (
    <div className="recording" role="status">
      <span className="dot-live" />
      <span className="grow">
        {phase === "asking" && "Waiting for microphone permission…"}
        {phase === "recording" && <>Listening <span className="num">0:{String(seconds).padStart(2, "0")}</span> / 0:{MAX_SECONDS}</>}
        {phase === "reading" && "Gemini is listening back…"}
      </span>
      <button type="button" className="link" onClick={cancel}>Cancel</button>
      {phase === "recording" && <button type="button" className="primary" onClick={done}>Done</button>}
    </div>
  );
}
