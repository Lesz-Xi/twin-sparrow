export type SkillLoopTriggerKind =
	| "tool-call-threshold"
	| "error-recovery"
	| "user-correction"
	| "multi-step-workflow"
	| "repeated-workflow";

export interface ToolCallTrace {
	readonly id: string;
	readonly name: string;
	readonly inputSummary?: string;
	readonly outputSummary?: string;
	readonly status: "success" | "failed" | "partial";
	readonly createdAt: string;
}

export interface TaskExecutionTrace {
	readonly id: string;
	readonly startedAt: string;
	readonly completedAt?: string;
	readonly userGoal: string;
	readonly outcome: "completed" | "partial" | "failed";
	readonly toolCalls: readonly ToolCallTrace[];
	readonly recoveredFromError: boolean;
	readonly userCorrectionCount: number;
	readonly notes: readonly string[];
}

export interface SkillLoopTrigger {
	readonly kind: SkillLoopTriggerKind;
	readonly reason: string;
	readonly weight: number;
}

export interface TriggerDetectionResult {
	readonly shouldCreateSkill: boolean;
	readonly triggers: readonly SkillLoopTrigger[];
	readonly score: number;
	readonly explanation: string;
}

export interface LearnedSkillDraft {
	readonly name: string;
	readonly description: string;
	readonly sourceTaskId: string;
	readonly body: string;
	readonly createdAt: string;
	readonly tags: readonly string[];
}

export interface LearnedSkill extends LearnedSkillDraft {
	readonly id: string;
	readonly version: number;
	readonly updatedAt: string;
	readonly status: "active" | "rejected" | "superseded";
}

export interface SkillValidationIssue {
	readonly code: string;
	readonly message: string;
	readonly severity: "error" | "warning";
}

export interface SkillValidationResult {
	readonly valid: boolean;
	readonly issues: readonly SkillValidationIssue[];
}

export interface SkillRetrievalCandidate {
	readonly skill: LearnedSkill;
	readonly score: number;
	readonly reasons: readonly string[];
}
