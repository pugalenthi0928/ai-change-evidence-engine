# ADR 0001: Reviewer-first vertical slice

- Status: accepted
- Date: 2026-08-17

## Context

A general AI-governance platform would hide the riskiest commercial assumption:
whether a second-line reviewer values a connected evidence trace enough to change
an existing review workflow. A visual-only dashboard would also fail to
demonstrate secure ingestion, deterministic policy and failure engineering.

## Decision

Build one Evidence Passport for one completed material AI-assisted change, one
versioned assurance profile and one human decision. Include secure GitHub ingress,
idempotent persistence, explainable policy, an unsigned integrity export and an
explicit learning path.

Exclude live customer connections, compliance determination, automated approval,
production signing and transparency infrastructure.

## Consequences

The repository stays small enough for one engineer to understand end to end while
still demonstrating real system boundaries. The displayed representative case is
not yet loaded from D1; that separation keeps the demonstration reproducible and
prevents unconnected code from being represented as a live integration.

Revisit after a named reviewer validates the workflow and an approved source,
identity model and retention policy are available.
