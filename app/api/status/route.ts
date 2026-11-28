import { aiStatus } from "@/lib/server/ai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Which AI routes this copy has: two booleans, nothing about the keys themselves. */
export function GET() {
  return Response.json(aiStatus());
}
