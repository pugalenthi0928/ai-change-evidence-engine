import assert from "node:assert/strict";
import test from "node:test";
import { extractChangeReference, normaliseGitHubEnvelope, normaliseGitHubEvent, verifyGitHubSignature, workflowClassification } from "../app/lib/evidence/github.ts";

async function signature(secret: string, body: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return `sha256=${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

test("verifies the exact GitHub webhook body", async () => {
  const secret = "test-secret"; const body = JSON.stringify({ action: "completed", id: 42 }); const header = await signature(secret, body);
  assert.equal(await verifyGitHubSignature(secret, body, header), true);
  assert.equal(await verifyGitHubSignature(secret, `${body} `, header), false);
  assert.equal(await verifyGitHubSignature(secret, body, "sha256=bad"), false);
});

test("separates a merged-commit fact from a declared change reference without retaining the raw body", () => {
  const envelope = normaliseGitHubEnvelope("pull_request", { action: "closed", number: 882, repository: { full_name: "demo/payments-api", html_url: "https://github.com/demo/payments-api" }, pull_request: { title: "Update classifier", body: "Change-Ref: LOC-1942\n\nSensitive long-form context that is not copied", merged: true, merged_at: "2026-08-17T02:18:00Z", updated_at: "2026-08-17T02:18:00Z", html_url: "https://github.com/demo/payments-api/pull/882", head: { sha: "8f32e71abcd", ref: "loc-1942-classifier" }, user: { login: "engineer" } } });
  assert.ok(envelope);
  assert.deepEqual(envelope.records.map((record) => record.kind), ["code", "change"]);
  assert.equal(envelope.source.changeRef, "LOC-1942");
  assert.equal(envelope.source.changeRefSource, "body-field");
  assert.deepEqual(envelope.records[0].requirementIds, ["code.merge"]);
  assert.deepEqual(envelope.records[1].requirementIds, ["change.reference"]);
  assert.ok(envelope.records.every((record) => !record.requirementIds.includes("change.scope") && !record.requirementIds.includes("code.review")));
  assert.ok(envelope.records.every((record) => record.correlationIds.includes("LOC-1942")));
  assert.doesNotMatch(JSON.stringify(envelope), /Sensitive long-form context/);
});

test("maps failed workflows to failed evidence", () => {
  const evidence = normaliseGitHubEvent("workflow_run", { action: "completed", repository: { full_name: "demo/payments-api" }, workflow_run: { id: 14591, name: "Regression suite", conclusion: "failure", head_sha: "8f32e71abcd", head_branch: "LOC-1942-classifier", display_title: "LOC-1942 regression", updated_at: "2026-08-17T03:07:00Z", actor: { login: "github-actions" } } });
  assert.ok(evidence); assert.equal(evidence.kind, "test"); assert.equal(evidence.status, "failed");
});

test("requires an explicit change reference and records the absence", () => {
  assert.deepEqual(extractChangeReference("Improve copy", "No structured identifier"), { value: undefined, source: "none" });
  const envelope = normaliseGitHubEnvelope("pull_request", { action: "closed", number: 9, repository: { full_name: "demo/service" }, pull_request: { title: "Improve copy", body: "No structured identifier", merged: true, merged_at: "2026-08-17T02:18:00Z", updated_at: "2026-08-17T02:18:00Z", head: { sha: "abcdef123456" }, user: { login: "engineer" } } });
  assert.ok(envelope);
  assert.equal(envelope.records.find((record) => record.kind === "change")?.status, "missing");
});

test("uses an exact workflow allowlist and rejects plausible but unapproved names", () => {
  assert.equal(workflowClassification("CodeQL SAST")?.requirementId, "security.sast");
  assert.equal(workflowClassification("OWASP ZAP DAST")?.requirementId, "security.dast");
  assert.equal(workflowClassification("Regression suite")?.requirementId, "test.regression");
  assert.equal(workflowClassification("Documentation build"), null);
  assert.equal(workflowClassification("Regression suite backup"), null);
  assert.equal(workflowClassification("Build artifact provenance"), null);
  assert.equal(workflowClassification("Deploy to production"), null);
  assert.equal(workflowClassification("Post-deploy smoke"), null);
});

test("normalises an approved review only for the exact reviewed commit", () => {
  const envelope = normaliseGitHubEnvelope("pull_request_review", {
    action: "submitted",
    repository: { full_name: "demo/payments-api", html_url: "https://github.com/demo/payments-api" },
    pull_request: { number: 882, title: "LOC-1942 update classifier", body: "Change-Ref: LOC-1942", html_url: "https://github.com/demo/payments-api/pull/882", head: { sha: "newer-sha", ref: "loc-1942-classifier" } },
    review: { id: 77, state: "approved", commit_id: "8f32e71abcd", submitted_at: "2026-08-17T02:10:00Z", html_url: "https://github.com/demo/payments-api/pull/882#review-77", user: { login: "reviewer" } },
  });
  assert.ok(envelope);
  assert.equal(envelope.source.headSha, "8f32e71abcd");
  assert.deepEqual(envelope.records[0].requirementIds, ["code.review"]);
  assert.equal(envelope.records[0].status, "passed");
});

test("ignores events outside the configured scope", () => {
  assert.equal(normaliseGitHubEvent("issues", { action: "opened" }), null);
  assert.equal(normaliseGitHubEvent("workflow_run", { action: "requested" }), null);
  assert.equal(normaliseGitHubEvent("workflow_run", { action: "completed", repository: { full_name: "demo/payments-api" }, workflow_run: { id: 1, name: "Documentation build", conclusion: "success", head_sha: "abc", updated_at: "2026-08-17T03:07:00Z", actor: { login: "github-actions" } } }), null);
});
