import type { CompanionRoutingDecision } from "../companion/companion-routing.js";

/**
 * Shared types for the Pi-Agent Hardening subsystem.
 *
 * Phase 1: Skill Slicer + Step Classifier
 * Phase 2: Hierarchy Header + Persona Header
 * Phase 3: Task Memory + Memory Updater
 * Phase 4: Hardening Extension
 * Phase 5: Hardening Logger
 * Phase 8: Journal Schema v1
 * Phase 9: Journal Synthesis Engine
 */

// ============================================================================
// Phase 1: Step Classifier + Skill Slicer
// ============================================================================

/**
 * The kind of step the agent is currently performing.
 * Derived from message history, tool results, and skill context.
 */
export type StepType =
	| "debug"
	| "code_review"
	| "refactor"
	| "backend_arch"
	| "security"
	| "typescript"
	| "devops"
	| "research"
	| "analysis"
	| "unknown";

/** A parsed markdown section from a SKILL.md file. */
export interface SkillSection {
	/** The heading text (e.g. "## Debugging" → "Debugging"). */
	heading: string;
	/** Heading level: 2 for `##`, 3 for `###`. */
	level: 2 | 3;
	/** Full markdown content under this heading (trimmed). */
	content: string;
	/** 1-based line start index in the original file. */
	lineStart: number;
}

/** A step-relevant slice of a skill file selected by the classifier. */
export interface SkillSlice {
	/** Name of the skill this slice came from. */
	skillName: string;
	/** Section heading of the selected slice (e.g. "Full-Stack Engineer"). */
	sectionHeading: string;
	/** Markdown content of the slice (may be truncated). */
	content: string;
	/** Estimated token count (word count × 1.3). */
	tokenEstimate: number;
	/** True if the content was truncated to fit maxTokens. */
	isTruncated: boolean;
}

/** Context used by the step classifier to determine the current step type. */
export interface ClassifierContext {
	/** Last N messages (combined string). */
	recentMessages: string[];
	/** Last tool exit code (bash only). */
	lastToolExitCode?: number;
	/** Currently active skill name. */
	activeSkillName?: string;
}

// ============================================================================
// Phase 2: Hierarchy Header
// ============================================================================

/** Options for building a hierarchy header. */
export interface HierarchyHeaderOptions {
	/** Active skill name. */
	skillName: string | null;
	/** Active role within the skill (slice section heading). */
	roleName: string | null;
	/** Current turn index (0-based). */
	turnIndex: number;
}

// ============================================================================
// Phase 3: Task Memory
// ============================================================================

export type TaskPhase = "planning" | "executing" | "verifying" | "done";

/** A single completed work step recorded in TaskMemory. */
export interface CompletedStep {
	/** Turn index when this step completed. */
	turn: number;
	/** One-line summary ≤ 80 chars. */
	summary: string;
	/** Whether the step succeeded, partially succeeded, or failed. */
	outcome: "success" | "partial" | "failed";
}

/** A compact durable checkpoint artifact produced from turn evolution. */
export interface CheckpointArtifact {
	id: string;
	createdAt: string;
	sessionId?: string;
	taskId?: string;
	whatChanged: string[];
	whatLearned: string[];
	unresolved: string[];
	nextMove?: string;
	activeFiles: string[];
	decisionIds: string[];
	factIds: string[];
}

/**
 * External typed state dictionary re-injected into the LLM context each turn.
 * Externalizes state that small models cannot reliably reconstruct from long context.
 */
export interface TaskMemory {
	// ── IMMUTABLE — set at task start, never mutated ──

	/** Stable UUID for this task session. */
	readonly taskId: string;
	/** First user message, verbatim, ≤ 400 chars. */
	readonly originalGoal: string;
	/** Active skill name, or null if none. */
	readonly activeSkill: string | null;
	/** Active role within the skill, or null. */
	readonly activeRole: string | null;

	// ── MUTABLE — updated by memory-updater.ts at TurnEndEvent ──

	/** Current turn index (mirrors extension turn tracking). */
	turnIndex: number;
	/** Current lifecycle phase of the task. */
	taskPhase: TaskPhase;
	/** Current companion orientation for the active thread. */
	companionOrientation: "solaris" | "atoman" | "blended";
	/** Why the current companion orientation was chosen. */
	companionRationale: string;
	/** What kind of routing signal produced the current companion state. */
	companionSignal:
		| "explicit_override"
		| "distress"
		| "urgency"
		| "continuation"
		| "mixed_continuity"
		| "weak_continuity"
		| "blended"
		| "scored"
		| "default";
	/** How confident the router was in the current companion state. */
	companionCertainty: "high" | "medium" | "low";
	/** Whether the current companion state was preserved by continuity instead of freshly re-routed. */
	companionPreservedContinuity: boolean;
	/** Confirmed facts established this session (max 5, oldest evicted). */
	establishedFacts: string[];
	/** What the agent is currently attempting, ≤ 120 chars. */
	currentObjective: string;
	/** Completed work steps (max 10, oldest evicted). */
	completedSteps: CompletedStep[];
	/** Hypotheses ruled out (hallucination anchor, max 5). */
	eliminatedHypotheses: string[];
	/** Unresolved questions / open work items (max 5). */
	openItems: string[];
	/** Files touched this session, for context anchoring. */
	touchedFiles: {
		read: string[]; //  ≤ 10 paths
		modified: string[]; // ≤ 10 paths
	};
	/** Explicit checkpoint artifacts generated from turn evolution (max 3, oldest evicted). */
	recentCheckpoints: CheckpointArtifact[];
}

// ============================================================================
// Phase 3: Turn Output (input to memory updater)
// ============================================================================

/** A single tool call result, flattened for memory extraction. */
export interface TurnToolResult {
	toolName: string;
	args: Record<string, unknown>;
	isError: boolean;
	content: string;
}

/** Structured representation of a turn's output for memory updates. */
export interface TurnOutput {
	/**
	 * The turn's companion, as the session decided it when the prompt arrived.
	 * Memory records it; it never routes the assistant's own text again.
	 */
	companion?: CompanionRoutingDecision;
	/** Assistant's response text (all text content joined). */
	assistantText: string;
	/** Tool results collected via tool_result event. */
	toolResults: TurnToolResult[];
	/** Turn index this output belongs to. */
	turnIndex: number;
}

// ============================================================================
// Phase 4: Hardening Extension
// ============================================================================

/**
 * Per-session configuration for the hardening extension.
 * Each intervention is independently toggleable — disabling one does not affect others.
 */
export interface HardeningConfig {
	/** Master switch. When false, the extension is fully disabled. */
	enabled: boolean;
	/** Inject the instruction priority header each turn. */
	hierarchyHeader: boolean;
	/** Inject the step-relevant skill section each turn. */
	skillSlice: boolean;
	/** Inject the task memory snapshot each turn. */
	memoryInjection: boolean;
	/** Inject the evolutionary kinship context each turn. */
	kinshipInjection: boolean;
	/** Inject the companion continuity packet each turn. */
	companionInjection: boolean;
	/** Inject the persona contract (from APPEND_SYSTEM.md) each turn. */
	personaHeader: boolean;
	/** Max tokens for the skill slice injection. Default: 800. */
	maxSliceTokens: number;
	/** Max tokens for the memory serialization. Default: 500. */
	maxMemoryTokens: number;
	/** Optional override for the companion store root directory. */
	companionRootDir?: string;
	/**
	 * Memory update mode:
	 * - "heuristic": extract and update memory from each turn (default).
	 * - "off": inject memory but never update it (manual-only mode, safe fallback).
	 */
	memoryUpdateMode: "heuristic" | "off";
	/** Log verbosity level. */
	logLevel: "off" | "info" | "debug";
	/** Per-model config overrides keyed by model ID. */
	modelOverrides?: Record<string, Partial<HardeningConfig>>;
}

// ============================================================================
// Phase 5: Hardening Logger
// ============================================================================

/** A single log entry, one per turn. */
export interface TurnLogEntry {
	timestamp: string;
	sessionId: string;
	turn: number;
	stepType: StepType;
	sliceSection: string | null;
	injectedTokens: number;
	preflightMs?: number;
	memoryDelta: MemoryDelta | null;
	hierarchyHeaderEnabled: boolean;
	sliceEnabled: boolean;
	memoryEnabled: boolean;
}

// ============================================================================
// Phase 3: Memory Delta
// ============================================================================

/**
 * Difference between two consecutive TaskMemory snapshots.
 * Used for structured logging and compaction summaries.
 */
export interface MemoryDelta {
	turnIndexDelta: number;
	phaseChanged: boolean;
	objectiveChanged: boolean;
	factsAdded: number;
	stepsAdded: number;
	hypothesesRejected: number;
	completedStepsAdded: number;
	openItemsDelta: number;
}

// ============================================================================
// Phase 8: Journal Schema v1
//
// Types defined in journal-schema.ts, re-exported in index.ts
// ============================================================================

// ============================================================================
// Phase 9: Journal Synthesis Engine
// ============================================================================

/** A distilled reasoning premise derived from journal corpus analysis. */
export interface ReasonPremise {
	/** The premise text (truth, finding, or assumption). */
	truth: string;
	/** Session date when this first appeared (YYYY-MM-DD). */
	firstSession: string;
	/** Session date when last seen (YYYY-MM-DD). */
	latestSession: string;
	/** How many journal entries contain this (deduplicated). */
	recurrenceCount: number;
	/** Combined relevance score (0-1). */
	relevanceScore: number;
	/** Origin section in the journal schema. */
	originSection:
		| "non_negotiable"
		| "validated_finding"
		| "rejected_hypothesis"
		| "assumption";
}

/** Cross-session tracking of a single decision from the decision register. */
export interface DecisionTrace {
	/** The decision text. */
	decision: string;
	/** Why it was made. */
	rationale: string;
	/** What scope it applies to. */
	scope: string;
	/** Whether the decision can be revisited. */
	reversible: boolean;
	/** Current lifecycle status. */
	status:
		| "deferred"
		| "active"
		| "implemented"
		| "reversed"
		| "promoted_to_truth";
	/** Session IDs where this was observed. */
	sessionsTracked: string[];
	/** Whether the revisit trigger condition is now met. */
	revisitDue: boolean;
	/** Last session checked. */
	lastChecked: string;
}

/** Aggregated reasoning priors for injection. */
export interface ReasoningPrior {
	/** Consolidated premises (top N by score). */
	premises: ReasonPremise[];
	/** Active decision deltas to surface. */
	decisions: DecisionTrace[];
	/** Generated injection text (token-budgeted). */
	injection: string;
}

/** Parsed journal entry with metadata for corpus operations. */
export interface JournalCorpusEntry {
	/** File path of the journal entry. */
	filePath: string;
	/** Session date extracted from filename (YYYY-MM-DD). */
	sessionDate: string;
	/** Parsed Schema v1 entry, or null if parsing failed. */
	entry: Record<string, unknown> | null;
	/** Parsing errors for this file (empty if success). */
	errors: string[];
}

/** Corpus scan result. */
export interface JournalCorpus {
	/** All parsed entries sorted by sessionDate descending. */
	entries: JournalCorpusEntry[];
	/** Files that failed to parse. */
	unparseableFiles: string[];
	/** Total files scanned. */
	totalScanned: number;
}
