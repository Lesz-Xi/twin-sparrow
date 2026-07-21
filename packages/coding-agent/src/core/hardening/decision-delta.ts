/**
 * DecisionDelta — tracks decisions across journal sessions to detect
 * follow-through, reversals, and promotion-to-truth patterns.
 *
 * Purpose: turn the `decision_register` from passive logs into
 * active decision traces that reveal whether the team is following
 * through on its own choices.
 *
 * Design constraints:
 * - Pure functions (no I/O).
 * - Deterministic: same corpus → same traces.
 * - Conservative promotion: a decision must appear in 3+ sessions
 *   to be promoted to truth status.
 */

import type {
	DecisionTrace,
	JournalCorpus,
	JournalCorpusEntry,
} from "./types.js";

// ============================================================================
// Constants
// ============================================================================

/** Minimum sessions a deferred decision must be tracked before revisit is due. */
const REVISIT_SESSION_THRESHOLD = 3;

/** Minimum sessions for a decision to be promoted to truth. */
const PROMOTION_THRESHOLD = 3;

/** Similarity threshold for matching decisions across sessions (0-1). */
const SIMILARITY_THRESHOLD = 0.7;

// ============================================================================
// Text similarity (lightweight — no external deps)
// ============================================================================

/**
 * Compute Jaccard similarity between two strings based on word overlap.
 * Returns 0-1 score. Sufficient for decision text matching.
 */
function textSimilarity(a: string, b: string): number {
	const wordsA = new Set(
		a
			.toLowerCase()
			.split(/\s+/)
			.filter((w) => w.length > 2),
	);
	const wordsB = new Set(
		b
			.toLowerCase()
			.split(/\s+/)
			.filter((w) => w.length > 2),
	);

	if (wordsA.size === 0 || wordsB.size === 0) return 0;

	let intersection = 0;
	for (const w of wordsA) {
		if (wordsB.has(w)) intersection++;
	}

	return intersection / Math.max(1, wordsA.size + wordsB.size - intersection);
}

// ============================================================================
// Extraction
// ============================================================================

interface RawDecision {
	decision: string;
	rationale: string;
	scope: string;
	reversible: boolean;
	sessionDate: string;
	kind: "made" | "deferred";
	reason?: string;
	revisitTrigger?: string;
}

/**
 * Extract all decisions from a single journal entry.
 */
function extractDecisions(entry: JournalCorpusEntry): RawDecision[] {
	const results: RawDecision[] = [];
	const obj = entry.entry;
	if (!obj || typeof obj !== "object") return results;

	const date = entry.sessionDate;

	// decisions_made
	const made = safeArray<Record<string, unknown>>(
		obj,
		"decision_register",
		"decisions_made",
	);
	for (const d of made) {
		if (typeof d === "object" && d && typeof (d as any).decision === "string") {
			results.push({
				decision: (d as any).decision,
				rationale: stringOrEmpty(d.rationale),
				scope: stringOrEmpty(d.scope),
				reversible: d.reversible !== false,
				sessionDate: date,
				kind: "made",
			});
		}
	}

	// decisions_deferred
	const deferred = safeArray<Record<string, unknown>>(
		obj,
		"decision_register",
		"decisions_deferred",
	);
	for (const d of deferred) {
		if (typeof d === "object" && d && typeof (d as any).decision === "string") {
			results.push({
				decision: (d as any).decision,
				rationale: stringOrEmpty(d.reason),
				scope: "",
				reversible: true, // deferred decisions are inherently revisitable
				sessionDate: date,
				kind: "deferred",
				reason: stringOrEmpty(d.reason),
				revisitTrigger: stringOrEmpty(d.revisit_trigger),
			});
		}
	}

	return results;
}

// ============================================================================
// Trace Building
// ============================================================================

/**
 * Build decision traces across the full corpus.
 *
 * Process:
 * 1. Extract all decisions from all entries
 * 2. Group by text similarity (fuzzy match)
 * 3. Track each group's lifecycle across sessions
 * 4. Compute status based on trajectory
 */
export function buildDecisionTraces(corpus: JournalCorpus): DecisionTrace[] {
	// Step 1: Extract all raw decisions
	const raw: RawDecision[] = [];
	for (const entry of corpus.entries) {
		raw.push(...extractDecisions(entry));
	}

	if (raw.length === 0) return [];

	// Step 2: Group by similarity
	const groups = new Map<number, RawDecision[]>();
	let groupId = 0;

	// Sort by date descending
	const sorted = [...raw].sort((a, b) =>
		b.sessionDate.localeCompare(a.sessionDate),
	);

	for (const decision of sorted) {
		let matched = false;

		for (const [id, group] of groups) {
			const representative = group[0];
			const sim = textSimilarity(decision.decision, representative.decision);
			if (sim >= SIMILARITY_THRESHOLD) {
				groups.get(id)!.push(decision);
				matched = true;
				break;
			}
		}

		if (!matched) {
			groups.set(groupId, [decision]);
			groupId++;
		}
	}

	// Step 3: Build traces
	const traces: DecisionTrace[] = [];
	const maxDate =
		corpus.entries.length > 0 ? corpus.entries[0].sessionDate : "";

	for (const [, group] of groups) {
		const first = group[group.length - 1]; // Oldest
		const latest = group[0]; // Most recent
		const sessions = [...new Set(group.map((d) => d.sessionDate))].sort();

		const hasDeferred = group.some((d) => d.kind === "deferred");
		const hasMade = group.some((d) => d.kind === "made");
		const sessionCount = sessions.length;

		// Determine status
		let status: DecisionTrace["status"] = "active";

		// Deferred: deferred decision that's been tracked across sessions
		if (hasDeferred && !hasMade) {
			if (sessionCount >= REVISIT_SESSION_THRESHOLD) {
				const triggers = group
					.map((d) => d.revisitTrigger)
					.filter(Boolean) as string[];
				const revisitDue = checkRevisitTriggers(triggers, maxDate);
				if (revisitDue) {
					status = "deferred";
				} else if (sessionCount >= PROMOTION_THRESHOLD) {
					status = "promoted_to_truth";
				} else {
					status = "deferred";
				}
			} else {
				// Single session deferred — still track it as deferred
				status = "deferred";
			}
		} else if (hasMade && !hasDeferred && sessionCount >= PROMOTION_THRESHOLD) {
			status = "promoted_to_truth"; // Consistently reaffirmed
		} else if (hasDeferred && hasMade && sessionCount >= 2) {
			status = "implemented"; // Was deferred, then made
		}

		traces.push({
			decision: latest.decision,
			rationale: latest.rationale || first.rationale,
			scope: latest.scope || first.scope,
			reversible: latest.reversible,
			status,
			sessionsTracked: sessions,
			revisitDue:
				hasDeferred &&
				checkRevisitTrigger(latest.revisitTrigger || "", maxDate),
			lastChecked: maxDate,
		});
	}

	// Sort: deferred first (most actionable), then by session count descending
	traces.sort((a, b) => {
		const statusOrder = {
			deferred: 0,
			active: 1,
			implemented: 2,
			reversed: 3,
			promoted_to_truth: 4,
		};
		if (statusOrder[a.status] !== statusOrder[b.status])
			return statusOrder[a.status] - statusOrder[b.status];
		return b.sessionsTracked.length - a.sessionsTracked.length;
	});

	return traces;
}

// ============================================================================
// Revisit trigger checking
// ============================================================================

/**
 * Check if any revisit trigger condition is met.
 * Simple keyword matching: looks for "after phase X", "after N sessions",
 * date-based triggers, etc.
 */
function checkRevisitTriggers(
	triggers: string[],
	currentContextDate: string,
): boolean {
	return triggers.some((t) => checkRevisitTrigger(t, currentContextDate));
}

function checkRevisitTrigger(
	trigger: string,
	_currentContextDate: string,
): boolean {
	if (!trigger) return false;

	const lower = trigger.toLowerCase();

	// "after phase 1 eval" / "after eval"
	if (lower.includes("after ") && lower.includes("eval")) {
		// We can't know if eval happened without runtime context
		// Default to false — requires manual confirmation
		return false;
	}

	// "after N sessions"
	const sessionMatch = lower.match(/after\s+(\d+)\s+sessions?/);
	if (sessionMatch) {
		const _required = parseInt(sessionMatch[1], 10);
		// This is checked at trace level via sessionCount
		return false; // Context-dependent
	}

	// "after 30 days" / date-based
	const dayMatch = lower.match(/after\s+(\d+)\s+days?/);
	if (dayMatch) {
		const _days = parseInt(dayMatch[1], 10);
		// Can't check without knowing decision date
		return false;
	}

	// Default: trigger not automatically met
	return false;
}

// ============================================================================
// Filtering
// ============================================================================

/**
 * Filter traces to only those that need attention.
 * Returns deferred + active decisions that are due for revisit.
 */
export function filterAttentionNeeded(
	traces: DecisionTrace[],
): DecisionTrace[] {
	return traces.filter(
		(t) =>
			t.status === "deferred" ||
			(t.status === "active" &&
				t.reversible &&
				t.sessionsTracked.length >= REVISIT_SESSION_THRESHOLD),
	);
}

/**
 * Filter traces to only those promoted to truth.
 */
export function filterPromotedToTruth(
	traces: DecisionTrace[],
): DecisionTrace[] {
	return traces.filter((t) => t.status === "promoted_to_truth");
}

// ============================================================================
// Helpers
// ============================================================================

function safeArray<T>(obj: Record<string, unknown>, ...keys: string[]): T[] {
	let current: unknown = obj;
	for (const key of keys) {
		if (!current || typeof current !== "object") return [];
		current = (current as Record<string, unknown>)[key];
	}
	return Array.isArray(current) ? (current as T[]) : [];
}

function stringOrEmpty(val: unknown): string {
	return typeof val === "string" ? val : "";
}
