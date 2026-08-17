import type { EvidenceKind, EvidenceRecord, EvidenceStatus } from "./types.ts";

const MAX_WEBHOOK_BYTES = 1_000_000;
type JsonObject = Record<string, unknown>;

export interface GitHubSourceContext {
  eventName: "pull_request" | "pull_request_review" | "workflow_run";
  action: string;
  repository: string;
  repositoryUrl?: string;
  sourceUrl?: string;
  headSha: string;
  branch?: string;
  changeRef?: string;
  changeRefSource: "body-field" | "title-token" | "none";
  pullNumber?: number;
  merged: boolean;
  observedAt: string;
  actor?: string;
  title?: string;
}

export interface NormalisedGitHubEnvelope {
  records: EvidenceRecord[];
  source: GitHubSourceContext;
}

function object(value: unknown, field: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError(`${field} must be an object.`);
  return value as JsonObject;
}

function string(value: unknown, field: string) {
  if (typeof value !== "string" || value.length === 0) throw new TypeError(`${field} must be a non-empty string.`);
  return value;
}

function number(value: unknown, field: string) {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new TypeError(`${field} must be an integer.`);
  return value;
}

function optionalString(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function unique(values: Array<string | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function titleChangeReference(value?: string) {
  return value?.match(/\b[A-Z][A-Z0-9]+-\d+\b/)?.[0];
}

export function extractChangeReference(title?: string, body?: string) {
  const bodyMatch = body?.match(/^\s*Change-Ref\s*:\s*([A-Z][A-Z0-9]+-\d+)\s*$/im)?.[1];
  if (bodyMatch) return { value: bodyMatch, source: "body-field" as const };
  const titleMatch = titleChangeReference(title);
  if (titleMatch) return { value: titleMatch, source: "title-token" as const };
  return { value: undefined, source: "none" as const };
}

export function assertWebhookSize(body: string) {
  if (new TextEncoder().encode(body).byteLength > MAX_WEBHOOK_BYTES) throw new RangeError("Webhook body exceeds the 1 MB processing limit.");
}

export async function verifyGitHubSignature(secret: string, body: string, signatureHeader: string | null) {
  if (!/^sha256=[0-9a-f]{64}$/i.test(signatureHeader ?? "")) return false;
  const signature = (signatureHeader as string).slice(7).match(/.{2}/g)?.map((part) => Number.parseInt(part, 16));
  if (!signature || signature.length !== 32) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, new Uint8Array(signature), new TextEncoder().encode(body));
}

function normalisePullRequest(payload: JsonObject): NormalisedGitHubEnvelope | null {
  const action = string(payload.action, "action");
  if (!new Set(["closed", "reopened", "synchronize"]).has(action)) return null;
  const repository = object(payload.repository, "repository");
  const pullRequest = object(payload.pull_request, "pull_request");
  const head = object(pullRequest.head, "pull_request.head");
  const user = object(pullRequest.user, "pull_request.user");
  const repositoryName = string(repository.full_name, "repository.full_name");
  const pullNumber = number(payload.number, "number");
  const sha = string(head.sha, "pull_request.head.sha");
  const title = optionalString(pullRequest.title);
  const body = optionalString(pullRequest.body);
  const change = extractChangeReference(title, body);
  const observedAt = optionalString(pullRequest.merged_at) ?? string(pullRequest.updated_at, "pull_request.updated_at");
  const actor = optionalString(user.login);
  const merged = pullRequest.merged === true;
  const sourceRef = `${repositoryName}#${pullNumber} / ${sha.slice(0, 7)}`;
  const correlationIds = unique([`PR-${pullNumber}`, sha, change.value]);
  const common = {
    sourceSystem: "GitHub",
    sourceRef,
    status: "observed" as const,
    lineage: "direct" as const,
    observedAt,
    actor,
    correlationIds,
  };

  return {
    source: {
      eventName: "pull_request",
      action,
      repository: repositoryName,
      repositoryUrl: optionalString(repository.html_url),
      sourceUrl: optionalString(pullRequest.html_url),
      headSha: sha,
      branch: optionalString(head.ref),
      changeRef: change.value,
      changeRefSource: change.source,
      pullNumber,
      merged,
      observedAt,
      actor,
      title,
    },
    records: [
      {
        ...common,
        id: `github:pull_request:merge:${repositoryName}:${pullNumber}:${sha}`,
        kind: "code",
        requirementIds: merged ? ["code.merge"] : [],
        label: "Pull-request and commit trace",
        result: merged ? "Merged pull request observed" : `Pull request ${action}`,
        detail: merged
          ? "Normalised from signed GitHub pull_request metadata. This proves the PR and exact head SHA were merged; review approval is a separate fact."
          : "The pull request event is retained as context but does not satisfy the merged-change requirement.",
      },
      {
        ...common,
        id: `github:pull_request:reference:${repositoryName}:${pullNumber}:${sha}`,
        kind: "change",
        requirementIds: change.value ? ["change.reference"] : [],
        label: "Declared change reference",
        result: change.value ? `Explicit change reference ${change.value}` : "Change reference not declared",
        status: change.value ? "observed" : "missing",
        detail: change.value
          ? `The identifier was extracted from the PR ${change.source === "body-field" ? "Change-Ref field" : "title token"}. This proves only that the reference was declared; the external change system remains authoritative for scope and approval.`
          : "No explicit Change-Ref field or title token was present. The engine records the gap instead of inferring an identifier.",
      },
    ],
  };
}

export interface WorkflowEvidenceRule {
  name: string;
  kind: EvidenceKind;
  requirementId: string;
  label: string;
}

// Demonstration allowlist. A production profile would bind immutable workflow IDs
// approved by the customer rather than accepting arbitrary names or fuzzy matches.
export const WORKFLOW_EVIDENCE_RULES: WorkflowEvidenceRule[] = [
  { name: "Regression suite", kind: "test", requirementId: "test.regression", label: "Regression workflow result" },
  { name: "CodeQL SAST", kind: "security", requirementId: "security.sast", label: "Static security workflow result" },
  { name: "OWASP ZAP DAST", kind: "security", requirementId: "security.dast", label: "Dynamic security workflow result" },
];

export function workflowClassification(name: string): WorkflowEvidenceRule | null {
  const normalized = name.trim().toLocaleLowerCase("en-AU");
  return WORKFLOW_EVIDENCE_RULES.find((rule) => rule.name.toLocaleLowerCase("en-AU") === normalized) ?? null;
}

function workflowStatus(conclusion: string): EvidenceStatus {
  if (conclusion === "success") return "passed";
  if (["failure", "timed_out", "cancelled", "action_required"].includes(conclusion)) return "failed";
  return "observed";
}

function normaliseWorkflowRun(payload: JsonObject): NormalisedGitHubEnvelope | null {
  const action = string(payload.action, "action");
  if (action !== "completed") return null;
  const repository = object(payload.repository, "repository");
  const run = object(payload.workflow_run, "workflow_run");
  const actor = object(run.actor, "workflow_run.actor");
  const repositoryName = string(repository.full_name, "repository.full_name");
  const runId = number(run.id, "workflow_run.id");
  const sha = string(run.head_sha, "workflow_run.head_sha");
  const name = string(run.name, "workflow_run.name");
  const conclusion = string(run.conclusion, "workflow_run.conclusion");
  const classification = workflowClassification(name);
  if (!classification) return null;
  const branch = optionalString(run.head_branch);
  const title = optionalString(run.display_title);
  const change = extractChangeReference(title, branch);
  const observedAt = string(run.updated_at, "workflow_run.updated_at");
  const actorLogin = optionalString(actor.login);

  return {
    source: {
      eventName: "workflow_run",
      action,
      repository: repositoryName,
      repositoryUrl: optionalString(repository.html_url),
      sourceUrl: optionalString(run.html_url),
      headSha: sha,
      branch,
      changeRef: change.value,
      changeRefSource: change.source,
      merged: false,
      observedAt,
      actor: actorLogin,
      title: name,
    },
    records: [{
      id: `github:workflow_run:${repositoryName}:${runId}:${classification.requirementId}`,
      kind: classification.kind,
      requirementIds: [classification.requirementId],
      label: classification.label,
      sourceSystem: "GitHub Actions",
      sourceRef: `${repositoryName} / run ${runId}`,
      result: `${name}: ${conclusion}`,
      status: workflowStatus(conclusion),
      lineage: "direct",
      observedAt,
      actor: actorLogin,
      correlationIds: unique([sha, branch, change.value, `RUN-${runId}`]),
      detail: "Normalised from signed GitHub workflow_run metadata. GitHub Actions remains authoritative for the run, jobs, logs and conclusion.",
    }],
  };
}

function normalisePullRequestReview(payload: JsonObject): NormalisedGitHubEnvelope | null {
  const action = string(payload.action, "action");
  if (action !== "submitted") return null;
  const repository = object(payload.repository, "repository");
  const pullRequest = object(payload.pull_request, "pull_request");
  const head = object(pullRequest.head, "pull_request.head");
  const review = object(payload.review, "review");
  const reviewer = object(review.user, "review.user");
  const state = string(review.state, "review.state").toLowerCase();
  if (!new Set(["approved", "changes_requested"]).has(state)) return null;
  const repositoryName = string(repository.full_name, "repository.full_name");
  const pullNumber = number(pullRequest.number, "pull_request.number");
  const reviewId = number(review.id, "review.id");
  const reviewedSha = string(review.commit_id, "review.commit_id");
  const observedAt = string(review.submitted_at, "review.submitted_at");
  const actor = optionalString(reviewer.login);
  const title = optionalString(pullRequest.title);
  const change = extractChangeReference(title, optionalString(pullRequest.body));

  return {
    source: {
      eventName: "pull_request_review",
      action,
      repository: repositoryName,
      repositoryUrl: optionalString(repository.html_url),
      sourceUrl: optionalString(review.html_url) ?? optionalString(pullRequest.html_url),
      headSha: reviewedSha,
      branch: optionalString(head.ref),
      changeRef: change.value,
      changeRefSource: change.source,
      pullNumber,
      merged: false,
      observedAt,
      actor,
      title,
    },
    records: [{
      id: `github:pull_request_review:${repositoryName}:${pullNumber}:${reviewId}:${reviewedSha}`,
      kind: "code",
      requirementIds: ["code.review"],
      label: "Pull-request review decision",
      sourceSystem: "GitHub",
      sourceRef: `${repositoryName}#${pullNumber} / review ${reviewId}`,
      result: state === "approved" ? "Approved review observed" : "Changes requested",
      status: state === "approved" ? "passed" : "failed",
      lineage: "direct",
      observedAt,
      actor,
      correlationIds: unique([`PR-${pullNumber}`, reviewedSha, change.value, `REVIEW-${reviewId}`]),
      detail: "Normalised from a signed GitHub pull_request_review event. The review is tied to the exact reviewed commit; later commits require their own evidence.",
    }],
  };
}

export function normaliseGitHubEnvelope(eventName: string, payload: unknown): NormalisedGitHubEnvelope | null {
  const parsed = object(payload, "payload");
  if (eventName === "pull_request") return normalisePullRequest(parsed);
  if (eventName === "pull_request_review") return normalisePullRequestReview(parsed);
  if (eventName === "workflow_run") return normaliseWorkflowRun(parsed);
  return null;
}

// Compatibility helper for callers that need a single fact. Ingestion uses the full envelope.
export function normaliseGitHubEvent(eventName: string, payload: unknown) {
  return normaliseGitHubEnvelope(eventName, payload)?.records[0] ?? null;
}
