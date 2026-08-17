export type EvidenceKind = "change" | "code" | "test" | "security" | "approval" | "artifact" | "deployment" | "production";
export type EvidenceStatus = "observed" | "passed" | "failed" | "missing" | "stale" | "conflict";
export type EvidenceLineage = "direct" | "derived" | "asserted";

export interface EvidenceRecord {
  id: string;
  kind: EvidenceKind;
  requirementIds: string[];
  label: string;
  sourceSystem: string;
  sourceRef: string;
  result: string;
  status: EvidenceStatus;
  lineage: EvidenceLineage;
  observedAt: string;
  actor?: string;
  correlationIds: string[];
  detail: string;
}

export interface AssuranceRequirement {
  id: string;
  kind: EvidenceKind;
  label: string;
  description: string;
  severity: "required" | "advisory";
  acceptedStatuses: EvidenceStatus[];
}

export interface AssuranceProfile {
  id: string;
  name: string;
  version: string;
  owner: string;
  requirements: AssuranceRequirement[];
}

export interface ReleasePassport {
  id: string;
  title: string;
  application: string;
  environment: string;
  releaseVersion: string;
  commitSha: string;
  changeRef: string;
  occurredAt: string;
  owner: string;
  materiality: string;
  reviewQuestion: string;
  purpose: string;
  profile: AssuranceProfile;
  evidence: EvidenceRecord[];
}

export type RequirementOutcome = "satisfied" | "incomplete" | "attention";

export interface RequirementEvaluation {
  requirement: AssuranceRequirement;
  outcome: RequirementOutcome;
  evidence?: EvidenceRecord;
  reason: string;
  determinedBy: "deterministic-rule";
}

export type PassportReviewStatus = "ready_for_human_review" | "human_decision_required";

export interface PassportEvaluation {
  status: PassportReviewStatus;
  evaluatedAt: string;
  satisfied: number;
  expected: number;
  coveragePercent: number;
  directEvidence: number;
  derivedEvidence: number;
  assertedEvidence: number;
  unresolved: number;
  requirements: RequirementEvaluation[];
}
