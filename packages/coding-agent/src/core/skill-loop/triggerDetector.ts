import type {
	SkillLoopTrigger,
	TaskExecutionTrace,
	TriggerDetectionResult,
} from "./types.js";

const SKILL_CREATION_THRESHOLD = 3;

function completedOrPartial(trace: TaskExecutionTrace): boolean {
	return trace.outcome === "completed" || trace.outcome === "partial";
}

function successfulToolCalls(trace: TaskExecutionTrace): number {
	return trace.toolCalls.filter((toolCall) => toolCall.status === "success")
		.length;
}

function distinctSuccessfulToolNames(trace: TaskExecutionTrace): number {
	return new Set(
		trace.toolCalls
			.filter((toolCall) => toolCall.status === "success")
			.map((toolCall) => toolCall.name),
	).size;
}

function createTrigger(
	kind: SkillLoopTrigger["kind"],
	reason: string,
	weight: number,
): SkillLoopTrigger {
	return { kind, reason, weight };
}

export function detectSkillLearningTrigger(
	trace: TaskExecutionTrace,
): TriggerDetectionResult {
	const triggers: SkillLoopTrigger[] = [];

	if (trace.toolCalls.length >= 5) {
		triggers.push(
			createTrigger(
				"tool-call-threshold",
				`Task used ${trace.toolCalls.length} tool calls, meeting the learn-worthy complexity threshold.`,
				3,
			),
		);
	}

	if (trace.recoveredFromError && completedOrPartial(trace)) {
		triggers.push(
			createTrigger(
				"error-recovery",
				"Task recovered from an error and still reached a usable outcome.",
				4,
			),
		);
	}

	if (trace.userCorrectionCount > 0) {
		triggers.push(
			createTrigger(
				"user-correction",
				`Task included ${trace.userCorrectionCount} user correction${trace.userCorrectionCount === 1 ? "" : "s"}.`,
				4,
			),
		);
	}

	if (
		trace.outcome === "completed" &&
		successfulToolCalls(trace) >= 3 &&
		distinctSuccessfulToolNames(trace) >= 2
	) {
		triggers.push(
			createTrigger(
				"multi-step-workflow",
				"Completed task used a non-obvious multi-step workflow across distinct tools.",
				2,
			),
		);
	}

	const score = triggers.reduce((total, trigger) => total + trigger.weight, 0);
	const shouldCreateSkill = score >= SKILL_CREATION_THRESHOLD;
	const explanation = shouldCreateSkill
		? `Skill learning triggered with score ${score}: ${triggers.map((trigger) => trigger.kind).join(", ")}.`
		: `Skill learning not triggered; score ${score} is below threshold ${SKILL_CREATION_THRESHOLD}.`;

	return { shouldCreateSkill, triggers, score, explanation };
}
