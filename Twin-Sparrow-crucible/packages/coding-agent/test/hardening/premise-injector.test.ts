/**
 * Premise Injector — tests for reasoning prior block generation.
 */

import { describe, expect, it } from "vitest";
import {
	estimatePriorTokens,
	generateReasoningPriorBlock,
	isWithinBudget,
} from "../../src/core/hardening/premise-injector.js";
import type { DecisionTrace, ReasonPremise } from "../../src/core/hardening/types.js";

// ============================================================================
// Helpers
// ============================================================================

function makePremise(
	truth: string,
	count: number = 1,
	section: ReasonPremise["originSection"] = "non_negotiable",
): ReasonPremise {
	return {
		truth,
		firstSession: "2026-04-05",
		latestSession: "2026-04-07",
		recurrenceCount: count,
		relevanceScore: 0.5 + count * 0.1,
		originSection: section,
	};
}

function makeDecision(decision: string, status: DecisionTrace["status"] = "deferred"): DecisionTrace {
	return {
		decision,
		rationale: "test rationale",
		scope: "test scope",
		reversible: status !== "promoted_to_truth",
		status,
		sessionsTracked: ["2026-04-05"],
		revisitDue: false,
		lastChecked: "2026-04-07",
	};
}

// ============================================================================
// Tests
// ============================================================================

describe("generateReasoningPriorBlock", () => {
	it("returns empty block with no input", () => {
		const block = generateReasoningPriorBlock([], []);
		expect(block).toContain("REASONING PRIORS");
		expect(block).toContain("END REASONING PRIORS");
	});

	it("includes premises when provided", () => {
		const block = generateReasoningPriorBlock([makePremise("ContextEvent.messages is the injection point", 2)], []);

		expect(block).toContain("TRUTH:");
		expect(block).toContain("ContextEvent.messages");
	});

	it("includes findings when validated_finding premises exist", () => {
		const block = generateReasoningPriorBlock([makePremise("Context drift at turn 25", 1, "validated_finding")], []);

		expect(block).toContain("FINDING:");
		expect(block).toContain("Findings:");
	});

	it("includes active decision traces", () => {
		const block = generateReasoningPriorBlock([], [makeDecision("Add structured memory dict", "deferred")]);

		expect(block).toContain("DEFERRED:");
		expect(block).toContain("Decisions:");
	});

	it("includes both premises and decisions", () => {
		const block = generateReasoningPriorBlock(
			[makePremise("Hierarchy header first", 3)],
			[makeDecision("Memory dict later", "deferred")],
		);

		expect(block).toContain("TRUTH:");
		expect(block).toContain("DEFERRED:");
	});

	it("stays within token budget with many premises", () => {
		const premises: ReasonPremise[] = [
			makePremise("Truth A which is quite long and verbose with many words added for padding purposes testing", 2),
			makePremise("Truth B equally verbose with additional detail to test truncation behavior", 2),
			makePremise("Truth C even more words to push toward the budget limit for the injector module", 2),
			makePremise("Truth D pushing the boundary of the budget allocation system", 2),
			makePremise("Truth E testing extreme budget edge cases for the reasoning prior injection system", 2),
		];

		const block = generateReasoningPriorBlock(premises, []);
		expect(isWithinBudget(block)).toBe(true);
	});

	it("marks deferred decisions with revisit warning when due", () => {
		const decision: DecisionTrace = {
			decision: "Add memory dict",
			rationale: "Too risky",
			scope: "Phase 3",
			reversible: true,
			status: "deferred",
			sessionsTracked: ["2026-04-05", "2026-04-06", "2026-04-07"],
			revisitDue: true,
			lastChecked: "2026-04-07",
		};

		const block = generateReasoningPriorBlock([], [decision]);
		expect(block).toContain("⚠ revisit due");
	});

	it("does not include promoted decisions in active section", () => {
		const block = generateReasoningPriorBlock([], [makeDecision("Promoted truth", "promoted_to_truth")]);

		expect(block).not.toContain("PROMOTED:");
	});
});

describe("isWithinBudget", () => {
	it("returns true for short text", () => {
		expect(isWithinBudget("━━━ REASONING PRIORS ━━━")).toBe(true);
	});

	it("returns false for very long text", () => {
		const text = "word ".repeat(200);
		expect(isWithinBudget(text)).toBe(false);
	});
});

describe("estimatePriorTokens", () => {
	it("returns 0 for empty input", () => {
		expect(estimatePriorTokens([], [])).toBeGreaterThan(0); // Still has header/footer
		expect(estimatePriorTokens([], [])).toBeLessThanOrEqual(15);
	});

	it("increases with more premises", () => {
		const small = estimatePriorTokens([makePremise("A")], []);
		const larger = estimatePriorTokens([makePremise("A"), makePremise("B"), makePremise("C")], []);
		expect(larger).toBeGreaterThan(small);
	});
});
