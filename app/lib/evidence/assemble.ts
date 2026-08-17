import { defaultAssuranceProfile } from "./sample.ts";
import type { EvidenceRecord, ReleasePassport } from "./types.ts";

export interface LiveReleaseSource {
  repository: string;
  pullNumber: number;
  headSha: string;
  changeRef: string;
  occurredAt: string;
  title?: string;
  actor?: string;
}

export function liveReleaseCaseId(repository: string, pullNumber: number) {
  return `github:${repository}:pr:${pullNumber}`;
}

export function assembleLivePassport(source: LiveReleaseSource, evidence: EvidenceRecord[]): ReleasePassport {
  const application = source.repository.split("/").at(-1) ?? source.repository;
  return {
    id: liveReleaseCaseId(source.repository, source.pullNumber),
    title: source.title ?? `${application} — merged change`,
    application,
    environment: "Release candidate",
    releaseVersion: `sha-${source.headSha.slice(0, 7)}`,
    commitSha: source.headSha,
    changeRef: source.changeRef,
    occurredAt: source.occurredAt,
    owner: source.actor ?? "Repository maintainers",
    materiality: "Materiality requires human classification.",
    reviewQuestion: "Can the reviewer form a defensible view of this change from the evidence that has actually arrived?",
    purpose: source.title ?? "Purpose declared in the source pull request.",
    profile: defaultAssuranceProfile,
    evidence,
  };
}
