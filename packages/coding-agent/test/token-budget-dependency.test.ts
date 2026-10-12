import { getEncoding } from "js-tiktoken";
import { describe, expect, it } from "vitest";
import {
	countTextTokens,
	enforceTokenBudget,
} from "../src/core/token-budget.js";

describe("declared tokenizer dependency", () => {
	it("uses exact o200k encoding for multilingual input", () => {
		const text = "Source-first continuity — 日本語 and Ελληνικά.";
		const expected = getEncoding("o200k_base").encode(text).length;
		expect(countTextTokens(text, { encoding: "o200k_base" })).toEqual({
			tokens: expected,
			exact: true,
			method: "encoding:o200k_base",
		});
	});

	it("retains explicit approximate fallback for an unknown model", () => {
		expect(
			countTextTokens("fixture", { modelId: "unknown-offline-model" }),
		).toEqual({
			tokens: 2,
			exact: false,
			method: "approximate:chars/4",
		});
	});

	it("enforces a declared exact-encoding budget including the notice", () => {
		const options = { encoding: "o200k_base" as const };
		const text = "Reviewable evidence preserves the source. ".repeat(40);
		const truncated = enforceTokenBudget(text, 32, options);
		expect(truncated.length).toBeLessThan(text.length);
		expect(truncated).toContain("Truncated");
		expect(countTextTokens(truncated, options).tokens).toBeLessThanOrEqual(32);
	});
});
