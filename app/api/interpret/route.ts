import { aiStatus, answerOpen, readAudio, readText, transcribe } from "@/lib/server/ai";
import { createLimiter, MAX_BODY } from "@/lib/server/limits";
import { readRequest, sameOrigin } from "@/lib/server/request";

export const runtime = "nodejs";
export const maxDuration = 60;

const limiter = createLimiter();

/** Every failure carries a code the page turns into words; the page then reads typed text itself. */
const fail = (code: string, status: number) => Response.json({ error: code }, { status });

async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: Request) {
  const headers = request.headers;
  if (!sameOrigin(headers.get("origin"), headers.get("x-forwarded-host") ?? headers.get("host"))) return fail("forbidden", 403);

  const raw = await readBody(request);
  if (raw === null) return fail("too_large", 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("bad_request", 400);
  }
  const wanted = readRequest(body);
  if (!wanted) return fail("bad_request", 400);

  const status = aiStatus();
  if (wanted.kind === "text" || wanted.kind === "ask" ? !status.text : !status.audio) return fail("no_key", 503);

  // Vercel sets x-real-ip itself; without a proxy all visitors share one bucket.
  const visitor = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!limiter.take(visitor, Date.now())) return fail("limit", 429);

  if (wanted.kind === "ask") {
    const answer = await answerOpen(wanted.question, wanted.facts);
    return answer ? Response.json({ answer }) : fail("provider", 502);
  }
  if (wanted.kind === "question") {
    const transcript = await transcribe(wanted.audio);
    return transcript === null ? fail("provider", 502) : Response.json({ transcript, source: "gemini" });
  }
  const reply = wanted.kind === "text" ? await readText(wanted.text, wanted.context) : await readAudio(wanted.audio, wanted.context);
  if (!reply) return fail("provider", 502);
  return Response.json({ candidates: reply.entries, transcript: reply.transcript, source: reply.source });
}
