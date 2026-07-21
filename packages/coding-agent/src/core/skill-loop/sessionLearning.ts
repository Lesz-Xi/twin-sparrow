import type { SessionEntry } from "../session-manager.js";
import { createLearnedSkillDraft } from "./retrospective.js";
import {
	createTaskExecutionTraceFromSessionEntries,
	type SessionTaskTraceOptions,
} from "./sessionTraceAdapter.js";
import type { SkillLoopStore } from "./skillStore.js";
import { validateLearnedSkillDraft } from "./skillValidator.js";
import { detectSkillLearningTrigger } from "./triggerDetector.js";
import type {
	LearnedSkill,
	LearnedSkillDraft,
	SkillValidationResult,
	TaskExecutionTrace,
	TriggerDetectionResult,
} from "./types.js";

export type SessionLearningMode = "dry-run" | "save";

export interface LearnSkillFromSessionOptions extends SessionTaskTraceOptions {
	readonly mode?: SessionLearningMode;
	readonly now?: string;
}

export type LearnSkillFromSessionResult =
	| {
			readonly status: "no-trace";
			readonly reason: string;
	  }
	| {
			readonly status: "skipped";
			readonly trace: TaskExecutionTrace;
			readonly trigger: TriggerDetectionResult;
			readonly reason: string;
	  }
	| {
			readonly status: "dry-run";
			readonly trace: TaskExecutionTrace;
			readonly trigger: TriggerDetectionResult;
			readonly draft: LearnedSkillDraft;
			readonly validation: SkillValidationResult;
	  }
	| {
			readonly status: "rejected";
			readonly trace: TaskExecutionTrace;
			readonly trigger: TriggerDetectionResult;
			readonly draft: LearnedSkillDraft;
			readonly validation: SkillValidationResult;
	  }
	| {
			readonly status: "saved";
			readonly trace: TaskExecutionTrace;
			readonly trigger: TriggerDetectionResult;
			readonly skill: LearnedSkill;
	  };

/**
 * Explicit entrypoint for Phase 1.5 learned-skill capture from a session branch.
 *
 * This function is deliberately inert by default: `mode` defaults to `dry-run`,
 * so callers can inspect the generated trace, trigger, draft, and validation
 * before permitting any persistent write. Runtime auto-learning should call this
 * only through a separate user-approved gate.
 */
export async function learnSkillFromSessionEntries(
	entries: readonly SessionEntry[],
	store: SkillLoopStore,
	options: LearnSkillFromSessionOptions = {},
): Promise<LearnSkillFromSessionResult> {
	const trace = createTaskExecutionTraceFromSessionEntries(entries, options);
	if (!trace) {
		return {
			status: "no-trace",
			reason: "No user task start was found in the supplied session entries.",
		};
	}

	const trigger = detectSkillLearningTrigger(trace);
	if (!trigger.shouldCreateSkill) {
		return {
			status: "skipped",
			trace,
			trigger,
			reason: trigger.explanation,
		};
	}

	const draft = createLearnedSkillDraft(trace, options.now);
	const validation = validateLearnedSkillDraft(draft, await store.list());
	const mode = options.mode ?? "dry-run";

	if (mode === "dry-run") {
		return {
			status: "dry-run",
			trace,
			trigger,
			draft,
			validation,
		};
	}

	if (!validation.valid) {
		return {
			status: "rejected",
			trace,
			trigger,
			draft,
			validation,
		};
	}

	return {
		status: "saved",
		trace,
		trigger,
		skill: await store.save(draft),
	};
}
