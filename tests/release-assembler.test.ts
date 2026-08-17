import assert from "node:assert/strict";
import test from "node:test";
import { assembleLivePassport, liveReleaseCaseId } from "../app/lib/evidence/assemble.ts";
import { evaluatePassport } from "../app/lib/evidence/evaluate.ts";
import type { EvidenceRecord } from "../app/lib/evidence/types.ts";

const codeFact: EvidenceRecord = {
  id: "evidence-code",
  kind: "code",
  requirementIds: ["code.review"],
  label: "Code trace",
  sourceSystem: "GitHub",
  sourceRef: "demo/payments#17",
  result: "Merged",
  status: "observed",
  lineage: "direct",
  observedAt: "2026-08-17T02:18:00Z",
  correlationIds: ["PR-17", "abcdef123456", "LOC-1942"],
  detail: "Source-linked fact.",
};

test("assembles a stable live release identity from repository and pull request", () => {
  const passport = assembleLivePassport({ repository: "demo/payments-api", pullNumber: 17, headSha: "abcdef123456", changeRef: "LOC-1942", occurredAt: "2026-08-17T02:18:00Z", title: "LOC-1942 safer classifier", actor: "engineer" }, [codeFact]);
  assert.equal(passport.id, liveReleaseCaseId("demo/payments-api", 17));
  assert.equal(passport.application, "payments-api");
  assert.equal(passport.commitSha, "abcdef123456");
  assert.equal(passport.changeRef, "LOC-1942");
  assert.equal(passport.evidence[0], codeFact);
});

test("keeps missing requirements unresolved instead of inferring success", () => {
  const passport = assembleLivePassport({ repository: "demo/payments-api", pullNumber: 17, headSha: "abcdef123456", changeRef: "LOC-1942", occurredAt: "2026-08-17T02:18:00Z" }, [codeFact]);
  const evaluation = evaluatePassport(passport, "2026-08-17T02:19:00Z");
  assert.equal(evaluation.satisfied, 1);
  assert.equal(evaluation.unresolved, passport.profile.requirements.length - 1);
  assert.equal(evaluation.status, "human_decision_required");
});
