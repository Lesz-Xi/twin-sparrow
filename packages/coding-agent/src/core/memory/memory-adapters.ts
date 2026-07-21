import type { CompanionRecord } from "../companion/companion-types.js";
import type { TaskMemory } from "../hardening/types.js";
import type { WorkingState } from "../working-state.js";
import type {
	Checkpoint,
	CompanionRecordAdapterInput,
	Decision,
	DoctrineAnchor,
	DoctrineAnchorInput,
	Fact,
	FileEvidence,
	Goal,
	MemoryAdapterContext,
	MemoryConfidence,
	MemoryItem,
	Question,
	TaskMemoryAdapterInput,
	WorkingStateAdapterInput,
} from "./memory-types.js";

function normalizeText(value: string | undefined, maxLength = 220): string {
	if (!value) return "";
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function unique(values: readonly string[]): string[] {
	return Array.from(
		new Set(values.map((value) => normalizeText(value)).filter(Boolean)),
	);
}

function normalizeIdPart(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80);
}

function createMemoryId(
	prefix: string,
	...parts: Array<string | undefined>
): string {
	const normalizedParts = parts
		.map((part) => normalizeIdPart(part ?? ""))
		.filter(Boolean);
	return [prefix, ...normalizedParts].join(":");
}

function resolveContext(
	context: MemoryAdapterContext | undefined,
): Required<MemoryAdapterContext> {
	return {
		now: context?.now ?? new Date().toISOString(),
		source: context?.source ?? "system",
		sessionId: context?.sessionId ?? "",
		taskId: context?.taskId ?? "",
	};
}

function inferConfidenceFromCount(count: number): MemoryConfidence {
	if (count >= 2) return "high";
	if (count === 1) return "medium";
	return "low";
}

function factItem(
	claim: string,
	context: Required<MemoryAdapterContext>,
	overrides: Partial<Fact> = {},
): Fact {
	return {
		id:
			overrides.id ??
			createMemoryId("fact", claim, context.taskId, context.sessionId),
		kind: "fact",
		createdAt: overrides.createdAt ?? context.now,
		updatedAt: overrides.updatedAt,
		sessionId: overrides.sessionId ?? (context.sessionId || undefined),
		taskId: overrides.taskId ?? (context.taskId || undefined),
		source: overrides.source ?? context.source,
		confidence: overrides.confidence ?? "medium",
		status: overrides.status,
		tags: overrides.tags ?? [],
		claim: normalizeText(claim),
		evidenceRefs: overrides.evidenceRefs ?? [],
		validFrom: overrides.validFrom,
	};
}

function questionItem(
	question: string,
	context: Required<MemoryAdapterContext>,
	overrides: Partial<Question> = {},
): Question {
	return {
		id:
			overrides.id ??
			createMemoryId("question", question, context.taskId, context.sessionId),
		kind: "question",
		createdAt: overrides.createdAt ?? context.now,
		updatedAt: overrides.updatedAt,
		sessionId: overrides.sessionId ?? (context.sessionId || undefined),
		taskId: overrides.taskId ?? (context.taskId || undefined),
		source: overrides.source ?? context.source,
		confidence: overrides.confidence ?? "medium",
		status: overrides.status,
		tags: overrides.tags ?? [],
		question: normalizeText(question),
		blocking: overrides.blocking ?? false,
	};
}

function fileEvidenceItem(
	path: string,
	excerpt: string,
	context: Required<MemoryAdapterContext>,
	overrides: Partial<FileEvidence> = {},
): FileEvidence {
	return {
		id:
			overrides.id ??
			createMemoryId("file", path, context.taskId, context.sessionId),
		kind: "file_evidence",
		createdAt: overrides.createdAt ?? context.now,
		updatedAt: overrides.updatedAt,
		sessionId: overrides.sessionId ?? (context.sessionId || undefined),
		taskId: overrides.taskId ?? (context.taskId || undefined),
		source: overrides.source ?? context.source,
		confidence: overrides.confidence ?? "medium",
		status: overrides.status,
		tags: overrides.tags ?? [],
		path,
		excerpt: normalizeText(excerpt, 260),
		startLine: overrides.startLine,
		endLine: overrides.endLine,
		fileStatus: overrides.fileStatus,
	};
}

export function memoryItemsFromWorkingState(
	input: WorkingStateAdapterInput,
): MemoryItem[] {
	const context = resolveContext({ source: "system", ...input.context });
	const state: WorkingState = input.state;
	const items: MemoryItem[] = [];

	if (state.goal) {
		const goal: Goal = {
			id: createMemoryId("goal", state.goal, context.taskId, context.sessionId),
			kind: "goal",
			createdAt: context.now,
			sessionId: context.sessionId || undefined,
			taskId: context.taskId || undefined,
			source: context.source,
			confidence: "high",
			status: "active",
			tags: ["working-state"],
			summary: normalizeText(state.goal),
			scope: "task",
			taskType: state.taskType,
		};
		items.push(goal);
	}

	for (const fact of unique(state.establishedFacts)) {
		items.push(
			factItem(fact, context, {
				confidence: "high",
				status: "active",
				tags: ["working-state"],
			}),
		);
	}

	for (const question of unique(state.openQuestions)) {
		items.push(
			questionItem(question, context, {
				blocking: true,
				status: "active",
				tags: ["working-state"],
			}),
		);
	}

	for (const file of state.activeFiles) {
		const excerpt = file.lastChangeSummary
			? `${file.status}: ${file.lastChangeSummary}`
			: `${file.status}: active file in working set`;
		items.push(
			fileEvidenceItem(file.path, excerpt, context, {
				fileStatus: file.status,
				status: file.status === "done" ? "resolved" : "active",
				tags: ["working-state"],
			}),
		);
	}

	if (
		state.nextStep ||
		state.pendingActions.length > 0 ||
		state.verification.required.length > 0
	) {
		const checkpoint: Checkpoint = {
			id: createMemoryId(
				"checkpoint",
				state.goal || state.nextStep,
				context.taskId,
				context.sessionId,
			),
			kind: "checkpoint",
			createdAt: context.now,
			sessionId: context.sessionId || undefined,
			taskId: context.taskId || undefined,
			source: context.source,
			confidence: "high",
			status: "active",
			tags: ["working-state"],
			whatChanged: [],
			whatLearned: unique(state.establishedFacts).slice(0, 5),
			unresolved: unique([
				...state.openQuestions,
				...state.verification.required,
			]).slice(0, 5),
			nextMove: normalizeText(state.nextStep || state.pendingActions[0]),
		};
		items.push(checkpoint);
	}

	return items;
}

export function memoryItemsFromTaskMemory(
	input: TaskMemoryAdapterInput,
): MemoryItem[] {
	const context = resolveContext({
		source: "conversation",
		sessionId: input.memory.taskId,
		taskId: input.memory.taskId,
		...input.context,
	});
	const memory: TaskMemory = input.memory;
	const items: MemoryItem[] = [];

	items.push({
		id: createMemoryId("goal", memory.originalGoal, memory.taskId),
		kind: "goal",
		createdAt: context.now,
		sessionId: context.sessionId || undefined,
		taskId: memory.taskId,
		source: context.source,
		confidence: "high",
		status: memory.taskPhase === "done" ? "resolved" : "active",
		tags: ["task-memory", memory.taskPhase],
		summary: normalizeText(memory.currentObjective || memory.originalGoal),
		scope: "task",
	});

	for (const fact of unique(memory.establishedFacts)) {
		items.push(
			factItem(fact, context, {
				taskId: memory.taskId,
				confidence: "high",
				status: "active",
				tags: ["task-memory"],
			}),
		);
	}

	for (const item of unique(memory.openItems)) {
		items.push(
			questionItem(item, context, {
				taskId: memory.taskId,
				blocking: true,
				status: "active",
				tags: ["task-memory"],
			}),
		);
	}

	for (const step of memory.completedSteps) {
		const checkpoint: Checkpoint = {
			id: createMemoryId(
				"checkpoint",
				step.summary,
				String(step.turn),
				memory.taskId,
			),
			kind: "checkpoint",
			createdAt: context.now,
			sessionId: context.sessionId || undefined,
			taskId: memory.taskId,
			source: context.source,
			confidence: inferConfidenceFromCount(step.outcome === "success" ? 2 : 1),
			status: step.outcome === "failed" ? "conflicting" : "resolved",
			tags: ["task-memory", step.outcome],
			whatChanged: [step.summary],
			whatLearned: [],
			unresolved: [],
			nextMove: undefined,
		};
		items.push(checkpoint);
	}

	for (const checkpointArtifact of memory.recentCheckpoints) {
		items.push({
			id: checkpointArtifact.id,
			kind: "checkpoint",
			createdAt: checkpointArtifact.createdAt,
			updatedAt: checkpointArtifact.createdAt,
			sessionId: checkpointArtifact.sessionId,
			taskId: checkpointArtifact.taskId ?? memory.taskId,
			source: context.source,
			confidence: "high",
			status: "active",
			tags: ["task-memory", "explicit-checkpoint"],
			whatChanged: unique(checkpointArtifact.whatChanged).slice(0, 5),
			whatLearned: unique(checkpointArtifact.whatLearned).slice(0, 5),
			unresolved: unique(checkpointArtifact.unresolved).slice(0, 5),
			nextMove: normalizeText(checkpointArtifact.nextMove),
		});
	}

	for (const path of unique([
		...memory.touchedFiles.modified,
		...memory.touchedFiles.read,
	])) {
		items.push(
			fileEvidenceItem(path, "touched during active task memory", context, {
				taskId: memory.taskId,
				status: memory.touchedFiles.modified.includes(path)
					? "active"
					: "resolved",
				tags: ["task-memory"],
			}),
		);
	}

	const latestCheckpoint = memory.recentCheckpoints.at(-1);
	items.push({
		id: createMemoryId(
			"checkpoint",
			memory.currentObjective,
			memory.taskId,
			"current",
		),
		kind: "checkpoint",
		createdAt: context.now,
		updatedAt: context.now,
		sessionId: context.sessionId || undefined,
		taskId: memory.taskId,
		source: context.source,
		confidence: memory.taskPhase === "planning" ? "medium" : "high",
		status: memory.taskPhase === "done" ? "resolved" : "active",
		tags: ["task-memory", memory.taskPhase],
		whatChanged:
			latestCheckpoint?.whatChanged?.slice(0, 5) ??
			memory.completedSteps.slice(-3).map((step) => step.summary),
		whatLearned:
			latestCheckpoint?.whatLearned?.slice(0, 5) ??
			unique(memory.establishedFacts).slice(0, 5),
		unresolved:
			latestCheckpoint?.unresolved?.slice(0, 5) ??
			unique(memory.openItems).slice(0, 5),
		nextMove: normalizeText(
			latestCheckpoint?.nextMove ?? memory.currentObjective,
		),
	});

	return items;
}

function companionRecordSummary(record: CompanionRecord): {
	text: string;
	kind: "fact" | "decision" | "goal" | "question";
} {
	switch (record.family) {
		case "observation":
			return { text: record.content, kind: "fact" };
		case "interpretation":
			return { text: record.content, kind: "decision" };
		case "reflection":
			return { text: `${record.title}: ${record.content}`, kind: "decision" };
		case "trait_hypothesis":
			return { text: record.statement, kind: "question" };
		case "commitment":
			return {
				text: record.statement,
				kind: record.commitmentType === "goal" ? "goal" : "decision",
			};
		case "ritual":
			return { text: record.statement, kind: "decision" };
		case "topic_thread":
			return { text: record.summary, kind: "fact" };
		case "domain_node":
			return { text: record.description, kind: "fact" };
		case "world_model_node":
			return { text: record.statement, kind: "fact" };
		case "authorization":
			return {
				text: `${record.granted ? "Granted" : "Denied"} ${record.actionType} tier ${record.actionTier}`,
				kind: "decision",
			};
		case "artifact":
			return {
				text: record.extractedText ?? record.title ?? record.path ?? record.id,
				kind: "fact",
			};
		case "event":
			return {
				text: `${record.eventType}: ${normalizeText(JSON.stringify(record.payload), 180)}`,
				kind: "fact",
			};
	}
}

export function memoryItemsFromCompanionRecords(
	input: CompanionRecordAdapterInput,
): MemoryItem[] {
	const context = resolveContext({ source: "system", ...input.context });
	const items: MemoryItem[] = [];

	for (const record of input.records) {
		const summary = companionRecordSummary(record);
		const baseContext: Required<MemoryAdapterContext> = {
			...context,
			now: record.updatedAt || record.createdAt || context.now,
			taskId: context.taskId,
			sessionId: context.sessionId,
		};
		const tags = [record.family, ...record.tags].slice(0, 8);
		const status =
			record.promotionStage === "superseded" ||
			record.promotionStage === "deprecated"
				? "superseded"
				: record.contradictsIds.length > 0
					? "conflicting"
					: undefined;
		const confidence: MemoryConfidence =
			record.claimLevel === "confirmed" || record.claimLevel === "fact"
				? "high"
				: record.claimLevel === "inference"
					? "medium"
					: "low";

		if (summary.kind === "goal") {
			const goal: Goal = {
				id: createMemoryId("goal", summary.text, record.id),
				kind: "goal",
				createdAt: record.createdAt,
				updatedAt: record.updatedAt,
				sessionId: context.sessionId || undefined,
				taskId: context.taskId || undefined,
				source: context.source,
				confidence,
				status,
				tags,
				summary: normalizeText(summary.text),
				scope: "project",
			};
			items.push(goal);
			continue;
		}

		if (summary.kind === "decision") {
			const decision: Decision = {
				id: createMemoryId("decision", summary.text, record.id),
				kind: "decision",
				createdAt: record.createdAt,
				updatedAt: record.updatedAt,
				sessionId: context.sessionId || undefined,
				taskId: context.taskId || undefined,
				source: context.source,
				confidence,
				status,
				tags,
				decision: normalizeText(summary.text),
				rationale: record.provenance.slice(0, 4),
				alternativesRejected: [],
			};
			items.push(decision);
			continue;
		}

		if (summary.kind === "question") {
			items.push(
				questionItem(summary.text, baseContext, {
					id: createMemoryId("question", summary.text, record.id),
					confidence,
					status,
					tags,
					blocking: false,
				}),
			);
			continue;
		}

		items.push(
			factItem(summary.text, baseContext, {
				id: createMemoryId("fact", summary.text, record.id),
				confidence,
				status,
				tags,
				evidenceRefs: record.provenance.slice(0, 4),
			}),
		);
	}

	return items;
}

export function doctrineAnchorToMemoryItem(
	input: DoctrineAnchorInput,
): DoctrineAnchor {
	const context = resolveContext({ source: "doctrine", ...input.context });
	return {
		id: createMemoryId("doctrine", input.path, input.priority),
		kind: "doctrine_anchor",
		createdAt: context.now,
		updatedAt: context.now,
		sessionId: context.sessionId || undefined,
		taskId: context.taskId || undefined,
		source: "doctrine",
		confidence: "high",
		status: "active",
		tags: ["doctrine", input.priority],
		path: input.path,
		summary: normalizeText(input.summary, 260),
		priority: input.priority,
	};
}

export {
	checkpointArtifactFromTaskMemory,
	checkpointArtifactFromWorkingState,
} from "./memory-checkpoints.js";
