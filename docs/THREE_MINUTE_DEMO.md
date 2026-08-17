# Three-minute demonstration

This is a recording-ready script. Keep the browser at 100% zoom, use the live
system, and do not claim that the public environment is connected to a customer
repository.

## 0:00–0:25 — Frame the decision

Open the representative Evidence Passport.

> A release reviewer usually reconstructs one software change across pull
> requests, CI, scanners and deployment tools. This system turns those source
> facts into one trace without pretending to replace the source systems or the
> human decision.

Point to the review question, coverage and unresolved requirement. Say that
missing evidence remains incomplete; it never becomes an automatic rejection or
approval.

## 0:25–1:05 — Show the trust boundary

Open **Event inspector**, then one delivery.

> The receiver limits the payload, verifies the HMAC over the exact bytes,
> parses known event shapes and discards the raw payload. It persists only the
> minimum evidence facts, the payload digest and correlation metadata.

Point to signature status, digest, repository, event type and correlated release.
State the limit: HMAC proves possession of the configured secret, not an
independent GitHub identity.

## 1:05–1:45 — Explain correlation and retries

Switch to **Live** and open the source-linked passport.

> A merged pull request with an explicit Change-Ref anchors a release. Review and
> allowlisted workflow facts attach only on the exact repository and commit SHA.
> I deliberately avoided fuzzy or LLM correlation because a false join could make
> an assurance requirement look satisfied.

Explain that out-of-order facts wait unlinked until the exact release arrives.
A repeated delivery converges on the same stable records; different bytes using
the same delivery ID are rejected.

## 1:45–2:25 — Show deterministic policy

Return to a passport and select an evidence row.

> The rule engine has three evidence outcomes: satisfied, incomplete when a fact
> is absent, and attention when the observed status is unacceptable. Even when
> all requirements are satisfied, the result is only ready for human review.

Point out the separation between evidence facts, the versioned assurance profile
and the reviewer interface.

## 2:25–2:50 — Demonstrate integrity without overclaiming

Export the JSON passport.

> The export is canonicalised and hashed with SHA-256, so a verifier can detect a
> content change. It is deliberately labelled unsigned: it does not authenticate
> the source or prove that a control was effective.

## 2:50–3:00 — Close with the production gap

> The next production gates are customer identity and authorisation, tenant
> isolation, reconciliation, retention, monitoring and managed signing. The
> value of this project is the working vertical slice and the explicit boundary
> around what it proves.

## Recording checklist

- Use the live public URL and a clean browser window.
- Keep the final recording between 2:45 and 3:15.
- Show one source link, one unresolved requirement and one integrity export.
- Add captions and the repository URL in the video description.
- Do not say “production-ready”, “APRA compliant” or “tamper-proof”.
