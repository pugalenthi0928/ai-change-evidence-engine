import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import process from "node:process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/d1";
import { Miniflare } from "miniflare";
import { evidenceRecords, evaluationSnapshots, releaseCases, webhookDeliveries } from "../db/schema.ts";
import * as schema from "../db/schema.ts";
import { persistGitHubEnvelopeWithDb } from "../db/evidence-repository.ts";
import { sha256Hex } from "../app/lib/evidence/canonical.ts";
import { normaliseGitHubEnvelope, type NormalisedGitHubEnvelope } from "../app/lib/evidence/github.ts";

const measuredReleases = positiveInteger(process.env.BENCHMARK_RELEASES, 100);
const warmupReleases = positiveInteger(process.env.BENCHMARK_WARMUP_RELEASES, 10);

function positiveInteger(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) throw new TypeError("Benchmark counts must be positive integers.");
  return parsed;
}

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
    for (const statement of sql.split("--> statement-breakpoint").map((item) => item.trim()).filter(Boolean)) {
      await d1.prepare(statement).run();
    }
  }
  return { miniflare, db: drizzle(d1, { schema }) };
}

function fixtures(index: number) {
  const pullNumber = index + 1;
  const headSha = index.toString(16).padStart(40, "0");
  const changeRef = `LOC-${10_000 + index}`;
  const repository = "benchmark/payments-api";
  const title = `${changeRef} benchmark release`;
  const common = { full_name: repository };

  return [
    ["pull_request_review", {
      action: "submitted", repository: common,
      pull_request: { number: pullNumber, title, body: `Change-Ref: ${changeRef}`, head: { sha: headSha, ref: `change-${pullNumber}` } },
      review: { id: 20_000 + index, state: "approved", commit_id: headSha, submitted_at: "2026-08-17T02:10:00Z", user: { login: "reviewer" } },
    }],
    ["workflow_run", {
      action: "completed", repository: common,
      workflow_run: { id: 30_000 + index, name: "Regression suite", conclusion: "success", head_sha: headSha, head_branch: `change-${pullNumber}`, display_title: title, updated_at: "2026-08-17T02:12:00Z", actor: { login: "github-actions" } },
    }],
    ["pull_request", {
      action: "closed", number: pullNumber, repository: common,
      pull_request: { title, body: `Change-Ref: ${changeRef}`, merged: true, merged_at: "2026-08-17T02:18:00Z", updated_at: "2026-08-17T02:18:00Z", head: { sha: headSha, ref: `change-${pullNumber}` }, user: { login: "engineer" } },
    }],
  ] as const;
}

async function persist(db: Awaited<ReturnType<typeof createDatabase>>["db"], deliveryId: string, eventName: string, payload: unknown) {
  const envelope = normaliseGitHubEnvelope(eventName, payload) as NormalisedGitHubEnvelope | null;
  assert.ok(envelope, `Fixture ${deliveryId} did not normalise.`);
  const body = JSON.stringify(payload);
  return persistGitHubEnvelopeWithDb(db, {
    deliveryId,
    eventName,
    envelope,
    payloadDigest: await sha256Hex(body),
    receivedAt: "2026-08-17T02:20:00Z",
    processingMs: 0,
  });
}

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
}

function milliseconds(value: number) {
  return Number(value.toFixed(3));
}

async function runRelease(db: Awaited<ReturnType<typeof createDatabase>>["db"], index: number, timings?: number[]) {
  const fixtureSet = fixtures(index);
  for (let eventIndex = 0; eventIndex < fixtureSet.length; eventIndex += 1) {
    const [eventName, payload] = fixtureSet[eventIndex];
    const startedAt = performance.now();
    await persist(db, `delivery-${index}-${eventIndex}`, eventName, payload);
    if (timings) timings.push(performance.now() - startedAt);
  }

  const [mergeEventName, mergePayload] = fixtureSet[2];
  const replayStartedAt = performance.now();
  const replay = await persist(db, `delivery-${index}-2`, mergeEventName, mergePayload);
  assert.equal(replay.replayed, true);
  if (timings) timings.push(performance.now() - replayStartedAt);
}

const { miniflare, db } = await createDatabase();
try {
  for (let index = 0; index < warmupReleases; index += 1) await runRelease(db, index);

  const eventTimings: number[] = [];
  const releaseTimings: number[] = [];
  const measuredStartedAt = performance.now();
  for (let offset = 0; offset < measuredReleases; offset += 1) {
    const startedAt = performance.now();
    await runRelease(db, warmupReleases + offset, eventTimings);
    releaseTimings.push(performance.now() - startedAt);
  }
  const measuredDurationMs = performance.now() - measuredStartedAt;

  const totalReleases = warmupReleases + measuredReleases;
  assert.equal((await db.select().from(releaseCases)).length, totalReleases);
  assert.equal((await db.select().from(evidenceRecords)).length, totalReleases * 4);
  assert.equal((await db.select().from(evaluationSnapshots)).length, totalReleases);
  assert.equal((await db.select().from(webhookDeliveries)).length, totalReleases * 3);

  const report = {
    benchmark: "local-miniflare-d1-evidence-pipeline",
    measuredAt: new Date().toISOString(),
    environment: { node: process.version, platform: process.platform, architecture: process.arch },
    protocol: {
      warmupReleases,
      measuredReleases,
      eventsPerRelease: 4,
      sequence: ["review", "regression workflow", "merged pull request", "duplicate merge replay"],
    },
    results: {
      totalMeasuredEvents: eventTimings.length,
      elapsedMs: milliseconds(measuredDurationMs),
      eventsPerSecond: Number((eventTimings.length / (measuredDurationMs / 1_000)).toFixed(2)),
      eventLatencyMs: {
        median: milliseconds(percentile(eventTimings, 0.5)),
        p95: milliseconds(percentile(eventTimings, 0.95)),
        maximum: milliseconds(Math.max(...eventTimings)),
      },
      releaseCycleLatencyMs: {
        median: milliseconds(percentile(releaseTimings, 0.5)),
        p95: milliseconds(percentile(releaseTimings, 0.95)),
        maximum: milliseconds(Math.max(...releaseTimings)),
      },
    },
    interpretation: "In-process Miniflare D1 microbenchmark; not production Cloudflare latency, concurrency or capacity.",
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await miniflare.dispose();
}
