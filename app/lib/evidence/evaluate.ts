import type { EvidenceRecord, PassportEvaluation, ReleasePassport, RequirementEvaluation } from "./types.ts";

function findEvidence(requirementId: string, evidence: EvidenceRecord[]) {
  return evidence.find((record) => record.requirementIds.includes(requirementId));
}

export function evaluatePassport(passport: ReleasePassport, evaluatedAt = "2026-08-17T08:14:00+10:00"): PassportEvaluation {
  const requirements: RequirementEvaluation[] = passport.profile.requirements.map((requirement) => {
    const evidence = findEvidence(requirement.id, passport.evidence);

    if (!evidence || evidence.status === "missing") {
      return { requirement, evidence, outcome: "incomplete", reason: "No source-linked record was matched to this requirement.", determinedBy: "deterministic-rule" };
    }
    if (!requirement.acceptedStatuses.includes(evidence.status)) {
      return { requirement, evidence, outcome: "attention", reason: `The observed source result is ${evidence.status}; a human must interpret its effect on the release decision.`, determinedBy: "deterministic-rule" };
    }
    return { requirement, evidence, outcome: "satisfied", reason: "A source-linked record matched the requirement and its observed status.", determinedBy: "deterministic-rule" };
  });

  const satisfied = requirements.filter((item) => item.outcome === "satisfied").length;
  const unresolved = requirements.length - satisfied;
  return {
    status: unresolved === 0 ? "ready_for_human_review" : "human_decision_required",
    evaluatedAt,
    satisfied,
    expected: requirements.length,
    coveragePercent: Math.round((satisfied / requirements.length) * 100),
    directEvidence: passport.evidence.filter((item) => item.lineage === "direct").length,
    derivedEvidence: passport.evidence.filter((item) => item.lineage === "derived").length,
    assertedEvidence: passport.evidence.filter((item) => item.lineage === "asserted").length,
    unresolved,
    requirements,
  };
}
