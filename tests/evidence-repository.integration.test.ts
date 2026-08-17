import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { drizzle } from "drizzle-orm/d1";
import { Miniflare } from "miniflare";
import { DeliveryConflictError, persistGitHubEnvelopeWithDb } from "../db/evidence-repository.ts";
import * as schema from "../db/schema.ts";
import { evidenceRecords, evaluationSnapshots, releaseCases, webhookDeliveries } from "../db/schema.ts";
import { sha256Hex } from "../app/lib/evidence/canonical.ts";
import { normaliseGitHubEnvelope, type NormalisedGitHubEnvelope } from "../app/lib/evidence/github.ts";

async function createDatabase() {
  const miniflare = new Miniflare({
    compatibilityDate: "2026-05-22",
    d1Databases: ["DB"],
    modules: true,
    script: "export default { fetch() { return new Response('ok') } }",
  });
  const d1 = await miniflare.getD1Database("DB");
  const migrationDirectory = fileURLToPath(new URL("../drizzle", import.meta.url));
  for (const filename of readdirSync(migrationDirectory).filter((name) => /^\d+.*\.sql$/.test(name)).sort()) {
    const sql = readFileSync(`${migrationDirectory}/${filename}`, "utf8");
    for (const statement of sql.split("--> statement-breakpoint").map((value) => value.trim()).filter(Boolean)) {
      await d1.prepare(statement).run();
    }
  }
  return { miniflare, db: drizzle(d1, { schema }) };
}

function reviewEnvelope() {
  return normaliseGitHubEnvelope("pull_request_review", {
    action: "submitted",
    repository: { full_name: "demo/payments-api" },
    pull_request: { number: 17, title: "LOC-1942 explain decisions", body: "Change-Ref: LOC-1942", head: { sha: "8f32e71abcd", ref: "loc-1942-explanation" } },
    review: { id: 77, state: "approved", commit_id: "8f32e71abcd", submitted_at: "2026-08-17T02:10:00Z", user: { login: "reviewer" } },
  });
}

function regressionEnvelope() {
  return normaliseGitHubEnvelope("workflow_run", {
    action: "completed",
    repository: { full_name: "demo/payments-api" },
    workflow_run: { id: 14591, name: "Regression suite", conclusion: "success", head_sha: "8f32e71abcd", head_branch: "loc-1942-explanation", display_title: "LOC-1942 regression", updated_at: "2026-08-17T02:12:00Z", actor: { login: "github-actions" } },
  });
}

function mergeEnvelope() {
  return normaliseGitHubEnvelope("pull_request", {
    action: "closed",
    number: 17,
    repository: { full_name: "demo/payments-api" },
    pull_request: { title: "LOC-1942 explain decisions", body: "Change-Ref: LOC-1942", merged: true, merged_at: "2026-08-17T02:18:00Z", updated_at: "2026-08-17T02:18:00Z", head: { sha: "8f32e71abcd", ref: "loc-1942-explanation" }, user: { login: "engineer" } },
  });
}

async function persist(db: Awaited<ReturnType<typeof createDatabase>>["db"], deliveryId: string, eventName: string, envelope: NormalisedGitHubEnvelope, receivedAt: string, body = JSON.stringify(envelope)) {
  return persistGitHubEnvelopeWithDb(db, { deliveryId, eventName, envelope, payloadDigest: await sha256Hex(body), receivedAt, processingMs: 12 });
}

test("reconciles exact out-of-order evidence and snapshots one deterministic state", async () => {
  const { miniflare, db } = await createDatabase();
  try {
    const review = reviewEnvelope();
    const regression = regressionEnvelope();
    const merge = mergeEnvelope();
    assert.ok(review && regression && merge);

    assert.equal((await persist(db, "delivery-review", "pull_request_review", review, "2026-08-17T02:11:00Z")).releaseCaseId, null);
    assert.equal((await persist(db, "delivery-regression", "workflow_run", regression, "2026-08-17T02:13:00Z")).releaseCaseId, null);
    const merged = await persist(db, "delivery-merge", "pull_request", merge, "2026-08-17T02:19:00Z");
    assert.equal(merged.releaseCaseId, "github:demo/payments-api:pr:17");

    const releases = await db.select().from(releaseCases);
    const evidence = await db.select().from(evidenceRecords);
    const deliveries = await db.select().from(webhookDeliveries);
    const snapshots = await db.select().from(evaluationSnapshots);
    assert.equal(releases.length, 1);
    assert.equal(evidence.length, 4);
    assert.equal(deliveries.length, 3);
    assert.equal(snapshots.length, 1);
    assert.ok(evidence.every((record) => record.releaseCaseId === releases[0].id));
    assert.ok(deliveries.every((delivery) => delivery.releaseCaseId === releases[0].id));
    const evaluation = JSON.parse(snapshots[0].resultsJson) as { satisfied: number; unresolved: number; status: string };
    assert.equal(evaluation.satisfied, 4);
    assert.equal(evaluation.unresolved, 7);
    assert.equal(evaluation.status, "human_decision_required");
  } finally {
    await miniflare.dispose();
  }
});

test("a completed duplicate updates attempt metadata without creating evidence or snapshots", async () => {
  const { miniflare, db } = await createDatabase();
  try {
    const merge = mergeEnvelope();
    assert.ok(merge);
    const body = JSON.stringify({ stable: "source bytes" });
    await persist(db, "delivery-merge", "pull_request", merge, "2026-08-17T02:19:00Z", body);
    const replay = await persist(db, "delivery-merge", "pull_request", merge, "2026-08-17T02:25:00Z", body);
    assert.equal(replay.replayed, true);
    assert.equal((await db.select().from(evidenceRecords)).length, 2);
    assert.equal((await db.select().from(evaluationSnapshots)).length, 1);
    const [delivery] = await db.select().from(webhookDeliveries);
    assert.equal(delivery.receivedAt, "2026-08-17T02:19:00Z");
    assert.equal(delivery.lastReceivedAt, "2026-08-17T02:25:00Z");
    assert.equal(delivery.attemptCount, 2);
  } finally {
    await miniflare.dispose();
  }
});

test("rejects reuse of a delivery ID for different source bytes", async () => {
  const { miniflare, db } = await createDatabase();
  try {
    const merge = mergeEnvelope();
    assert.ok(merge);
    await persist(db, "delivery-merge", "pull_request", merge, "2026-08-17T02:19:00Z", "first body");
    await assert.rejects(() => persist(db, "delivery-merge", "pull_request", merge, "2026-08-17T02:20:00Z", "different body"), DeliveryConflictError);
    assert.equal((await db.select().from(evaluationSnapshots)).length, 1);
  } finally {
    await miniflare.dispose();
  }
});
