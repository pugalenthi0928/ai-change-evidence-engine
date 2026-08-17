# Interview guide: explain the AI Change Evidence Engine clearly

The goal is not to impress someone with the number of technologies. The goal is
to show that you can identify a costly decision, define a trustworthy boundary,
ship a working vertical slice and state exactly what it does not prove.

## Thirty-second explanation

> Release evidence is fragmented across pull requests, CI, scanners and
> deployment tools. The engine verifies source events, converts them into minimal
> evidence facts, correlates them with explicit identifiers, applies a versioned
> deterministic assurance profile and gives a human reviewer one trace. Missing
> evidence stays visible; the product never auto-approves a release.

## Five-minute demonstration

### Minute 0–1: start with the decision

Open the representative passport. Say who it is for: a technology-risk reviewer
examining one material software change. Point to the reviewer question and the
unresolved requirement. Explain why a gap is more valuable than a fake score.

### Minute 1–2: prove the source boundary

Open Event Inspector. Explain the order: size limit, exact-body HMAC, parse,
validate, minimise, persist. Point out that the raw PR body and workflow logs are
not retained. Mention that a shared secret authenticates possession of the
secret; production still needs controlled ownership and rotation.

### Minute 2–3: show correlation

Switch to Live. Explain that a merged PR with an explicit `Change-Ref` anchors
the release. Workflow facts attach only on repository plus exact head SHA. Say
clearly: “I chose deterministic joins because false correlation is dangerous in
assurance software.”

### Minute 3–4: show failure semantics

Select an incomplete or attention row. Explain:

- absent fact -> incomplete;
- failed or unacceptable fact -> attention;
- all acceptable facts -> ready for human review;
- no state ever becomes automatically approved.

Mention idempotency: a delivery enters `processing`; a retry resumes the same
stable identities, while conflicting bytes under the same ID are rejected.

### Minute 4–5: finish with trade-offs

Export the passport. Explain that canonical JSON plus SHA-256 detects content
changes but is deliberately unsigned. Name the next production gates: identity,
tenant isolation, reconciliation, retention, operations and managed signing.

## Architecture from memory

Use this compact sequence:

```text
untrusted event
  -> authenticated interface
  -> typed facts
  -> explicit keys
  -> durable state
  -> pure rules
  -> explainable read model
  -> human decision
```

Then map it to code:

| Idea | File |
| --- | --- |
| untrusted interface | `app/api/webhooks/github/route.ts` |
| translation and minimisation | `app/lib/evidence/github.ts` |
| stable release identity | `app/lib/evidence/assemble.ts` |
| durable/idempotent state | `db/schema.ts`, `db/evidence-repository.ts` |
| pure rules | `app/lib/evidence/evaluate.ts` |
| reviewer read model | `app/components/passport-workspace.tsx` |
| safe operations view | `app/events/page.tsx` |

## Questions you should be ready for

### Why not use an LLM for correlation?

Because correlation changes assurance state. Exact repository, PR, SHA and
change-reference keys are explainable and testable. An LLM may help summarize
already-linked evidence later, but it must not invent a link that makes a
requirement look satisfied.

### What happens if events arrive twice?

Stable source-derived IDs make writes idempotent. Replaying a delivery converges
on the same evidence and release without another snapshot. Attempt metadata is
updated, but the first receipt time is preserved. Different bytes under the same
delivery ID produce `409`. If storage is unavailable, the receiver returns `503`.

### What happens if a workflow arrives before the PR?

The fact can be stored unlinked by repository and SHA. When the merged PR creates
the release anchor, unlinked facts for that exact repository and SHA are attached
and evaluated. This is safe eventual consistency without fuzzy matching.

### Why not accept any successful workflow?

A successful documentation or lint workflow does not prove regression testing.
The demonstration uses an exact allowlist; unknown names are ignored. A
production profile should bind customer-approved immutable workflow IDs.

### Why does a merged PR not satisfy code review?

Merge and review are different claims. `pull_request` proves the merged SHA;
`pull_request_review` proves a reviewer decision tied to its exact commit. The
engine does not infer one from the other.

### Does HMAC prove GitHub created the event?

It proves the sender knew the configured shared secret and that the bytes were
not modified after signing. Operational control of the endpoint and secret is
therefore part of the trust model.

### Why store evaluation snapshots?

A mutable current status is not enough for an assurance trace. The snapshot
records which profile version and evidence IDs produced a result, plus a digest
that detects later content changes.

### Is this production-ready?

No. It is a working end-to-end source-linked portfolio system. Production use
needs customer-owned policy, identity and authorisation, tenant isolation,
retention, reconciliation, monitoring, recovery and managed signing.

## What this project demonstrates about you

- You can frame a business decision before selecting technology.
- You understand trust boundaries, retries and failure semantics.
- You model facts separately from policy and presentation.
- You can use AI-assisted development while still making and defending the
  engineering decisions.
- You communicate limitations instead of overstating a prototype.

## Honest weaknesses to discuss

Do not hide them. Show prioritisation:

- GitHub is the only implemented external source.
- Shared-secret ingress has no tenant/source registry yet.
- D1 operations converge through a persisted processing state and retries but
  are not wrapped in one explicit multi-statement transaction.
- No customer identity, access control or segregation of duties exists.
- The export is unsigned.
- No production reconciliation worker or alert pipeline exists.

The strong answer is not “there are no issues.” It is: “Here is the invariant,
here is the current control, here is the residual risk, and here is the next
bounded milestone.”
