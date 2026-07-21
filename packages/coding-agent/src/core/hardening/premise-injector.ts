/**
 * PremiseInjector — generates a condensed, token-budgeted reasoning-prior
 * block from ranked premises and decision traces.
 *
 * Purpose: combine truth-engine output and decision-delta tracking into
 * a single injection string that fits within the per-turn context budget.
 *
 * Design constraints:
 * - ≤ 100 tokens (~350 chars)
 * - Pure function: (premises[], decisions[]) → string
 * - Graceful degradation: if no premises available, returns empty string
 * - Boundary-marked for reliable LLM parsing
 */

import type { DecisionTrace, ReasonPremise } from "./types.js";

// ============================================================================
// Constants
// ============================================================================

const MAX_INJECTION_TOKENS = 100;
const APPROX_CHARS_PER_TOKEN = 4;
const MAX_INJECTION_CHARS = MAX_INJECTION_TOKENS * APPROX_CHARS_PER_TOKEN;

/** Budget allocation across subsections */
const BUDGET_TRUTHS = 180; // ~50 tokens
const _BUDGET_DECISIONS = 100; // ~25 tokens
const BUDGET_FINDINGS = 70; // ~15 tokens

// ============================================================================
// Token estimation (aligns with SkillSlicer/PersonaHeader convention)
// ============================================================================

/**
 * Estimate token count using the same word-count heuristic as SkillSlicer.
 * words × 1.3 ≈ token count
 */
function estimateTokens(text: string): number {
	const words = text.split(/\s+/).filter(Boolean);
	return Math.ceil(words.length * 1.3);
}

// ============================================================================
// Injection generation
// ============================================================================

/**
 * Generate a condensed reasoning-prior injection block.
 *
 * Output format:
 * ━━━ REASONING PRIORS ━━━
 * Premises:
 * • TRUTH: ContextEvent.messages = injection point (4×, recurred)
 * • TRUTH: Phase 1 = hierarchy header only (still holding)
 * Findings:
 * • Qwen3-6B context drift confirmed at turn ~25
 * Decisions:
 * • DEFERRED: "Add structured memory dict" — revisit: after Phase 1 eval
 * ━━━ END REASONING PRIORS ━━━
 *
 * @param premises - Ranked reasoning premises (from TruthEngine)
 * @param decisions - Active decision traces (from DecisionDelta)
 * @returns Injection string, or empty string if nothing to inject
 */
export function generateReasoningPriorBlock(
	premises: ReasonPremise[],
	decisions: DecisionTrace[],
): string {
	const parts: string[] = [];

	// Header
	parts.push("━━━ REASONING PRIORS ━━━");

	// --- Premises ---
	const premiseLines: string[] = [];
	let charBudget = BUDGET_TRUTHS;

	for (const p of premises) {
		if (charBudget <= 0) break;

		const label = formatOriginLabel(p.originSection);
		const recurrency = formatRecurrence(p);
		const line = `• ${label}: ${p.truth} (${recurrency})`;

		if (line.length <= charBudget) {
			premiseLines.push(line);
			charBudget -= line.length;
		} else {
			// Truncate to fit
			const available = charBudget - 3; // leave room for "…)"
			if (available > 15) {
				premiseLines.push(
					`• ${label}: ${p.truth.slice(0, available)}…) (${recurrency})`,
				);
			}
			break;
		}
	}

	if (premiseLines.length > 0) {
		parts.push("Premises:");
		parts.push(...premiseLines);
	}

	// --- Findings (validated findings from premises) ---
	const findings = premises.filter(
		(p) => p.originSection === "validated_finding",
	);
	if (
		findings.length > 0 &&
		parts.join("\n").length < MAX_INJECTION_CHARS - BUDGET_FINDINGS
	) {
		parts.push("Findings:");
		for (const f of findings.slice(0, 2)) {
			parts.push(`• ${f.truth.slice(0, 70)}${f.truth.length > 70 ? "…" : ""}`);
		}
	}

	// --- Decision traces ---
	const activeDecisions = decisions
		.filter((d) => d.status === "deferred" || d.status === "active")
		.slice(0, 2);

	if (activeDecisions.length > 0) {
		parts.push("Decisions:");
		for (const d of activeDecisions) {
			const statusLabel = d.status === "deferred" ? "DEFERRED" : "ACTIVE";
			const revisit = d.revisitDue ? " ⚠ revisit due" : "";
			const line = `• ${statusLabel}: "${d.decision.slice(0, 50)}${d.decision.length > 50 ? "…" : ""}"${revisit}`;
			if (parts.join("\n").length + line.length < MAX_INJECTION_CHARS - 30) {
				parts.push(line);
			}
		}
	}

	// Footer
	parts.push("━━━ END REASONING PRIORS ━━━");

	const result = parts.join("\n");

	// Hard budget check
	if (estimateTokens(result) > MAX_INJECTION_TOKENS) {
		// Strip findings section first, then truncate
		const withoutFindings = parts.filter(
			(l) =>
				l !== "Findings:" &&
				!findings.some((f) => l.includes(f.truth.slice(0, 20))),
		);
		const fallback = withoutFindings.join("\n");
		if (estimateTokens(fallback) <= MAX_INJECTION_TOKENS) return fallback;

		// Last resort: header + top 2 premises + footer
		return [
			"━━━ REASONING PRIORS ━━━",
			...premiseLines.slice(0, 2),
			"━━━ END REASONING PRIORS ━━━",
		].join("\n");
	}

	return result;
}

// ============================================================================
// Formatting helpers
// ============================================================================

/** Format the origin section as a short label. */
function formatOriginLabel(section: ReasonPremise["originSection"]): string {
	switch (section) {
		case "non_negotiable":
			return "TRUTH";
		case "validated_finding":
			return "FINDING";
		case "rejected_hypothesis":
			return "REJECTED";
		case "assumption":
			return "ASSUMPTION";
	}
}

/** Format recurrence info as a short string. */
function formatRecurrence(p: ReasonPremise): string {
	const parts: string[] = [];

	if (p.recurrenceCount > 1) {
		parts.push(`${p.recurrenceCount}×`);
	}

	// Show recency if not from the latest session
	if (p.firstSession !== p.latestSession) {
		parts.push("recurred");
	} else {
		parts.push("new");
	}

	return parts.join(", ");
}

// ============================================================================
// Budget validation
// ============================================================================

/**
 * Check whether the generated block is within token budget.
 * Returns true if within limit, false if over.
 */
export function isWithinBudget(text: string): boolean {
	return estimateTokens(text) <= MAX_INJECTION_TOKENS;
}

/**
 * Estimate token count of the reasoning prior block.
 */
export function estimatePriorTokens(
	premises: ReasonPremise[],
	decisions: DecisionTrace[],
): number {
	const block = generateReasoningPriorBlock(premises, decisions);
	return estimateTokens(block);
}
