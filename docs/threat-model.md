# Threat model

## Assets

- evidence provenance and correlation;
- assurance profile version and rules;
- reviewer-visible status and explanation;
- webhook secret and future signing keys;
- availability of the evidence record during review.

## Trust boundaries

1. Internet to webhook worker: untrusted bytes enter the application.
2. Worker to D1: verified, minimised evidence enters persistence.
3. Evidence to reviewer: data becomes a decision input, not a decision.
4. Export boundary: an unsigned digest-bearing file leaves the system.

## Threats, controls and residual risk

| Threat | Current control | Residual risk / next control |
| --- | --- | --- |
| forged event | HMAC verification over exact raw body | a shared secret authenticates its holder, not GitHub as an organisation; restrict endpoint/secret ownership, rotate and alert |
| replay/duplicate | stable delivery ID and evidence upsert | event-age policy if required |
| delivery-ID collision | stored payload digest + event name; conflicting reuse returns `409` | source alerting and investigation workflow |
| resource exhaustion | declared + measured 1 MB limit | platform rate limits and quotas |
| malformed payload | explicit field checks, narrow actions | schema/version monitoring |
| secret exposure | runtime-only, fail closed | managed secret rotation |
| excess retention | raw payload discarded | retention and deletion workflow |
| false correlation | explicit identifiers, visible gaps | conflict workflow and reconciliation |
| semantic overclaim | claim-specific facts, exact workflow allowlist, authoritative-source gaps | customer-approved immutable workflow/source registry |
| fabricated fixture mistaken for source event | separate representative/live labels and event provenance | restrict fixture credentials to non-production and mark test tenants |
| upstream changes | source reference/time preserved | periodic re-fetch/version evidence |
| database tampering | deterministic export digest | asymmetric signing + append-only audit |
| privilege escalation | no mutating review workflow | tenant identity, roles, SoD testing |
| automation bias | human-decision language + rule reason | reviewer usability testing |
| misleading claims | explicit limitations | formal legal/risk review |

## Production gates

Before live customer evidence: tenant isolation, authorisation, encryption and
key ownership, residency, retention, backup/restore, audit access, incident
response, operational alerts, connector permission review, reconciliation and
independent signature verification must be designed and tested.
