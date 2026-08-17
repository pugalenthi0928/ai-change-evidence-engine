import { and, desc, eq, isNull } from "drizzle-orm";
import { assembleLivePassport, liveReleaseCaseId } from "../app/lib/evidence/assemble.ts";
import { canonicalJson, sha256Hex } from "../app/lib/evidence/canonical.ts";
import { evaluatePassport } from "../app/lib/evidence/evaluate.ts";
import type { NormalisedGitHubEnvelope } from "../app/lib/evidence/github.ts";
import { defaultAssuranceProfile } from "../app/lib/evidence/sample.ts";
import type { AssuranceProfile, EvidenceKind, EvidenceLineage, EvidenceRecord, EvidenceStatus, ReleasePassport } from "../app/lib/evidence/types.ts";
import { getDb } from "./index.ts";
import { evidenceKeys, evidenceRecords, evaluationSnapshots, releaseCases, webhookDeliveries } from "./schema.ts";

type EvidenceDatabase = Awaited<ReturnType<typeof getDb>>;

export class DeliveryConflictError extends Error {
  constructor() {
    super("The delivery ID was already used for different event bytes or headers.");
    this.name = "DeliveryConflictError";
  }
}

export interface PersistedGitHubEnvelope {
  evidenceIds: string[];
  releaseCaseId: string | null;
  replayed: boolean;
}

export interface WebhookEventSummary {
  id: string;
  eventName: string;
  action: string | null;
  repository: string | null;
  receivedAt: string;
  lastReceivedAt: string | null;
  attemptCount: number;
  outcome: string;
  signatureVerified: boolean;
  evidenceIds: string[];
  releaseCaseId: string | null;
  processingMs: number | null;
  payloadDigest: string | null;
}

function evidenceKeyNamespace(value: string, source: NormalisedGitHubEnvelope["source"]) {
  if (value === source.headSha) return "commit_sha";
  if (value === source.branch) return "branch";
  if (/^PR-\d+$/.test(value)) return "pull_request";
  if (/^REVIEW-\d+$/.test(value)) return "pull_request_review";
  if (/^RUN-\d+$/.test(value)) return "workflow_run";
  if (/^[A-Z][A-Z0-9]+-\d+$/.test(value)) return "change_ref";
  return "correlation";
}

function parseStringArray(value: string | null) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : [];
  } catch {
    return [];
  }
}

function toEvidenceRecord(row: typeof evidenceRecords.$inferSelect): EvidenceRecord {
  return {
    id: row.id,
    kind: row.kind as EvidenceKind,
    requirementIds: parseStringArray(row.requirementIdsJson),
    label: row.label,
    sourceSystem: row.sourceSystem,
    sourceRef: row.sourceRef,
    result: row.result,
    status: row.status as EvidenceStatus,
    lineage: row.lineage as EvidenceLineage,
    observedAt: row.observedAt,
    actor: row.actor ?? undefined,
    correlationIds: parseStringArray(row.correlationIdsJson),
    detail: row.detail,
  };
}

function toPassport(release: typeof releaseCases.$inferSelect, evidence: EvidenceRecord[]): ReleasePassport {
  let profile: AssuranceProfile = defaultAssuranceProfile;
  if (release.profileJson) {
    try { profile = JSON.parse(release.profileJson) as AssuranceProfile; } catch { profile = defaultAssuranceProfile; }
  }
  return {
    id: release.id,
    title: release.title,
    application: release.application,
    environment: release.environment,
    releaseVersion: release.releaseVersion,
    commitSha: release.commitSha,
    changeRef: release.changeRef,
    occurredAt: release.occurredAt,
    owner: release.owner,
    materiality: release.materiality,
    reviewQuestion: release.reviewQuestion,
    purpose: release.purpose,
    profile,
    evidence,
  };
}

async function readPassportWithDb(db: EvidenceDatabase, release: typeof releaseCases.$inferSelect) {
  const rows = await db.select().from(evidenceRecords).where(eq(evidenceRecords.releaseCaseId, release.id)).orderBy(evidenceRecords.observedAt);
  return toPassport(release, rows.map(toEvidenceRecord));
}

function deterministicEvaluationTime(passport: ReleasePassport) {
  return passport.evidence.map((record) => record.observedAt).concat(passport.occurredAt).sort().at(-1) as string;
}

async function evaluateAndSnapshotWithDb(db: EvidenceDatabase, releaseId: string, stateUpdatedAt: string) {
  const [release] = await db.select().from(releaseCases).where(eq(releaseCases.id, releaseId)).limit(1);
  if (!release) return;
  const passport = await readPassportWithDb(db, release);
  const evaluatedAt = deterministicEvaluationTime(passport);
  const evaluation = evaluatePassport(passport, evaluatedAt);
  const evidenceIds = passport.evidence.map((record) => record.id).sort();
  const state = {
    releaseCaseId: release.id,
    profileId: passport.profile.id,
    profileVersion: passport.profile.version,
    passport,
    evaluation,
    evidenceIds,
  };
  const digest = await sha256Hex(canonicalJson(state));
  await db.insert(evaluationSnapshots).values({
    id: `snapshot:${digest}`,
    releaseCaseId: release.id,
    profileId: passport.profile.id,
    profileVersion: passport.profile.version,
    status: evaluation.status,
    resultsJson: JSON.stringify(evaluation),
    evidenceIdsJson: JSON.stringify(evidenceIds),
    digest,
    evaluatedAt,
  }).onConflictDoNothing();
  await db.update(releaseCases).set({ reviewStatus: evaluation.status, lastEvaluatedAt: evaluatedAt, updatedAt: stateUpdatedAt }).where(eq(releaseCases.id, release.id));
}

async function findReleaseCaseId(db: EvidenceDatabase, source: NormalisedGitHubEnvelope["source"], receivedAt: string) {
  if (source.eventName === "pull_request" && source.merged && source.pullNumber && source.changeRef) {
    const releaseCaseId = liveReleaseCaseId(source.repository, source.pullNumber);
    const passport = assembleLivePassport({
      repository: source.repository,
      pullNumber: source.pullNumber,
      headSha: source.headSha,
      changeRef: source.changeRef,
      occurredAt: source.observedAt,
      title: source.title,
      actor: source.actor,
    }, []);
    await db.insert(releaseCases).values({
      id: passport.id,
      title: passport.title,
      application: passport.application,
      environment: passport.environment,
      releaseVersion: passport.releaseVersion,
      commitSha: passport.commitSha,
      changeRef: passport.changeRef,
      profileId: passport.profile.id,
      occurredAt: passport.occurredAt,
      mode: "live",
      sourceRepository: source.repository,
      sourcePullRequest: source.pullNumber,
      owner: passport.owner,
      purpose: passport.purpose,
      materiality: passport.materiality,
      reviewQuestion: passport.reviewQuestion,
      profileJson: JSON.stringify(passport.profile),
      updatedAt: receivedAt,
    }).onConflictDoUpdate({ target: releaseCases.id, set: {
      title: passport.title,
      commitSha: passport.commitSha,
      changeRef: passport.changeRef,
      occurredAt: passport.occurredAt,
      owner: passport.owner,
      purpose: passport.purpose,
      sourceRepository: source.repository,
      sourcePullRequest: source.pullNumber,
      profileJson: JSON.stringify(passport.profile),
      updatedAt: receivedAt,
    }});
    return releaseCaseId;
  }

  const [matchedRelease] = await db.select({ id: releaseCases.id }).from(releaseCases).where(and(
    eq(releaseCases.sourceRepository, source.repository),
    eq(releaseCases.commitSha, source.headSha),
  )).orderBy(desc(releaseCases.updatedAt)).limit(1);
  return matchedRelease?.id ?? null;
}

async function reconcileExactRelease(db: EvidenceDatabase, source: NormalisedGitHubEnvelope["source"], releaseCaseId: string, receivedAt: string) {
  const unlinkedRows = await db.select({ deliveryId: evidenceRecords.deliveryId }).from(evidenceRecords).where(and(
    isNull(evidenceRecords.releaseCaseId),
    eq(evidenceRecords.sourceRepository, source.repository),
    eq(evidenceRecords.headSha, source.headSha),
  ));
  await db.update(evidenceRecords).set({ releaseCaseId, updatedAt: receivedAt }).where(and(
    isNull(evidenceRecords.releaseCaseId),
    eq(evidenceRecords.sourceRepository, source.repository),
    eq(evidenceRecords.headSha, source.headSha),
  ));
  for (const deliveryId of new Set(unlinkedRows.map((row) => row.deliveryId).filter((value): value is string => Boolean(value)))) {
    await db.update(webhookDeliveries).set({ releaseCaseId }).where(eq(webhookDeliveries.id, deliveryId));
  }
}

export async function persistGitHubEnvelopeWithDb(db: EvidenceDatabase, input: {
  deliveryId: string;
  eventName: string;
  envelope: NormalisedGitHubEnvelope;
  payloadDigest: string;
  receivedAt: string;
  processingMs: number;
}): Promise<PersistedGitHubEnvelope> {
  const [existingDelivery] = await db.select().from(webhookDeliveries).where(eq(webhookDeliveries.id, input.deliveryId)).limit(1);
  if (existingDelivery && (existingDelivery.payloadDigest !== input.payloadDigest || existingDelivery.eventName !== input.eventName)) {
    throw new DeliveryConflictError();
  }
  if (existingDelivery?.outcome === "normalised") {
    await db.update(webhookDeliveries).set({
      lastReceivedAt: input.receivedAt,
      attemptCount: existingDelivery.attemptCount + 1,
      processingMs: input.processingMs,
    }).where(eq(webhookDeliveries.id, input.deliveryId));
    return {
      evidenceIds: parseStringArray(existingDelivery.evidenceIdsJson),
      releaseCaseId: existingDelivery.releaseCaseId,
      replayed: true,
    };
  }

  const source = input.envelope.source;
  const evidenceIds = input.envelope.records.map((record) => record.id);
  const attemptCount = existingDelivery ? existingDelivery.attemptCount + 1 : 1;
  const processingDelivery = {
    provider: "github",
    eventName: input.eventName,
    outcome: "processing",
    evidenceId: evidenceIds[0] ?? null,
    action: source.action,
    repository: source.repository,
    payloadDigest: input.payloadDigest,
    signatureVerified: true,
    evidenceIdsJson: JSON.stringify(evidenceIds),
    lastReceivedAt: input.receivedAt,
    attemptCount,
    processingMs: input.processingMs,
  };
  if (existingDelivery) {
    await db.update(webhookDeliveries).set(processingDelivery).where(eq(webhookDeliveries.id, input.deliveryId));
  } else {
    await db.insert(webhookDeliveries).values({ id: input.deliveryId, receivedAt: input.receivedAt, ...processingDelivery });
  }

  const releaseCaseId = await findReleaseCaseId(db, source, input.receivedAt);
  for (const record of input.envelope.records) {
    await db.insert(evidenceRecords).values({
      id: record.id,
      releaseCaseId,
      kind: record.kind,
      requirementIdsJson: JSON.stringify(record.requirementIds),
      label: record.label,
      sourceSystem: record.sourceSystem,
      sourceRef: record.sourceRef,
      result: record.result,
      status: record.status,
      lineage: record.lineage,
      observedAt: record.observedAt,
      actor: record.actor ?? null,
      correlationIdsJson: JSON.stringify(record.correlationIds),
      detail: record.detail,
      deliveryId: input.deliveryId,
      payloadDigest: input.payloadDigest,
      eventAction: source.action,
      sourceRepository: source.repository,
      sourceUrl: source.sourceUrl ?? null,
      headSha: source.headSha,
      updatedAt: input.receivedAt,
    }).onConflictDoUpdate({ target: evidenceRecords.id, set: {
      releaseCaseId,
      result: record.result,
      status: record.status,
      observedAt: record.observedAt,
      actor: record.actor ?? null,
      correlationIdsJson: JSON.stringify(record.correlationIds),
      detail: record.detail,
      deliveryId: input.deliveryId,
      payloadDigest: input.payloadDigest,
      eventAction: source.action,
      sourceUrl: source.sourceUrl ?? null,
      updatedAt: input.receivedAt,
    }});

    for (const value of record.correlationIds) {
      const namespace = evidenceKeyNamespace(value, source);
      await db.insert(evidenceKeys).values({ id: `${record.id}:${namespace}:${value}`, evidenceId: record.id, namespace, value }).onConflictDoNothing();
    }
  }

  if (releaseCaseId) {
    await reconcileExactRelease(db, source, releaseCaseId, input.receivedAt);
    await evaluateAndSnapshotWithDb(db, releaseCaseId, input.receivedAt);
  }

  await db.update(webhookDeliveries).set({ outcome: "normalised", releaseCaseId, processingMs: input.processingMs }).where(eq(webhookDeliveries.id, input.deliveryId));
  return { evidenceIds, releaseCaseId, replayed: Boolean(existingDelivery) };
}

export async function persistGitHubEnvelope(input: Parameters<typeof persistGitHubEnvelopeWithDb>[1]) {
  return persistGitHubEnvelopeWithDb(await getDb(), input);
}

export async function getLatestLivePassport() {
  const db = await getDb();
  const [release] = await db.select().from(releaseCases).where(eq(releaseCases.mode, "live")).orderBy(desc(releaseCases.updatedAt)).limit(1);
  return release ? readPassportWithDb(db, release) : null;
}

export async function getLivePassportById(id: string) {
  const db = await getDb();
  const [release] = await db.select().from(releaseCases).where(and(eq(releaseCases.id, id), eq(releaseCases.mode, "live"))).limit(1);
  return release ? readPassportWithDb(db, release) : null;
}

export async function listRecentWebhookEvents(limit = 30): Promise<WebhookEventSummary[]> {
  const db = await getDb();
  const rows = await db.select().from(webhookDeliveries).orderBy(desc(webhookDeliveries.receivedAt)).limit(Math.min(Math.max(limit, 1), 100));
  return rows.map((row) => ({
    id: row.id,
    eventName: row.eventName,
    action: row.action,
    repository: row.repository,
    receivedAt: row.receivedAt,
    lastReceivedAt: row.lastReceivedAt,
    attemptCount: row.attemptCount,
    outcome: row.outcome,
    signatureVerified: row.signatureVerified,
    evidenceIds: parseStringArray(row.evidenceIdsJson).length > 0 ? parseStringArray(row.evidenceIdsJson) : row.evidenceId ? [row.evidenceId] : [],
    releaseCaseId: row.releaseCaseId,
    processingMs: row.processingMs,
    payloadDigest: row.payloadDigest,
  }));
}
