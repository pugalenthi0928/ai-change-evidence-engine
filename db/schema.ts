import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const releaseCases = sqliteTable("release_cases", {
  id: text("id").primaryKey(), title: text("title").notNull(), application: text("application").notNull(),
  environment: text("environment").notNull(), releaseVersion: text("release_version").notNull(), commitSha: text("commit_sha").notNull(),
  changeRef: text("change_ref").notNull(), profileId: text("profile_id").notNull(), occurredAt: text("occurred_at").notNull(),
  mode: text("mode").notNull().default("live"), sourceRepository: text("source_repository"), sourcePullRequest: integer("source_pull_request"),
  owner: text("owner").notNull().default("Repository maintainers"), purpose: text("purpose").notNull().default("Purpose declared in the source pull request."),
  materiality: text("materiality").notNull().default("Materiality requires human classification."),
  reviewQuestion: text("review_question").notNull().default("Can the reviewer form a defensible view from the linked source evidence?"),
  profileJson: text("profile_json"), reviewStatus: text("review_status").notNull().default("human_decision_required"), lastEvaluatedAt: text("last_evaluated_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("release_repository_sha_idx").on(table.sourceRepository, table.commitSha)]);

export const evidenceRecords = sqliteTable("evidence_records", {
  id: text("id").primaryKey(), releaseCaseId: text("release_case_id").references(() => releaseCases.id), kind: text("kind").notNull(),
  requirementIdsJson: text("requirement_ids_json").notNull(), label: text("label").notNull(), sourceSystem: text("source_system").notNull(),
  sourceRef: text("source_ref").notNull(), result: text("result").notNull(), status: text("status").notNull(), lineage: text("lineage").notNull(),
  observedAt: text("observed_at").notNull(), actor: text("actor"), correlationIdsJson: text("correlation_ids_json").notNull(),
  detail: text("detail").notNull(), deliveryId: text("delivery_id"), payloadDigest: text("payload_digest"), eventAction: text("event_action"),
  sourceRepository: text("source_repository"), sourceUrl: text("source_url"), headSha: text("head_sha"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
  index("evidence_release_case_idx").on(table.releaseCaseId), index("evidence_delivery_idx").on(table.deliveryId),
  index("evidence_repository_sha_idx").on(table.sourceRepository, table.headSha),
]);

export const webhookDeliveries = sqliteTable("webhook_deliveries", {
  id: text("id").primaryKey(), provider: text("provider").notNull(), eventName: text("event_name").notNull(),
  receivedAt: text("received_at").notNull(), outcome: text("outcome").notNull(), evidenceId: text("evidence_id"),
  lastReceivedAt: text("last_received_at"), attemptCount: integer("attempt_count").notNull().default(1),
  action: text("action"), repository: text("repository"), payloadDigest: text("payload_digest"),
  signatureVerified: integer("signature_verified", { mode: "boolean" }).notNull().default(false), evidenceIdsJson: text("evidence_ids_json"),
  releaseCaseId: text("release_case_id").references(() => releaseCases.id), processingMs: integer("processing_ms"),
});

export const evidenceKeys = sqliteTable("evidence_keys", {
  id: text("id").primaryKey(), evidenceId: text("evidence_id").notNull().references(() => evidenceRecords.id),
  namespace: text("namespace").notNull(), value: text("value").notNull(), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("evidence_key_lookup_idx").on(table.namespace, table.value), index("evidence_key_record_idx").on(table.evidenceId)]);

export const evaluationSnapshots = sqliteTable("evaluation_snapshots", {
  id: text("id").primaryKey(), releaseCaseId: text("release_case_id").notNull().references(() => releaseCases.id),
  profileId: text("profile_id").notNull(), profileVersion: text("profile_version").notNull(), status: text("status").notNull(),
  resultsJson: text("results_json").notNull(), evidenceIdsJson: text("evidence_ids_json").notNull(), digest: text("digest").notNull(),
  evaluatedAt: text("evaluated_at").notNull(),
}, (table) => [index("snapshot_release_idx").on(table.releaseCaseId, table.evaluatedAt)]);
