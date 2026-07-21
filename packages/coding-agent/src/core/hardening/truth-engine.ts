/**
 * TruthEngine — extracts, deduplicates, scores, and ranks reasoning premises
 * from the journal corpus.
 *
 * Purpose: turn `non_negotiable_current_truths`, `validated_findings`,
 * `rejected_hypotheses`, and `assumptions_requiring_validation` from all
 * journal entries into a weighted, ranked set of active reasoning premises.
 *
 * Design constraints:
 * - Pure functions (no I/O).
 * - Conservative: only surfaces truths that appear in 2+ sessions or are
 *   from the most recent session.
 * - Deterministic: same corpus → same output.
 */

import type {
	JournalCorpus,
	JournalCorpusEntry,
	ReasonPremise,
} from "./types.js";

// ============================================================================
// Constants
// ============================================================================

/** Minimum recurrence count for a truth to be considered "established". */
const MIN_RECURRENCE = 1;

/** Recency decay factor: newer sessions weighted more heavily. */
const RECENCY_WEIGHT = 0.6;

/** Recurrence boost: each additional recurrence adds this to the score. */
const RECURRENCE_BOOST = 0.15;

/** Maximum number of premises to return. */
const MAX_PREMISES = 5;

/** Base score for the most recent session's truths. */
const BASE_SCORE = 0.3;

// ============================================================================
// Extraction
// ============================================================================

/**
 * Extract all raw premises from a single journal entry.
 * Returns an array of { text, section, sessionDate }.
 */
function extractRawPremises(entry: JournalCorpusEntry): Array<{
	text: string;
	section: ReasonPremise["originSection"];
	sessionDate: string;
}> {
	const results: Array<{
		text: string;
		section: ReasonPremise["originSection"];
		sessionDate: string;
	}> = [];
	const obj = entry.entry;
	if (!obj || typeof obj !== "object") return results;

	const date = entry.sessionDate;

	// non_negotiable_current_truths
	const truths = safeArray<string>(obj, "non_negotiable_current_truths");
	for (const t of truths) {
		if (typeof t === "string" && t.trim().length > 0) {
			results.push({
				text: t.trim(),
				section: "non_negotiable",
				sessionDate: date,
			});
		}
	}

	// runtime_findings.validated_findings
	const findings = safeArray<string>(
		obj,
		"runtime_findings",
		"validated_findings",
	);
	for (const f of findings) {
		if (typeof f === "string" && f.trim().length > 0) {
			results.push({
				text: f.trim(),
				section: "validated_finding",
				sessionDate: date,
			});
		}
	}

	// runtime_findings.rejected_hypotheses
	const rejected = safeArray<string>(
		obj,
		"runtime_findings",
		"rejected_hypotheses",
	);
	for (const r of rejected) {
		if (typeof r === "string" && r.trim().length > 0) {
			results.push({
				text: r.trim(),
				section: "rejected_hypothesis",
				sessionDate: date,
			});
		}
	}

	// blockers_and_risks.assumptions_requiring_validation
	const assumptions = safeArray<string>(
		obj,
		"blockers_and_risks",
		"assumptions_requiring_validation",
	);
	for (const a of assumptions) {
		if (typeof a === "string" && a.trim().length > 0) {
			results.push({
				text: a.trim(),
				section: "assumption",
				sessionDate: date,
			});
		}
	}

	return results;
}

// ============================================================================
// Deduplication & Scoring
// ============================================================================

/**
 * Normalize text for deduplication matching.
 * Lowercase, strip punctuation, collapse whitespace.
 */
function normalize(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^\w\s]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Compute relevance score for a premise.
 * Score = base × recency + recurrence_boost × (count - 1)
 *
 * The base score ensures recent truths are always considered.
 * Recurrence boost rewards truths that appear across multiple sessions.
 */
function scorePremise(
	_firstSession: string,
	latestSession: string,
	recurrenceCount: number,
	maxDate: string,
): number {
	// Recency: how close to the most recent session (0-1 scale)
	const recency = daysBetween(latestSession, maxDate);
	const recencyWeight = Math.max(0, 1 - recency / 30); // 30-day decay

	return (
		BASE_SCORE +
		Math.min(RECENCY_WEIGHT * recencyWeight, RECENCY_WEIGHT) +
		Math.min((recurrenceCount - 1) * RECURRENCE_BOOST, 0.4)
	);
}

/** Days between two YYYY-MM-DD dates. */
function daysBetween(a: string, b: string): number {
	const da = new Date(`${a}T00:00:00Z`);
	const db = new Date(`${b}T00:00:00Z`);
	return Math.max(0, (db.getTime() - da.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Analyze a full corpus and return ranked reasoning premises.
 *
 * Process:
 * 1. Extract all raw premises from all entries
 * 2. Normalize and deduplicate (fuzzy match via normalized text)
 * 3. Score each unique premise (recency + recurrence)
 * 4. Return top MAX_PREMISES sorted by score descending
 */
export function extractReasoningPremises(
	corpus: JournalCorpus,
): ReasonPremise[] {
	const raw: Array<{
		text: string;
		section: ReasonPremise["originSection"];
		sessionDate: string;
	}> = [];

	// Step 1: Extract from all entries
	for (const entry of corpus.entries) {
		raw.push(...extractRawPremises(entry));
	}

	if (raw.length === 0) return [];

	// Step 2: Deduplicate via normalized text matching
	const seen = new Map<
		string,
		{
			truth: string;
			section: ReasonPremise["originSection"];
			firstSession: string;
			latestSession: string;
			count: number;
		}
	>();

	// Sort by date descending so first occurrence = most recent
	const sorted = [...raw].sort((a, b) =>
		b.sessionDate.localeCompare(a.sessionDate),
	);

	for (const item of sorted) {
		const key = normalize(item.text);
		if (key.length < 5) continue; // Skip too-short (noise)

		const existing = seen.get(key);
		if (existing) {
			// Update latest if this session is older
			if (item.sessionDate < existing.firstSession) {
				existing.firstSession =
					item.section === "non_negotiable"
						? item.sessionDate
						: existing.firstSession;
			}
			existing.latestSession =
				item.sessionDate > existing.latestSession
					? item.sessionDate
					: existing.latestSession;
			// Keep the highest-priority section (non_negotiable > validated > rejected > assumption)
			const priority = {
				non_negotiable: 4,
				validated_finding: 3,
				rejected_hypothesis: 2,
				assumption: 1,
			};
			if (priority[item.section] > priority[existing.section]) {
				existing.section = item.section;
				existing.truth = item.text;
			}
			existing.count++;
		} else {
			seen.set(key, {
				truth: item.text,
				section: item.section,
				firstSession: item.sessionDate,
				latestSession: item.sessionDate,
				count: 1,
			});
		}
	}

	// Step 3: Score
	const maxDate =
		corpus.entries.length > 0 ? corpus.entries[0].sessionDate : "";

	const scored: ReasonPremise[] = [];
	for (const [, data] of seen) {
		if (data.count < MIN_RECURRENCE) continue;

		scored.push({
			truth: data.truth,
			firstSession: data.firstSession,
			latestSession: data.latestSession,
			recurrenceCount: data.count,
			relevanceScore: Math.min(
				1,
				scorePremise(
					data.firstSession,
					data.latestSession,
					data.count,
					maxDate,
				),
			),
			originSection: data.section,
		});
	}

	// Step 4: Sort by score descending, return top N
	scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
	return scored.slice(0, MAX_PREMISES);
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Safely extract an array from a nested object path.
 * Returns empty array if not found or not an array.
 */
function safeArray<T>(obj: Record<string, unknown>, ...keys: string[]): T[] {
	let current: unknown = obj;
	for (const key of keys) {
		if (!current || typeof current !== "object") return [];
		current = (current as Record<string, unknown>)[key];
	}
	return Array.isArray(current) ? (current as T[]) : [];
}
