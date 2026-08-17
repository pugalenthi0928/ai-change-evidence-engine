"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

interface EventSummary {
  id: string;
  eventName: string;
  action: string | null;
  repository: string | null;
  receivedAt: string;
  lastReceivedAt: string | null;
  attemptCount: number;
  outcome: string;
  signatureVerified: boolean;
  evidenceIds: string[];
  releaseCaseId: string | null;
  processingMs: number | null;
  payloadDigest: string | null;
}

function short(value: string | null, length = 16) {
  if (!value) return "—";
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [connection, setConnection] = useState<"configured" | "unconfigured" | "unknown">("unknown");
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");
  const fetchEvents = useCallback(() => {
    fetch("/api/events", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { connection?: "configured" | "unconfigured"; events?: EventSummary[] };
        setEvents(body.events ?? []);
        setConnection(body.connection ?? "unknown");
        setState(response.ok ? "ready" : "unavailable");
      })
      .catch(() => setState("unavailable"));
  }, []);
  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  function refresh() {
    setState("loading");
    fetchEvents();
  }

  return (
    <div className="events-shell">
      <header className="method-nav"><Link href="/" className="brand-lockup method-brand"><span className="brand-mark">A</span><span className="brand-name">AI CHANGE</span><span className="product-name">Event Inspector</span></Link><nav><Link className="quiet-link" href="/">Passport</Link><Link className="quiet-link" href="/learn">Build guide</Link></nav></header>
      <main className="events-main">
        <div className="events-heading"><div><span className="eyebrow">Safe operational metadata</span><h1>Verified deliveries, without retaining raw payloads.</h1><p>This view exposes the event contract and correlation result. Signatures are checked before parsing; payload bodies are not retained.</p></div><button type="button" onClick={refresh}>Refresh events</button></div>
        <div className="pipeline-map events-pipeline"><b>GitHub</b><i>HMAC verified</i><b>Normalizer</b><i>facts + keys</i><b>Release assembler</b><i>deterministic evaluation</i><b>Passport</b></div>
        {state === "unavailable" ? <div className="events-notice">The live evidence store is temporarily unavailable. The representative passport still works independently.</div> : null}
        {state === "loading" ? <div className="events-notice">Reading recent verified deliveries…</div> : null}
        {state === "ready" && events.length === 0 ? <div className="events-empty"><span className="connection-dot state-waiting" /><h2>{connection === "unconfigured" ? "GitHub connection not configured" : "Waiting for a verified GitHub delivery"}</h2><p>{connection === "unconfigured" ? "The evidence store is empty and the receiver has no runtime secret. This is an explicit setup gap, not a successful live connection." : <>Configure GitHub webhooks for <code>pull_request</code>, <code>pull_request_review</code> and <code>workflow_run</code>.</>}</p><Link href="/learn">Follow the event walkthrough</Link></div> : null}
        {events.length > 0 ? <section className="events-table" aria-label="Recent GitHub webhook events">
          <div className="events-row events-table-head"><span>Received</span><span>Repository / event</span><span>Verification</span><span>Evidence output</span><span>Correlation</span></div>
          {events.map((event) => <article className="events-row" key={event.id}>
            <div><strong>{new Date(event.receivedAt).toLocaleString("en-AU")}</strong><code>{short(event.id, 20)}</code></div>
            <div><strong>{event.repository ?? "Unknown repository"}</strong><span>{event.eventName} · {event.action ?? "unknown"}</span></div>
            <div><span className="verified-label"><i />{event.signatureVerified ? "Signature verified" : "Not verified"}</span><code>sha256:{short(event.payloadDigest, 12)}</code></div>
            <div><strong>{event.evidenceIds.length} fact{event.evidenceIds.length === 1 ? "" : "s"}</strong><code>{event.processingMs ?? "—"} ms · {event.attemptCount} attempt{event.attemptCount === 1 ? "" : "s"}</code></div>
            <div>{event.releaseCaseId ? <Link href="/">Open Live tab · {short(event.releaseCaseId, 20)}</Link> : <span className="unlinked-label">Awaiting matching merged PR</span>}</div>
          </article>)}
        </section> : null}
        <section className="privacy-contract"><div><span className="eyebrow">Retained</span><p>Delivery ID, event/action, repository, payload digest, signature result, processing duration, evidence IDs and release correlation.</p></div><div><span className="eyebrow">Not retained</span><p>Raw request body, tokens, secrets, arbitrary PR descriptions, workflow logs or source code.</p></div></section>
      </main>
    </div>
  );
}
