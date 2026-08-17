# Build guide: AI Change Evidence Engine

This guide teaches the system in the order its engineering ideas depend on one
another. Do not begin with the database or the dashboard. Begin with the decision.

## Before chapter 1: the mental framework

> Software is state being changed through interfaces while preserving rules,
> despite failures.

Apply that sentence to the AI Change Evidence Engine:

| Framework term | Evidence Engine meaning |
| --- | --- |
| State | Release cases, evidence records, delivery records, profile versions |
| Interfaces | GitHub webhook, passport API, export API, reviewer controls |
| Rules | Signature verification, event validation, profile requirements, accepted statuses |
| Failures | Retries, missing records, invalid signatures, D1 outage, ambiguous correlation |

The job of the engineer is not “write a dashboard.” It is to make sure an
untrusted source event can change evidence state only through a safe interface,
without breaking provenance or the human-review rule, even when delivery fails.

---

## 1. Start with the decision

**Question:** What human decision are we improving?

- Actor: a named second-line technology-risk reviewer.
- Object: one completed material AI-assisted software change.
- Friction: evidence is spread across change, source, CI, scanner, registry,
  deployment and monitoring systems.
- Desired outcome: a reviewer can form a defensible view faster.

This yields the product boundary:

```text
The engine presents connected evidence.
The source systems remain authoritative.
The human makes the decision.
```

Why this matters: without a precise decision, the schema grows into a generic
“governance platform” and the interface becomes a collection of charts.

**Inspect:** `app/lib/evidence/sample.ts` and the `reviewQuestion` field.

**Exercise:** Rewrite the reviewer question for a different domain, such as a
medical-device release. Notice which evidence requirements change and which
domain fields remain stable.

---

## 2. Define the domain contract

**Question:** What must remain meaningful regardless of the source system?

`app/lib/evidence/types.ts` defines four central objects:

1. `EvidenceRecord`: one source-linked fact.
2. `AssuranceRequirement`: one expected evidence condition.
3. `AssuranceProfile`: a versioned set of requirements owned by the reviewer.
4. `ReleasePassport`: one change plus its profile and collected evidence.

Important evidence fields:

- `sourceSystem` and `sourceRef` preserve provenance;
- `observedAt` distinguishes event time from ingestion time;
- `correlationIds` provide explicit joins;
- `lineage` says whether the fact is direct, derived or asserted;
- `requirementIds` make matching explicit rather than guessed.

The TypeScript interfaces are not just editor help. They are the common language
used by adapters, policy, persistence, APIs, UI and tests.

**Exercise:** Add a new evidence kind on paper. Identify every place that should
compile differently. That is the value of a shared contract.

---

## 3. Separate facts from policy

Evidence says what a source reported. Policy says what a reviewer expects.
Combining them would rewrite history every time a policy changes.

Example:

```ts
{
  id: "security.dast",
  severity: "required",
  acceptedStatuses: ["passed"]
}
```

The profile has an ID, version and owner. In a production design, a change under
review must keep the exact profile version used for that evaluation.

**Invariant:** the evidence record never claims “the control passed.” It says
“the source reported status X.” The policy decides whether X satisfies a
particular requirement.

**Inspect:** `representativePassport.profile` in `app/lib/evidence/sample.ts`.

---

## 4. Build the pure policy engine

`evaluatePassport` is a pure function:

```text
(passport, evaluation time) -> evaluation
```

It performs no I/O. That gives us determinism, replayability and simple tests.

The decision table is intentionally small:

| Evidence state | Requirement outcome |
| --- | --- |
| no matching record | `incomplete` |
| explicit `missing` | `incomplete` |
| status is accepted | `satisfied` |
| status is not accepted | `attention` |

Overall state:

```text
any unresolved requirement -> human_decision_required
none unresolved            -> ready_for_human_review
```

Notice what never appears: `approved`. Complete evidence still goes to a human.

**Inspect:** `app/lib/evidence/evaluate.ts` and
`tests/evidence-policy.test.ts`.

**Exercise:** Change the regression status in a cloned passport to `failed`.
Predict the output before running the test.

---

## 5. Treat the webhook as an untrusted boundary

GitHub sends bytes over the internet. The safe order is:

```text
raw request
  -> declared + measured byte limit
  -> HMAC verification over exact raw bytes
  -> JSON parsing
  -> supported-field validation
  -> normalisation
  -> persistence
```

Why verify before parsing? GitHub signs the byte sequence, not the JavaScript
object created from it. Parsing and re-serialising may change whitespace or key
order, producing different bytes.

The implementation uses Web Crypto `HMAC` verification. The secret is runtime
configuration. If it is absent, the endpoint fails closed with `503`.

**Inspect:** `verifyGitHubSignature` in `app/lib/evidence/github.ts` and the
ordering inside `app/api/webhooks/github/route.ts`.

**Abuse test:** `tests/github-normaliser.test.ts` proves that adding one space to
the body invalidates the original signature.

---

## 6. Normalise only valuable events

An adapter should translate, not duplicate, an upstream platform.

This slice supports:

- a merged `pull_request` -> separate merged-commit and declared-reference facts;
- an approved or changes-requested `pull_request_review` -> a review fact tied
  to the exact reviewed commit;
- completed, exactly allowlisted `workflow_run` events -> regression, SAST or
  DAST facts.

One delivery can produce multiple facts. A merged PR proves that a code event
occurred and may carry a declared change reference; it does not prove review
approval or approved external scope. Those are different claims and therefore
different records or visible gaps.

Unsupported actions return `202` and are ignored. The adapter retains only the
minimum metadata necessary to review the change. Raw pull-request bodies, logs
and code are not persisted.

External values are mapped into internal vocabulary:

```text
GitHub conclusion success -> passed
failure/cancel/timeout     -> failed
other completed result     -> observed
```

An unknown workflow name is ignored even when its conclusion is successful.
Artefact identity requires an immutable digest; deployment requires a target
and artefact; production verification requires an actual observed outcome.
Workflow-name similarity cannot satisfy those requirements.

**Inspect:** `normalisePullRequest`, `normalisePullRequestReview`,
`normaliseWorkflowRun` and
`workflowStatus` in `app/lib/evidence/github.ts`.

---

## 7. Make retries idempotent

Webhooks are delivered at least once, not exactly once. A timeout can occur after
the database writes but before GitHub receives the response. GitHub then retries.

The schema and repository make this ordinary:

- GitHub delivery ID is the `webhook_deliveries` primary key;
- stable source-derived evidence ID is the `evidence_records` primary key;
- a delivery first enters `processing`, so a partial write can safely resume;
- delivery and evidence writes use stable conflict targets;
- evaluation time derives from source event time, not retry time;
- evaluation snapshot IDs derive from canonical state content;
- a completed duplicate updates attempt metadata without duplicating facts;
- reusing a delivery ID for different bytes is rejected with `409`.

Running the same event twice converges on the same state. That property is
idempotency.

**Inspect:** `db/schema.ts`, `db/evidence-repository.ts` and the generated SQL in
`drizzle/`.

**Failure reasoning:** if D1 is unavailable, return `503`. A successful-looking
`202` would tell GitHub not to retry and could silently lose evidence.

---

## 8. Correlate with explicit identifiers

The engine creates a trace through shared IDs:

```text
LOC-1942 <-> PR-882 <-> commit 8f32e71
commit 8f32e71 <-> REVIEW-4731
commit 8f32e71 <-> allowlisted workflow RUN-14591
```

`evidence_keys` stores typed keys such as `commit_sha`, `pull_request`,
`workflow_run` and `change_ref`. A live release is created only from a merged PR
with an explicit change reference. Workflow evidence attaches only when both the
repository and exact head SHA match. Records that arrive before their merged PR
can be reconciled once that release anchor exists, including their delivery
records in the Event Inspector.

**Rule:** never “helpfully” infer a link when the identifier is absent. False
certainty is worse than an explicit incomplete state in assurance software.

---

## 9. Design the reviewer interface

The UI order matches the reviewer's cognitive task:

1. What change am I looking at?
2. What decision am I trying to make?
3. How complete is the evidence?
4. Which requirement is unresolved?
5. Where did each fact come from?
6. Why did the engine assign this status?

The DAST gap is prominent by design. A single aggregate score would hide what
the reviewer needs to investigate.

**Inspect:** `app/lib/evidence/assemble.ts`, `db/evidence-repository.ts` and
`app/components/passport-workspace.tsx`.

**Interaction:** choose `Incomplete`, select the DAST row, and read the reason.
Then choose `Matched` and compare a direct record with a derived record.

---

## 10. Understand digest versus signature

JSON object key order can vary. `canonicalJson` sorts object keys recursively so
the same logical envelope produces the same bytes. Those bytes are hashed with
SHA-256.

```text
evidence envelope -> canonical bytes -> SHA-256 -> digest
```

The digest can detect a change. It cannot say who created the document or
whether the source facts were authentic. Therefore the export says
`unsigned_representative_export`.

Production signing would require:

- asymmetric keys in managed key infrastructure;
- signer identity and key rotation;
- an append-only issuance/audit model;
- an independent verifier;
- revocation and incident procedures.

**Inspect:** `app/lib/evidence/canonical.ts`, `export.ts` and
`tests/integrity-export.test.ts`.

---

## 11. Test semantics, security and output

The unit suite targets failure cases that could mislead a reviewer:

- missing evidence remains incomplete;
- failed evidence requires attention;
- complete evidence is review-ready, not approved;
- changed webhook bytes fail HMAC verification;
- raw source text is not retained by the normaliser;
- failed workflows do not become passing evidence;
- canonical JSON is stable;
- changed evidence changes the export digest.

The final project test also builds the Worker artifact and checks server-rendered
product text. Visual QA then exercises the mode switch, empty live state, Event
Inspector, filters, navigation and responsive layout.

---

## 12. Separate demonstration from production

Implemented code is not the same as an operated bank service.

Before a live pilot, define:

- identity, roles, tenant isolation and segregation of duties;
- approved connector permissions and source reconciliation;
- retention, deletion, residency, backup and restore;
- encryption and key ownership;
- monitoring, alerting, incident response and SLOs;
- production signing and independent verification;
- legal, risk and customer acceptance of product claims.

Read `docs/threat-model.md`. For each residual risk, ask: who owns it, how is it
detected, what happens when the control fails, and what evidence proves recovery?

## Final comprehension check

You understand this engine when you can explain, without memorising code:

1. why evidence is separated from policy;
2. why raw bytes are verified before JSON parsing;
3. why missing evidence is not a failed control;
4. why stable primary keys make retries safe;
5. why a digest is not a signature;
6. why “ready for human review” is the strongest automated outcome.
