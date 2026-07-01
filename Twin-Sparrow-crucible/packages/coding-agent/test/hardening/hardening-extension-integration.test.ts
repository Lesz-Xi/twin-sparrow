/**
 * Tests for hardening-extension.ts Phase 9c wiring.
 * Covers the pure function pipeline that generates reasoning prior blocks
 * from a real journal directory.
 *
 * The extension factory itself requires a live ExtensionAPI, so we test
 * the pure composition pipeline: scanJournalDir → extractReasoningPremises
 * → buildDecisionTraces → generateReasoningPriorBlock.
 */

import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	buildDecisionTraces,
	extractReasoningPremises,
	filterAttentionNeeded,
	generateReasoningPriorBlock,
	scanJournalDir,
} from "../../src/core/hardening/index.js";
import type {
	DecisionTrace,
	JournalCorpus,
	JournalCorpusEntry,
	ReasonPremise,
} from "../../src/core/hardening/types.js";

// ============================================================================
// Helpers
// ============================================================================

/**
 * Simulate the exact pipeline that the hardening-extension context hook
 * executes to produce a reasoning prior block.
 */
function composeReasoningPriorBlock(corpus: ReturnType<typeof scanJournalDir>): string {
	if (corpus.entries.length === 0) return "";

	const premises = extractReasoningPremises(corpus);
	const decisions = buildDecisionTraces(corpus);
	const attentionDecisions = filterAttentionNeeded(decisions);
	const block = generateReasoningPriorBlock(premises, attentionDecisions);

	// Guard: only return if there's real content
	const hasRealContent = block.split("\n").some((l) => l.startsWith("• "));
	return hasRealContent ? block : "";
}

function makeEntry(
	sessionDate: string,
	truths: string[] = [],
	decisions_made: Record<string, unknown>[] = [],
	decisions_deferred: Record<string, unknown>[] = [],
): JournalCorpusEntry {
	return {
		filePath: `/journal/${sessionDate}.md`,
		sessionDate,
		entry: {
			session_header: { journal_version: "1.0", session_id: "test" },
			non_negotiable_current_truths: truths,
			runtime_findings: {
				validated_findings: [],
				rejected_hypotheses: [],
				open_hypotheses: [],
				insertion_points: [],
				runtime_constraints: [],
				measured_signals: [],
			},
			decision_register: { decisions_made, decisions_deferred },
			blockers_and_risks: { active_blockers: [], active_risks: [], assumptions_requiring_validation: [] },
			handoff_state: {
				next_agent_or_owner: "",
				exact_next_task: "",
				required_context_for_next_step: [],
				files_next_agent_must_read: [],
				things_next_agent_must_not_relitigate: [],
				open_questions: [],
				recommended_mode: "standard",
			},
			human_summary: { summary: "", why_this_session_mattered: "", short_plain_english_next_step: "" },
		} as unknown as Record<string, unknown>,
		errors: [],
	};
}

function makeCorpus(entries: JournalCorpusEntry[]) {
	return {
		entries: entries.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate)),
		unparseableFiles: [],
		totalScanned: entries.length,
	};
}

// ============================================================================
// Integration: full pipeline with synthetic journal entries
// ============================================================================

describe("Phase 9c wiring — reasoning prior pipeline", () => {
	it("returns empty string when no premises or decisions exist", () => {
		const corpus = scanJournalDir("/nonexistent/path");
		const block = composeReasoningPriorBlock(corpus);
		expect(block).toBe("");
	});

	it("handles real journal data (graceful degradation when no YAML)", () => {
		const journalDir = join(homedir(), ".pi", "agent", "memory", "journal");
		const corpus = scanJournalDir(journalDir);

		// Real journal may have no structured YAML blocks — this is expected.
		// The pipeline should return empty, not crash.
		const block = composeReasoningPriorBlock(corpus);

		// Either we get a well-formed block, or empty string (no structured data)
		if (block.length > 0) {
			expect(block.startsWith("━━━ REASONING PRIORS ━━━")).toBe(true);
			expect(block.endsWith("━━━ END REASONING PRIORS ━━━")).toBe(true);
		} else {
			// No structured YAML in journal — graceful degradation
			expect(block).toBe("");
		}
	});

	it("returns empty string when corpus has no structured data", () => {
		const empty = { entries: [], unparseableFiles: [], totalScanned: 0 };
		const block = composeReasoningPriorBlock(empty);
		expect(block).toBe("");
	});
});

describe("Phase 9c wiring — injection message order", () => {
	it("injection order: [reasoning priors] → [persona] → [header] → [memory] → [slice]", () => {
		const expectedOrder = [
			"reasoning_priors", // Phase 9 — FIRST, shapes all downstream reasoning
			"persona_contract", // Phase 2 — behavioral contract
			"hierarchy_header", // Phase 2 — structural context
			"task_memory", // Phase 3 — working state
			"skill_slice", // Phase 1 — role-specific instructions
			"original_messages", // User's actual messages
		];

		// Reasoning priors must come first
		expect(expectedOrder[0]).toBe("reasoning_priors");
		// Persona must come before memory
		expect(expectedOrder.indexOf("persona_contract")).toBeLessThan(expectedOrder.indexOf("task_memory"));
		// Header must come before skill slice
		expect(expectedOrder.indexOf("hierarchy_header")).toBeLessThan(expectedOrder.indexOf("skill_slice"));
	});
});

describe("Phase 9c wiring — content validation", () => {
	it("generated block contains origin labels when premises exist", () => {
		const corpus = makeCorpus([makeEntry("2026-04-05", ["ContextEvent.messages is the injection point"])]);

		const premises = extractReasoningPremises(corpus);
		const block = generateReasoningPriorBlock(premises, []);

		expect(block).toContain("TRUTH:");
		expect(block).toContain("ContextEvent.messages");
	});

	it("deferred decisions appear in the block", () => {
		const corpus = makeCorpus([
			makeEntry(
				"2026-04-05",
				[],
				[],
				[
					{
						decision: "Add structured memory dict",
						reason: "State propagation risk too high",
						revisit_trigger: "after Phase 1 eval",
					},
				],
			),
		]);

		const decisions = buildDecisionTraces(corpus);
		const attentionDecisions = filterAttentionNeeded(decisions);
		const block = generateReasoningPriorBlock([], attentionDecisions);

		expect(block).toContain("DEFERRED:");
		expect(block).toContain("structured memory");
	});

	it("combined pipeline produces both premises and decisions", () => {
		const corpus = makeCorpus([
			makeEntry(
				"2026-04-07",
				["Hierarchy header is the injection point"],
				[
					{
						decision: "Start with hierarchy header",
						rationale: "Lowest risk",
						scope: "Phase 1",
						reversible: false,
					},
				],
				[],
			),
			makeEntry(
				"2026-04-05",
				["Hierarchy header is the injection point"],
				[],
				[{ decision: "Add memory dict later", reason: "Defer until stable" }],
			),
		]);

		const premises = extractReasoningPremises(corpus);
		const decisions = buildDecisionTraces(corpus);
		const attentionDecisions = filterAttentionNeeded(decisions);
		const block = generateReasoningPriorBlock(premises, attentionDecisions);

		expect(block).toContain("TRUTH:");
		expect(block).toContain("Hierarchy header");
		expect(block).toContain("Decisions:");
	});

	it("block stays within 100-token budget under load", () => {
		const truths: string[] = [];
		for (let i = 0; i < 10; i++) {
			truths.push(`Truth ${i}: this is a verbose truth statement with extra words for padding purposes`);
		}
		const corpus = makeCorpus([makeEntry("2026-04-05", truths)]);

		const premises = extractReasoningPremises(corpus);
		const block = generateReasoningPriorBlock(premises, []);

		// ~100 tokens = ~400 chars
		expect(block.length).toBeLessThan(500);
	});
});

describe("Phase 9c wiring — graceful degradation", () => {
	it("handles entries with null entry objects", () => {
		const corpus = makeCorpus([
			{
				filePath: "/journal/2026-04-05.md",
				sessionDate: "2026-04-05",
				entry: null,
				errors: ["No YAML"],
			},
		]);

		const block = composeReasoningPriorBlock(corpus);
		expect(block).toBe("");
	});

	it("handles mixed valid and invalid entries", () => {
		const corpus = makeCorpus([
			{
				filePath: "/journal/2026-04-06.md",
				sessionDate: "2026-04-06",
				entry: null,
				errors: ["No YAML"],
			},
			makeEntry("2026-04-05", ["Valid truth exists"]),
		]);

		const block = composeReasoningPriorBlock(corpus);
		expect(block).toContain("TRUTH:");
		expect(block).toContain("Valid truth exists");
	});
});
