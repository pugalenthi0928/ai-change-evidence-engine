const REVIEW_TERMS = new Set(["gift card", "urgent transfer", "crypto refund"]);

export function classifyPaymentDescription(description) {
  if (typeof description !== "string" || description.trim().length === 0) throw new TypeError("description must be a non-empty string");
  const normalized = description.trim().toLowerCase();
  const matchedTerms = [...REVIEW_TERMS].filter((term) => normalized.includes(term));
  return {
    decision: matchedTerms.length > 0 ? "manual_review" : "continue",
    matchedTerms,
    model: "transparent-rules-demo-v1",
  };
}
