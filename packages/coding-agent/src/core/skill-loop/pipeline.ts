import { createLearnedSkillDraft } from "./retrospective.js";
import type { SkillLoopStore } from "./skillStore.js";
import { validateLearnedSkillDraft } from "./skillValidator.js";
import { detectSkillLearningTrigger } from "./triggerDetector.js";
import type {
	LearnedSkill,
	SkillValidationIssue,
	TaskExecutionTrace,
	TriggerDetectionResult,
} from "./types.js";

export type SkillLoopPipelineResult =
	| {
			readonly status: "skipped";
			readonly trigger: TriggerDetectionResult;
			readonly reason: string;
	  }
	| {
			readonly status: "rejected";
			readonly trigger: TriggerDetectionResult;
			readonly issues: readonly SkillValidationIssue[];
	  }
	| {
			readonly status: "saved";
			readonly trigger: TriggerDetectionResult;
			readonly skill: LearnedSkill;
	  };

export interface SkillLoopPipelineOptions {
	readonly now?: string;
}

export async function processTaskTraceForLearnedSkill(
	trace: TaskExecutionTrace,
	store: SkillLoopStore,
	options: SkillLoopPipelineOptions = {},
): Promise<SkillLoopPipelineResult> {
	const trigger = detectSkillLearningTrigger(trace);
	if (!trigger.shouldCreateSkill) {
		return {
			status: "skipped",
			trigger,
			reason: trigger.explanation,
		};
	}

	const existingSkills = await store.list();
	const draft = createLearnedSkillDraft(trace, options.now);
	const validation = validateLearnedSkillDraft(draft, existingSkills);
	if (!validation.valid) {
		return {
			status: "rejected",
			trigger,
			issues: validation.issues,
		};
	}

	return {
		status: "saved",
		trigger,
		skill: await store.save(draft),
	};
}
