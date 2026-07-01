import { describe, expect, test } from "vitest";
import { shouldIncludeSidecarContextForPrompt } from "../src/core/sidecar-prompt-policy.js";

describe("sidecar prompt policy", () => {
	test("does not inject sidecar context for ordinary prompts", () => {
		expect(shouldIncludeSidecarContextForPrompt("Hey, Chief")).toBe(false);
		expect(
			shouldIncludeSidecarContextForPrompt("Fix this TypeScript error for me"),
		).toBe(false);
		expect(
			shouldIncludeSidecarContextForPrompt("Can we patch this robustly?"),
		).toBe(false);
	});

	test("injects sidecar context for current browser/page references", () => {
		expect(shouldIncludeSidecarContextForPrompt("Thoughts on this?")).toBe(
			true,
		);
		expect(
			shouldIncludeSidecarContextForPrompt("What do you think about this?"),
		).toBe(true);
		expect(
			shouldIncludeSidecarContextForPrompt("Summarize the current page"),
		).toBe(true);
		expect(
			shouldIncludeSidecarContextForPrompt("Use the sidecar context"),
		).toBe(true);
	});

	test("does not treat ambiguous image prompts as sidecar prompts", () => {
		expect(shouldIncludeSidecarContextForPrompt("Explain this", 1)).toBe(false);
		expect(shouldIncludeSidecarContextForPrompt("Thoughts on this?", 1)).toBe(
			false,
		);
		expect(shouldIncludeSidecarContextForPrompt("Summarize this page", 1)).toBe(
			true,
		);
	});
});
