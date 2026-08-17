import { canonicalJson, sha256Hex } from "./canonical.ts";
import type { PassportEvaluation, ReleasePassport } from "./types.ts";

export async function createEvidenceExport(passport: ReleasePassport, evaluation: PassportEvaluation, representation: "representative-demonstration" | "live-source-evidence") {
  const envelope = {
    schemaVersion: "ai-change-evidence-passport.v1",
    representation,
    generatedAt: evaluation.evaluatedAt,
    passport,
    evaluation,
  } as const;

  return {
    ...envelope,
    integrity: {
      algorithm: "SHA-256",
      canonicalization: "recursively-sorted-json-keys",
      digest: await sha256Hex(canonicalJson(envelope)),
      signatureStatus: representation === "live-source-evidence" ? "unsigned_source-linked_export" : "unsigned_representative_export",
      statement: "The digest detects changes to this export envelope. It is not a digital signature, a production seal, or proof of source-system authenticity.",
    },
    limitations: [
      representation === "live-source-evidence" ? "Source-linked demonstration; not a customer control decision." : "Representative output — not a live customer artifact.",
      "Source systems remain authoritative.",
      "Missing evidence is unresolved; it is not treated as a failed control.",
      "This prototype does not approve releases or determine APRA compliance.",
    ],
  };
}

export function createRepresentativeExport(passport: ReleasePassport, evaluation: PassportEvaluation) {
  return createEvidenceExport(passport, evaluation, "representative-demonstration");
}
