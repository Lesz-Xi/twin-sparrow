import type { TextContent } from "@twin-sparrow/ai";
import {
	type MemoryCandidate,
	memoryItemsFromWorkingState,
	retrieveMemory,
} from "./memory/index.js";
import {
	DEFAULT_RUNTIME_BUDGET_POLICY,
	type StateCarryForwardPolicy,
} from "./tools/runtime-budget-policy.js";

export type WorkingStateTaskType =
	| "analysis"
	| "implementation"
	| "debug"
	| "review"
	| "docs";
export type WorkingStateFileStatus =
	| "reading"
	| "editing"
	| "verifying"
	| "done";

export interface WorkingStateReadRegion {
	start: number;
	end: number;
}

export interface WorkingStateActiveFile {
	path: string;
	status: WorkingStateFileStatus;
	lastReadRegions: WorkingStateReadRegion[];
	lastChangeSummary?: string;
}

export interface WorkingStateArtifactReference {
	source: "bash" | "read" | "mcp";
	location: string;
	summary: string;
}

export interface WorkingStateVerification {
	required: string[];
	completed: string[];
}

export interface WorkingState {
	goal: string;
	taskType: WorkingStateTaskType;
	activeFiles: WorkingStateActiveFile[];
	establishedFacts: string[];
	openQuestions: string[];
	pendingActions: string[];
	verification: WorkingStateVerification;
	artifacts: {
		rawOutputs: WorkingStateArtifactReference[];
	};
	nextStep: string;
}

export interface WorkingStateRuntimeClaimView {
	claimId: string;
	text: string;
	status: string;
	blockedBy: readonly string[];
	unresolvedBy: readonly string[];
	memoryEligible: boolean;
	memoryScope: string;
}

function normalizeLine(text: string | undefined, maxLength = 220): string {
	if (!text) return "";
	const normalized = text.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function sentenceCase(value: string): string {
	if (!value) return value;
	return value.charAt(0).toUpperCase() + value.slice(1);
}

function uniqueUnshift(list: string[], value: string): void {
	const normalized = normalizeLine(value);
	if (!normalized) return;
	const existingIndex = list.indexOf(normalized);
	if (existingIndex !== -1) {
		list.splice(existingIndex, 1);
	}
	list.unshift(normalized);
}

function uniquePush(list: string[], value: string): void {
	const normalized = normalizeLine(value);
	if (!normalized || list.includes(normalized)) return;
	list.push(normalized);
}

function removeValue(list: string[], value: string): void {
	const normalized = normalizeLine(value);
	const index = list.indexOf(normalized);
	if (index !== -1) {
		list.splice(index, 1);
	}
}

function inferTaskType(prompt: string): WorkingStateTaskType {
	const text = prompt.toLowerCase();
	if (/\b(debug|fix|broken|error|failing|regression)\b/.test(text)) {
		return "debug";
	}
	if (
		/\b(review|audit|assess|critique|analyze architecture|reason about)\b/.test(
			text,
		)
	) {
		return "review";
	}
	if (/\b(doc|readme|documentation|changelog|write up)\b/.test(text)) {
		return "docs";
	}
	if (/\b(implement|build|add|change|refactor|wire|integrate)\b/.test(text)) {
		return "implementation";
	}
	return "analysis";
}

const LOW_SIGNAL_USER_PROMPTS = new Set([
	"continue",
	"continue chief",
	"cool",
	"do it",
	"do it chief",
	"go on",
	"go on chief",
	"got it",
	"got it chief",
	"great",
	"keep going",
	"keep going chief",
	"lets do it",
	"lets do it chief",
	"let's do it",
	"let's do it chief",
	"nice",
	"ok",
	"ok chief",
	"okay",
	"okay chief",
	"perfect",
	"perfect chief",
	"proceed",
	"proceed chief",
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

function normalizeUserPromptSignal(value: string): string {
	return value
		.toLowerCase()
		.replace(/[.!?,]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function isLowSignalUserPrompt(value: string): boolean {
	return LOW_SIGNAL_USER_PROMPTS.has(normalizeUserPromptSignal(value));
}

function isContinuationPrompt(value: string): boolean {
	return /^(continue|go on|keep going|yes|yep|okay|ok|do it|lets do it|let's do it|proceed)\b/i.test(
		value,
	);
}

function extractCheckpointPreferredNextStep(text: string | undefined): string {
	if (!text) {
		return "";
	}

	const memoryObjectiveMatch = text.match(
		/(?:^|\n)Memory Objective\s*:\s*(.+)$/im,
	);
	const memoryObjective = memoryObjectiveMatch
		? normalizeLine(memoryObjectiveMatch[1])
		: "";
	if (shouldPromoteTaskSignal(memoryObjective)) {
		return memoryObjective;
	}

	const selectionMatch = text.match(
		/(?:^|\n)Selection:\s*\n((?:\s*- .*\n?)*)/im,
	);
	if (selectionMatch) {
		const selectionLines = selectionMatch[1]
			.split("\n")
			.map((line) => normalizeLine(stripListMarker(line), 260))
			.filter(Boolean);
		for (const line of selectionLines) {
			const checkpointMatch = line.match(/^checkpoint\s*:\s*(.+)$/i);
			const checkpointNextStep = checkpointMatch
				? normalizeLine(checkpointMatch[1])
				: "";
			if (shouldPromoteTaskSignal(checkpointNextStep)) {
				return checkpointNextStep;
			}
		}
	}

	return "";
}

export function isContinuitySensitiveMetaQuestion(value: string): boolean {
	const normalized = normalizeLine(value, 260).toLowerCase();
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

export function shouldPromoteTaskSignal(
	value: string | undefined,
): value is string {
	return Boolean(
		value &&
			!isLowSignalUserPrompt(value) &&
			!isContinuitySensitiveMetaQuestion(value),
	);
}

type ContinuitySignalSource = "assistant" | "bash" | "mcp" | "summary";

type ContinuityMutationPolicy = {
	canonicalMutators: ReadonlySet<ContinuitySignalSource>;
	evidenceOnlyContributors: ReadonlySet<ContinuitySignalSource>;
};

const DEFAULT_CONTINUITY_MUTATION_POLICY: ContinuityMutationPolicy = {
	canonicalMutators: new Set<ContinuitySignalSource>(["assistant", "summary"]),
	evidenceOnlyContributors: new Set<ContinuitySignalSource>(["bash", "mcp"]),
};

function canSourceMutateTaskCapsule(
	source: ContinuitySignalSource,
	policy: ContinuityMutationPolicy = DEFAULT_CONTINUITY_MUTATION_POLICY,
): boolean {
	return policy.canonicalMutators.has(source);
}

function isEvidenceOnlyContributor(
	source: ContinuitySignalSource,
	policy: ContinuityMutationPolicy = DEFAULT_CONTINUITY_MUTATION_POLICY,
): boolean {
	return policy.evidenceOnlyContributors.has(source);
}

function noteBlockedTaskSignal(next: WorkingState, sourceLabel: string): void {
	uniquePush(
		next.establishedFacts,
		`${sentenceCase(sourceLabel)}: preserved runtime-side task signal as evidence only`,
	);
}

function maybeSetGoal(
	next: WorkingState,
	goal: string | undefined,
	sourceType: ContinuitySignalSource,
): void {
	if (
		!canSourceMutateTaskCapsule(sourceType) ||
		!shouldPromoteTaskSignal(goal) ||
		next.goal
	) {
		return;
	}
	next.goal = goal;
}

function maybeSetNextStep(
	next: WorkingState,
	nextStep: string | undefined,
	sourceType: ContinuitySignalSource,
): void {
	if (
		!canSourceMutateTaskCapsule(sourceType) ||
		!shouldPromoteTaskSignal(nextStep)
	) {
		return;
	}
	next.nextStep = nextStep;
}

function maybeAddPendingAction(
	next: WorkingState,
	action: string | undefined,
	sourceType: ContinuitySignalSource,
): void {
	if (
		!canSourceMutateTaskCapsule(sourceType) ||
		!shouldPromoteTaskSignal(action)
	) {
		return;
	}
	uniquePush(next.pendingActions, action);
}

function createEmptyVerification(): WorkingStateVerification {
	return { required: [], completed: [] };
}

export function createWorkingState(
	goal = "",
	taskType?: WorkingStateTaskType,
): WorkingState {
	const normalizedGoal = normalizeLine(goal);
	return {
		goal: normalizedGoal,
		taskType: taskType ?? inferTaskType(normalizedGoal),
		activeFiles: [],
		establishedFacts: [],
		openQuestions: [],
		pendingActions: [],
		verification: createEmptyVerification(),
		artifacts: { rawOutputs: [] },
		nextStep: normalizedGoal,
	};
}

export function cloneWorkingState(state: WorkingState): WorkingState {
	return {
		goal: state.goal,
		taskType: state.taskType,
		activeFiles: state.activeFiles.map((file) => ({
			path: file.path,
			status: file.status,
			lastReadRegions: file.lastReadRegions.map((region) => ({ ...region })),
			lastChangeSummary: file.lastChangeSummary,
		})),
		establishedFacts: [...state.establishedFacts],
		openQuestions: [...state.openQuestions],
		pendingActions: [...state.pendingActions],
		verification: {
			required: [...state.verification.required],
			completed: [...state.verification.completed],
		},
		artifacts: {
			rawOutputs: state.artifacts.rawOutputs.map((artifact) => ({
				...artifact,
			})),
		},
		nextStep: state.nextStep,
	};
}

function pruneList(list: string[], limit: number): string[] {
	return list.slice(Math.max(0, list.length - limit));
}

function updateFileEntry(
	state: WorkingState,
	path: string,
	updater: (entry: WorkingStateActiveFile) => void,
): void {
	const normalizedPath = normalizeLine(path, 260);
	if (!normalizedPath) return;
	let entry = state.activeFiles.find((file) => file.path === normalizedPath);
	if (!entry) {
		entry = {
			path: normalizedPath,
			status: "reading",
			lastReadRegions: [],
		};
		state.activeFiles.push(entry);
	}
	updater(entry);
}

function markVerificationCompleted(next: WorkingState, label: string): void {
	uniquePush(next.verification.completed, label);
	removeValue(
		next.verification.required,
		label.replace(/^Verified /, "Verify "),
	);
	removeValue(next.pendingActions, label.replace(/^Verified /, "Verify "));
}

interface StructuredObservations {
	facts: string[];
	questions: string[];
	pendingActions: string[];
	requiredVerification: string[];
	completedVerification: string[];
	activeFiles: string[];
	nextStep?: string;
	goal?: string;
}

function createStructuredObservations(): StructuredObservations {
	return {
		facts: [],
		questions: [],
		pendingActions: [],
		requiredVerification: [],
		completedVerification: [],
		activeFiles: [],
	};
}

function stripListMarker(line: string): string {
	return line.replace(/^[-*•]\s+/, "").trim();
}

function normalizePathToken(token: string): string {
	return normalizeLine(token.replace(/[),.;:]+$/g, ""), 260);
}

function extractPathReferences(text: string | undefined): string[] {
	if (!text) return [];
	const matches = text.match(/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+/g) ?? [];
	return Array.from(
		new Set(matches.map((match) => normalizePathToken(match)).filter(Boolean)),
	).slice(0, 8);
}

function parseStructuredObservations(
	text: string | undefined,
): StructuredObservations {
	const observations = createStructuredObservations();
	if (!text) return observations;

	const lines = text
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

	let section:
		| "facts"
		| "questions"
		| "pendingActions"
		| "requiredVerification"
		| "completedVerification"
		| "activeFiles"
		| undefined;

	for (const rawLine of lines) {
		const line = normalizeLine(rawLine, 260);
		if (!line) continue;
		const listValue = stripListMarker(line);
		const sectionMatch = listValue.match(
			/^(Established Facts|Open Questions|Pending Actions|Active Files|Verification)\s*:?$/i,
		);
		if (sectionMatch) {
			const label = sectionMatch[1].toLowerCase();
			section =
				label === "established facts"
					? "facts"
					: label === "open questions"
						? "questions"
						: label === "pending actions"
							? "pendingActions"
							: label === "active files"
								? "activeFiles"
								: "requiredVerification";
			continue;
		}

		const verificationSectionMatch = listValue.match(
			/^(required|completed)\s*:\s*(.+)$/i,
		);
		if (verificationSectionMatch) {
			const [, kind, value] = verificationSectionMatch;
			(kind.toLowerCase() === "required"
				? observations.requiredVerification
				: observations.completedVerification
			).push(normalizeLine(value));
			continue;
		}

		const labelMatch = listValue.match(
			/^(Goal|Current|Next Step|Next Steps|Open Question|Question|Pending Action|Action|Fact|Established Fact|Verified|Verify|Modified files?|Files?)\s*:\s*(.+)$/i,
		);
		if (labelMatch) {
			const [, label, value] = labelMatch;
			const normalizedValue = normalizeLine(value, 260);
			const normalizedLabel = label.toLowerCase();
			if (normalizedLabel === "goal") {
				observations.goal = normalizedValue;
			} else if (normalizedLabel === "current") {
				observations.facts.push(normalizedValue);
			} else if (
				normalizedLabel === "next step" ||
				normalizedLabel === "next steps"
			) {
				observations.nextStep = normalizedValue;
			} else if (
				normalizedLabel === "open question" ||
				normalizedLabel === "question"
			) {
				observations.questions.push(
					`${sentenceCase(label)}: ${normalizedValue}`,
				);
			} else if (
				normalizedLabel === "pending action" ||
				normalizedLabel === "action"
			) {
				observations.pendingActions.push(normalizedValue);
			} else if (
				normalizedLabel === "fact" ||
				normalizedLabel === "established fact"
			) {
				observations.facts.push(normalizedValue);
			} else if (normalizedLabel === "verified") {
				observations.completedVerification.push(
					`Verified ${normalizedValue.replace(/^Verified\s+/i, "")}`,
				);
			} else if (normalizedLabel === "verify") {
				observations.requiredVerification.push(
					`Verify ${normalizedValue.replace(/^Verify\s+/i, "")}`,
				);
			} else {
				for (const path of normalizedValue.split(/\s*,\s*/)) {
					const normalizedPath = normalizePathToken(path);
					if (normalizedPath) observations.activeFiles.push(normalizedPath);
				}
			}
			continue;
		}

		if (/^#+\s+/.test(listValue)) {
			section = undefined;
			continue;
		}

		if (line !== listValue && section) {
			if (section === "activeFiles") {
				const path = normalizePathToken(listValue.split(" [")[0] ?? listValue);
				if (path) observations.activeFiles.push(path);
			} else if (section === "requiredVerification") {
				observations.requiredVerification.push(normalizeLine(listValue));
			} else {
				observations[section].push(normalizeLine(listValue));
			}
			continue;
		}

		if (
			!section &&
			!listValue.includes(":") &&
			/[.!?]$/.test(listValue) &&
			!/^what\s+/i.test(listValue)
		) {
			observations.facts.push(listValue);
		}
	}

	for (const path of extractPathReferences(text)) {
		observations.activeFiles.push(path);
	}

	observations.facts = Array.from(new Set(observations.facts));
	observations.questions = Array.from(new Set(observations.questions));
	observations.pendingActions = Array.from(
		new Set(observations.pendingActions),
	);
	observations.requiredVerification = Array.from(
		new Set(observations.requiredVerification),
	);
	observations.completedVerification = Array.from(
		new Set(observations.completedVerification),
	);
	observations.activeFiles = Array.from(new Set(observations.activeFiles));
	return observations;
}

function extractInterestingLines(
	text: string | undefined,
	limit = 3,
): string[] {
	if (!text) return [];
	const lines = text
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

	const prioritized = lines.filter((line) =>
		/^(?:[-*•]\s+)?(?:open question|question|next step|next steps|pending action|action|fact|established fact|verified|verify|goal|current|modified files?|files?)\s*:/i.test(
			line,
		),
	);
	if (prioritized.length > 0) {
		return prioritized
			.slice(0, limit)
			.map((line) => normalizeLine(stripListMarker(line)));
	}

	const scored = lines.filter((line) =>
		/(pass|passed|success|successful|fixed|verified|updated|error|failed|missing|warning|blocked|unable|done|completed)/i.test(
			line,
		),
	);

	return (scored.length > 0 ? scored : lines)
		.slice(0, limit)
		.map((line) => normalizeLine(line));
}

function inferVerificationOutcome(
	text: string | undefined,
): "success" | "failure" | "unknown" {
	if (!text) return "unknown";
	const normalized = text.toLowerCase();
	if (
		/(\bfailed\b|\berror\b|\bexception\b|command exited with code|\bwarning\b)/.test(
			normalized,
		)
	) {
		return "failure";
	}
	if (
		/(\bpassed\b|no fixes applied|0 failed|all pre-commit checks passed|checked \d+ files|no errors?\b|success)/.test(
			normalized,
		)
	) {
		return "success";
	}
	return "unknown";
}

function noteVerificationAgainstTouchedFiles(
	next: WorkingState,
	text: string | undefined,
): void {
	const outcome = inferVerificationOutcome(text);
	if (outcome !== "success") {
		return;
	}

	for (const file of next.activeFiles) {
		if (file.status === "verifying") {
			file.status = "done";
			markVerificationCompleted(next, `Verified ${file.path}`);
		}
	}
}

function buildMcpResultCapsule(
	_toolName: string,
	text: string | undefined,
): string[] {
	if (!text) {
		return [];
	}

	const lines = text
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);
	const selected: string[] = [];
	const seen = new Set<string>();
	const pushLine = (line: string): void => {
		const normalized = normalizeLine(line, 260);
		if (!normalized || seen.has(normalized)) {
			return;
		}
		seen.add(normalized);
		selected.push(normalized);
	};

	const labelPattern =
		/^(Title|URL|Source|Domain|Published|Authors?|Year|Reference ID|DOI|ArXiv|Abstract|Summary|Snippet|Highlight|Answer|Question|Finding|Result|Citation)s?\s*:/i;
	for (const line of lines) {
		if (labelPattern.test(line)) {
			pushLine(line);
		}
		if (selected.length >= 8) {
			break;
		}
	}

	if (selected.length < 6) {
		const references = text.match(/\[Reference ID:\s*\d+\]/g) ?? [];
		for (const reference of references.slice(0, 3)) {
			pushLine(`Citation: ${reference}`);
		}
	}

	if (selected.length < 6) {
		const urls = text.match(/https?:\/\/\S+/g) ?? [];
		for (const url of urls.slice(0, 3)) {
			pushLine(`Source: ${url}`);
		}
	}

	if (selected.length === 0) {
		for (const line of extractInterestingLines(text, 4)) {
			pushLine(line);
		}
	}

	return selected;
}

function noteObservationsFromText(
	next: WorkingState,
	text: string | undefined,
	sourceLabel: string,
	sourceType: ContinuitySignalSource,
): void {
	const structured = parseStructuredObservations(text);

	for (const fact of structured.facts) {
		uniquePush(next.establishedFacts, `${sentenceCase(sourceLabel)}: ${fact}`);
	}
	for (const question of structured.questions) {
		uniqueUnshift(
			next.openQuestions,
			`${sentenceCase(sourceLabel)}: ${question}`,
		);
	}
	for (const action of structured.pendingActions) {
		maybeAddPendingAction(next, action, sourceType);
	}
	for (const item of structured.requiredVerification) {
		uniquePush(next.verification.required, item);
		uniquePush(next.pendingActions, item);
	}
	for (const item of structured.completedVerification) {
		markVerificationCompleted(next, item);
	}
	for (const path of structured.activeFiles) {
		updateFileEntry(next, path, (entry) => {
			if (entry.status === "reading") {
				entry.status = "verifying";
			}
		});
	}
	maybeSetGoal(next, structured.goal, sourceType);
	maybeSetNextStep(next, structured.nextStep, sourceType);

	if (
		isEvidenceOnlyContributor(sourceType) &&
		(shouldPromoteTaskSignal(structured.goal) ||
			shouldPromoteTaskSignal(structured.nextStep) ||
			structured.pendingActions.some((action) =>
				shouldPromoteTaskSignal(action),
			))
	) {
		noteBlockedTaskSignal(next, sourceLabel);
	}

	if (
		structured.facts.length === 0 &&
		structured.questions.length === 0 &&
		structured.pendingActions.length === 0 &&
		structured.requiredVerification.length === 0 &&
		structured.completedVerification.length === 0
	) {
		for (const line of extractInterestingLines(text)) {
			if (
				/(question|blocked|unable|missing|error|failed|warning)/i.test(line)
			) {
				uniqueUnshift(
					next.openQuestions,
					`${sentenceCase(sourceLabel)}: ${line}`,
				);
			} else {
				uniquePush(
					next.establishedFacts,
					`${sentenceCase(sourceLabel)}: ${line}`,
				);
			}
		}
	}
}

export function noteUserPrompt(
	state: WorkingState,
	prompt: string,
): WorkingState {
	const next = cloneWorkingState(state);
	const normalizedPrompt = normalizeLine(prompt);
	if (!normalizedPrompt) return next;
	if (isContinuitySensitiveMetaQuestion(normalizedPrompt)) {
		uniquePush(
			next.establishedFacts,
			`Chief asked for task-state reconstruction: ${normalizedPrompt}`,
		);
		return next;
	}
	if (!next.goal && !isLowSignalUserPrompt(normalizedPrompt)) {
		next.goal = normalizedPrompt;
	}
	if (isLowSignalUserPrompt(normalizedPrompt)) {
		return next;
	}
	if (!isContinuationPrompt(normalizedPrompt) || !next.nextStep) {
		next.nextStep = normalizedPrompt;
	}
	next.taskType = inferTaskType(normalizedPrompt);
	uniquePush(next.pendingActions, normalizedPrompt);
	return next;
}

export function noteReadActivity(
	state: WorkingState,
	input: { path?: string; offset?: number; limit?: number },
): WorkingState {
	const next = cloneWorkingState(state);
	if (!input.path) return next;
	const start = Math.max(1, input.offset ?? 1);
	const end =
		input.limit !== undefined ? start + Math.max(0, input.limit - 1) : start;
	updateFileEntry(next, input.path, (entry) => {
		entry.status = "reading";
		entry.lastReadRegions.push({ start, end });
		entry.lastReadRegions = entry.lastReadRegions.slice(-3);
	});
	uniquePush(
		next.establishedFacts,
		`Read ${input.path}${end > start ? `:${start}-${end}` : `:${start}`}`,
	);
	return next;
}

export function noteEditActivity(
	state: WorkingState,
	input: { path?: string; edits?: Array<{ oldText: string; newText: string }> },
): WorkingState {
	const next = cloneWorkingState(state);
	if (!input.path) return next;
	const count = input.edits?.length ?? 0;
	const summary =
		count > 0
			? `Edited ${input.path} (${count} block${count === 1 ? "" : "s"})`
			: `Edited ${input.path}`;
	updateFileEntry(next, input.path, (entry) => {
		entry.status = "verifying";
		entry.lastChangeSummary = summary;
	});
	uniquePush(next.establishedFacts, summary);
	uniquePush(next.verification.required, `Verify ${input.path}`);
	uniquePush(next.pendingActions, `Verify ${input.path}`);
	removeValue(next.verification.completed, `Verified ${input.path}`);
	if (!next.nextStep) {
		next.nextStep = `Verify ${input.path}`;
	}
	return next;
}

export function noteWriteActivity(
	state: WorkingState,
	input: { path?: string },
): WorkingState {
	const next = cloneWorkingState(state);
	if (!input.path) return next;
	const summary = `Wrote ${input.path}`;
	updateFileEntry(next, input.path, (entry) => {
		entry.status = "verifying";
		entry.lastChangeSummary = summary;
	});
	uniquePush(next.establishedFacts, summary);
	uniquePush(next.verification.required, `Verify ${input.path}`);
	uniquePush(next.pendingActions, `Verify ${input.path}`);
	removeValue(next.verification.completed, `Verified ${input.path}`);
	if (!next.nextStep) {
		next.nextStep = `Verify ${input.path}`;
	}
	return next;
}

export function noteBashActivity(
	state: WorkingState,
	input: { command?: string },
	result: { text?: string; fullOutputPath?: string; isError?: boolean },
): WorkingState {
	const next = cloneWorkingState(state);
	const command = normalizeLine(input.command, 180);
	if (!command) return next;
	const summaryBase = result.isError
		? `Bash command failed: ${command}`
		: `Ran bash: ${command}`;
	uniquePush(next.establishedFacts, summaryBase);
	if (result.fullOutputPath) {
		next.artifacts.rawOutputs.push({
			source: "bash",
			location: result.fullOutputPath,
			summary: summaryBase,
		});
		next.artifacts.rawOutputs = next.artifacts.rawOutputs.slice(-6);
	}

	const isVerificationCommand =
		/\b(check|lint|typecheck|tsc|pytest|vitest|test)\b/i.test(command);
	if (isVerificationCommand) {
		const verificationLabel = `Verification via bash: ${command}`;
		const outcome = result.isError
			? "failure"
			: inferVerificationOutcome(result.text);
		if (outcome === "success") {
			uniquePush(next.verification.completed, verificationLabel);
			noteVerificationAgainstTouchedFiles(next, result.text);
			uniquePush(next.establishedFacts, `Verification passed for ${command}`);
			if (
				!next.nextStep ||
				/inspect verification result/i.test(next.nextStep)
			) {
				next.nextStep = "Continue with the next implementation step";
			}
		} else if (outcome === "failure" || result.isError) {
			uniqueUnshift(next.openQuestions, `Verification failed for ${command}`);
			uniquePush(
				next.pendingActions,
				`Fix verification failures from ${command}`,
			);
			next.nextStep = `Fix verification failures from ${command}`;
		} else {
			uniquePush(
				next.pendingActions,
				`Inspect verification result for ${command}`,
			);
			if (!result.isError) {
				next.nextStep = `Inspect verification result for ${command}`;
			}
		}
	}

	noteObservationsFromText(next, result.text, "bash", "bash");
	return next;
}

export function noteMcpActivity(
	state: WorkingState,
	input: { toolName?: string; query?: string },
	result: { text?: string; isError?: boolean },
): WorkingState {
	const next = cloneWorkingState(state);
	const toolName = normalizeLine(input.toolName, 120);
	if (!toolName) {
		return next;
	}

	const query = normalizeLine(input.query, 160);
	const summaryBase = result.isError
		? `MCP tool failed: ${toolName}${query ? ` (${query})` : ""}`
		: `Ran MCP tool: ${toolName}${query ? ` (${query})` : ""}`;
	uniquePush(next.establishedFacts, summaryBase);

	for (const line of buildMcpResultCapsule(toolName, result.text)) {
		uniquePush(next.establishedFacts, `Mcp: ${line}`);
	}

	const structured = parseStructuredObservations(result.text);
	if (
		shouldPromoteTaskSignal(structured.goal) ||
		shouldPromoteTaskSignal(structured.nextStep) ||
		structured.pendingActions.some((action) => shouldPromoteTaskSignal(action))
	) {
		noteBlockedTaskSignal(next, "mcp");
	}
	return next;
}

export function noteAssistantOutput(
	state: WorkingState,
	text: string,
): WorkingState {
	const next = cloneWorkingState(state);
	noteObservationsFromText(next, text, "assistant", "assistant");

	const nextStepMatch = text.match(
		/(?:^|\n)(?:next step|next steps|recommended next move)\s*:\s*(.+)$/im,
	);
	const nextStep = nextStepMatch ? normalizeLine(nextStepMatch[1]) : "";
	if (shouldPromoteTaskSignal(nextStep)) {
		next.nextStep = nextStep;
	}

	return next;
}

export function noteSummaryContext(
	state: WorkingState,
	summary: string,
	kind: "compaction" | "branch",
): WorkingState {
	const next = cloneWorkingState(state);
	uniquePush(next.establishedFacts, `${sentenceCase(kind)} summary available`);
	noteObservationsFromText(next, summary, `${kind} summary`, "summary");

	const goalMatch = summary.match(/(?:^|\n)Goal\s*:\s*(.+)$/im);
	const goal = goalMatch ? normalizeLine(goalMatch[1]) : "";
	if (shouldPromoteTaskSignal(goal) && !next.goal) {
		next.goal = goal;
	}
	const checkpointNextStep = extractCheckpointPreferredNextStep(summary);
	const explicitNextStepMatch = summary.match(
		/(?:^|\n)(?:Next Step|Next Steps)\s*:\s*(.+)$/im,
	);
	const fallbackCurrentMatch = summary.match(/(?:^|\n)Current\s*:\s*(.+)$/im);
	const nextStepMatch = explicitNextStepMatch ?? fallbackCurrentMatch;
	const nextStep =
		checkpointNextStep ||
		(nextStepMatch ? normalizeLine(nextStepMatch[1]) : "");
	if (shouldPromoteTaskSignal(nextStep)) {
		next.nextStep = nextStep;
	}
	return next;
}

export function noteAssistantError(
	state: WorkingState,
	errorMessage: string,
): WorkingState {
	const next = cloneWorkingState(state);
	uniquePush(next.openQuestions, errorMessage);
	return next;
}

export function finalizeWorkingState(
	state: WorkingState,
	policy: StateCarryForwardPolicy = DEFAULT_RUNTIME_BUDGET_POLICY.state,
): WorkingState {
	const next = cloneWorkingState(state);
	next.establishedFacts = pruneList(
		next.establishedFacts,
		policy.carryForwardFactsLimit,
	);
	next.openQuestions = pruneList(
		next.openQuestions,
		policy.carryForwardQuestionsLimit,
	);
	next.pendingActions = pruneList(
		next.pendingActions,
		policy.carryForwardQuestionsLimit,
	);
	next.verification.required = pruneList(
		next.verification.required,
		policy.carryForwardQuestionsLimit,
	);
	next.verification.completed = pruneList(
		next.verification.completed,
		policy.carryForwardQuestionsLimit,
	);
	next.activeFiles = next.activeFiles.slice(-6);
	next.artifacts.rawOutputs = next.artifacts.rawOutputs.slice(-6);
	if (policy.requireSingleNextStep) {
		next.nextStep = normalizeLine(
			next.nextStep ||
				next.pendingActions[next.pendingActions.length - 1] ||
				next.goal,
		);
	}
	return next;
}

export function isWorkingStateMeaningful(state: WorkingState): boolean {
	return Boolean(
		state.goal ||
			state.activeFiles.length > 0 ||
			state.establishedFacts.length > 0 ||
			state.openQuestions.length > 0 ||
			state.pendingActions.length > 0 ||
			state.nextStep,
	);
}

function extractMessageText(content: unknown, separator = " "): string {
	if (typeof content === "string") {
		return content;
	}
	if (Array.isArray(content)) {
		return content
			.filter(
				(part): part is TextContent =>
					typeof part === "object" &&
					part !== null &&
					"type" in part &&
					part.type === "text",
			)
			.map((part) => part.text)
			.join(separator);
	}
	return "";
}

function extractCanonicalTaskSignalFromAssistant(text: string): string {
	const structured = parseStructuredObservations(text);
	return normalizeLine(structured.nextStep || structured.goal || "");
}

export function findLastUserGoal(
	messages: Array<{ role: string; content?: unknown }>,
): string {
	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i];
		if (message.role === "user") {
			const normalized = normalizeLine(extractMessageText(message.content));
			if (normalized && shouldPromoteTaskSignal(normalized)) {
				return normalized;
			}
			continue;
		}
		if (message.role === "assistant") {
			const canonicalSignal = extractCanonicalTaskSignalFromAssistant(
				extractMessageText(message.content, "\n"),
			);
			if (canonicalSignal && shouldPromoteTaskSignal(canonicalSignal)) {
				return canonicalSignal;
			}
		}
	}
	return "";
}

export function rebuildWorkingStateFromMessages(
	messages: Array<{ role: string; content?: unknown; summary?: string }>,
): WorkingState {
	let state = createWorkingState();
	for (const message of messages) {
		if (message.role === "user") {
			state = noteUserPrompt(state, extractMessageText(message.content));
		} else if (
			message.role === "compactionSummary" &&
			typeof message.summary === "string"
		) {
			state = noteSummaryContext(state, message.summary, "compaction");
		} else if (
			message.role === "branchSummary" &&
			typeof message.summary === "string"
		) {
			state = noteSummaryContext(state, message.summary, "branch");
		} else if (message.role === "assistant") {
			const text = extractMessageText(message.content, "\n");
			if (text) {
				state = noteAssistantOutput(state, text);
			}
		}
	}
	return state;
}

function formatRuntimeClaimSection(
	runtimeClaims: readonly WorkingStateRuntimeClaimView[],
): string[] {
	if (runtimeClaims.length === 0) {
		return [];
	}

	const unresolvedClaims = runtimeClaims.filter(
		(claim) => claim.blockedBy.length > 0 || claim.unresolvedBy.length > 0,
	);
	const memoryEligibleCount = runtimeClaims.filter(
		(claim) => claim.memoryEligible,
	).length;
	const durableCount = runtimeClaims.filter(
		(claim) => claim.memoryScope === "durable",
	).length;
	const lines = [
		"Runtime Claims:",
		`- tracked: ${runtimeClaims.length}`,
		`- memory eligible: ${memoryEligibleCount}`,
		`- durable: ${durableCount}`,
	];

	if (unresolvedClaims.length > 0) {
		lines.push(`- unresolved: ${unresolvedClaims.length}`);
		for (const claim of unresolvedClaims.slice(0, 3)) {
			const blocked =
				claim.blockedBy.length > 0
					? ` | blocked: ${claim.blockedBy.join(", ")}`
					: "";
			const unresolved =
				claim.unresolvedBy.length > 0
					? ` | unresolved: ${claim.unresolvedBy.join(", ")}`
					: "";
			lines.push(
				`- ${normalizeLine(claim.text, 120)} [${claim.status}]${blocked}${unresolved}`,
			);
		}
	}

	return lines;
}

function renderContinueTaskSelection(
	candidates: readonly MemoryCandidate[],
): string[] {
	if (candidates.length === 0) {
		return ["Continue-Task Selection:", "- No typed memory items selected."];
	}

	const lines = ["Continue-Task Selection:"];
	for (const candidate of candidates.slice(0, 5)) {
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
									? `${candidate.item.path}: ${candidate.item.excerpt}`
									: candidate.item.kind === "doctrine_anchor"
										? `${candidate.item.path}: ${candidate.item.summary}`
										: candidate.item.query;
		lines.push(
			`- ${candidate.item.kind}: ${normalizeLine(preview, 160)} [score ${candidate.score}]`,
		);
	}
	return lines;
}

export function formatWorkingStateForSystemPrompt(
	state: WorkingState,
	policy: StateCarryForwardPolicy = DEFAULT_RUNTIME_BUDGET_POLICY.state,
	runtimeClaims: readonly WorkingStateRuntimeClaimView[] = [],
): string {
	const finalized = finalizeWorkingState(state, policy);
	const runtimeClaimLines = formatRuntimeClaimSection(runtimeClaims);
	const retrieval = retrieveMemory(
		memoryItemsFromWorkingState({ state: finalized }),
		"continue-task",
		{
			query: [
				finalized.goal,
				finalized.nextStep,
				...finalized.pendingActions.slice(-2),
			]
				.filter(Boolean)
				.join("\n"),
			activePaths: finalized.activeFiles.map((file) => file.path),
			maxItems: 8,
		},
	);
	const retrievalLines = renderContinueTaskSelection(retrieval.items);
	if (
		!isWorkingStateMeaningful(finalized) &&
		runtimeClaimLines.length === 0 &&
		retrieval.items.length === 0
	) {
		return "";
	}

	const lines: string[] = [
		"# Working State",
		`Goal: ${finalized.goal || "(not set)"}`,
		`Task Type: ${finalized.taskType}`,
	];

	if (finalized.activeFiles.length > 0) {
		lines.push("Active Files:");
		for (const file of finalized.activeFiles) {
			const regionSummary = file.lastReadRegions
				.map((region) =>
					region.start === region.end
						? `${region.start}`
						: `${region.start}-${region.end}`,
				)
				.join(", ");
			const suffix = file.lastChangeSummary
				? ` | ${file.lastChangeSummary}`
				: "";
			lines.push(
				`- ${file.path} [${file.status}]${regionSummary ? ` lines ${regionSummary}` : ""}${suffix}`,
			);
		}
	}

	if (finalized.establishedFacts.length > 0) {
		lines.push("Established Facts:");
		for (const fact of finalized.establishedFacts) {
			lines.push(`- ${fact}`);
		}
	}

	if (finalized.openQuestions.length > 0) {
		lines.push("Open Questions:");
		for (const question of finalized.openQuestions) {
			lines.push(`- ${question}`);
		}
	}

	if (finalized.pendingActions.length > 0) {
		lines.push("Pending Actions:");
		for (const action of finalized.pendingActions) {
			lines.push(`- ${action}`);
		}
	}

	if (
		finalized.verification.required.length > 0 ||
		finalized.verification.completed.length > 0
	) {
		lines.push("Verification:");
		for (const item of finalized.verification.required) {
			lines.push(`- required: ${item}`);
		}
		for (const item of finalized.verification.completed) {
			lines.push(`- completed: ${item}`);
		}
	}

	if (
		finalized.artifacts.rawOutputs.length > 0 &&
		policy.alwaysStoreRawOutputByReference
	) {
		lines.push("Artifacts:");
		for (const artifact of finalized.artifacts.rawOutputs) {
			lines.push(
				`- ${artifact.source}: ${artifact.summary} -> ${artifact.location}`,
			);
		}
	}

	if (finalized.nextStep) {
		lines.push(`Next Step: ${finalized.nextStep}`);
	}

	if (retrievalLines.length > 0) {
		lines.push(...retrievalLines);
	}

	if (runtimeClaimLines.length > 0) {
		lines.push(...runtimeClaimLines);
	}

	lines.push(
		"Use this working state to avoid repeating settled context. Prefer carrying forward compact state over replaying raw transcripts.",
	);
	return lines.join("\n");
}
