import type { TaskMemory } from "../hardening/types.js";
import { isContinuitySensitiveMetaQuestion } from "../working-state.js";
import type {
	CheckpointArtifact,
	TaskMemoryAdapterInput,
	WorkingStateAdapterInput,
} from "./memory-types.js";

const MAX_CHECKPOINT_ITEMS = 5;
const MAX_ACTIVE_FILES = 10;
const MAX_DECISION_IDS = 8;
const MAX_FACT_IDS = 8;

const LOW_SIGNAL_NEXT_MOVE_TEXTS = new Set([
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

function normalizeText(value: string | undefined, maxLength = 220): string {
	if (!value) return "";
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function uniqueNormalized(
	values: readonly string[],
	maxLength = 220,
): string[] {
	return Array.from(
		new Set(
			values.map((value) => normalizeText(value, maxLength)).filter(Boolean),
		),
	);
}

function normalizeIdPart(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80);
}

function createArtifactId(...parts: Array<string | undefined>): string {
	const normalizedParts = parts
		.map((part) => normalizeIdPart(part ?? ""))
		.filter(Boolean);
	return ["checkpoint-artifact", ...normalizedParts].join(":");
}

function normalizeNextMove(value: string | undefined): string | undefined {
	const normalized = normalizeText(value, 220);
	return normalized || undefined;
}

function isLowSignalNextMove(value: string | undefined): boolean {
	if (!value) {
		return true;
	}
	const normalized = value
		.toLowerCase()
		.replace(/[.!?,]/g, "")
		.replace(/\s+/g, " ")
		.trim();
	return (
		LOW_SIGNAL_NEXT_MOVE_TEXTS.has(normalized) ||
		isContinuitySensitiveMetaQuestion(normalized)
	);
}

function fallbackIdSeed(input: CreateCheckpointArtifactInput): string {
	return (
		input.idSeed ??
		input.nextMove ??
		input.whatChanged?.[0] ??
		input.whatLearned?.[0] ??
		input.unresolved?.[0] ??
		input.activeFiles?.[0] ??
		input.taskId ??
		input.sessionId ??
		"checkpoint"
	);
}

export interface CreateCheckpointArtifactInput {
	id?: string;
	idSeed?: string;
	createdAt?: string;
	sessionId?: string;
	taskId?: string;
	whatChanged?: readonly string[];
	whatLearned?: readonly string[];
	unresolved?: readonly string[];
	nextMove?: string;
	activeFiles?: readonly string[];
	decisionIds?: readonly string[];
	factIds?: readonly string[];
	suppressIfTrivial?: boolean;
}

export function createCheckpointArtifact(
	input: CreateCheckpointArtifactInput,
): CheckpointArtifact | null {
	const whatChanged = uniqueNormalized(input.whatChanged ?? [], 220).slice(
		0,
		MAX_CHECKPOINT_ITEMS,
	);
	const whatLearned = uniqueNormalized(input.whatLearned ?? [], 220).slice(
		0,
		MAX_CHECKPOINT_ITEMS,
	);
	const unresolved = uniqueNormalized(input.unresolved ?? [], 220).slice(
		0,
		MAX_CHECKPOINT_ITEMS,
	);
	const activeFiles = uniqueNormalized(input.activeFiles ?? [], 260).slice(
		0,
		MAX_ACTIVE_FILES,
	);
	const decisionIds = uniqueNormalized(input.decisionIds ?? [], 120).slice(
		0,
		MAX_DECISION_IDS,
	);
	const factIds = uniqueNormalized(input.factIds ?? [], 120).slice(
		0,
		MAX_FACT_IDS,
	);
	const nextMove = normalizeNextMove(input.nextMove);

	if (
		input.suppressIfTrivial &&
		whatChanged.length === 0 &&
		whatLearned.length === 0 &&
		unresolved.length === 0 &&
		activeFiles.length === 0 &&
		decisionIds.length === 0 &&
		factIds.length === 0 &&
		isLowSignalNextMove(nextMove)
	) {
		return null;
	}

	return {
		id:
			input.id ??
			createArtifactId(fallbackIdSeed(input), input.taskId, input.sessionId),
		createdAt: input.createdAt ?? new Date().toISOString(),
		sessionId: input.sessionId,
		taskId: input.taskId,
		whatChanged,
		whatLearned,
		unresolved,
		nextMove: isLowSignalNextMove(nextMove) ? undefined : nextMove,
		activeFiles,
		decisionIds,
		factIds,
	};
}

function resolveTaskMemoryContext(input: TaskMemoryAdapterInput): {
	createdAt: string;
	sessionId?: string;
	taskId: string;
} {
	return {
		createdAt: input.context?.now ?? new Date().toISOString(),
		sessionId: input.context?.sessionId ?? input.memory.taskId,
		taskId: input.context?.taskId ?? input.memory.taskId,
	};
}

function collectTaskMemoryChanges(memory: TaskMemory): string[] {
	const explicitChanges = memory.recentCheckpoints.flatMap(
		(checkpoint) => checkpoint.whatChanged,
	);
	if (explicitChanges.length > 0) {
		return explicitChanges;
	}
	return memory.completedSteps.map((step) => step.summary);
}

export function checkpointArtifactFromTaskMemory(
	input: TaskMemoryAdapterInput,
): CheckpointArtifact {
	const context = resolveTaskMemoryContext(input);
	const memory = input.memory;
	return (
		createCheckpointArtifact({
			createdAt: context.createdAt,
			sessionId: context.sessionId,
			taskId: context.taskId,
			idSeed: memory.currentObjective,
			whatChanged: collectTaskMemoryChanges(memory),
			whatLearned: memory.recentCheckpoints
				.flatMap((checkpoint) => checkpoint.whatLearned)
				.concat(memory.establishedFacts),
			unresolved: memory.recentCheckpoints
				.flatMap((checkpoint) => checkpoint.unresolved)
				.concat(memory.openItems),
			nextMove:
				memory.recentCheckpoints.at(-1)?.nextMove ?? memory.currentObjective,
			activeFiles: [
				...memory.touchedFiles.modified,
				...memory.touchedFiles.read,
			],
			decisionIds: memory.recentCheckpoints.flatMap(
				(checkpoint) => checkpoint.decisionIds,
			),
			factIds: memory.recentCheckpoints.flatMap(
				(checkpoint) => checkpoint.factIds,
			),
		}) ?? {
			id: createArtifactId(
				memory.currentObjective,
				context.taskId,
				context.sessionId,
			),
			createdAt: context.createdAt,
			sessionId: context.sessionId,
			taskId: context.taskId,
			whatChanged: [],
			whatLearned: [],
			unresolved: [],
			nextMove: normalizeNextMove(memory.currentObjective),
			activeFiles: [],
			decisionIds: [],
			factIds: [],
		}
	);
}

export function checkpointArtifactFromWorkingState(
	input: WorkingStateAdapterInput,
): CheckpointArtifact {
	const createdAt = input.context?.now ?? new Date().toISOString();
	const sessionId = input.context?.sessionId;
	const taskId = input.context?.taskId;
	const state = input.state;
	return (
		createCheckpointArtifact({
			createdAt,
			sessionId,
			taskId,
			idSeed: state.goal || state.nextStep,
			whatChanged: state.activeFiles
				.filter((file) => file.lastChangeSummary)
				.map(
					(file) =>
						`${file.path}: ${normalizeText(file.lastChangeSummary, 160)}`,
				),
			whatLearned: state.establishedFacts,
			unresolved: [...state.openQuestions, ...state.verification.required],
			nextMove: state.nextStep,
			activeFiles: state.activeFiles.map((file) => file.path),
		}) ?? {
			id: createArtifactId(state.goal || state.nextStep, taskId, sessionId),
			createdAt,
			sessionId,
			taskId,
			whatChanged: [],
			whatLearned: [],
			unresolved: [],
			nextMove: normalizeNextMove(state.nextStep),
			activeFiles: [],
			decisionIds: [],
			factIds: [],
		}
	);
}
