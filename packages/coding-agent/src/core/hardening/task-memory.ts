/**
 * TaskMemory — external typed state dictionary re-injected each turn.
 *
 * Design constraints:
 * - Serialized form ≤ 500 tokens (~1750 chars).
 * - Immutable fields (taskId, originalGoal, activeSkill, activeRole) never mutate.
 * - Mutable fields updated by memory-updater.ts at TurnEndEvent.
 * - Array eviction: oldest entry dropped when length exceeds max.
 * - Validation: all invariants checked before accepting any update.
 * - Zero runtime dependencies beyond Node built-ins.
 */

import {
	type CompanionRoutingDecision,
	routeAssistantCompanion,
} from "../companion/companion-routing.js";
import {
	type MemoryCandidate,
	memoryItemsFromTaskMemory,
	retrieveMemory,
} from "../memory/index.js";
import { estimateTokens } from "./skill-slicer.js";
import type { CheckpointArtifact, TaskMemory, TaskPhase } from "./types.js";

// ============================================================================
// Field limits (exported for use in updater + tests)
// ============================================================================

export const MAX_GOAL_CHARS = 400;
export const MAX_OBJECTIVE_CHARS = 120;
export const MAX_ITEM_CHARS = 80;
export const MAX_COMPANION_RATIONALE_CHARS = 140;
export const MAX_STEP_SUMMARY_CHARS = 80;
export const MAX_FACTS = 5;
export const MAX_COMPLETED_STEPS = 10;
export const MAX_HYPOTHESES = 5;
export const MAX_OPEN_ITEMS = 5;
export const MAX_TOUCHED_FILES = 10;
export const MAX_CHECKPOINTS = 3;
export const MAX_MEMORY_TOKENS = 500;
const SHARED_DOCTRINE_LINE =
	"Reason/Explanation/Rationality: Solaris shapes the explanation, Atoman drives the move, both stay answerable to reality.";
const MEMORY_PRECEDENCE_LINE =
	"Task-memory is heuristic carry-forward, not canonical runtime state. Prefer working-state and canonical task/journal anchors when they conflict.";

// ============================================================================
// Helpers
// ============================================================================

/**
 * Evict oldest entries when array length exceeds max.
 * Returns a new array — does not mutate input.
 */
export function evict<T>(arr: T[], max: number): T[] {
	if (arr.length <= max) return arr;
	return arr.slice(arr.length - max);
}

/**
 * Truncate and trim a string to max characters.
 */
export function truncateField(s: string, max: number): string {
	return s.trim().slice(0, max);
}

// ============================================================================
// Initializer
// ============================================================================

/**
 * Create a fresh TaskMemory for a new agent session.
 *
 * @param goal        - The user's first message / task description.
 * @param activeSkill - Active skill name, or null.
 * @param activeRole  - Active role within the skill, or null.
 */
export function formatCompanionOrientation(
	orientation: TaskMemory["companionOrientation"],
): "Solaris" | "Atoman" | "Atoman & Solaris" {
	switch (orientation) {
		case "solaris":
			return "Solaris";
		case "atoman":
			return "Atoman";
		default:
			return "Atoman & Solaris";
	}
}

function buildCompanionRationale(
	orientation: TaskMemory["companionOrientation"],
): string {
	if (orientation === "blended") {
		return truncateField(
			"The opening task signal mixes exploration and execution pressure, so the continuity lens stays blended.",
			MAX_COMPANION_RATIONALE_CHARS,
		);
	}

	return truncateField(
		`The opening task signal leans ${formatCompanionOrientation(orientation)}, so continuity starts with ${formatCompanionOrientation(orientation)}.`,
		MAX_COMPANION_RATIONALE_CHARS,
	);
}

/**
 * A new task's memory. `companion` is the session's decision for the prompt
 * that opened it; the goal is routed here only where no session decided.
 */
export function initTaskMemory(
	goal: string,
	activeSkill: string | null,
	activeRole: string | null = null,
	companion?: CompanionRoutingDecision,
): TaskMemory {
	const companionDecision = companion ?? routeAssistantCompanion(goal);
	return {
		taskId: crypto.randomUUID(),
		originalGoal: truncateField(goal, MAX_GOAL_CHARS),
		activeSkill,
		activeRole,
		turnIndex: 0,
		taskPhase: "planning",
		companionOrientation: companionDecision.orientation,
		companionRationale: buildCompanionRationale(companionDecision.orientation),
		companionSignal: companionDecision.signal,
		companionCertainty: companionDecision.certainty,
		companionPreservedContinuity: companionDecision.preservedContinuity,
		establishedFacts: [],
		currentObjective: truncateField(goal, MAX_OBJECTIVE_CHARS),
		completedSteps: [],
		eliminatedHypotheses: [],
		openItems: [],
		touchedFiles: { read: [], modified: [] },
		recentCheckpoints: [],
	};
}

// ============================================================================
// Serializer
// ============================================================================

/**
 * Serialize TaskMemory to a compact, LLM-readable string.
 *
 * Format is designed for fast model parsing:
 * - Fixed-label lines for immutable context
 * - Bulleted lists for variable-length arrays
 * - Total ≤ 500 tokens when all fields are at capacity
 */
function summarizeCheckpoint(checkpoint: CheckpointArtifact): string {
	const head =
		checkpoint.nextMove ??
		checkpoint.whatChanged[0] ??
		checkpoint.whatLearned[0] ??
		"checkpoint";
	return truncateField(head, MAX_ITEM_CHARS);
}

function latestCheckpoint(memory: TaskMemory): CheckpointArtifact | undefined {
	return memory.recentCheckpoints.at(-1);
}

function preferredMemoryObjective(memory: TaskMemory): string {
	const checkpoint = latestCheckpoint(memory);
	return checkpoint?.nextMove ?? memory.currentObjective;
}

function renderContinueTaskSelection(
	candidates: readonly MemoryCandidate[],
): string[] {
	if (candidates.length === 0) {
		return [];
	}

	const lines = ["Selection:"];
	for (const candidate of candidates.slice(0, 2)) {
		const preview =
			candidate.item.kind === "goal"
				? candidate.item.summary
				: candidate.item.kind === "checkpoint"
					? (candidate.item.nextMove ??
						candidate.item.whatChanged[0] ??
						candidate.item.whatLearned[0] ??
						"checkpoint")
					: candidate.item.kind === "fact"
						? candidate.item.claim
						: candidate.item.kind === "question"
							? candidate.item.question
							: candidate.item.kind === "decision"
								? candidate.item.decision
								: candidate.item.kind === "file_evidence"
									? candidate.item.path
									: candidate.item.kind === "doctrine_anchor"
										? candidate.item.path
										: candidate.item.query;
		lines.push(
			`- ${candidate.item.kind}: ${truncateField(preview, MAX_ITEM_CHARS)}`,
		);
	}
	return lines;
}

export function serializeMemory(memory: TaskMemory): string {
	const objective = preferredMemoryObjective(memory);
	const retrieval = retrieveMemory(
		memoryItemsFromTaskMemory({ memory }),
		"continue-task",
		{
			query: [objective, ...memory.openItems.slice(0, 2)]
				.filter(Boolean)
				.join("\n"),
			activePaths: [
				...memory.touchedFiles.modified,
				...memory.touchedFiles.read,
			],
			taskId: memory.taskId,
			sessionId: memory.taskId,
			maxItems: 6,
		},
	);
	const lines: string[] = [
		`━━━ TASK MEMORY — TURN ${memory.turnIndex} ━━━`,
		`Memory Goal: ${memory.originalGoal}`,
		`Phase: ${memory.taskPhase} | Turn: ${memory.turnIndex}`,
		`Skill: ${memory.activeSkill ?? "none"} / ${memory.activeRole ?? "general"}`,
		`Companion: ${formatCompanionOrientation(memory.companionOrientation)} — ${memory.companionRationale}`,
		`Companion Routing: signal=${memory.companionSignal} | certainty=${memory.companionCertainty} | preservedContinuity=${memory.companionPreservedContinuity ? "yes" : "no"}`,
		SHARED_DOCTRINE_LINE,
		MEMORY_PRECEDENCE_LINE,
		`Memory Objective: ${objective}`,
	];

	if (memory.establishedFacts.length > 0) {
		lines.push(`Facts:`);
		for (const f of memory.establishedFacts) {
			lines.push(`- ${f}`);
		}
	}

	if (memory.completedSteps.length > 0) {
		lines.push(`Done:`);
		for (const s of memory.completedSteps) {
			lines.push(`- [t${s.turn}] ${s.summary} → ${s.outcome}`);
		}
	}

	if (memory.eliminatedHypotheses.length > 0) {
		lines.push(`Ruled out:`);
		for (const h of memory.eliminatedHypotheses) {
			lines.push(`- ${h}`);
		}
	}

	if (memory.openItems.length > 0) {
		lines.push(`Open:`);
		for (const o of memory.openItems) {
			lines.push(`- ${o}`);
		}
	}

	if (memory.recentCheckpoints.length > 0) {
		lines.push("Checkpoints:");
		for (const checkpoint of memory.recentCheckpoints) {
			lines.push(`- ${summarizeCheckpoint(checkpoint)}`);
		}
	}

	const selectionLines = renderContinueTaskSelection(retrieval.items);
	if (selectionLines.length > 0) {
		lines.push(...selectionLines);
	}

	const readCount = memory.touchedFiles.read.length;
	const modCount = memory.touchedFiles.modified.length;
	if (readCount > 0 || modCount > 0) {
		lines.push(`Files: ${readCount} read, ${modCount} modified`);
	}

	lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

	return lines.join("\n");
}

// ============================================================================
// Validation
// ============================================================================

/**
 * Validate all invariants of a TaskMemory object.
 *
 * @returns Array of error strings. Empty array = valid.
 */
export function validateMemory(memory: TaskMemory): string[] {
	const errors: string[] = [];

	if (!memory.taskId) {
		errors.push("taskId is required");
	}
	if (!memory.originalGoal) {
		errors.push("originalGoal is required");
	}
	if (memory.originalGoal && memory.originalGoal.length > MAX_GOAL_CHARS) {
		errors.push(
			`originalGoal exceeds ${MAX_GOAL_CHARS} chars (got ${memory.originalGoal.length})`,
		);
	}
	if (memory.currentObjective.length > MAX_OBJECTIVE_CHARS) {
		errors.push(
			`currentObjective exceeds ${MAX_OBJECTIVE_CHARS} chars (got ${memory.currentObjective.length})`,
		);
	}
	if (!["solaris", "atoman", "blended"].includes(memory.companionOrientation)) {
		errors.push(
			`invalid companionOrientation: "${memory.companionOrientation}"`,
		);
	}
	if (memory.companionRationale.length > MAX_COMPANION_RATIONALE_CHARS) {
		errors.push(
			`companionRationale exceeds ${MAX_COMPANION_RATIONALE_CHARS} chars (got ${memory.companionRationale.length})`,
		);
	}
	if (
		![
			"explicit_override",
			"distress",
			"urgency",
			"continuation",
			"mixed_continuity",
			"weak_continuity",
			"blended",
			"scored",
			"default",
		].includes(memory.companionSignal)
	) {
		errors.push(`invalid companionSignal: "${memory.companionSignal}"`);
	}
	if (!["high", "medium", "low"].includes(memory.companionCertainty)) {
		errors.push(`invalid companionCertainty: "${memory.companionCertainty}"`);
	}
	if (typeof memory.companionPreservedContinuity !== "boolean") {
		errors.push("companionPreservedContinuity must be boolean");
	}
	if (memory.turnIndex < 0) {
		errors.push("turnIndex must be >= 0");
	}

	const validPhases: TaskPhase[] = [
		"planning",
		"executing",
		"verifying",
		"done",
	];
	if (!validPhases.includes(memory.taskPhase)) {
		errors.push(`invalid taskPhase: "${memory.taskPhase}"`);
	}

	if (memory.establishedFacts.length > MAX_FACTS) {
		errors.push(`establishedFacts exceeds max ${MAX_FACTS} entries`);
	}
	if (memory.completedSteps.length > MAX_COMPLETED_STEPS) {
		errors.push(`completedSteps exceeds max ${MAX_COMPLETED_STEPS} entries`);
	}
	if (memory.eliminatedHypotheses.length > MAX_HYPOTHESES) {
		errors.push(`eliminatedHypotheses exceeds max ${MAX_HYPOTHESES} entries`);
	}
	if (memory.openItems.length > MAX_OPEN_ITEMS) {
		errors.push(`openItems exceeds max ${MAX_OPEN_ITEMS} entries`);
	}
	if (memory.touchedFiles.read.length > MAX_TOUCHED_FILES) {
		errors.push(`touchedFiles.read exceeds max ${MAX_TOUCHED_FILES} entries`);
	}
	if (memory.touchedFiles.modified.length > MAX_TOUCHED_FILES) {
		errors.push(
			`touchedFiles.modified exceeds max ${MAX_TOUCHED_FILES} entries`,
		);
	}
	if (memory.recentCheckpoints.length > MAX_CHECKPOINTS) {
		errors.push(`recentCheckpoints exceeds max ${MAX_CHECKPOINTS} entries`);
	}

	for (const f of memory.establishedFacts) {
		if (f.length > MAX_ITEM_CHARS) {
			errors.push(`fact exceeds ${MAX_ITEM_CHARS} chars: "${f.slice(0, 30)}…"`);
		}
	}
	for (const h of memory.eliminatedHypotheses) {
		if (h.length > MAX_ITEM_CHARS) {
			errors.push(
				`hypothesis exceeds ${MAX_ITEM_CHARS} chars: "${h.slice(0, 30)}…"`,
			);
		}
	}
	for (const o of memory.openItems) {
		if (o.length > MAX_ITEM_CHARS) {
			errors.push(
				`openItem exceeds ${MAX_ITEM_CHARS} chars: "${o.slice(0, 30)}…"`,
			);
		}
	}
	for (const s of memory.completedSteps) {
		if (s.summary.length > MAX_STEP_SUMMARY_CHARS) {
			errors.push(
				`completedStep summary exceeds ${MAX_STEP_SUMMARY_CHARS} chars`,
			);
		}
		if (!["success", "partial", "failed"].includes(s.outcome)) {
			errors.push(`invalid step outcome: "${s.outcome}"`);
		}
	}
	for (const checkpoint of memory.recentCheckpoints) {
		if (!checkpoint.id) {
			errors.push("checkpoint id is required");
		}
		if (!checkpoint.createdAt) {
			errors.push("checkpoint createdAt is required");
		}
		if (checkpoint.whatChanged.length > MAX_OPEN_ITEMS) {
			errors.push(
				`checkpoint whatChanged exceeds max ${MAX_OPEN_ITEMS} entries`,
			);
		}
		if (checkpoint.whatLearned.length > MAX_FACTS) {
			errors.push(`checkpoint whatLearned exceeds max ${MAX_FACTS} entries`);
		}
		if (checkpoint.unresolved.length > MAX_OPEN_ITEMS) {
			errors.push(
				`checkpoint unresolved exceeds max ${MAX_OPEN_ITEMS} entries`,
			);
		}
	}

	return errors;
}

// ============================================================================
// Token budget check
// ============================================================================

/**
 * Check whether the serialized memory fits within MAX_MEMORY_TOKENS.
 * Returns null on pass, error string if over budget.
 */
export function checkMemoryBudget(memory: TaskMemory): string | null {
	const serialized = serializeMemory(memory);
	const tokens = estimateTokens(serialized);
	if (tokens > MAX_MEMORY_TOKENS) {
		return `Memory serialization is ${tokens} tokens (exceeds MAX_MEMORY_TOKENS ${MAX_MEMORY_TOKENS})`;
	}
	return null;
}
