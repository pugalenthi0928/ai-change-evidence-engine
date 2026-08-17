import { listRecentWebhookEvents } from "../../../db/evidence-repository";

export async function GET() {
  const { env } = await import("cloudflare:workers");
  const connection = env.GITHUB_WEBHOOK_SECRET ? "configured" : "unconfigured";
  try {
    return Response.json({ connection, events: await listRecentWebhookEvents() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Event storage is temporarily unavailable.", connection, events: [] }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
