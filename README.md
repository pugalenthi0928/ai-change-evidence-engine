# AI Change Evidence Engine

The AI Change Evidence Engine turns fragmented software-change facts into a reviewer-first Evidence
Passport for one completed material change. It connects change intent, code,
tests, security evidence, approval, artefact identity, deployment and production
outcome without replacing the systems that created those records.

The product has two deliberately separated views: a complete representative
teaching case and a live source-linked path assembled from verified GitHub
deliveries. Neither is a customer control decision.

**[Open the live system](https://ai-change-evidence-engine.pugalenthi2000.chatgpt.site) · [Read the portfolio case study](https://pugalenthimagendran.com/projects/ai-change-evidence-engine) · [Use the three-minute demo](docs/THREE_MINUTE_DEMO.md) · [Inspect the threat model](docs/threat-model.md)**

## The central engineering idea

**A source event becomes a verified fact, then a normalised evidence record,
then a deterministic policy result, then a human decision.**

That sequence is the architecture. Every component exists to preserve provenance
and meaning as a fact moves across those boundaries.

## Product boundary

- Source systems remain authoritative.
- The engine matches, evaluates, surfaces and presents evidence.
- A human reviewer makes the assurance or release decision.
- Missing evidence is unresolved, not a failed control.
- The prototype does not determine APRA compliance or automatically approve a release.

## Start learning here

Read [BUILD_GUIDE.md](docs/BUILD_GUIDE.md) from top to bottom. It follows the
same 12-chapter sequence as the in-product `/learn` route and maps every concept
to the exact source file, test and failure mode.

Then use these references:

1. [Architecture](docs/architecture.md) — components, boundaries and event flow.
2. [Threat model](docs/threat-model.md) — assets, attackers, controls and gaps.
3. [Acceptance criteria](docs/acceptance-criteria.md) — what “done” means.
4. [Operations guide](docs/OPERATIONS.md) — monitoring, incidents and recovery.
5. [ADR 0001](docs/adr/0001-reviewer-first-vertical-slice.md) — why the slice is narrow.
6. [Event walkthrough](docs/EVENT_WALKTHROUGH.md) — replay a signed delivery and trace every state change.
7. [Three-minute demo](docs/THREE_MINUTE_DEMO.md) — a recording-ready walkthrough with exact claims.
8. [Interview guide](docs/INTERVIEW_GUIDE.md) — deeper questions, trade-offs and failure semantics.
9. [Local D1 benchmark](docs/benchmarks/2026-08-17-local-d1.md) — reproducible ingestion, correlation and replay measurements.
10. [Changelog](CHANGELOG.md) — material project changes and release boundaries.

## Repository map

```text
app/
  page.tsx                         reviewer workspace entry
  learn/page.tsx                   in-product engineering walkthrough
  method/page.tsx                  trust boundaries and capability map
  components/passport-workspace.tsx
  lib/evidence/
    types.ts                       domain contract
    sample.ts                      representative release case
    evaluate.ts                    pure policy engine
    github.ts                      secure GitHub adapter
    assemble.ts                    pure release-case assembly
    canonical.ts                   deterministic JSON + SHA-256
    export.ts                      integrity export with limitations
  api/
    webhooks/github/route.ts       untrusted ingress boundary
    passports/live/...             latest live source-linked passport
    passports/[id]/...             read and export surfaces
    events/...                     safe webhook event API
db/
  schema.ts                        D1 records, correlation keys and snapshots
  evidence-repository.ts           idempotent assembly and read model
examples/change-evidence-demo-payments-api public-repo-ready evidence producer
scripts/replay-github-fixture.mjs   local signed-event harness
scripts/benchmark-evidence-engine.ts reproducible local D1 pipeline benchmark
tests/                             policy, security, adapter and integrity tests
docs/                              engineering and product reasoning
```

## Capability status

| Capability | Status | Evidence |
| --- | --- | --- |
| Reviewer evidence passport | Demonstrated | Interactive representative case |
| Deterministic policy evaluation | Implemented | Pure evaluator + unit tests |
| GitHub-to-passport loop | Implemented, connection pending | HMAC, claim-specific facts, explicit correlation, D1 and live UI |
| Delivery inspector | Implemented | Data-minimised delivery, digest and correlation metadata |
| D1 persistence model | Implemented | Retry-convergent processing, evidence keys and deterministic evaluation snapshots |
| JSON integrity export | Demonstrated | Canonical SHA-256 envelope, explicitly unsigned |
| ServiceNow/scanner/monitoring connectors | Roadmap | Representative records only |
| Production signing/transparency log | Roadmap | Not claimed as current |

## Verification

```bash
npm run lint
npm run test:unit
npm test
npm run benchmark
```

`npm test` runs policy, adapter and Miniflare-backed D1 integration tests, builds
the Cloudflare Worker artifact and checks the server-rendered product output.
`npm run db:generate` creates the D1 migration after schema changes.

The benchmark uses an in-process Miniflare D1 database. It measures this bounded
local harness, not Cloudflare production latency, concurrency or capacity. See
the [benchmark report](docs/benchmarks/2026-08-17-local-d1.md) for the protocol,
results and interpretation limits.

## Runtime configuration

`POST /api/webhooks/github` requires:

- `GITHUB_WEBHOOK_SECRET`, configured as a runtime secret;
- the D1 binding `DB`, declared logically in `.openai/hosting.json`.

The raw GitHub payload is verified in memory and discarded. Only the minimum
normalised evidence metadata is persisted.

The demonstration adapter accepts exact workflow names from a small allowlist.
It never converts an unknown successful workflow into regression evidence, and
it does not infer artefact, deployment or production-health facts from workflow
names alone.

For a safe local exercise, point `EVIDENCE_ENGINE_WEBHOOK_URL` at the receiver, keep the
same secret in `GITHUB_WEBHOOK_SECRET`, and run `npm run demo:replay`. The script
generates synthetic signed fixtures; the separate demo service documents how to
produce actual GitHub-originated deliveries.

## Integrity statement

The export digest can reveal modification of the canonical export envelope. It
cannot authenticate the source, identify a signer or prove the underlying control
was effective. Production authenticity would require managed asymmetric keys,
an append-only audit design and an independent verification path.
