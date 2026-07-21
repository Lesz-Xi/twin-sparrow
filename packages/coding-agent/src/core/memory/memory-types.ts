import type { CompanionRecord } from "../companion/companion-types.js";
import type { TaskMemory } from "../hardening/types.js";
import type {
	WorkingState,
	WorkingStateFileStatus,
	WorkingStateTaskType,
} from "../working-state.js";

export type MemoryItemKind =
	| "goal"
	| "checkpoint"
	| "fact"
	| "question"
	| "decision"
	| "file_evidence"
	| "doctrine_anchor"
	| "retrieval_trace";

export type MemorySource =
	| "conversation"
	| "workspace"
	| "doctrine"
	| "journal"
	| "tool"
	| "system";
export type MemoryConfidence = "high" | "medium" | "low";
export type MemoryStatus =
	| "active"
	| "resolved"
	| "stale"
	| "conflicting"
	| "superseded";

export interface MemoryBase {
	id: string;
	kind: MemoryItemKind;
	createdAt: string;
	updatedAt?: string;
	sessionId?: string;
	taskId?: string;
	source: MemorySource;
	confidence: MemoryConfidence;
	status?: MemoryStatus;
	tags: string[];
}

export interface Goal extends MemoryBase {
	kind: "goal";
	summary: string;
	scope?: "session" | "task" | "project";
	taskType?: WorkingStateTaskType;
}

export interface Checkpoint extends MemoryBase {
	kind: "checkpoint";
	whatChanged: string[];
	whatLearned: string[];
	unresolved: string[];
	nextMove?: string;
}

export interface Fact extends MemoryBase {
	kind: "fact";
	claim: string;
	evidenceRefs: string[];
	validFrom?: string;
}

export interface Question extends MemoryBase {
	kind: "question";
	question: string;
	blocking: boolean;
}

export interface Decision extends MemoryBase {
	kind: "decision";
	decision: string;
	rationale: string[];
	alternativesRejected: string[];
}

export interface FileEvidence extends MemoryBase {
	kind: "file_evidence";
	path: string;
	excerpt: string;
	startLine?: number;
	endLine?: number;
	fileStatus?: WorkingStateFileStatus;
}

export interface DoctrineAnchor extends MemoryBase {
	kind: "doctrine_anchor";
	path: string;
	summary: string;
	priority: "hard-stop" | "identity" | "guidance";
}

export type RetrievalMode =
	| "wake-up"
	| "continue-task"
	| "answer-from-memory"
	| "search-workspace"
	| "deep-retrieve";

export interface RetrievalTrace extends MemoryBase {
	kind: "retrieval_trace";
	mode: RetrievalMode;
	query: string;
	rewrittenQuery?: string;
	admittedIds: string[];
	excludedIds: string[];
	notes: string[];
}

export type MemoryItem =
	| Goal
	| Checkpoint
	| Fact
	| Question
	| Decision
	| FileEvidence
	| DoctrineAnchor
	| RetrievalTrace;

export type RetrievalStatus =
	| "ok"
	| "partial"
	| "empty"
	| "conflict"
	| "budget_exceeded";

export interface MemoryCandidate {
	item: MemoryItem;
	score: number;
	reasons: string[];
}

export interface MemoryRetrievalResult {
	mode: RetrievalMode;
	status: RetrievalStatus;
	query?: string;
	items: MemoryCandidate[];
	conflictingItems: MemoryItem[];
}

export interface MemoryRetrievalOptions {
	query?: string;
	taskId?: string;
	sessionId?: string;
	activePaths?: string[];
	maxItems?: number;
	includeStale?: boolean;
}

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

export interface MemoryAdapterContext {
	now?: string;
	source?: MemorySource;
	sessionId?: string;
	taskId?: string;
}

export interface TaskMemoryAdapterInput {
	memory: TaskMemory;
	context?: MemoryAdapterContext;
}

export interface WorkingStateAdapterInput {
	state: WorkingState;
	context?: MemoryAdapterContext;
}

export interface CompanionRecordAdapterInput {
	records: CompanionRecord[];
	context?: MemoryAdapterContext;
}

export interface DoctrineAnchorInput {
	path: string;
	summary: string;
	priority: DoctrineAnchor["priority"];
	context?: MemoryAdapterContext;
}
