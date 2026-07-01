/**
 * Truth Engine — tests for extracting, deduplicating, and scoring reasoning premises.
 */

import { describe, expect, it } from "vitest";
import { extractReasoningPremises } from "../../src/core/hardening/truth-engine.js";
import type { JournalCorpus, JournalCorpusEntry } from "../../src/core/hardening/types.js";

// ============================================================================
// Helpers
// ============================================================================

function makeEntry(sessionDate: string, truths: string[], findings: string[] = []): JournalCorpusEntry {
	return {
		filePath: `/journal/${sessionDate}.md`,
		sessionDate,
		entry: {
			session_header: { journal_version: "1.0", session_id: "test" },
			non_negotiable_current_truths: truths,
			runtime_findings: {
				validated_findings: findings,
				rejected_hypotheses: [],
				open_hypotheses: [],
				insertion_points: [],
				runtime_constraints: [],
				measured_signals: [],
			},
			decision_register: { decisions_made: [], decisions_deferred: [] },
			blockers_and_risks: {
				active_blockers: [],
				active_risks: [],
				assumptions_requiring_validation: [],
			},
			handoff_state: {
				next_agent_or_owner: "test",
				exact_next_task: "test",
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

describe("extractReasoningPremises", () => {
	it("returns empty array for empty corpus", () => {
		expect(extractReasoningPremises(makeCorpus([]))).toEqual([]);
	});

	it("returns empty array for entries with no truths", () => {
		const entry: JournalCorpusEntry = {
			filePath: "/journal/2026-04-05.md",
			sessionDate: "2026-04-05",
			entry: {
				non_negotiable_current_truths: [],
				runtime_findings: {
					validated_findings: [],
					rejected_hypotheses: [],
					open_hypotheses: [],
					insertion_points: [],
					runtime_constraints: [],
					measured_signals: [],
				},
				decision_register: { decisions_made: [], decisions_deferred: [] },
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
			},
			errors: [],
		};
		expect(extractReasoningPremises(makeCorpus([entry]))).toEqual([]);
	});

	it("extracts truths from a single entry", () => {
		const corpus = makeCorpus([makeEntry("2026-04-05", ["Truth A", "Truth B"], ["Finding 1"])]);

		const premises = extractReasoningPremises(corpus);
		expect(premises.length).toBeGreaterThan(0);
		expect(premises[0].originSection).toBe("non_negotiable");
	});

	it("deduplicates identical truths across sessions", () => {
		const corpus = makeCorpus([
			makeEntry("2026-04-07", ["ContextEvent.messages is the injection point"]),
			makeEntry("2026-04-06", ["ContextEvent.messages is the injection point"]),
			makeEntry("2026-04-05", ["ContextEvent.messages is the injection point"]),
		]);

		const premises = extractReasoningPremises(corpus);
		// Should be deduplicated to 1 premise
		const matchCount = premises.filter((p) => p.truth.includes("ContextEvent")).length;
		expect(matchCount).toBe(1);
		expect(premises.find((p) => p.truth.includes("ContextEvent"))?.recurrenceCount).toBe(3);
	});

	it("scores higher for higher recurrence", () => {
		const corpus = makeCorpus([
			makeEntry("2026-04-07", ["Rare truth"]),
			makeEntry("2026-04-06", ["Frequent truth"]),
			makeEntry("2026-04-05", ["Frequent truth"]),
			makeEntry("2026-04-04", ["Frequent truth"]),
		]);

		const premises = extractReasoningPremises(corpus);
		const frequent = premises.find((p) => p.truth.includes("Frequent"));
		const rare = premises.find((p) => p.truth.includes("Rare"));
		if (frequent && rare) {
			expect(frequent.relevanceScore).toBeGreaterThan(rare.relevanceScore);
		}
	});

	it("limits results to MAX_PREMISES (5)", () => {
		const corpus = makeCorpus([makeEntry("2026-04-05", ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8"])]);

		const premises = extractReasoningPremises(corpus);
		expect(premises.length).toBeLessThanOrEqual(5);
	});

	it("skips entries with null entry", () => {
		const entry: JournalCorpusEntry = {
			filePath: "/journal/2026-04-05.md",
			sessionDate: "2026-04-05",
			entry: null,
			errors: ["No YAML"],
		};
		expect(extractReasoningPremises(makeCorpus([entry]))).toEqual([]);
	});

	it("includes validated_findings as premises", () => {
		const corpus = makeCorpus([makeEntry("2026-04-05", [], ["Context drift confirmed at turn 25"])]);

		const premises = extractReasoningPremises(corpus);
		const findings = premises.filter((p) => p.originSection === "validated_finding");
		expect(findings.length).toBeGreaterThan(0);
	});

	it("extracts assumptions_requiring_validation", () => {
		const corpus = makeCorpus([makeEntry("2026-04-05", [])]);

		const entryWithAssumptions = corpus.entries[0];
		(entryWithAssumptions.entry as any).blockers_and_risks.assumptions_requiring_validation = [
			"Assumption X needs validation",
		];

		const premises = extractReasoningPremises(makeCorpus([entryWithAssumptions]));
		const assumptions = premises.filter((p) => p.originSection === "assumption");
		expect(assumptions.length).toBeGreaterThan(0);
	});

	it("returns sorted by relevanceScore descending", () => {
		const corpus = makeCorpus([
			makeEntry("2026-04-07", ["Recent"]),
			makeEntry("2026-04-05", ["Recent"]),
			makeEntry("2026-04-03", ["Old"]),
		]);

		const premises = extractReasoningPremises(corpus);
		if (premises.length >= 2) {
			expect(premises[0].relevanceScore >= premises[1].relevanceScore).toBe(true);
		}
	});
});
