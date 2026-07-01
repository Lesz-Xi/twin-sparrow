/**
 * Decision Delta — tests for tracking decisions across journal sessions.
 */

import { describe, expect, it } from "vitest";
import {
	buildDecisionTraces,
	filterAttentionNeeded,
	filterPromotedToTruth,
} from "../../src/core/hardening/decision-delta.js";
import type { DecisionTrace, JournalCorpus, JournalCorpusEntry } from "../../src/core/hardening/types.js";

// ============================================================================
// Helpers
// ============================================================================

function makeEntry(
	sessionDate: string,
	decisions_made: Record<string, unknown>[] = [],
	decisions_deferred: Record<string, unknown>[] = [],
): JournalCorpusEntry {
	return {
		filePath: `/journal/${sessionDate}.md`,
		sessionDate,
		entry: {
			session_header: { journal_version: "1.0", session_id: "test" },
			non_negotiable_current_truths: [],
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
		} as any,
		errors: [],
	};
}

function makeCorpus(entries: JournalCorpusEntry[]): JournalCorpus {
	return {
		entries: entries.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate)),
		unparseableFiles: [],
		totalScanned: entries.length,
	};
}

// ============================================================================
// Tests
// ============================================================================

describe("buildDecisionTraces", () => {
	it("returns empty array for entries with no decisions", () => {
		expect(buildDecisionTraces(makeCorpus([makeEntry("2026-04-05")]))).toEqual([]);
	});

	it("returns empty array for empty corpus", () => {
		expect(buildDecisionTraces(makeCorpus([]))).toEqual([]);
	});

	it("tracks a single made decision", () => {
		const corpus = makeCorpus([
			makeEntry("2026-04-05", [
				{
					decision: "Use ContextEvent for injection",
					rationale: "Safest insertion point",
					scope: "Phase 1",
					reversible: true,
				},
			]),
		]);

		const traces = buildDecisionTraces(corpus);
		expect(traces).toHaveLength(1);
		expect(traces[0].decision).toBe("Use ContextEvent for injection");
		expect(traces[0].reversible).toBe(true);
	});

	it("tracks a deferred decision", () => {
		const corpus = makeCorpus([
			makeEntry(
				"2026-04-05",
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

		const traces = buildDecisionTraces(corpus);
		expect(traces).toHaveLength(1);
		expect(traces[0].status).toBe("deferred");
	});

	it("groups similar decisions across sessions", () => {
		const corpus = makeCorpus([
			makeEntry("2026-04-07", [
				{ decision: "Use ContextEvent for injection", rationale: "Safest", scope: "Phase 1", reversible: true },
			]),
			makeEntry("2026-04-05", [
				{ decision: "Use ContextEvent for injection", rationale: "Safest", scope: "Phase 1", reversible: true },
			]),
		]);

		const traces = buildDecisionTraces(corpus);
		expect(traces).toHaveLength(1);
		expect(traces[0].sessionsTracked).toHaveLength(2);
	});

	it("promotes to truth after 3+ sessions reaffirming", () => {
		const corpus = makeCorpus([
			makeEntry("2026-04-07", [
				{
					decision: "Start with hierarchy header only",
					rationale: "Lowest blast radius",
					scope: "Phase 1",
					reversible: false,
				},
			]),
			makeEntry("2026-04-06", [
				{
					decision: "Start with hierarchy header only",
					rationale: "Lowest blast radius",
					scope: "Phase 1",
					reversible: false,
				},
			]),
			makeEntry("2026-04-05", [
				{
					decision: "Start with hierarchy header only",
					rationale: "Lowest blast radius",
					scope: "Phase 1",
					reversible: false,
				},
			]),
		]);

		const traces = buildDecisionTraces(corpus);
		const truth = traces.find((t) => t.status === "promoted_to_truth");
		expect(truth).toBeDefined();
	});

	it("skips entries with null entry", () => {
		const entry: JournalCorpusEntry = {
			filePath: "/journal/2026-04-05.md",
			sessionDate: "2026-04-05",
			entry: null,
			errors: ["No YAML"],
		};
		expect(buildDecisionTraces(makeCorpus([entry]))).toEqual([]);
	});
});

describe("filterAttentionNeeded", () => {
	it("returns only deferred and attention-worthy decisions", () => {
		const traces: DecisionTrace[] = [
			{
				decision: "Deferred A",
				rationale: "",
				scope: "",
				reversible: true,
				status: "deferred",
				sessionsTracked: ["2026-04-05", "2026-04-06", "2026-04-07"],
				revisitDue: false,
				lastChecked: "2026-04-07",
			},
			{
				decision: "Promoted",
				rationale: "",
				scope: "",
				reversible: false,
				status: "promoted_to_truth",
				sessionsTracked: ["2026-04-01", "2026-04-02", "2026-04-03"],
				revisitDue: false,
				lastChecked: "2026-04-07",
			},
			{
				decision: "Implemented",
				rationale: "",
				scope: "",
				reversible: true,
				status: "implemented",
				sessionsTracked: ["2026-04-05"],
				revisitDue: false,
				lastChecked: "2026-04-07",
			},
		];

		const filtered = filterAttentionNeeded(traces);
		expect(filtered).toHaveLength(1);
		expect(filtered[0].decision).toBe("Deferred A");
	});

	it("returns empty for no attention-worthy decisions", () => {
		expect(filterAttentionNeeded([])).toEqual([]);
	});
});

describe("filterPromotedToTruth", () => {
	it("returns only promoted decisions", () => {
		const traces: DecisionTrace[] = [
			{
				decision: "Promoted",
				rationale: "",
				scope: "",
				reversible: false,
				status: "promoted_to_truth",
				sessionsTracked: ["2026-04-01", "2026-04-02", "2026-04-03"],
				revisitDue: false,
				lastChecked: "2026-04-07",
			},
			{
				decision: "Deferred",
				rationale: "",
				scope: "",
				reversible: true,
				status: "deferred",
				sessionsTracked: ["2026-04-05"],
				revisitDue: false,
				lastChecked: "2026-04-07",
			},
		];

		const filtered = filterPromotedToTruth(traces);
		expect(filtered).toHaveLength(1);
		expect(filtered[0].decision).toBe("Promoted");
	});
});
