import assert from "node:assert/strict";
import test from "node:test";
import { evaluatePassport } from "../app/lib/evidence/evaluate.ts";
import { representativePassport } from "../app/lib/evidence/sample.ts";
import type { ReleasePassport } from "../app/lib/evidence/types.ts";

test("the representative passport exposes one unresolved requirement", () => {
  const evaluation = evaluatePassport(representativePassport);
  assert.equal(evaluation.status, "human_decision_required");
  assert.equal(evaluation.satisfied, 10);
  assert.equal(evaluation.expected, 11);
  assert.equal(evaluation.unresolved, 1);
  assert.equal(evaluation.coveragePercent, 91);
  assert.equal(evaluation.requirements.find((item) => item.requirement.id === "security.dast")?.outcome, "incomplete");
});

test("an unacceptable source result requires attention", () => {
  const passport = structuredClone(representativePassport) as ReleasePassport;
  const regression = passport.evidence.find((record) => record.requirementIds.includes("test.regression"));
  assert.ok(regression); regression.status = "failed";
  const result = evaluatePassport(passport).requirements.find((item) => item.requirement.id === "test.regression");
  assert.equal(result?.outcome, "attention");
  assert.match(result?.reason ?? "", /human must interpret/i);
});

test("complete accepted evidence is review-ready, never auto-approved", () => {
  const passport = structuredClone(representativePassport) as ReleasePassport;
  passport.evidence.push({ id: "ev-dast-test", kind: "security", requirementIds: ["security.dast"], label: "Dynamic security analysis", sourceSystem: "DAST", sourceRef: "Scan #test", result: "Passed", status: "passed", lineage: "direct", observedAt: "2026-08-17T13:12:00+10:00", correlationIds: ["8f32e71"], detail: "Test record." });
  const evaluation = evaluatePassport(passport);
  assert.equal(evaluation.status, "ready_for_human_review");
  assert.equal(evaluation.unresolved, 0);
});
