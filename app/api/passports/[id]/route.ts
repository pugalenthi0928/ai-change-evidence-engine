import { getLivePassportById } from "../../../../db/evidence-repository";
import { evaluatePassport } from "../../../lib/evidence/evaluate";
import { representativePassport } from "../../../lib/evidence/sample";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (id === representativePassport.id) return Response.json({ representation: "representative-demonstration", passport: representativePassport, evaluation: evaluatePassport(representativePassport) });
  try {
    const passport = await getLivePassportById(id);
    if (!passport) return Response.json({ error: "Passport not found." }, { status: 404 });
    return Response.json({ representation: "live-source-evidence", passport, evaluation: evaluatePassport(passport, new Date().toISOString()) }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ error: "Live evidence storage is temporarily unavailable." }, { status: 503 });
  }
}
