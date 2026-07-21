/**
 * Structured journal writer for hardening session continuity.
 *
 * Produces schema-valid JournalEntryV1 snapshots and appends them to the
 * daily journal markdown file as fenced YAML blocks plus a short human summary.
 */

import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { DEFAULT_FOCUS_MODE, type FocusMode } from "../focus-mode-context.js";
import { checkpointArtifactFromTaskMemory } from "../memory/memory-checkpoints.js";
import type { WorkingState } from "../working-state.js";
import {
	type CompanionOrientation,
	type CurrentStatus,
	type JournalEntryV1,
	type SessionOutcome,
	validateJournalEntry,
} from "./journal-schema.js";
import type { StepType, TaskMemory } from "./types.js";

export interface StructuredJournalToolUsage {
	fileReads: number;
	fileWrites: number;
	fileEdits: number;
	bashCommands: number;
	webQueries: number;
	other: string[];
}

export interface StructuredJournalWriteOptions {
	journalDir: string;
	sessionId: string;
	startedAt: string;
	endedAt?: string;
	cwd: string;
	workspaceName?: string;
	memory: TaskMemory;
	workingState?: WorkingState;
	focusMode?: FocusMode;
	activeSkillName?: string | null;
	currentStepType?: StepType;
	modelId?: string;
	toolUsage: StructuredJournalToolUsage;
	onNotebookCandidate?: (candidate: StructuredJournalNotebookCandidate) => void;
}

export interface StructuredJournalNotebookCandidate {
	type: "Creative Loop" | "Design Taste" | "Concept Doctrine";
	confidence: "medium" | "high";
	suggestedTarget: string;
	possibleDurableTasteRule: string;
	requiresApproval: true;
	reason: string;
}

function hasMeaningfulStructuredJournalSignal(memory: TaskMemory): boolean {
	return (
		!isLowSignalTaskText(memory.originalGoal) ||
		!isLowSignalTaskText(memory.currentObjective) ||
		filterMeaningfulTaskTexts(memory.openItems).length > 0 ||
		getMeaningfulCompletedStep(memory) !== null ||
		getMeaningfulFinding(memory) !== null ||
		memory.touchedFiles.read.length > 0 ||
		memory.touchedFiles.modified.length > 0
	);
}

export function shouldWriteStructuredJournal(memory: TaskMemory): boolean {
	return memory.turnIndex > 0 && hasMeaningfulStructuredJournalSignal(memory);
}

function inferSessionOutcome(memory: TaskMemory): SessionOutcome {
	if (memory.taskPhase === "done") {
		return "completed";
	}
	if (memory.completedSteps.length > 0) {
		return "partial_progress";
	}
	if (memory.taskPhase === "planning") {
		return "design_only";
	}
	return "implementation_started";
}

function inferCurrentStatus(memory: TaskMemory): CurrentStatus {
	if (memory.taskPhase === "done") {
		return "paused";
	}
	if (memory.openItems.length > 0) {
		return "active";
	}
	if (memory.taskPhase === "planning") {
		return "ready_for_implementation";
	}
	return "active";
}

const LOW_SIGNAL_TASK_TEXTS = new Set([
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

function normalizeTaskText(value: string): string {
	return value
		.toLowerCase()
		.replace(/[.!?,]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function isLowSignalTaskText(value: string | null | undefined): boolean {
	if (!value) {
		return true;
	}
	return LOW_SIGNAL_TASK_TEXTS.has(normalizeTaskText(value));
}

function isContinuitySensitiveMetaQuestion(
	value: string | null | undefined,
): boolean {
	if (!value) {
		return false;
	}
	const normalized = value.replace(/\s+/g, " ").trim().toLowerCase();
	if (!normalized.includes("?")) {
		return false;
	}
	return [
		/\bwhat(?:'s| is)? our current task\b/,
		/\bwhat(?:'s| is) our current status\b/,
		/\bwhat(?:'s| is) the current status\b/,
		/\bwhat(?:'s| is) the current task\b/,
		/\bwhat(?:'s| is) our next step\b/,
		/\bwhat(?:'s| is) the next step\b/,
		/\bwhat(?:'s| is) our current objective\b/,
		/\bwhat(?:'s| is) the current objective\b/,
		/\bwhat are we (?:doing|working on)\b/,
		/\bwhat(?:'s| is) our status\b/,
	].some((pattern) => pattern.test(normalized));
}

function formatTaskFiles(files: string[]): string {
	const labels = files.slice(0, 3).map((filePath) => basename(filePath));
	if (labels.length === 0) {
		return "the active thread";
	}
	if (labels.length === 1) {
		return labels[0];
	}
	if (labels.length === 2) {
		return `${labels[0]} and ${labels[1]}`;
	}
	return `${labels[0]}, ${labels[1]}, and ${labels[2]}`;
}

function ensureSentence(value: string): string {
	return /[.!?]$/.test(value) ? value : `${value}.`;
}

const CREATIVE_NOTEBOOK_TRIGGER_PATTERNS: ReadonlyArray<{
	pattern: RegExp;
	reason: string;
}> = [
	{ pattern: /\bcreative loop\b/i, reason: "explicit Creative Loop signal" },
	{
		pattern: /\bupdate (?:the )?notebook\b/i,
		reason: "explicit Notebook update signal",
	},
	{ pattern: /\bnotebook\b/i, reason: "Notebook continuity signal" },
	{ pattern: /\btaste\b/i, reason: "durable taste signal" },
	{ pattern: /\baesthetic(?:s)?\b/i, reason: "aesthetic judgment signal" },
	{ pattern: /\bdesign\b/i, reason: "design work signal" },
	{
		pattern: /\bphotograph(?:y|ic)?\b/i,
		reason: "photography-derived taste signal",
	},
	{ pattern: /\bsunset(?:s)?\b/i, reason: "sunset/photography taste signal" },
	{ pattern: /\bAuralis\b/i, reason: "Auralis creative loop signal" },
	{ pattern: /\bOravia\b/i, reason: "Oravia creative loop signal" },
	{ pattern: /\bTUI observatory\b/i, reason: "TUI observatory concept signal" },
	{ pattern: /\bvisual doctrine\b/i, reason: "Visual Doctrine signal" },
	{ pattern: /\blogo\b/i, reason: "logo/mark taste signal" },
	{ pattern: /\btypograph(?:y|ic)\b/i, reason: "typography taste signal" },
];

const DURABLE_TASTE_RULE_PATTERNS = [
	/\bprefer\b/i,
	/\bavoid\b/i,
	/\buse\b/i,
	/\bpreserve\b/i,
	/\bkeep\b/i,
	/\bnever\b/i,
	/\bshould\b/i,
	/\bmust\b/i,
	/\bmore soul\b/i,
	/\bmore mine\b/i,
	/\bnot generic\b/i,
] as const;

function collectNotebookCandidateTexts(
	memory: TaskMemory,
	workingState?: WorkingState,
): string[] {
	return uniqueStrings([
		memory.originalGoal,
		memory.currentObjective,
		...memory.openItems,
		...memory.establishedFacts,
		...memory.eliminatedHypotheses,
		...memory.completedSteps.map((step) => step.summary),
		...memory.recentCheckpoints.flatMap((checkpoint) => [
			...checkpoint.whatChanged,
			...checkpoint.whatLearned,
			...checkpoint.unresolved,
			checkpoint.nextMove,
		]),
		workingState?.goal,
		workingState?.nextStep,
		...(workingState?.pendingActions ?? []),
		...(workingState?.activeFiles.map((file) => file.path) ?? []),
		...memory.touchedFiles.read,
		...memory.touchedFiles.modified,
	]).filter((value) => value.trim().length > 0);
}

function firstNotebookTrigger(
	texts: readonly string[],
): { reason: string; text: string } | null {
	for (const text of texts) {
		for (const trigger of CREATIVE_NOTEBOOK_TRIGGER_PATTERNS) {
			if (trigger.pattern.test(text)) {
				return { reason: trigger.reason, text };
			}
		}
	}
	return null;
}

function isHighConfidenceNotebookSignal(texts: readonly string[]): boolean {
	return texts.some((text) =>
		/\b(?:update (?:the )?notebook|creative loop|taste|aesthetic(?:s)?|Auralis|Oravia|TUI observatory)\b/i.test(
			text,
		),
	);
}

function inferNotebookCandidateType(
	texts: readonly string[],
): StructuredJournalNotebookCandidate["type"] {
	if (
		texts.some((text) =>
			/\b(?:TUI observatory|visual doctrine|concept doctrine)\b/i.test(text),
		)
	) {
		return "Concept Doctrine";
	}
	if (
		texts.some((text) =>
			/\b(?:taste|aesthetic(?:s)?|logo|typograph(?:y|ic)|photograph(?:y|ic)?|sunset(?:s)?)\b/i.test(
				text,
			),
		)
	) {
		return "Design Taste";
	}
	return "Creative Loop";
}

function inferNotebookCandidateTarget(texts: readonly string[]): string {
	if (
		texts.some((text) =>
			/\b(?:TUI observatory|visual doctrine|concept doctrine)\b/i.test(text),
		)
	) {
		return "Creative Loop Notebook/Concepts/Explored.md";
	}
	if (texts.some((text) => /\b(?:Auralis|Oravia)\b/i.test(text))) {
		return "Creative Loop Notebook/Loops/oravia-page-micro-loop.md";
	}
	return "Creative Loop Notebook/Loops/<active-artifact-loop>.md";
}

function sentenceCandidates(text: string): string[] {
	return text
		.split(/(?<=[.!?])\s+/u)
		.map((sentence) => sentence.trim())
		.filter((sentence) => sentence.length > 0);
}

function extractPossibleDurableTasteRule(texts: readonly string[]): string {
	for (const text of texts) {
		for (const sentence of sentenceCandidates(text)) {
			if (
				DURABLE_TASTE_RULE_PATTERNS.some((pattern) => pattern.test(sentence))
			) {
				return ensureSentence(
					sentence.length > 220
						? `${sentence.slice(0, 217).trim()}...`
						: sentence,
				);
			}
		}
	}
	return "Review this compact for reusable creative/taste signal before writing durable Notebook memory.";
}

export function buildNotebookCandidate(
	memory: TaskMemory,
	workingState?: WorkingState,
): StructuredJournalNotebookCandidate | null {
	const texts = collectNotebookCandidateTexts(memory, workingState);
	const trigger = firstNotebookTrigger(texts);
	if (!trigger) {
		return null;
	}

	return {
		type: inferNotebookCandidateType(texts),
		confidence: isHighConfidenceNotebookSignal(texts) ? "high" : "medium",
		suggestedTarget: inferNotebookCandidateTarget(texts),
		possibleDurableTasteRule: extractPossibleDurableTasteRule(texts),
		requiresApproval: true,
		reason: `${trigger.reason}: ${ensureSentence(trigger.text)}`,
	};
}

type TaskAnchorSource =
	| "workingStateGoal"
	| "workingStateNextStep"
	| "workingStatePendingAction"
	| "checkpointNextMove"
	| "originalGoal"
	| "currentObjective"
	| "openItem"
	| "completedStep"
	| "fact"
	| "touchedFiles"
	| "genericFallback";

type TaskAnchorCandidate = {
	text: string;
	source: TaskAnchorSource;
};

type DerivedTaskAnchor = {
	text: string;
	source: TaskAnchorSource;
};

function toMeaningfulTaskCandidate(
	value: string | null | undefined,
	source: TaskAnchorSource,
): TaskAnchorCandidate | null {
	const normalized = value?.trim();
	if (
		!normalized ||
		isLowSignalTaskText(normalized) ||
		isContinuitySensitiveMetaQuestion(normalized)
	) {
		return null;
	}
	return { text: normalized, source };
}

function getMeaningfulCompletedStep(memory: TaskMemory): string | null {
	for (let index = memory.completedSteps.length - 1; index >= 0; index -= 1) {
		const summary = memory.completedSteps[index]?.summary?.trim();
		if (
			!summary ||
			isLowSignalTaskText(summary) ||
			/^\[[^\]]+\]$/.test(summary)
		) {
			continue;
		}
		return summary;
	}
	return null;
}

function getMeaningfulFinding(memory: TaskMemory): string | null {
	for (let index = memory.establishedFacts.length - 1; index >= 0; index -= 1) {
		const finding = memory.establishedFacts[index]?.trim();
		if (!finding || isLowSignalTaskText(finding)) {
			continue;
		}
		return finding;
	}
	return null;
}

function buildFallbackTaskAnchors(memory: TaskMemory): TaskAnchorCandidate[] {
	const completedStep = getMeaningfulCompletedStep(memory);
	const finding = getMeaningfulFinding(memory);
	const files = uniqueStrings([
		...memory.touchedFiles.modified,
		...memory.touchedFiles.read,
	]);
	const candidates: TaskAnchorCandidate[] = [];

	if (files.length > 0) {
		candidates.push({
			text: `Continue the active ${memory.taskPhase} thread in ${formatTaskFiles(files)}.`,
			source: "touchedFiles",
		});
	}
	if (completedStep) {
		candidates.push({
			text: ensureSentence(
				`Continue from the last completed step: ${completedStep}`,
			),
			source: "completedStep",
		});
	}
	if (finding) {
		candidates.push({
			text: ensureSentence(
				`Continue the active ${memory.taskPhase} thread around ${finding}`,
			),
			source: "fact",
		});
	}
	candidates.push({
		text: `Continue the active ${memory.taskPhase} thread.`,
		source: "genericFallback",
	});
	return candidates;
}

function pickTaskAnchor(
	memory: TaskMemory,
	candidates: Array<TaskAnchorCandidate | null>,
): DerivedTaskAnchor {
	for (const candidate of candidates) {
		if (candidate) {
			return candidate;
		}
	}
	return (
		buildFallbackTaskAnchors(memory)[0] ?? {
			text: `Continue the active ${memory.taskPhase} thread.`,
			source: "genericFallback",
		}
	);
}

function isSynthesizedTaskSource(source: TaskAnchorSource): boolean {
	return (
		source === "completedStep" ||
		source === "fact" ||
		source === "touchedFiles" ||
		source === "genericFallback"
	);
}

function filterMeaningfulTaskTexts(values: string[]): string[] {
	return values.filter((value) => !isLowSignalTaskText(value));
}

function deriveTaskAnchors(
	memory: TaskMemory,
	workingState?: WorkingState,
): {
	userGoal: string;
	activeObjective: string;
	nextRequiredAction: string;
	usedFallback: boolean;
	meaningfulOpenItems: string[];
} {
	const meaningfulOpenItems = filterMeaningfulTaskTexts(
		uniqueStrings(memory.openItems),
	);
	const fallbackAnchors = buildFallbackTaskAnchors(memory);
	const workingStateGoal = toMeaningfulTaskCandidate(
		workingState?.goal,
		"workingStateGoal",
	);
	const workingStateNextStep = toMeaningfulTaskCandidate(
		workingState?.nextStep,
		"workingStateNextStep",
	);
	const workingStatePendingAction = toMeaningfulTaskCandidate(
		workingState?.pendingActions.find((action) => !isLowSignalTaskText(action)),
		"workingStatePendingAction",
	);
	const checkpointNextMove = toMeaningfulTaskCandidate(
		memory.recentCheckpoints.at(-1)?.nextMove,
		"checkpointNextMove",
	);
	const userGoalAnchor = pickTaskAnchor(memory, [
		workingStateGoal,
		workingStateNextStep,
		checkpointNextMove,
		toMeaningfulTaskCandidate(memory.originalGoal, "originalGoal"),
		toMeaningfulTaskCandidate(memory.currentObjective, "currentObjective"),
		toMeaningfulTaskCandidate(meaningfulOpenItems[0], "openItem"),
		...fallbackAnchors,
	]);
	const activeObjectiveAnchor = pickTaskAnchor(memory, [
		workingStateNextStep,
		workingStatePendingAction,
		checkpointNextMove,
		workingStateGoal,
		toMeaningfulTaskCandidate(memory.currentObjective, "currentObjective"),
		toMeaningfulTaskCandidate(meaningfulOpenItems[0], "openItem"),
		toMeaningfulTaskCandidate(memory.originalGoal, "originalGoal"),
		...fallbackAnchors,
	]);
	const nextRequiredActionAnchor = pickTaskAnchor(memory, [
		workingStateNextStep,
		workingStatePendingAction,
		checkpointNextMove,
		toMeaningfulTaskCandidate(meaningfulOpenItems[0], "openItem"),
		workingStateGoal,
		toMeaningfulTaskCandidate(memory.currentObjective, "currentObjective"),
		toMeaningfulTaskCandidate(memory.originalGoal, "originalGoal"),
		...fallbackAnchors,
	]);

	return {
		userGoal: userGoalAnchor.text,
		activeObjective: activeObjectiveAnchor.text,
		nextRequiredAction: nextRequiredActionAnchor.text,
		usedFallback: [
			userGoalAnchor,
			activeObjectiveAnchor,
			nextRequiredActionAnchor,
		].some((anchor) => isSynthesizedTaskSource(anchor.source)),
		meaningfulOpenItems,
	};
}

function inferArtifactType(filePath: string): string {
	const extension = extname(filePath).toLowerCase();
	if ([".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs"].includes(extension)) {
		return filePath.includes("test/") ||
			filePath.endsWith(".test.ts") ||
			filePath.endsWith(".spec.ts")
			? "test"
			: "source";
	}
	if ([".md", ".txt"].includes(extension)) {
		return "document";
	}
	if ([".json", ".yaml", ".yml", ".toml"].includes(extension)) {
		return "config";
	}
	return extension.length > 0 ? extension.slice(1) : "artifact";
}

function uniqueStrings(values: Array<string | null | undefined>): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const value of values) {
		const normalized = value?.trim();
		if (!normalized || seen.has(normalized)) {
			continue;
		}
		seen.add(normalized);
		result.push(normalized);
	}
	return result;
}

function durationMinutes(startedAt: string, endedAt: string): number {
	const start = Date.parse(startedAt);
	const end = Date.parse(endedAt);
	if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
		return 0;
	}
	return Math.max(0, Math.round((end - start) / 60000));
}

function dedupeCheckpointArtifacts(
	checkpoints: TaskMemory["recentCheckpoints"],
): TaskMemory["recentCheckpoints"] {
	const seen = new Set<string>();
	const result: TaskMemory["recentCheckpoints"] = [];
	for (const checkpoint of checkpoints) {
		if (seen.has(checkpoint.id)) {
			continue;
		}
		seen.add(checkpoint.id);
		result.push(checkpoint);
	}
	return result;
}

function summarizeCheckpointHeadline(
	checkpoint: TaskMemory["recentCheckpoints"][number],
): string {
	return (
		checkpoint.nextMove ??
		checkpoint.whatChanged[0] ??
		checkpoint.whatLearned[0] ??
		checkpoint.id
	);
}

function resolveJournalDate(timestamp: string, timeZone: string): string {
	const parsed = new Date(timestamp);
	if (Number.isNaN(parsed.getTime())) {
		return timestamp.slice(0, 10);
	}

	return new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(parsed);
}

function formatOrientationLabel(
	orientation: CompanionOrientation,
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

function yamlScalar(value: string | number | boolean): string {
	if (typeof value === "string") {
		return JSON.stringify(value);
	}
	return String(value);
}

function toYaml(value: unknown, indent = 0): string {
	const pad = " ".repeat(indent);

	if (Array.isArray(value)) {
		if (value.length === 0) {
			return `${pad}[]`;
		}

		return value
			.map((item) => {
				if (
					typeof item === "string" ||
					typeof item === "number" ||
					typeof item === "boolean"
				) {
					return `${pad}- ${yamlScalar(item)}`;
				}
				return `${pad}-\n${toYaml(item, indent + 2)}`;
			})
			.join("\n");
	}

	if (value && typeof value === "object") {
		return Object.entries(value)
			.map(([key, nested]) => {
				if (Array.isArray(nested)) {
					if (nested.length === 0) {
						return `${pad}${key}: []`;
					}
					return `${pad}${key}:\n${toYaml(nested, indent + 2)}`;
				}

				if (nested && typeof nested === "object") {
					const entries = Object.keys(nested);
					if (entries.length === 0) {
						return `${pad}${key}: {}`;
					}
					return `${pad}${key}:\n${toYaml(nested, indent + 2)}`;
				}

				return `${pad}${key}: ${yamlScalar((nested ?? "") as string | number | boolean)}`;
			})
			.join("\n");
	}

	return `${pad}${yamlScalar(String(value ?? ""))}`;
}

export function buildStructuredJournalEntry(
	options: StructuredJournalWriteOptions,
): JournalEntryV1 {
	const endedAt = options.endedAt ?? new Date().toISOString();
	const focusMode = options.focusMode ?? DEFAULT_FOCUS_MODE;
	const workspaceName =
		options.workspaceName?.trim() || basename(options.cwd) || "workspace";
	const {
		userGoal,
		activeObjective,
		nextRequiredAction,
		usedFallback,
		meaningfulOpenItems,
	} = deriveTaskAnchors(options.memory, options.workingState);
	const filesNextAgentMustRead = uniqueStrings([
		...options.memory.touchedFiles.modified,
		...options.memory.touchedFiles.read,
		...(options.workingState?.activeFiles.map((file) => file.path) ?? []),
	]).slice(0, 10);
	const criticalFiles = filesNextAgentMustRead.map((filePath) => ({
		path: filePath,
		role: options.memory.touchedFiles.modified.includes(filePath)
			? "modified during session"
			: "read during session",
		status: options.memory.touchedFiles.modified.includes(filePath)
			? "modified"
			: "read",
	}));
	const modifiedArtifacts = options.memory.touchedFiles.modified
		.slice(0, 10)
		.map((filePath) => ({
			path: filePath,
			type: inferArtifactType(filePath),
			change_summary:
				"Touched during this session; inspect the latest diff before continuing.",
		}));
	const modelsOrAgentsUsed = uniqueStrings([
		options.modelId,
		options.activeSkillName,
		"hardening-extension",
	]);
	const activeWorkstream =
		options.activeSkillName ?? options.currentStepType ?? "general";
	const checkpointArtifacts = dedupeCheckpointArtifacts([
		checkpointArtifactFromTaskMemory({
			memory: options.memory,
			context: {
				now: endedAt,
				sessionId: options.sessionId,
				taskId: options.memory.taskId,
			},
		}),
		...options.memory.recentCheckpoints.slice().reverse(),
	]).slice(0, 4);
	const latestCheckpoint = checkpointArtifacts[0];

	const entry: JournalEntryV1 = {
		session_header: {
			journal_version: "1.0",
			session_id: options.sessionId,
			timestamp_start: options.startedAt,
			timestamp_end: endedAt,
			duration_minutes: durationMinutes(options.startedAt, endedAt),
			timezone: "Asia/Manila",
			primary_project: workspaceName,
			active_workstream: activeWorkstream,
			repo_or_workspace: options.cwd,
			branch_or_context: workspaceName,
			user_goal: userGoal,
			session_outcome: inferSessionOutcome(options.memory),
			companion_orientation: options.memory.companionOrientation,
			companion_rationale: options.memory.companionRationale,
			companion_signal: options.memory.companionSignal,
			companion_certainty: options.memory.companionCertainty,
			companion_preserved_continuity:
				options.memory.companionPreservedContinuity,
			focus_mode: focusMode,
			models_or_agents_used: modelsOrAgentsUsed,
			tools_used: {
				file_reads: options.toolUsage.fileReads,
				file_writes: options.toolUsage.fileWrites,
				file_edits: options.toolUsage.fileEdits,
				bash_commands: options.toolUsage.bashCommands,
				web_queries: options.toolUsage.webQueries,
				other: options.toolUsage.other,
			},
		},
		workstream_state: {
			current_phase: options.memory.taskPhase,
			current_status: inferCurrentStatus(options.memory),
			active_objective: activeObjective,
			sub_objectives: meaningfulOpenItems,
			completed_this_session: options.memory.completedSteps.map(
				(step) => `${step.summary} (${step.outcome})`,
			),
			in_progress: [activeObjective],
			deferred: [],
			next_required_action: nextRequiredAction,
			success_condition_for_next_step: `Advance ${formatOrientationLabel(options.memory.companionOrientation)} continuity by completing: ${nextRequiredAction}`,
		},
		artifact_state: {
			critical_files: criticalFiles,
			created_artifacts: [],
			modified_artifacts: modifiedArtifacts,
			referenced_reports: [],
		},
		runtime_findings: {
			validated_findings: [...options.memory.establishedFacts],
			rejected_hypotheses: [...options.memory.eliminatedHypotheses],
			open_hypotheses: meaningfulOpenItems,
			insertion_points: [],
			runtime_constraints: uniqueStrings([
				options.memory.companionRationale,
				`Focus mode was ${focusMode}.`,
				filesNextAgentMustRead.length > 0
					? `Recent file context lives in ${filesNextAgentMustRead.length} touched files.`
					: undefined,
				latestCheckpoint
					? `Latest explicit checkpoint: ${summarizeCheckpointHeadline(latestCheckpoint)}`
					: undefined,
				usedFallback
					? "Structured journal synthesized the task anchor because live memory goal/objective fields were acknowledgment-only."
					: undefined,
			]),
			measured_signals: [],
		},
		decision_register: {
			decisions_made: [],
			decisions_deferred: [],
		},
		blockers_and_risks: {
			active_blockers: [],
			active_risks: [],
			assumptions_requiring_validation: meaningfulOpenItems,
		},
		handoff_state: {
			next_agent_or_owner: "next-session",
			exact_next_task: nextRequiredAction,
			required_context_for_next_step: uniqueStrings([
				`Companion rationale: ${options.memory.companionRationale}`,
				`Focus mode: ${focusMode}`,
				`Current objective: ${activeObjective}`,
				latestCheckpoint
					? `Checkpoint anchor: ${summarizeCheckpointHeadline(latestCheckpoint)}`
					: undefined,
				filesNextAgentMustRead.length > 0
					? `Touched files to inspect first: ${formatTaskFiles(filesNextAgentMustRead)}.`
					: undefined,
			]),
			files_next_agent_must_read: filesNextAgentMustRead,
			things_next_agent_must_not_relitigate: uniqueStrings([
				...options.memory.establishedFacts,
				`Companion orientation remains ${options.memory.companionOrientation}.`,
			]),
			open_questions: meaningfulOpenItems,
			checkpoint_artifacts: checkpointArtifacts,
			recommended_mode:
				options.memory.taskPhase === "planning" ? "standard" : "debug",
		},
		non_negotiable_current_truths: uniqueStrings([
			`Workspace: ${options.cwd}`,
			`Companion orientation: ${options.memory.companionOrientation}`,
			`Companion rationale: ${options.memory.companionRationale}`,
			`Companion routing signal: ${options.memory.companionSignal}`,
			`Companion routing certainty: ${options.memory.companionCertainty}`,
			`Companion preserved continuity: ${options.memory.companionPreservedContinuity}`,
			`Focus mode: ${focusMode}`,
			`Current objective: ${activeObjective}`,
		]),
		human_summary: {
			summary: `${formatOrientationLabel(options.memory.companionOrientation)} continuity carried the session through ${activeObjective}.`,
			why_this_session_mattered: `The session preserved companion routing state so future wake-up and handoff logic can continue from ${options.memory.companionOrientation}.`,
			short_plain_english_next_step: nextRequiredAction,
		},
	};

	const errors = validateJournalEntry(entry);
	if (errors.length > 0) {
		throw new Error(
			`Structured journal entry is invalid: ${errors.map((error) => `${error.section}.${error.field}`).join(", ")}`,
		);
	}

	return entry;
}

function formatNotebookCandidateMarkdown(
	candidate: StructuredJournalNotebookCandidate | null,
): string[] {
	if (!candidate) {
		return [];
	}

	return [
		"### Notebook Candidate",
		"",
		`Type: ${candidate.type}`,
		`Confidence: ${candidate.confidence}`,
		"Suggested target:",
		`- ${candidate.suggestedTarget}`,
		"",
		"Possible durable taste rule:",
		`> ${candidate.possibleDurableTasteRule}`,
		"",
		`Requires approval: ${candidate.requiresApproval ? "yes" : "no"}`,
		`Reason: ${candidate.reason}`,
		"",
	];
}

export function formatStructuredJournalMarkdown(
	entry: JournalEntryV1,
	notebookCandidate: StructuredJournalNotebookCandidate | null = null,
): string {
	const timestamp = entry.session_header.timestamp_end;
	const orientation = formatOrientationLabel(
		entry.session_header.companion_orientation,
	);
	const yaml = toYaml(entry);

	return [
		`## Structured Session Artifact — ${timestamp}`,
		"",
		"```yaml",
		yaml,
		"```",
		"",
		"### Structured Summary",
		`- Companion: ${orientation}`,
		`- Rationale: ${entry.session_header.companion_rationale}`,
		`- Routing: signal=${entry.session_header.companion_signal}, certainty=${entry.session_header.companion_certainty}, preservedContinuity=${entry.session_header.companion_preserved_continuity ? "yes" : "no"}`,
		`- Outcome: ${entry.session_header.session_outcome}`,
		`- Next action: ${entry.workstream_state.next_required_action}`,
		"",
		...formatNotebookCandidateMarkdown(notebookCandidate),
	].join("\n");
}

export function appendStructuredJournalEntry(
	options: StructuredJournalWriteOptions,
): string | null {
	if (!shouldWriteStructuredJournal(options.memory)) {
		return null;
	}

	const entry = buildStructuredJournalEntry(options);
	const date = resolveJournalDate(
		entry.session_header.timestamp_end,
		entry.session_header.timezone,
	);
	const journalPath = join(options.journalDir, `${date}.md`);
	mkdirSync(options.journalDir, { recursive: true });

	const prefix = existsSync(journalPath)
		? "\n"
		: [
				`# 📔 Chief 'Lesz's Daily Journal — ${date}`,
				"",
				"> *Every compaction is a checkpoint. Every checkpoint is a memory.*",
				"",
				"## Structured Session Artifacts",
				"",
			].join("\n");

	const notebookCandidate = buildNotebookCandidate(
		options.memory,
		options.workingState,
	);
	appendFileSync(
		journalPath,
		`${prefix}${formatStructuredJournalMarkdown(entry, notebookCandidate)}`,
		"utf8",
	);
	if (notebookCandidate) {
		options.onNotebookCandidate?.(notebookCandidate);
	}
	return journalPath;
}
