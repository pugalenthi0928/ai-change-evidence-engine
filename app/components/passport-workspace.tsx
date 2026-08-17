"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { PassportEvaluation, ReleasePassport, RequirementEvaluation, RequirementOutcome } from "../lib/evidence/types";

type Filter = "all" | RequirementOutcome;
type Mode = "representative" | "live";
type LiveState = "checking" | "waiting" | "available" | "unavailable";
type ConnectionState = "configured" | "unconfigured" | "unknown";
const FILTER_LABELS: Record<Filter, string> = { all: "All evidence", satisfied: "Matched", incomplete: "Incomplete", attention: "Needs attention" };

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Australia/Sydney" }).format(new Date(value));
}

function outcomeLabel(outcome: RequirementOutcome) {
  return outcome === "satisfied" ? "Matched" : outcome === "incomplete" ? "Not linked" : "Review";
}

function EvaluationRow({ item, active, onSelect }: { item: RequirementEvaluation; active: boolean; onSelect: () => void }) {
  return (
    <button className={`evidence-row ${active ? "is-active" : ""}`} onClick={onSelect} type="button" aria-pressed={active}>
      <span className={`outcome-mark outcome-${item.outcome}`} aria-hidden="true" />
      <span className="evidence-name"><strong>{item.requirement.label}</strong><small>{item.evidence?.sourceSystem ?? "Expected source"}</small></span>
      <span className="evidence-reference">{item.evidence?.sourceRef ?? "No source-linked record"}</span>
      <span className="evidence-result">{item.evidence?.result ?? "Unresolved"}</span>
      <span className={`outcome-pill outcome-${item.outcome}`}>{outcomeLabel(item.outcome)}</span>
    </button>
  );
}

function Header({ mode, setMode, liveState }: { mode: Mode; setMode: (mode: Mode) => void; liveState: LiveState }) {
  return (
    <header className="topbar">
      <div className="brand-lockup"><span className="brand-mark" aria-hidden="true">A</span><span className="brand-name">AI CHANGE</span><span className="product-name">Evidence Engine</span></div>
      <div className="topbar-actions">
        <div className="mode-switch" aria-label="Evidence representation">
          <button type="button" className={mode === "representative" ? "is-active" : ""} aria-pressed={mode === "representative"} onClick={() => setMode("representative")}>Representative</button>
          <button type="button" className={mode === "live" ? "is-active" : ""} aria-pressed={mode === "live"} onClick={() => setMode("live")}>Live <span className={`connection-dot state-${liveState}`} /></button>
        </div>
        <span className="demo-label">{mode === "live" ? "Source-linked demonstration" : "Representative output — not a live customer artifact"}</span>
        <Link className="quiet-link" href="/events">Event inspector</Link><Link className="quiet-link" href="/method">Method</Link><Link className="quiet-link" href="/learn">Build guide</Link>
      </div>
    </header>
  );
}

export function PassportWorkspace({ passport: representativePassport, evaluation: representativeEvaluation }: { passport: ReleasePassport; evaluation: PassportEvaluation }) {
  const [mode, setMode] = useState<Mode>("representative");
  const [liveState, setLiveState] = useState<LiveState>("checking");
  const [connection, setConnection] = useState<ConnectionState>("unknown");
  const [livePassport, setLivePassport] = useState<ReleasePassport | null>(null);
  const [liveEvaluation, setLiveEvaluation] = useState<PassportEvaluation | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const activePassport = mode === "live" ? livePassport : representativePassport;
  const activeEvaluation = mode === "live" ? liveEvaluation : representativeEvaluation;
  const [selectedId, setSelectedId] = useState(representativeEvaluation.requirements.find((item) => item.outcome !== "satisfied")?.requirement.id ?? representativeEvaluation.requirements[0]?.requirement.id);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/passports/live", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { state: LiveState; connection?: ConnectionState; passport?: ReleasePassport | null; evaluation?: PassportEvaluation | null };
        if (!active) return;
        setLiveState(response.ok ? body.state : "unavailable");
        setConnection(body.connection ?? "unknown");
        setLivePassport(body.passport ?? null);
        setLiveEvaluation(body.evaluation ?? null);
      })
      .catch(() => { if (active) setLiveState("unavailable"); });
    return () => { active = false; };
  }, []);

  const visibleRequirements = useMemo(() => activeEvaluation?.requirements.filter((item) => filter === "all" || item.outcome === filter) ?? [], [activeEvaluation, filter]);
  const selected = activeEvaluation?.requirements.find((item) => item.requirement.id === selectedId)
    ?? activeEvaluation?.requirements.find((item) => item.outcome !== "satisfied")
    ?? activeEvaluation?.requirements[0];

  async function copyReference() {
    if (!activePassport) return;
    try { await navigator.clipboard.writeText(activePassport.id); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); }
  }

  if (mode === "live" && (!activePassport || !activeEvaluation || !selected)) {
    return (
      <div className="app-shell">
        <Header mode={mode} setMode={setMode} liveState={liveState} />
        <main className="live-empty">
          <div className="live-empty-card">
            <span className="eyebrow">Live ingestion state</span>
            <h1>{liveState === "checking" ? "Checking the evidence store…" : liveState === "unavailable" ? "Evidence store is temporarily unavailable" : connection === "unconfigured" ? "GitHub connection not configured yet" : "Waiting for a verified GitHub delivery"}</h1>
            <p>{liveState === "waiting" ? connection === "unconfigured" ? "The live engine is deployed but no webhook secret has been configured. No live evidence is claimed until an authenticated source is connected." : "No release passport is fabricated. Merge a pull request with an explicit Change-Ref, then send the signed pull_request, pull_request_review and allowlisted workflow_run webhooks." : "The representative passport remains available while the live path is checked."}</p>
            <div className="pipeline-map"><b>GitHub</b><i>signed webhook</i><b>Normalizer</b><i>explicit keys</i><b>D1 evidence store</b><i>deterministic rules</i><b>Passport</b></div>
            <div className="live-empty-actions"><button type="button" onClick={() => setMode("representative")}>Open representative passport</button><Link href="/events">Inspect webhook events</Link><Link href="/learn">Read the build guide</Link></div>
          </div>
        </main>
      </div>
    );
  }

  if (!activePassport || !activeEvaluation || !selected) return null;

  return (
    <div className="app-shell">
      <Header mode={mode} setMode={setMode} liveState={liveState} />
      <div className={`source-state-banner source-${mode}`}><strong>{mode === "live" ? "Live source path" : "Representative teaching path"}</strong><span>{mode === "live" ? "Built only from signed, normalized GitHub deliveries stored in D1." : "A deliberately labelled fixture that lets you inspect the complete target experience."}</span></div>
      <main className="workspace">
        <aside className="release-rail">
          <div className="rail-kicker">Selected material change</div><h1>{activePassport.application}</h1><div className="release-version">{activePassport.releaseVersion}</div>
          <dl className="release-facts">
            <div><dt>Change</dt><dd>{activePassport.changeRef}</dd></div><div><dt>Commit</dt><dd>{activePassport.commitSha}</dd></div><div><dt>Environment</dt><dd>{activePassport.environment}</dd></div><div><dt>Observed</dt><dd>{formatTimestamp(activePassport.occurredAt)}</dd></div><div><dt>Owner</dt><dd>{activePassport.owner}</dd></div>
          </dl>
          <div className="rail-section"><span className="rail-label">Purpose</span><p>{activePassport.purpose}</p></div>
          <div className="rail-section"><span className="rail-label">Materiality</span><p>{activePassport.materiality}</p></div>
          <button className="reference-button" onClick={copyReference} type="button"><span>{copied ? "Reference copied" : "Copy passport reference"}</span><span aria-hidden="true">{copied ? "✓" : "↗"}</span></button>
        </aside>
        <section className="passport-main">
          <div className="review-heading"><div><div className="eyebrow">Reviewer question</div><h2>{activePassport.reviewQuestion}</h2></div><div className="review-status"><span className="status-dot" aria-hidden="true" />{activeEvaluation.status === "ready_for_human_review" ? "Ready for human review" : "Human decision required"}</div></div>
          <section className="summary-strip" aria-label="Evidence summary">
            <div className="coverage-figure"><span className="summary-label">Source coverage</span><strong>{activeEvaluation.satisfied}<span> / {activeEvaluation.expected}</span></strong><div className="coverage-track" aria-hidden="true"><span style={{ width: `${activeEvaluation.coveragePercent}%` }} /></div></div>
            <div className="summary-stat"><span className="summary-label">Records matched</span><strong>{activePassport.evidence.length}</strong><small>across authoritative sources</small></div>
            <div className="summary-stat"><span className="summary-label">Lineage</span><strong>{activeEvaluation.directEvidence} direct</strong><small>{activeEvaluation.derivedEvidence} derived · {activeEvaluation.assertedEvidence} asserted</small></div>
            <div className="summary-stat summary-alert"><span className="summary-label">Unresolved</span><strong>{activeEvaluation.unresolved}</strong><small>kept visible for human review</small></div>
          </section>
          <div className="content-grid">
            <section className="evidence-panel">
              <div className="panel-header"><div><span className="eyebrow">Evidence trace</span><h3>One change, connected end to end</h3></div><div className="filter-group" aria-label="Filter evidence">{(Object.keys(FILTER_LABELS) as Filter[]).map((value) => <button key={value} className={filter === value ? "is-selected" : ""} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{FILTER_LABELS[value]}</button>)}</div></div>
              <div className="evidence-table-head" aria-hidden="true"><span /><span>Evidence type</span><span>Identifier / source</span><span>Observed result</span><span>Status</span></div>
              <div className="evidence-list">{visibleRequirements.map((item) => <EvaluationRow key={item.requirement.id} item={item} active={selected.requirement.id === item.requirement.id} onSelect={() => setSelectedId(item.requirement.id)} />)}</div>
              {visibleRequirements.length === 0 ? <div className="empty-filter">No evidence matches this filter.</div> : null}
            </section>
            <aside className="detail-panel" aria-live="polite">
              <div className="detail-topline"><span className={`outcome-pill outcome-${selected.outcome}`}>{outcomeLabel(selected.outcome)}</span><span>{selected.determinedBy}</span></div>
              <span className="eyebrow">Selected requirement</span><h3>{selected.requirement.label}</h3><p className="requirement-description">{selected.requirement.description}</p>
              <dl className="detail-list"><div><dt>Source</dt><dd>{selected.evidence?.sourceSystem ?? "Not linked"}</dd></div><div><dt>Reference</dt><dd>{selected.evidence?.sourceRef ?? "Unresolved"}</dd></div><div><dt>Lineage</dt><dd>{selected.evidence?.lineage ?? "Unknown"}</dd></div><div><dt>Observed</dt><dd>{selected.evidence ? formatTimestamp(selected.evidence.observedAt) : "Not observed"}</dd></div></dl>
              <div className="reason-box"><span>Why this status</span><p>{selected.reason}</p></div>
              {selected.evidence ? <div className="evidence-detail"><span>Source interpretation</span><p>{selected.evidence.detail}</p><div className="correlation-list">{selected.evidence.correlationIds.map((id) => <code key={id}>{id}</code>)}</div></div> : <div className="unresolved-box">Missing evidence is not treated as a failed control. It remains unresolved for the reviewer.</div>}
            </aside>
          </div>
          <footer className="passport-footer"><div><strong>Evidence first. Human decision.</strong><span>Sources remain authoritative. This prototype does not approve the release or determine compliance.</span></div><a className="export-link" href={`/api/passports/${encodeURIComponent(activePassport.id)}/export`}>Export {mode === "live" ? "source-linked" : "representative"} evidence <span aria-hidden="true">↓</span></a></footer>
        </section>
      </main>
    </div>
  );
}
