/**
 * MemoryUpdater — heuristic extraction of task state from turn output.
 *
 * Design constraints:
 * - Conservative bias: when uncertain, preserve the existing field value.
 * - Pure function: (old memory, turn output) → new memory candidate.
 * - Caller validates the candidate before accepting (see validateMemory in task-memory.ts).
 * - Heuristics are regex-based. False positive rate will be non-zero.
 *   If extraction quality is poor, set memoryUpdateMode = "off" in HardeningConfig.
 * - No I/O, no side effects.
 */

import { routeAssistantCompanion } from "../companion/companion-routing.js";
import { createCheckpointArtifact } from "../memory/memory-checkpoints.js";
import { isContinuitySensitiveMetaQuestion } from "../working-state.js";
import {
	evict,
	formatCompanionOrientation,
	MAX_CHECKPOINTS,
	MAX_COMPANION_RATIONALE_CHARS,
	MAX_COMPLETED_STEPS,
	MAX_FACTS,
	MAX_HYPOTHESES,
	MAX_ITEM_CHARS,
	MAX_OBJECTIVE_CHARS,
	MAX_OPEN_ITEMS,
	MAX_TOUCHED_FILES,
	truncateField,
} from "./task-memory.js";
import type {
	CheckpointArtifact,
	CompletedStep,
	TaskMemory,
	TaskPhase,
	TurnOutput,
	TurnToolResult,
} from "./types.js";

// ============================================================================
// Objective extraction
// ============================================================================

/**
 * Patterns that signal what the assistant intends to do next.
 * Match group 1 is the extracted objective text.
 */
const OBJECTIVE_CAPTURE = "([\\w][\\w\\s.,:/()'\"-]{5,140})";

const OBJECTIVE_PATTERNS: RegExp[] = [
	new RegExp(
		`(?:next[,\\s]+(?:I(?:'ll)?|we(?:'ll)?)\\s+(?:will\\s+)?)${OBJECTIVE_CAPTURE}`,
		"i",
	),
	new RegExp(
		`(?:now\\s+(?:I(?:'ll)?|I will|we(?:'ll)?|we will)\\s+)${OBJECTIVE_CAPTURE}`,
		"i",
	),
	new RegExp(`(?:step\\s+\\d+[:\\s]+)${OBJECTIVE_CAPTURE}`, "i"),
	new RegExp(
		`(?:my\\s+(?:next\\s+)?(?:objective|goal|target)[:\\s]+)${OBJECTIVE_CAPTURE}`,
		"i",
	),
	new RegExp(
		`(?:(?:I(?:'ll| will)|we(?:'ll| will)) now\\s+)${OBJECTIVE_CAPTURE}`,
		"i",
	),
	new RegExp(
		`(?:(?:I am going to|we are going to|I'm going to|we're going to|I'm now going to|we're now going to)\\s+)${OBJECTIVE_CAPTURE}`,
		"i",
	),
];

function extractObjective(text: string): string | null {
	for (const pattern of OBJECTIVE_PATTERNS) {
		const m = text.match(pattern);
		if (m?.[1]) {
			// Strip trailing sentence continuation without chopping dotted filenames like memory-updater.ts
			const cleaned = m[1].replace(/(?:[!?]|\.(?=\s|$)|\n).*$/s, "").trim();
			if (cleaned.length >= 8) {
				return truncateField(cleaned, MAX_OBJECTIVE_CHARS);
			}
		}
	}
	return null;
}

const LOW_SIGNAL_OBJECTIVE_TEXTS = new Set([
	"continue",
	"continue chief",
	"cool",
	"got it",
	"got it chief",
	"great",
	"nice",
	"ok",
	"ok chief",
	"okay",
	"okay chief",
	"perfect",
	"sounds good",
	"sounds good chief",
	"sure",
	"sure chief",
	"thank you",
	"thank you chief",
	"thanks",
	"thanks chief",
	"yes",
	"yes chief",
	"yep",
	"yep chief",
]);

function normalizeObjectiveText(value: string): string {
	return value
		.toLowerCase()
		.replace(/[.!?,]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function isLowSignalObjective(value: string | null | undefined): boolean {
	if (!value) {
		return true;
	}
	const normalized = normalizeObjectiveText(value);
	return (
		LOW_SIGNAL_OBJECTIVE_TEXTS.has(normalized) ||
		isContinuitySensitiveMetaQuestion(normalized)
	);
}

function formatObjectiveFiles(
	files: TaskMemory["touchedFiles"],
): string | null {
	const labels = [...files.modified, ...files.read]
		.map((filePath) => filePath.split(/[/\\]/).at(-1) ?? filePath)
		.filter(
			(label, index, arr) => label.length > 0 && arr.indexOf(label) === index,
		)
		.slice(0, 3);
	if (labels.length === 0) {
		return null;
	}
	if (labels.length === 1) {
		return labels[0];
	}
	if (labels.length === 2) {
		return `${labels[0]} and ${labels[1]}`;
	}
	return `${labels[0]}, ${labels[1]}, and ${labels[2]}`;
}

function deriveObjective(
	memory: TaskMemory,
	touchedFiles: TaskMemory["touchedFiles"],
	extracted: string | null,
): string {
	if (extracted && !isLowSignalObjective(extracted)) {
		return extracted;
	}
	const checkpointObjective = memory.recentCheckpoints.at(-1)?.nextMove;
	if (checkpointObjective && !isLowSignalObjective(checkpointObjective)) {
		return truncateField(checkpointObjective, MAX_OBJECTIVE_CHARS);
	}
	if (!isLowSignalObjective(memory.currentObjective)) {
		return memory.currentObjective;
	}
	const openItem = memory.openItems.find((item) => !isLowSignalObjective(item));
	if (openItem) {
		return truncateField(openItem, MAX_OBJECTIVE_CHARS);
	}
	const fileSummary = formatObjectiveFiles(touchedFiles);
	if (fileSummary) {
		return truncateField(
			`Continue the active ${memory.taskPhase} thread in ${fileSummary}.`,
			MAX_OBJECTIVE_CHARS,
		);
	}
	if (!isLowSignalObjective(memory.originalGoal)) {
		return truncateField(memory.originalGoal, MAX_OBJECTIVE_CHARS);
	}
	return truncateField(
		`Continue the active ${memory.taskPhase} thread.`,
		MAX_OBJECTIVE_CHARS,
	);
}

// ============================================================================
// Established facts extraction
// ============================================================================

const FACT_PATTERNS: RegExp[] = [
	/(?:this confirms(?: that)?\s+)([\w][\w\s,:-]{5,70})/i,
	/(?:(?:I(?:'ve)?|we(?:'ve)?)\s+(?:found|confirmed|verified|established)(?: that)?\s+)([\w][\w\s,:-]{5,70})/i,
	/(?:the (?:issue|problem|bug|root cause) is\s+)([\w][\w\s,:-]{5,70})/i,
	/(?:it (?:is|turns out to be)\s+)([\w][\w\s,:-]{5,70})/i,
	/(?:\[Fact\][:\s]+)([\w][\w\s,:-]{5,70})/i,
];

function extractFacts(text: string): string[] {
	const facts: string[] = [];
	for (const pattern of FACT_PATTERNS) {
		const m = text.match(pattern);
		if (m?.[1]) {
			const fact = truncateField(
				m[1].replace(/[.!?\n].*$/s, ""),
				MAX_ITEM_CHARS,
			);
			if (fact.length >= 10) facts.push(fact);
		}
	}
	return facts;
}

// ============================================================================
// Eliminated hypotheses extraction
// ============================================================================

const HYPOTHESIS_PATTERNS: RegExp[] = [
	/(?:ruled(?: this)? out[:\s]+)([\w][\w\s,:-]{5,70})/i,
	/(?:not the (?:issue|problem|case|cause)[:\s]*—?\s*)([\w][\w\s,:-]{5,70})/i,
	/(?:this is not\s+)([\w][\w\s,:-]{5,70})/i,
	/(?:(?:doesn't|does not|isn't|is not) (?:seem to be\s+)?(?:the cause|relevant|applicable)[:\s]*)([\w][\w\s,:-]{5,70})/i,
	/(?:\[Hypothesis\] .*? — (?:ruled out|eliminated)[:\s]*)([\w][\w\s,:-]{5,70})/i,
];

function extractHypotheses(text: string): string[] {
	const hyps: string[] = [];
	for (const pattern of HYPOTHESIS_PATTERNS) {
		const m = text.match(pattern);
		if (m?.[1]) {
			const h = truncateField(m[1].replace(/[.!?\n].*$/s, ""), MAX_ITEM_CHARS);
			if (h.length >= 10) hyps.push(h);
		}
	}
	return hyps;
}

// ============================================================================
// Open items extraction
// ============================================================================

const OPEN_ITEM_PATTERNS: RegExp[] = [
	/(?:still (?:need|needs) to\s+)([\w][\w\s,:-]{5,70})/i,
	/(?:(?:unclear|unknown|TBD)[:\s]+)([\w][\w\s,:-]{5,70})/i,
	/(?:(?:TODO|FIXME)[:\s]+)([\w][\w\s,:-]{5,70})/i,
	/(?:open (?:question|item|issue)[:\s]+)([\w][\w\s,:-]{5,70})/i,
	/(?:have not yet\s+)([\w][\w\s,:-]{5,70})/i,
];

function extractOpenItems(text: string): string[] {
	const items: string[] = [];
	for (const pattern of OPEN_ITEM_PATTERNS) {
		const m = text.match(pattern);
		if (m?.[1]) {
			const item = truncateField(
				m[1].replace(/[.!?\n].*$/s, ""),
				MAX_ITEM_CHARS,
			);
			if (item.length >= 10) items.push(item);
		}
	}
	return items;
}

// ============================================================================
// Phase inference
// ============================================================================

/**
 * Infer the task phase from assistant text.
 * Conservative: only advance the phase forward, never regress.
 * If no signal found, return the current phase unchanged.
 */
function inferPhase(text: string, currentPhase: TaskPhase): TaskPhase {
	const lower = text.toLowerCase();

	// "done" signals — only from current executing/verifying state
	if (
		(lower.includes("all done") ||
			lower.includes("task complete") ||
			lower.includes("all steps complete")) &&
		(currentPhase === "executing" || currentPhase === "verifying")
	) {
		return "done";
	}

	// "verifying" signals — from executing
	if (
		(lower.includes("let me verify") ||
			lower.includes("let me test") ||
			lower.includes("checking the result")) &&
		currentPhase === "executing"
	) {
		return "verifying";
	}

	// "executing" signals — from planning
	if (
		(lower.includes("let me implement") ||
			lower.includes("i'll write") ||
			lower.includes("i'll create") ||
			lower.includes("i'll edit") ||
			lower.includes("i'll now")) &&
		currentPhase === "planning"
	) {
		return "executing";
	}

	return currentPhase;
}

// ============================================================================
// File tracking
// ============================================================================

function extractTouchedFiles(
	toolResults: TurnToolResult[],
	existing: TaskMemory["touchedFiles"],
): TaskMemory["touchedFiles"] {
	const read = new Set(existing.read);
	const modified = new Set(existing.modified);

	for (const result of toolResults) {
		const path = (result.args.path ?? result.args.file_path) as
			| string
			| undefined;
		if (!path || typeof path !== "string") continue;

		if (result.toolName === "read") {
			read.add(path);
		} else if (result.toolName === "write" || result.toolName === "edit") {
			modified.add(path);
			read.delete(path); // Promote from read → modified
		}
	}

	return {
		read: evict([...read], MAX_TOUCHED_FILES),
		modified: evict([...modified], MAX_TOUCHED_FILES),
	};
}

// ============================================================================
// Completed steps
// ============================================================================

/**
 * Build a new CompletedStep entry from the tool results of this turn.
 * Returns null if there were no tool calls (nothing to record).
 */
function buildCompletedStep(
	toolResults: TurnToolResult[],
	turnIndex: number,
): CompletedStep | null {
	if (toolResults.length === 0) return null;

	const successful = toolResults.filter((r) => !r.isError);
	const failed = toolResults.filter((r) => r.isError);

	const outcome: CompletedStep["outcome"] =
		failed.length === 0
			? "success"
			: successful.length > 0
				? "partial"
				: "failed";

	// Summarize the tool calls (at most 3 tool names)
	const toolNames = [
		...new Set(toolResults.slice(0, 3).map((r) => r.toolName)),
	].join(", ");
	const summary = truncateField(`[${toolNames}]`, MAX_ITEM_CHARS);

	return { turn: turnIndex, summary, outcome };
}

function unique<T>(values: T[]): T[] {
	return values.filter((value, index, arr) => arr.indexOf(value) === index);
}

function buildCheckpointArtifact(
	memory: TaskMemory,
	turn: TurnOutput,
	touchedFiles: TaskMemory["touchedFiles"],
	facts: string[],
	openItems: string[],
	objective: string,
	newStep: CompletedStep | null,
): CheckpointArtifact | null {
	return createCheckpointArtifact({
		id: `${memory.taskId}:checkpoint:${turn.turnIndex}`,
		createdAt: new Date().toISOString(),
		sessionId: memory.taskId,
		taskId: memory.taskId,
		whatChanged: unique(
			[
				newStep?.summary,
				...turn.toolResults.slice(0, 3).map((result) => {
					const path = (result.args.path ?? result.args.file_path) as
						| string
						| undefined;
					return path ? `${result.toolName}: ${path}` : result.toolName;
				}),
			].filter((value): value is string => Boolean(value?.trim())),
		),
		whatLearned: facts.slice(Math.max(0, facts.length - 3), facts.length),
		unresolved: openItems.slice(
			Math.max(0, openItems.length - 3),
			openItems.length,
		),
		activeFiles: unique([...touchedFiles.modified, ...touchedFiles.read]).slice(
			0,
			MAX_TOUCHED_FILES,
		),
		nextMove: objective,
		suppressIfTrivial: true,
	});
}

// ============================================================================
// Main update function
// ============================================================================

/**
 * Apply heuristic extraction to produce a candidate updated memory.
 *
 * Conservative policy:
 * - New facts/hypotheses/openItems are APPENDED (not replaced), then evicted if over limit.
 * - If extraction finds nothing, the existing field is preserved unchanged.
 * - turnIndex advances by 1.
 * - The caller (hardening-extension.ts) is responsible for:
 *   1. Validating the result with validateMemory()
 *   2. Accepting or rejecting the update
 *
 * @param memory - Current memory state.
 * @param turn   - Output of the turn just completed.
 * @returns A new TaskMemory candidate (does not mutate input).
 */
function buildCompanionUpdate(
	assistantText: string,
	current: TaskMemory,
): Pick<
	TaskMemory,
	| "companionOrientation"
	| "companionRationale"
	| "companionSignal"
	| "companionCertainty"
	| "companionPreservedContinuity"
> {
	const normalized = assistantText.trim();
	if (!normalized) {
		return {
			companionOrientation: current.companionOrientation,
			companionRationale: current.companionRationale,
			companionSignal: current.companionSignal,
			companionCertainty: current.companionCertainty,
			companionPreservedContinuity: current.companionPreservedContinuity,
		};
	}

	const decision = routeAssistantCompanion(
		normalized,
		current.companionOrientation,
	);
	const companionName = formatCompanionOrientation(decision.orientation);
	const companionRationale = truncateField(
		decision.preservedContinuity
			? decision.orientation === "blended"
				? "The latest assistant turn is low-signal, so the active continuity lens stays blended."
				: `The latest assistant turn is low-signal, so the active continuity lens stays with ${companionName}.`
			: decision.orientation === "blended"
				? "The latest assistant turn carries both reflective and executional signals, so the active continuity lens stays blended."
				: `The latest assistant turn leans ${companionName}, so the active continuity lens now tracks ${companionName}.`,
		MAX_COMPANION_RATIONALE_CHARS,
	);
	return {
		companionOrientation: decision.orientation,
		companionRationale,
		companionSignal: decision.signal,
		companionCertainty: decision.certainty,
		companionPreservedContinuity: decision.preservedContinuity,
	};
}

export function updateMemory(memory: TaskMemory, turn: TurnOutput): TaskMemory {
	const extractedObjective = extractObjective(turn.assistantText);

	const newFacts = extractFacts(turn.assistantText);
	const newHyps = extractHypotheses(turn.assistantText);
	const newOpenItems = extractOpenItems(turn.assistantText);

	// Append new items, deduplicate by string equality, then evict oldest
	const mergedFacts = evict(
		[...memory.establishedFacts, ...newFacts].filter(
			(v, i, arr) => arr.indexOf(v) === i,
		),
		MAX_FACTS,
	);
	const mergedHyps = evict(
		[...memory.eliminatedHypotheses, ...newHyps].filter(
			(v, i, arr) => arr.indexOf(v) === i,
		),
		MAX_HYPOTHESES,
	);
	const mergedOpen = evict(
		[...memory.openItems, ...newOpenItems].filter(
			(v, i, arr) => arr.indexOf(v) === i,
		),
		MAX_OPEN_ITEMS,
	);

	const newStep = buildCompletedStep(turn.toolResults, turn.turnIndex);
	const completedSteps = newStep
		? evict([...memory.completedSteps, newStep], MAX_COMPLETED_STEPS)
		: memory.completedSteps;

	const touchedFiles = extractTouchedFiles(
		turn.toolResults,
		memory.touchedFiles,
	);
	const taskPhase = inferPhase(turn.assistantText, memory.taskPhase);
	const companionUpdate = buildCompanionUpdate(turn.assistantText, memory);
	const newObjective = deriveObjective(
		memory,
		touchedFiles,
		extractedObjective,
	);
	const checkpoint = buildCheckpointArtifact(
		memory,
		turn,
		touchedFiles,
		mergedFacts,
		mergedOpen,
		newObjective,
		newStep,
	);
	const recentCheckpoints = checkpoint
		? evict([...memory.recentCheckpoints, checkpoint], MAX_CHECKPOINTS)
		: memory.recentCheckpoints;

	return {
		// Immutable fields preserved exactly
		taskId: memory.taskId,
		originalGoal: memory.originalGoal,
		activeSkill: memory.activeSkill,
		activeRole: memory.activeRole,
		// Mutable fields updated
		turnIndex: turn.turnIndex + 1,
		taskPhase,
		companionOrientation: companionUpdate.companionOrientation,
		companionRationale: companionUpdate.companionRationale,
		companionSignal: companionUpdate.companionSignal,
		companionCertainty: companionUpdate.companionCertainty,
		companionPreservedContinuity: companionUpdate.companionPreservedContinuity,
		currentObjective: newObjective,
		establishedFacts: mergedFacts,
		completedSteps,
		eliminatedHypotheses: mergedHyps,
		openItems: mergedOpen,
		touchedFiles,
		recentCheckpoints,
	};
}

// ============================================================================
// Delta computation (for logging)
// ============================================================================

/**
 * Compute what changed between two memory snapshots.
 * Used by HardeningLogger to write the memoryDelta field.
 */
export function computeMemoryDelta(before: TaskMemory, after: TaskMemory) {
	return {
		turnIndexDelta: after.turnIndex - before.turnIndex,
		phaseChanged: after.taskPhase !== before.taskPhase,
		objectiveChanged: after.currentObjective !== before.currentObjective,
		factsAdded: after.establishedFacts.length - before.establishedFacts.length,
		stepsAdded: after.completedSteps.length - before.completedSteps.length,
		hypothesesRejected:
			after.eliminatedHypotheses.length - before.eliminatedHypotheses.length,
		completedStepsAdded:
			after.completedSteps.length - before.completedSteps.length,
		openItemsDelta: after.openItems.length - before.openItems.length,
	};
}
