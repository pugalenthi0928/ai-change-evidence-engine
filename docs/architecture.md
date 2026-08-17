# Architecture

## Goal and invariant

Produce a review-ready, source-linked trace for one completed material change.
The invariant is: **no automated component may convert missing or ambiguous
evidence into an approval or compliance conclusion.**

```mermaid
flowchart TD
    A[Authoritative source] -->|signed event| B[Ingress boundary]
    B --> C[Normalised evidence]
    C --> D[Explicit evidence keys]
    D --> E[(D1 evidence store)]
    E --> F[Release assembler]
    F --> H[Versioned profile + snapshot]
    H --> I[Reviewer passport]
    I --> G[Human decision]
```

## Component responsibilities

| Component | Owns | Must not own |
| --- | --- | --- |
| GitHub adapter | signature verification, validation, translation | source authority or policy |
| Evidence store | normalised facts and delivery history | raw source payloads or compliance verdicts |
| Release assembler | repository + PR + exact SHA correlation | fuzzy or probabilistic joins |
| Assurance profile | expected evidence and accepted statuses | source facts |
| Evaluator | deterministic three-state matching | human judgement |
| Snapshot store | profile version, evidence IDs, result and digest | proof of upstream truth |
| Reviewer UI | provenance, gaps and rule reasons | automatic approval |
| Export | reproducible envelope and digest | source authentication |

## Request flow

1. Reject missing configuration, oversized bodies and missing GitHub headers.
2. Verify the HMAC over the exact raw body.
3. Parse JSON and validate only supported event fields.
4. Translate one delivery into claim-specific facts; merge, review and approved scope remain distinct.
5. Persist stable correlation keys such as repository, PR, commit and workflow.
6. Create a release case only for a merged PR with an explicit `Change-Ref`.
7. Attach only exact-allowlisted workflow evidence when repository and exact head SHA match.
8. Evaluate the versioned profile and store a digest-bearing snapshot.
9. Present the record, its lineage and the reason for its outcome.

## Failure semantics

| Failure | Behaviour |
| --- | --- |
| secret missing | `503`; no parsing or persistence |
| signature invalid | `401`; no parsing or persistence |
| body too large | `413` |
| invalid supported payload | `422` |
| unsupported event/action | `202`; acknowledged and ignored |
| D1 unavailable | `503`; sender may retry |
| required evidence absent | visible `incomplete`; never pass/fail |

## Read models and honesty boundary

The workspace defaults to a labelled representative fixture so a recruiter can
inspect the complete target experience without setup. The Live tab reads the
latest D1-assembled release or shows an explicit waiting state. The Event
Inspector exposes safe delivery metadata, not raw source payloads.

This is a working source-linked demonstration, not a production bank service.
Tenant identity, authorisation, reconciliation, operational controls and
customer-owned profiles remain pilot gates.
