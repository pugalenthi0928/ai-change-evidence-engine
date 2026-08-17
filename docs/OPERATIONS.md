# Operations and recovery guide

This is the operational design for a controlled pilot. Thresholds are initial
proposals and must be agreed with the customer before live use.

## Runtime dependencies

| Dependency | Purpose | Failure behaviour |
| --- | --- | --- |
| Cloudflare Worker | HTTP routes and policy execution | request fails; no partial client success |
| D1 binding `DB` | webhook delivery and evidence persistence | webhook returns `503` so GitHub retries |
| `GITHUB_WEBHOOK_SECRET` | source authentication | receiver fails closed with `503` |
| GitHub webhook | source delivery | GitHub retry policy applies; delivery ID is idempotent |

## Safe telemetry contract

Operational events may contain:

- event type and outcome;
- HTTP status and latency;
- GitHub event name;
- hashed or access-controlled delivery/evidence identifiers;
- database result and retry count;
- application version and environment.

They must not contain webhook secrets, request bodies, source code, pull-request
bodies, access tokens or exported evidence contents.

## Pilot service indicators

| Indicator | Initial objective | Why it matters |
| --- | --- | --- |
| valid webhook acceptance | 99.9% excluding upstream errors | evidence should not disappear at ingress |
| normalisation latency p95 | < 1 second | avoids retry pressure and reviewer lag |
| D1 write failures | zero sustained failures | a write failure risks incomplete traces |
| duplicate-delivery convergence | 100% | same bytes create no new facts/snapshot; conflicting bytes are rejected |
| unexplained evidence gaps | zero | every gap needs a source or correlation reason |

## Alerts

- valid signed webhooks returning `5xx` for five minutes;
- D1 error rate above 1% for five minutes;
- sudden invalid-signature increase from an approved source;
- a material change still incomplete after its agreed review window;
- reconciliation mismatch between a passport and an authoritative source;
- signing/verifier failure once production signing exists.

## Runbook: invalid-signature spike

1. Confirm the failures are from the configured GitHub endpoint; do not inspect
   or copy raw bodies into chat or tickets.
2. Check whether the secret was recently rotated at only one side.
3. Confirm delivery headers and event type are present.
4. If abuse is suspected, rate-limit the source and engage security operations.
5. Rotate the shared secret through managed secret storage.
6. Replay only known GitHub deliveries after the receiver is healthy.
7. Record the incident timeline and reconciliation result.

## Runbook: D1 outage

1. Confirm the receiver is returning `503`, not `202`.
2. Preserve sender retries; do not acknowledge writes that did not complete.
3. Restore database service or binding configuration.
4. Allow GitHub to redeliver. Stable IDs make replay idempotent.
5. Reconcile expected GitHub delivery IDs with stored delivery records.
6. Confirm each normalised evidence ID has the latest expected state.

If one delivery ID appears with a different digest or event name, do not merge
the records. The receiver returns `409`; investigate the sender and preserve the
original delivery identity.

## Runbook: evidence missing at review

1. Identify the requirement and expected authoritative source.
2. Confirm whether the event was never produced, never delivered, rejected,
   normalised without the required identifier, or persisted without correlation.
3. Keep the requirement `incomplete` while investigating.
4. Repair the connector or source reference, then replay the source event.
5. Re-run the same profile version and record the updated evaluation time.
6. Never backfill a passing result without a source-linked record.

## Backup and restore acceptance

A production pilot needs documented D1 backup frequency, retention, restore RTO
and RPO. A restore exercise must prove:

- release, delivery and evidence primary keys remain intact;
- replaying post-backup deliveries is idempotent;
- the same passport and profile version reproduce the same policy outcome;
- audit access to the restored data is recorded;
- the reviewer can distinguish event time, ingestion time and restore time.

## Deployment checklist

1. Lint, unit, worker build and rendered-route tests pass.
2. Generated migration matches the reviewed schema change.
3. No raw payload or secret was added to logs or persistence.
4. Capability language matches the deployed code.
5. Runtime secret and D1 binding exist in the target environment.
6. A signed canary event is accepted and a modified-body canary is rejected.
7. A repeated delivery creates no duplicate evidence or evaluation snapshot,
   and conflicting bytes under the same delivery ID return `409`.
8. Source-to-passport reconciliation passes.
9. Rollback and incident owners are named.
10. Human reviewer confirms the final decision remains manual.
