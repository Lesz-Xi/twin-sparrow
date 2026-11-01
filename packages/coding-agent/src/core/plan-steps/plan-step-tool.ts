import { type Static, Type } from "@sinclair/typebox";
import type { ToolDefinition } from "../extensions/types.js";
import {
	type ApprovedPlanRef,
	applyPlanStepCommand,
	formatPlanStepsText,
	MAX_PLAN_STEP_LABEL_LENGTH,
	MAX_PLAN_STEPS,
	type PlanStepCommand,
	type PlanStepEvent,
	projectPlanSteps,
} from "./plan-steps.js";

export const PLAN_STEP_TOOL_NAME = "plan_step";

const schema = Type.Object(
	{
		action: Type.Union(
			[Type.Literal("start"), Type.Literal("done"), Type.Literal("declare")],
			{
				description:
					"start: the step you are working on now. done: you finished it. declare: list the approved plan's steps once, only when the plan has no Phase TODO Ledger.",
			},
		),
		step: Type.Optional(
			Type.String({
				description: "Step id for start/done, e.g. P1 (or 1).",
				maxLength: 32,
			}),
		),
		steps: Type.Optional(
			Type.Array(Type.String({ maxLength: MAX_PLAN_STEP_LABEL_LENGTH }), {
				description: "Step labels in plan order, for declare.",
				maxItems: MAX_PLAN_STEPS,
			}),
		),
	},
	{ additionalProperties: false },
);

export interface PlanStepToolHost {
	getApprovedPlan(): ApprovedPlanRef | undefined;
	getEvents(): readonly PlanStepEvent[];
	appendEvent(event: PlanStepEvent): void;
	now?(): string;
}

function toCommand(params: Static<typeof schema>): PlanStepCommand {
	if (params.action === "declare") {
		if (!params.steps?.length)
			throw new Error("declare needs steps: the plan's step labels in order.");
		return { action: "declare", steps: params.steps };
	}
	if (!params.step?.trim())
		throw new Error(`${params.action} needs step: a step id such as P1.`);
	return { action: params.action, step: params.step };
}

/**
 * Moves the approved plan's steps. It records claims only: `done` is what
 * the agent says, not a verification, and the tool touches no files.
 */
export function createPlanStepToolDefinition(
	host: PlanStepToolHost,
): ToolDefinition<typeof schema, undefined> {
	return {
		name: PLAN_STEP_TOOL_NAME,
		label: "Plan step",
		description:
			"Mark progress through the plan Chief approved in this session: start a step before working on it, mark it done when finished. Records progress only; it does not verify work or change files.",
		promptSnippet: "Mark progress through the approved plan's steps",
		promptGuidelines: [
			"While executing a plan Chief approved, call plan_step with action start before working on a step and action done after finishing it, so Chief's step list stays true. If plan_step reports the plan has no step list, declare the steps once from the approved plan.",
		],
		parameters: schema,
		async execute(_toolCallId, params) {
			const plan = host.getApprovedPlan();
			const result = applyPlanStepCommand(
				plan,
				host.getEvents(),
				toCommand(params),
				host.now?.() ?? new Date().toISOString(),
			);
			if (result.ok === false) throw new Error(result.error);
			if (result.event) host.appendEvent(result.event);
			const snapshot = projectPlanSteps(plan, host.getEvents());
			return {
				content: [
					{
						type: "text",
						text: snapshot ? formatPlanStepsText(snapshot) : "Recorded.",
					},
				],
				details: undefined,
			};
		},
	};
}
