import type { WorkingStateTaskType } from "../working-state.js";

export const COGNITIVE_EVIDENCE_SOURCES = [
	"working_state",
	"task_memory",
	"companion_memory",
	"companion_context_packet",
	"journal",
	"tool",
	"user",
	"assistant",
	"derived",
] as const;
export type CognitiveEvidenceSource =
	(typeof COGNITIVE_EVIDENCE_SOURCES)[number];

export interface CognitiveEvidenceRef {
	ref: string;
	source: CognitiveEvidenceSource;
	note?: string;
}

export const COGNITIVE_BELIEF_KINDS = ["fact", "inference"] as const;
export type CognitiveBeliefKind = (typeof COGNITIVE_BELIEF_KINDS)[number];

export interface CognitiveBelief {
	id: string;
	statement: string;
	kind: CognitiveBeliefKind;
	confidence: number;
	evidence: CognitiveEvidenceRef[];
	dependsOn?: string[];
	contradictedBy?: string[];
}

export const COGNITIVE_HYPOTHESIS_STATUSES = [
	"open",
	"supported",
	"rejected",
] as const;
export type CognitiveHypothesisStatus =
	(typeof COGNITIVE_HYPOTHESIS_STATUSES)[number];

export interface CognitiveHypothesis {
	id: string;
	statement: string;
	status: CognitiveHypothesisStatus;
	evidence: CognitiveEvidenceRef[];
}

export const COGNITIVE_CONSTRAINT_SOURCES = [
	"policy",
	"continuity",
	"runtime",
	"user",
] as const;
export type CognitiveConstraintSource =
	(typeof COGNITIVE_CONSTRAINT_SOURCES)[number];

export interface CognitiveConstraint {
	id: string;
	statement: string;
	source: CognitiveConstraintSource;
	evidence: CognitiveEvidenceRef[];
}

export const COGNITIVE_OPTION_KINDS = [
	"observe",
	"clarify",
	"plan",
	"act",
] as const;
export type CognitiveOptionKind = (typeof COGNITIVE_OPTION_KINDS)[number];

export interface CognitiveActionCandidate {
	kind: string;
	payload: Record<string, unknown>;
}

export interface CognitiveOption {
	id: string;
	kind: CognitiveOptionKind;
	title: string;
	rationale: string;
	groundedBy: CognitiveEvidenceRef[];
	blockedBy: string[];
	actionCandidate?: CognitiveActionCandidate;
}

export interface CognitiveUncertainty {
	id: string;
	statement: string;
	blocking: boolean;
	evidence: CognitiveEvidenceRef[];
}

export interface CognitiveDecision {
	selectedOptionId?: string;
	reason?: string;
}

export interface CognitiveTaskFrame {
	goal?: string;
	taskType?: WorkingStateTaskType;
	currentObjective?: string;
	nextStep?: string;
}

export interface CognitiveState {
	taskFrame: CognitiveTaskFrame;
	beliefs: CognitiveBelief[];
	hypotheses: CognitiveHypothesis[];
	constraints: CognitiveConstraint[];
	options: CognitiveOption[];
	uncertainties: CognitiveUncertainty[];
	decision?: CognitiveDecision;
	updatedAt: string;
}

export function createEmptyCognitiveState(
	taskFrame: CognitiveTaskFrame = {},
): CognitiveState {
	return {
		taskFrame,
		beliefs: [],
		hypotheses: [],
		constraints: [],
		options: [],
		uncertainties: [],
		updatedAt: new Date().toISOString(),
	};
}
