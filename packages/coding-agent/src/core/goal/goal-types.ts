export const DEFAULT_GOAL_MAX_TURNS = 20;
export const DEFAULT_GOAL_MAX_CONSECUTIVE_PARSE_FAILURES = 3;

export type StandingGoalStatus =
	| "active"
	| "paused"
	| "done"
	| "blocked"
	| "cleared";

export type GoalAutonomyLevel = "manual" | "suggestive" | "bounded-auto";

export type GoalCompanionPolicy =
	| "preserve-active"
	| "solaris-biased"
	| "atoman-biased"
	| "balanced";

export type GoalEvidenceKind = "assistant-response" | "tool-output" | "manual";

export interface GoalEvidence {
	kind: GoalEvidenceKind;
	summary: string;
	location?: string;
	timestamp: number;
}

export interface StandingGoalState {
	id: string;
	sessionId: string;
	goal: string;
	status: StandingGoalStatus;
	autonomyLevel: GoalAutonomyLevel;
	companionPolicy: GoalCompanionPolicy;
	criteria: readonly string[];
	constraints: readonly string[];
	evidence: readonly GoalEvidence[];
	turnsUsed: number;
	maxTurns: number;
	lastVerdict?: GoalJudgeVerdict;
	lastReason?: string;
	pausedReason?: string;
	nextMove?: string;
	consecutiveParseFailures: number;
	createdAt: number;
	updatedAt: number;
}

export type GoalJudgeVerdict = "done" | "continue" | "blocked" | "skipped";

export interface GoalJudgeResult {
	verdict: GoalJudgeVerdict;
	reason: string;
	nextMove?: string;
	parseFailed?: boolean;
	evidence?: readonly GoalEvidence[];
}

export interface GoalDecision {
	status: StandingGoalStatus | undefined;
	shouldContinue: boolean;
	continuationPrompt: string | undefined;
	verdict: GoalJudgeVerdict | "inactive";
	reason: string;
	message: string;
}
