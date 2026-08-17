import assert from "node:assert/strict";
import test from "node:test";

const developmentPreviewMeta =
  /<meta(?=[^>]*\bname=["']codex-preview["'])(?=[^>]*\bcontent=["']development["'])[^>]*>/i;

let workerPromise;

function loadWorker() {
  if (!workerPromise) {
    const workerUrl = new URL("../dist/server/index.js", import.meta.url);
    workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
    workerPromise = import(workerUrl.href).then((module) => module.default);
  }
  return workerPromise;
}

async function fetchWorker(path, accept = "application/json") {
  const worker = await loadWorker();
  return worker.fetch(
    new Request(`http://localhost${path}`, { headers: { accept } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders development preview metadata", async () => {
  const response = await fetchWorker("/", "text/html");

  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-type") ?? "",
    /^text\/html\b/i,
  );
  const html = await response.text();
  assert.match(html, developmentPreviewMeta);
  assert.match(html, /AI Change Evidence Engine/i);
  assert.match(html, /Human decision required/i);
  assert.match(html, /Representative output/i);
});

test("returns the representative passport API", async () => {
  const response = await fetchWorker("/api/passports/PAYMENTS-2026-0817");
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.representation, "representative-demonstration");
  assert.equal(payload.passport.id, "PAYMENTS-2026-0817");
  assert.equal(payload.evaluation.status, "human_decision_required");
  assert.equal(payload.evaluation.unresolved, 1);
  assert.equal(payload.evaluation.expected, 11);
});

test("exports a digest-bearing document with an explicit unsigned status", async () => {
  const response = await fetchWorker(
    "/api/passports/PAYMENTS-2026-0817/export",
  );
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("content-disposition") ?? "",
    /attachment; filename=/,
  );
  const payload = await response.json();
  assert.match(payload.integrity.digest, /^[0-9a-f]{64}$/);
  assert.equal(
    payload.integrity.signatureStatus,
    "unsigned_representative_export",
  );
  assert.match(payload.integrity.statement, /not a digital signature/i);
});
