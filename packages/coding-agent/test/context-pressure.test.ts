import { describe, expect, it } from "vitest";
import { shouldCompact } from "../src/core/compaction/compaction.js";
import {
	CONTEXT_CRITICAL_THRESHOLD_PERCENT,
	CONTEXT_WARNING_THRESHOLD_PERCENT,
	getContextPressureLevel,
} from "../src/core/context-pressure.js";

const settings = {
	enabled: true,
	reserveTokens: 50,
	keepRecentTokens: 100,
};

describe("context pressure policy", () => {
	it("uses the same boundaries for footer pressure and compaction", () => {
		expect(getContextPressureLevel(CONTEXT_WARNING_THRESHOLD_PERCENT)).toBe(
			"normal",
		);
		expect(
			getContextPressureLevel(CONTEXT_WARNING_THRESHOLD_PERCENT + 0.1),
		).toBe("warning");
		expect(getContextPressureLevel(CONTEXT_CRITICAL_THRESHOLD_PERCENT)).toBe(
			"warning",
		);
		expect(
			getContextPressureLevel(CONTEXT_CRITICAL_THRESHOLD_PERCENT + 0.1),
		).toBe("critical");

		expect(shouldCompact(900, 1_000, settings)).toBe(false);
		expect(shouldCompact(901, 1_000, settings)).toBe(true);
	});

	it("preserves an earlier reserve-token safety boundary", () => {
		expect(shouldCompact(851, 1_000, { ...settings, reserveTokens: 150 })).toBe(
			true,
		);
	});

	it("does not trigger when disabled or the context window is invalid", () => {
		expect(shouldCompact(999, 1_000, { ...settings, enabled: false })).toBe(
			false,
		);
		expect(shouldCompact(1, 0, settings)).toBe(false);
	});
});
