import Link from "next/link";

const stages = [
  ["01", "Observe", "Receive a narrowly scoped event from an approved read-only source and retain only the metadata needed for review."],
  ["02", "Normalise", "Map source-specific fields into one evidence model without replacing the upstream system of record."],
  ["03", "Correlate", "Connect records using explicit change, commit, workflow, artefact and deployment identifiers."],
  ["04", "Evaluate", "Apply a versioned, bank-defined profile. Report matched, incomplete or attention—not compliance."],
  ["05", "Present", "Give the named reviewer provenance, limitations and a digest-bearing export for a human decision."],
];

export default function MethodPage() {
  return (
    <div className="method-shell">
      <header className="method-nav"><Link className="brand-lockup method-brand" href="/"><span className="brand-mark" aria-hidden="true">A</span><span className="brand-name">AI CHANGE</span><span className="product-name">Evidence Engine</span></Link><nav><Link className="back-link" href="/learn">Build guide</Link><Link className="back-link" href="/">← Passport</Link></nav></header>
      <main className="method-main">
        <section className="method-hero"><div><span className="eyebrow">Method &amp; trust boundaries</span><h1>Evidence first.<br />Human decision.</h1></div><div className="method-thesis"><p>The AI Change Evidence Engine helps a reviewer understand one completed material change without reconstructing its evidence across disconnected systems.</p><strong>It does not approve the change, replace source systems, prove control effectiveness, or determine APRA compliance.</strong></div></section>
        <section className="method-section"><div className="section-intro"><span className="eyebrow">Deterministic pipeline</span><h2>From source event to reviewer trace</h2></div><ol className="method-stages">{stages.map(([number, title, text]) => <li key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></li>)}</ol></section>
        <section className="boundary-grid">
          <div className="boundary-card boundary-trust"><span className="eyebrow">What the reviewer can trust</span><h2>Visible provenance and explicit rules</h2><ul><li>Every matched record names its source and source reference.</li><li>Direct, derived and asserted lineage are distinguished.</li><li>Requirements and accepted statuses are versioned data.</li><li>Missing evidence stays unresolved and visible.</li><li>The representative export has a reproducible content digest.</li></ul></div>
          <div className="boundary-card boundary-stop"><span className="eyebrow">Where the prototype stops</span><h2>Authority remains outside the product</h2><ul><li>Source systems remain authoritative.</li><li>Delegated authority must be confirmed by the bank.</li><li>A successful tool result is not automatically an effective control.</li><li>A digest detects modification; it does not authenticate the source.</li><li>The final decision belongs to a named human reviewer.</li></ul></div>
        </section>
        <section className="method-section"><div className="section-intro"><span className="eyebrow">Capability map</span><h2>What exists now—and what does not</h2></div><div className="capability-table">
          {[
            ["Reviewer evidence passport", "Demonstrated", "Representative case and deterministic profile evaluation"],
            ["GitHub-to-passport loop", "Implemented", "Verified ingress, multi-fact normalisation, exact correlation and live read model"],
            ["D1 persistence model", "Implemented", "Release cases, evidence keys, deliveries and evaluation snapshots"],
            ["JSON integrity export", "Demonstrated", "Deterministic SHA-256 digest; deliberately unsigned"],
            ["ServiceNow, scanner and monitoring connectors", "Roadmap", "Representative records only; no live customer connection"],
            ["Production signing and transparency log", "Roadmap", "Not represented as a current capability"],
          ].map(([capability, status, scope]) => <div className="capability-row" key={capability}><strong>{capability}</strong><span className={`capability-status status-${status.toLowerCase()}`}>{status}</span><p>{scope}</p></div>)}
        </div></section>
        <section className="method-callout"><span>Working source-linked demonstration — not a customer control decision</span><p>The live GitHub path is implemented. Customer use would still require approved connections, customer-defined policies, identity and access controls, operational monitoring and production key management.</p><Link href="/learn">Learn how this was engineered →</Link></section>
      </main>
    </div>
  );
}
