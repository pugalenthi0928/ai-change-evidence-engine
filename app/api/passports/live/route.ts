import { getLatestLivePassport } from "../../../../db/evidence-repository";
import { evaluatePassport } from "../../../lib/evidence/evaluate";

export async function GET() {
  const { env } = await import("cloudflare:workers");
  const connection = env.GITHUB_WEBHOOK_SECRET ? "configured" : "unconfigured";
  try {
    const passport = await getLatestLivePassport();
    if (!passport) return Response.json({ representation: "live-source-evidence", state: "waiting", connection, passport: null }, { headers: { "cache-control": "no-store" } });
    return Response.json({
      representation: "live-source-evidence",
      state: "available",
      connection,
      passport,
      evaluation: evaluatePassport(passport, new Date().toISOString()),
    }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ representation: "live-source-evidence", state: "unavailable", connection, passport: null }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
