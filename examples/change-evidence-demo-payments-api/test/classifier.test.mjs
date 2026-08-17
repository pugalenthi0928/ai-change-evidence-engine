import assert from "node:assert/strict";
import test from "node:test";
import { classifyPaymentDescription } from "../src/classifier.mjs";

test("continues an ordinary payment", () => {
  assert.deepEqual(classifyPaymentDescription("Weekly groceries"), { decision: "continue", matchedTerms: [], model: "transparent-rules-demo-v1" });
});

test("surfaces the exact reason for manual review", () => {
  assert.deepEqual(classifyPaymentDescription("Urgent transfer for gift card"), { decision: "manual_review", matchedTerms: ["gift card", "urgent transfer"], model: "transparent-rules-demo-v1" });
});

test("rejects an empty description", () => {
  assert.throws(() => classifyPaymentDescription("  "), /non-empty string/);
});
