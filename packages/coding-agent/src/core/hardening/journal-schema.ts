/**
 * Journal Schema v1 — schema-stable journal entry format.
 *
 * Purpose: replace narrative-heavy compaction summaries with
 * checkpoint-grade operational state objects that support
 * agent handoff, decision preservation, and drift prevention.
 *
 * Design constraints:
 * - Fixed top-level section ordering (Rule 1)
 * - Controlled enums for key fields (Rule 2)
 * - Structured YAML block is the source of truth (Rule 4)
 * - Narrative never replaces structured data (Rule 3)
 * - Singular next_required_action (Rule 6)
 * - High-signal artifacts only (Rule 5)
 */

import {
	FOCUS_MODES,
	type FocusMode,
	formatFocusModeList,
} from "../focus-mode-context.js";

// ============================================================================
// Controlled enums
// ============================================================================

export const SessionOutcome = [
	"completed",
	"partial_progress",
	"blocked",
	"design_only",
	"implementation_started",
	"implementation_completed",
] as const;
export type SessionOutcome = (typeof SessionOutcome)[number];

export const CurrentStatus = [
	"active",
	"blocked",
	"awaiting_review",
	"ready_for_implementation",
	"ready_for_eval",
	"paused",
] as const;
export type CurrentStatus = (typeof CurrentStatus)[number];

export const Severity = ["low", "medium", "high", "critical"] as const;
export type Severity = (typeof Severity)[number];

export const RecommendedMode = ["standard", "strict", "debug", "eval"] as const;
export type RecommendedMode = (typeof RecommendedMode)[number];

export const CompanionOrientation = ["solaris", "atoman", "blended"] as const;
export type CompanionOrientation = (typeof CompanionOrientation)[number];

export const CompanionRoutingSignal = [
	"explicit_override",
	"distress",
	"urgency",
	"continuation",
	"mixed_continuity",
	"weak_continuity",
	"blended",
	"scored",
	"default",
] as const;
export type CompanionRoutingSignal = (typeof CompanionRoutingSignal)[number];

export const CompanionRoutingCertainty = ["high", "medium", "low"] as const;
export type CompanionRoutingCertainty =
	(typeof CompanionRoutingCertainty)[number];

// ============================================================================
// Schema types — top-level keys are fixed and ordered
// ============================================================================

/** 1. session_header */
export interface JournalSessionHeader {
	journal_version: "1.0";
	session_id: string;
	timestamp_start: string;
	timestamp_end: string;
	duration_minutes: number;
	timezone: "Asia/Manila";
	primary_project: string;
	active_workstream: string;
	repo_or_workspace: string;
	branch_or_context: string;
	user_goal: string;
	session_outcome: SessionOutcome;
	companion_orientation: CompanionOrientation;
	companion_rationale: string;
	companion_signal: CompanionRoutingSignal;
	companion_certainty: CompanionRoutingCertainty;
	companion_preserved_continuity: boolean;
	focus_mode?: FocusMode;
	models_or_agents_used: string[];
	tools_used: {
		file_reads: number;
		file_writes: number;
		file_edits: number;
		bash_commands: number;
		web_queries: number;
		other: string[];
	};
}

/** 2. workstream_state */
export interface JournalWorkstreamState {
	current_phase: string;
	current_status: CurrentStatus;
	active_objective: string;
	sub_objectives: string[];
	completed_this_session: string[];
	in_progress: string[];
	deferred: string[];
	next_required_action: string;
	success_condition_for_next_step: string;
}

/** 3. artifact_state */
export interface JournalArtifactState {
	critical_files: Array<{
		path: string;
		role: string;
		status: string;
	}>;
	created_artifacts: Array<{
		path: string;
		type: string;
		purpose: string;
	}>;
	modified_artifacts: Array<{
		path: string;
		type: string;
		change_summary: string;
	}>;
	referenced_reports: Array<{
		path_or_link: string;
		relevance: string;
	}>;
}

/** 4. runtime_findings */
export interface JournalRuntimeFindings {
	validated_findings: string[];
	rejected_hypotheses: string[];
	open_hypotheses: string[];
	insertion_points: Array<{
		component: string;
		detail: string;
	}>;
	runtime_constraints: string[];
	measured_signals: Array<{
		metric: string;
		value: string;
		interpretation: string;
	}>;
}

/** 5. decision_register */
export interface JournalDecisionRegister {
	decisions_made: Array<{
		decision: string;
		rationale: string;
		scope: string;
		reversible: boolean;
	}>;
	decisions_deferred: Array<{
		decision: string;
		reason: string;
		revisit_trigger: string;
	}>;
}

/** 6. blockers_and_risks */
export interface JournalBlockersAndRisks {
	active_blockers: Array<{
		blocker: string;
		impact: string;
		workaround: string;
	}>;
	active_risks: Array<{
		risk: string;
		severity: Severity;
		mitigation: string;
	}>;
	assumptions_requiring_validation: string[];
}

/** 7. handoff_state */
export interface JournalCheckpointArtifact {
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

export interface JournalHandoffState {
	next_agent_or_owner: string;
	exact_next_task: string;
	required_context_for_next_step: string[];
	files_next_agent_must_read: string[];
	things_next_agent_must_not_relitigate: string[];
	open_questions: string[];
	checkpoint_artifacts: JournalCheckpointArtifact[];
	recommended_mode: RecommendedMode;
}

/** 8. non_negotiable_current_truths */
export type JournalNonNegotiableTruths = string[];

/** 9. human_summary */
export interface JournalHumanSummary {
	summary: string;
	why_this_session_mattered: string;
	short_plain_english_next_step: string;
}

// ============================================================================
// Full journal entry — fixed key ordering
// ============================================================================

/**
 * Agent Journal Schema v1 entry.
 * The property order matches the canonical section ordering.
 */
export interface JournalEntryV1 {
	session_header: JournalSessionHeader;
	workstream_state: JournalWorkstreamState;
	artifact_state: JournalArtifactState;
	runtime_findings: JournalRuntimeFindings;
	decision_register: JournalDecisionRegister;
	blockers_and_risks: JournalBlockersAndRisks;
	handoff_state: JournalHandoffState;
	non_negotiable_current_truths: JournalNonNegotiableTruths;
	human_summary: JournalHumanSummary;
}

// ============================================================================
// Top-level key ordering (fixed — Rule 1)
// ============================================================================

export const JOURNAL_TOP_LEVEL_KEYS: (keyof JournalEntryV1)[] = [
	"session_header",
	"workstream_state",
	"artifact_state",
	"runtime_findings",
	"decision_register",
	"blockers_and_risks",
	"handoff_state",
	"non_negotiable_current_truths",
	"human_summary",
];

// ============================================================================
// Validation
// ============================================================================

type ValidationError = { section: string; field: string; message: string };

/**
 * Validate a JournalEntryV1 against schema rules.
 * Returns empty array if valid, or list of validation errors.
 */
export function validateJournalEntry(entry: unknown): ValidationError[] {
	const errors: ValidationError[] = [];

	if (!entry || typeof entry !== "object") {
		return [{ section: "root", field: "", message: "Entry is not an object" }];
	}

	const obj = entry as Record<string, unknown>;

	// Rule 1: All top-level keys must be present and in order
	const actualKeys = Object.keys(obj);
	for (const key of JOURNAL_TOP_LEVEL_KEYS) {
		if (!obj[key])
			errors.push({
				section: "root",
				field: key,
				message: `Missing required section: ${key}`,
			});
	}

	// Rule 1: key ordering
	const actualOrdered = actualKeys.filter((k) =>
		JOURNAL_TOP_LEVEL_KEYS.includes(k as keyof JournalEntryV1),
	);
	for (let i = 0; i < JOURNAL_TOP_LEVEL_KEYS.length - 1; i++) {
		const ai = actualOrdered.indexOf(JOURNAL_TOP_LEVEL_KEYS[i]);
		const bi = actualOrdered.indexOf(JOURNAL_TOP_LEVEL_KEYS[i + 1]);
		if (ai !== -1 && bi !== -1 && ai > bi) {
			errors.push({
				section: "root",
				field: "",
				message: `Section ordering violated: "${JOURNAL_TOP_LEVEL_KEYS[i]}" must come before "${JOURNAL_TOP_LEVEL_KEYS[i + 1]}"`,
			});
		}
	}

	// session_header
	const sh = obj.session_header as Record<string, unknown> | undefined;
	if (sh) {
		if (sh.journal_version !== "1.0")
			errors.push({
				section: "session_header",
				field: "journal_version",
				message: 'Must be "1.0"',
			});
		if (
			!sh.session_id ||
			typeof sh.session_id !== "string" ||
			sh.session_id.length === 0
		)
			errors.push({
				section: "session_header",
				field: "session_id",
				message: "Required, non-empty string",
			});
		if (!SessionOutcome.includes(sh.session_outcome as SessionOutcome))
			errors.push({
				section: "session_header",
				field: "session_outcome",
				message: `Must be one of: ${SessionOutcome.join(", ")}`,
			});
		if (
			!CompanionOrientation.includes(
				sh.companion_orientation as CompanionOrientation,
			)
		)
			errors.push({
				section: "session_header",
				field: "companion_orientation",
				message: `Must be one of: ${CompanionOrientation.join(", ")}`,
			});
		if (!sh.companion_rationale || typeof sh.companion_rationale !== "string")
			errors.push({
				section: "session_header",
				field: "companion_rationale",
				message: "Required, non-empty string",
			});
		if (
			!CompanionRoutingSignal.includes(
				sh.companion_signal as CompanionRoutingSignal,
			)
		)
			errors.push({
				section: "session_header",
				field: "companion_signal",
				message: `Must be one of: ${CompanionRoutingSignal.join(", ")}`,
			});
		if (
			!CompanionRoutingCertainty.includes(
				sh.companion_certainty as CompanionRoutingCertainty,
			)
		)
			errors.push({
				section: "session_header",
				field: "companion_certainty",
				message: `Must be one of: ${CompanionRoutingCertainty.join(", ")}`,
			});
		if (typeof sh.companion_preserved_continuity !== "boolean")
			errors.push({
				section: "session_header",
				field: "companion_preserved_continuity",
				message: "Required boolean",
			});
		if (
			sh.focus_mode !== undefined &&
			!FOCUS_MODES.includes(sh.focus_mode as FocusMode)
		) {
			errors.push({
				section: "session_header",
				field: "focus_mode",
				message: `Must be one of: ${formatFocusModeList(", ")}`,
			});
		}
		if (!Array.isArray(sh.models_or_agents_used))
			errors.push({
				section: "session_header",
				field: "models_or_agents_used",
				message: "Must be an array",
			});
	}

	// workstream_state
	const ws = obj.workstream_state as Record<string, unknown> | undefined;
	if (ws) {
		if (!CurrentStatus.includes(ws.current_status as CurrentStatus))
			errors.push({
				section: "workstream_state",
				field: "current_status",
				message: `Must be one of: ${CurrentStatus.join(", ")}`,
			});
		if (
			!ws.next_required_action ||
			typeof ws.next_required_action !== "string" ||
			ws.next_required_action.length === 0
		)
			errors.push({
				section: "workstream_state",
				field: "next_required_action",
				message: "Required, non-empty string (Rule 6: must be singular)",
			});
	}

	// handoff_state
	const ho = obj.handoff_state as Record<string, unknown> | undefined;
	if (ho) {
		if (!Array.isArray(ho.checkpoint_artifacts))
			errors.push({
				section: "handoff_state",
				field: "checkpoint_artifacts",
				message: "Must be an array",
			});
		if (!RecommendedMode.includes(ho.recommended_mode as RecommendedMode))
			errors.push({
				section: "handoff_state",
				field: "recommended_mode",
				message: `Must be one of: ${RecommendedMode.join(", ")}`,
			});
	}

	// blockers_and_risks
	const br = obj.blockers_and_risks as Record<string, unknown> | undefined;
	if (br && Array.isArray(br.active_risks)) {
		for (let i = 0; i < (br.active_risks as unknown[]).length; i++) {
			const risk = (br.active_risks as Record<string, unknown>[])[i];
			if (risk && !Severity.includes(risk.severity as Severity)) {
				errors.push({
					section: "blockers_and_risks",
					field: `active_risks[${i}].severity`,
					message: `Must be one of: ${Severity.join(", ")}`,
				});
			}
		}
	}

	return errors;
}

/**
 * Format validation errors as a human-readable report.
 */
export function formatValidationErrors(errors: ValidationError[]): string {
	if (errors.length === 0) return "✓ Journal entry is schema-valid";
	const lines = [`✗ ${errors.length} schema violation(s):`];
	for (const e of errors) {
		lines.push(`  [${e.section}] ${e.field}: ${e.message}`);
	}
	return lines.join("\n");
}
