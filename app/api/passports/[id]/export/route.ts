import { getLivePassportById } from "../../../../../db/evidence-repository";
import { evaluatePassport } from "../../../../lib/evidence/evaluate";
import { createEvidenceExport } from "../../../../lib/evidence/export";
import { representativePassport } from "../../../../lib/evidence/sample";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  let passport = representativePassport;
  let representation: "representative-demonstration" | "live-source-evidence" = "representative-demonstration";
  if (id !== representativePassport.id) {
    try {
      const livePassport = await getLivePassportById(id);
      if (!livePassport) return Response.json({ error: "Passport not found." }, { status: 404 });
      passport = livePassport;
      representation = "live-source-evidence";
    } catch {
      return Response.json({ error: "Live evidence storage is temporarily unavailable." }, { status: 503 });
    }
  }
  const evidenceExport = await createEvidenceExport(passport, evaluatePassport(passport, new Date().toISOString()), representation);
  const safeId = passport.id.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  return new Response(`${JSON.stringify(evidenceExport, null, 2)}\n`, {
    headers: {
      "content-disposition": `attachment; filename="${safeId}-${representation === "live-source-evidence" ? "live" : "representative"}.json"`,
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
