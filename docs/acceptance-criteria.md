# Acceptance criteria

## Reviewer outcome

- [x] One reviewer question for one completed material change.
- [x] Change, code, test, security, approval, artefact, deployment and production evidence.
- [x] Source, reference, observed time and lineage are visible.
- [x] DAST is explicitly not linked.
- [x] Missing evidence is unresolved, not a failed control.
- [x] No automated approval or APRA compliance claim.
- [x] Representative data is labelled.

## Engine and ingress

- [x] Versioned profile with explicit accepted statuses.
- [x] Pure three-state evaluator with unit tests.
- [x] Raw-body HMAC verification before parsing.
- [x] Measured byte limit and narrow event validation.
- [x] Data-minimised normalisation.
- [x] Idempotent delivery and evidence writes.
- [x] Retryable persistence failure.

## Integrity and teaching

- [x] Canonical SHA-256 export, explicitly unsigned.
- [x] Architecture, threat model, ADR and build guide.
- [x] In-product 12-chapter engineering walkthrough.
- [x] Final lint, unit, worker build and rendered output tests pass.
- [x] Desktop reviewer filters, guide anchors and navigation are visually inspected.
- [x] Responsive breakpoints cover tablet and mobile layouts in source.

## Live evidence milestone

- [x] One merged pull request produces separate merged-commit and declared-reference facts.
- [x] Review approval is accepted only from `pull_request_review` and tied to the exact reviewed commit.
- [x] A declared change reference does not satisfy approved change scope.
- [x] A release is assembled only when repository, PR, SHA and explicit `Change-Ref` exist.
- [x] Completed workflows classify only through an exact test/SAST/DAST allowlist.
- [x] Unknown, artefact-named or deployment-named workflows do not satisfy assurance requirements.
- [x] Workflow evidence attaches only on exact repository + head SHA correlation.
- [x] Evaluation snapshots retain profile version, evidence IDs, result and digest.
- [x] Completed duplicates do not create facts or snapshots; conflicting delivery bytes return `409`.
- [x] Out-of-order review and workflow deliveries reconcile after the exact merged SHA arrives.
- [x] Live and representative modes are visibly distinct.
- [x] Empty live state says it is waiting; it never fabricates a release.
- [x] Event Inspector retains safe metadata and excludes raw payloads.
- [x] Signed fixture replay is reproducible without storing the secret.
- [x] A standalone GitHub demo-service template can produce actual PR and CI evidence.
