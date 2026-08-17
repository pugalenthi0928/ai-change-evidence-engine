# Event walkthrough: from GitHub bytes to a reviewer passport

This walkthrough is the fastest way to understand the system. Follow one
delivery through each boundary and ask two questions at every step: **what state
changes?** and **which rule must remain true?**

## The outcome

A merged pull request with an explicit `Change-Ref` creates a live release case.
Approved-review events and exactly allowlisted workflows for the same repository
and exact head SHA add evidence to that case. The evaluator records what is
matched, incomplete or needs attention. It never records `approved`.

```text
GitHub bytes
  -> HMAC verified
  -> supported fields validated
  -> minimal evidence facts
  -> explicit correlation keys
  -> release case
  -> versioned deterministic snapshot
  -> human-review workspace
```

## 1. Configure the boundary

The deployed Worker needs:

- D1 bound as `DB`;
- `GITHUB_WEBHOOK_SECRET` stored as a runtime secret;
- the receiver URL ending in `/api/webhooks/github`.

Never commit the secret. For the fixture harness, pass it only through the
process environment:

```bash
EVIDENCE_ENGINE_WEBHOOK_URL="https://your-site/api/webhooks/github" \
GITHUB_WEBHOOK_SECRET="use-the-runtime-secret" \
npm run demo:replay
```

The script signs the exact bytes it sends. It is a synthetic test fixture, not
proof that GitHub produced the event.

## 2. Observe the ingress rules

`app/api/webhooks/github/route.ts` performs operations in security order:

1. fail closed if the secret is unavailable;
2. require delivery and event headers;
3. enforce declared and measured one-megabyte limits;
4. verify `X-Hub-Signature-256` over the unmodified body;
5. parse JSON only after verification;
6. normalise supported fields;
7. persist, or return `503` so the sender can retry.

Changing even one space after signing produces `401`. That is tested in
`tests/github-normaliser.test.ts`.

## 3. See one event become two facts

For a merged pull request, `normaliseGitHubEnvelope` emits:

- `code.merge`: the repository, PR number and exact merged head SHA;
- `change.reference`: whether an explicit external identifier was declared.

The two records are separate because they make different claims. A merged PR
does not prove review approval or that an external change item was approved.
Those requirements remain incomplete until their own authoritative facts arrive.
The body may contain other text, but only the explicit `Change-Ref` is retained.

If neither a `Change-Ref:` field nor a title token exists, the reference fact is
`missing` and no live release case is assembled.

An approved `pull_request_review` is a separate fact tied to its `commit_id`.
If code changes after that review, the older approval does not attach to the
new merged SHA.

## 4. Understand stable identity

The release identity is deterministic:

```text
github:<repository>:pr:<pull-number>
```

Evidence identities include the source event identity and typed requirement.
Delivery, evidence and snapshot IDs are primary keys. A delivery first enters
`processing`; if a write fails, a retry resumes and converges. A completed
duplicate records another attempt without creating facts or snapshots. The same
delivery ID with different bytes is rejected.

This is the core idempotency promise: **at-least-once delivery converges on one
logical state.**

## 5. Follow correlation

`evidence_keys` stores typed identifiers, while the release row stores its
source repository and commit SHA. A workflow record attaches only when:

```text
workflow.repository == release.repository
and workflow.head_sha == release.commit_sha
```

Branch names and title similarity are visible context, not authority. There is
no fuzzy matching and no LLM-generated link. A missing exact key leaves evidence
unlinked.

Only exact demonstration-allowlist names—`Regression suite`, `CodeQL SAST` and
`OWASP ZAP DAST`—become requirement evidence. Names such as “build artefact” or
“deploy production” are ignored because a workflow conclusion alone contains no
immutable artefact digest, target environment or production observation.

## 6. Inspect the evaluation snapshot

After evidence changes, the repository reconstructs the passport and calls the
pure evaluator. The stored snapshot contains:

- release ID;
- assurance profile ID and version;
- full deterministic requirement results;
- sorted evidence IDs;
- evaluation time;
- SHA-256 digest of canonical snapshot content.

The digest detects a content change. It is not a digital signature and does not
authenticate GitHub.

## 7. Use the two read models

Open the product and compare:

- **Representative**: a complete, labelled teaching fixture;
- **Live**: only the latest D1-assembled source-linked release;
- **Event Inspector**: safe operational metadata for recent deliveries.

With an empty database, Live reports whether the GitHub connection is
unconfigured or waiting for a verified delivery. It does not silently fall back
to representative data.

## 8. Produce actual GitHub-originated evidence

Copy `examples/change-evidence-demo-payments-api` into its own repository, then:

1. configure the same webhook secret at GitHub and the Evidence Engine;
2. subscribe to Pull requests, Pull request reviews and Workflow runs;
3. open a PR using the included template;
4. replace `LOC-0000` with a real demo change reference;
5. let regression and CodeQL complete;
6. merge the PR;
7. open Event Inspector, then Live.

The demo service produces real merge, review, regression and CodeQL facts. Its
build-provenance workflow is useful upstream evidence, but the engine deliberately
does not treat the workflow event alone as artefact identity because it lacks an
immutable digest. Approved scope, release approval, artefact, deployment, DAST
and monitoring remain unresolved until sufficient sources send their own facts.

## Debugging map

| Symptom | Boundary to inspect |
| --- | --- |
| `401` | secret mismatch or signed bytes differ from received bytes |
| `413` | declared or measured body exceeds the limit |
| `422` | a supported event is missing a required field |
| `409` | a delivery ID was reused for different bytes or event headers |
| `503` | runtime secret or D1 is unavailable; retry is safe |
| accepted but no release | PR was not merged or explicit `Change-Ref` is absent |
| workflow remains unlinked | repository or exact head SHA does not match |
| requirement is incomplete | no acceptable source-linked fact exists |
| requirement needs attention | the source reported a non-accepted status |

## The sentence to remember

**The engine does not decide whether a release is safe. It makes the available
evidence, missing evidence and matching rules inspectable so a human can decide.**
