import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson } from "../app/lib/evidence/canonical.ts";
import { evaluatePassport } from "../app/lib/evidence/evaluate.ts";
import { createRepresentativeExport } from "../app/lib/evidence/export.ts";
import { representativePassport } from "../app/lib/evidence/sample.ts";
import type { ReleasePassport } from "../app/lib/evidence/types.ts";

test("canonical JSON is independent of key insertion order", () => {
  assert.equal(canonicalJson({ zebra: 1, alpha: { two: 2, one: 1 } }), canonicalJson({ alpha: { one: 1, two: 2 }, zebra: 1 }));
});

test("the representative export is deterministic and explicitly unsigned", async () => {
  const evaluation = evaluatePassport(representativePassport);
  const first = await createRepresentativeExport(representativePassport, evaluation);
  const second = await createRepresentativeExport(representativePassport, evaluation);
  assert.equal(first.integrity.digest, second.integrity.digest);
  assert.equal(first.integrity.signatureStatus, "unsigned_representative_export");
  assert.match(first.integrity.statement, /not a digital signature/i);
});

test("changing evidence changes the export digest", async () => {
  const changed = structuredClone(representativePassport) as ReleasePassport; changed.title = "Changed title";
  const originalExport = await createRepresentativeExport(representativePassport, evaluatePassport(representativePassport));
  const changedExport = await createRepresentativeExport(changed, evaluatePassport(changed));
  assert.notEqual(originalExport.integrity.digest, changedExport.integrity.digest);
});
