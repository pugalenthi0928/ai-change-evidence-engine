import { createHmac, randomUUID } from "node:crypto";

const endpoint = process.env.EVIDENCE_ENGINE_WEBHOOK_URL;
const secret = process.env.GITHUB_WEBHOOK_SECRET;
const repository = process.env.FIXTURE_REPOSITORY ?? "change-evidence-demo/payments-api";
const sha = process.env.FIXTURE_HEAD_SHA ?? "8f32e71abcde0123456789abcdef0123456789ab";
const changeRef = process.env.FIXTURE_CHANGE_REF ?? "LOC-1942";
const pullNumber = Number(process.env.FIXTURE_PULL_NUMBER ?? "17");

if (!endpoint || !secret) {
  console.error("Set EVIDENCE_ENGINE_WEBHOOK_URL and GITHUB_WEBHOOK_SECRET. The secret is read from the environment and is never written to disk.");
  process.exit(1);
}

async function deliver(eventName, payload) {
  const body = JSON.stringify(payload);
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-github-delivery": randomUUID(),
      "x-github-event": eventName,
      "x-hub-signature-256": signature,
    },
    body,
  });
  const result = await response.json();
  console.log(`${eventName}:${payload.action} -> ${response.status}`, result);
  if (!response.ok) process.exitCode = 1;
}

const now = new Date().toISOString();
const pullRequest = {
  number: pullNumber,
  title: `${changeRef} — add transparent payment-risk explanation`,
  body: `Change-Ref: ${changeRef}\n\nSynthetic fixture: no sensitive context.`,
  merged: true,
  merged_at: now,
  updated_at: now,
  html_url: `https://github.com/${repository}/pull/${pullNumber}`,
  head: { sha, ref: `${changeRef.toLowerCase()}-risk-explanation` },
  user: { login: "portfolio-engineer" },
};

// Deliberately deliver review and CI evidence before the merge anchor. The
// repository must reconcile them later using repository + exact commit SHA.
await deliver("pull_request_review", {
  action: "submitted",
  repository: { full_name: repository, html_url: `https://github.com/${repository}` },
  pull_request: pullRequest,
  review: { id: 21001, state: "approved", commit_id: sha, submitted_at: now, html_url: `${pullRequest.html_url}#pullrequestreview-21001`, user: { login: "portfolio-reviewer" } },
});

const workflows = [
  [31001, "Regression suite", "success"],
  [31002, "CodeQL SAST", "success"],
  [31003, "OWASP ZAP DAST", "failure"],
  // These plausible names are intentionally outside the allowlist and must
  // not become artifact, deployment or production-verification evidence.
  [31004, "Build artifact provenance", "success"],
  [31005, "Deploy to production", "success"],
  [31006, "Post-deploy smoke", "success"],
];

for (const [id, name, conclusion] of workflows) {
  await deliver("workflow_run", {
    action: "completed",
    repository: { full_name: repository, html_url: `https://github.com/${repository}` },
    workflow_run: {
      id,
      name,
      conclusion,
      head_sha: sha,
      head_branch: `${changeRef.toLowerCase()}-risk-explanation`,
      display_title: `${changeRef} ${name}`,
      updated_at: new Date().toISOString(),
      html_url: `https://github.com/${repository}/actions/runs/${id}`,
      actor: { login: "github-actions" },
    },
  });
}

await deliver("pull_request", {
  action: "closed",
  number: pullNumber,
  repository: { full_name: repository, html_url: `https://github.com/${repository}` },
  pull_request: pullRequest,
});
