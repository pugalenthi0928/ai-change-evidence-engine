import { DeliveryConflictError, persistGitHubEnvelope } from "../../../../db/evidence-repository";
import { sha256Hex } from "../../../lib/evidence/canonical";
import { assertWebhookSize, normaliseGitHubEnvelope, verifyGitHubSignature } from "../../../lib/evidence/github";

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const { env } = await import("cloudflare:workers");
  const secret = env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return errorResponse("GitHub webhook ingestion is not configured.", 503);

  const deliveryId = request.headers.get("x-github-delivery")?.trim();
  const eventName = request.headers.get("x-github-event")?.trim();
  if (!deliveryId || !eventName) return errorResponse("Required GitHub delivery headers are missing.", 400);

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > 1_000_000) return errorResponse("Webhook body exceeds the 1 MB processing limit.", 413);

  const body = await request.text();
  try { assertWebhookSize(body); } catch (error) { return errorResponse(error instanceof Error ? error.message : "Webhook body is too large.", 413); }

  if (!(await verifyGitHubSignature(secret, body, request.headers.get("x-hub-signature-256")))) return errorResponse("Invalid GitHub webhook signature.", 401);

  let payload: unknown;
  try { payload = JSON.parse(body); } catch { return errorResponse("Webhook body is not valid JSON.", 400); }

  let envelope;
  try { envelope = normaliseGitHubEnvelope(eventName, payload); } catch (error) { return errorResponse(error instanceof Error ? error.message : "Webhook payload is invalid.", 422); }
  if (!envelope) return Response.json({ accepted: true, normalised: false, reason: "Event is outside the configured evidence scope." }, { status: 202, headers: { "cache-control": "no-store" } });

  let persisted;
  try {
    persisted = await persistGitHubEnvelope({
      deliveryId,
      eventName,
      envelope,
      payloadDigest: await sha256Hex(body),
      receivedAt: new Date().toISOString(),
      processingMs: Math.max(0, Math.round(performance.now() - startedAt)),
    });
  }
  catch (error) {
    if (error instanceof DeliveryConflictError) return errorResponse(error.message, 409);
    return errorResponse("Evidence persistence is temporarily unavailable.", 503);
  }

  return Response.json({ accepted: true, normalised: true, ...persisted }, { status: 202, headers: { "cache-control": "no-store" } });
}
