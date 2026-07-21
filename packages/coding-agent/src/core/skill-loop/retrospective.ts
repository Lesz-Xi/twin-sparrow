import type {
	LearnedSkillDraft,
	TaskExecutionTrace,
	ToolCallTrace,
} from "./types.js";

const MAX_SKILL_NAME_LENGTH = 64;
const DEFAULT_NOW = "1970-01-01T00:00:00.000Z";

function toKebabCase(value: string): string {
	const normalized = value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/-{2,}/g, "-");
	return normalized || "task-workflow";
}

function truncateSkillName(value: string): string {
	if (value.length <= MAX_SKILL_NAME_LENGTH) return value;
	return value.slice(0, MAX_SKILL_NAME_LENGTH).replace(/-+$/g, "");
}

function createSkillName(goal: string): string {
	const withoutPolitePrefix = goal.replace(
		/^(please|can you|could you|chief)[\s,:-]+/i,
		"",
	);
	const kebab = toKebabCase(withoutPolitePrefix);
	const prefixed = kebab.startsWith("learned-") ? kebab : `learned-${kebab}`;
	return truncateSkillName(prefixed);
}

function createDescription(goal: string): string {
	const trimmed = goal.trim().replace(/\s+/g, " ");
	return `Reusable procedure learned from task: ${trimmed}`;
}

function summarizeSuccessfulToolStep(
	toolCall: ToolCallTrace,
	index: number,
): string {
	const input = toolCall.inputSummary
		? ` Input: ${toolCall.inputSummary}.`
		: "";
	const output = toolCall.outputSummary
		? ` Output: ${toolCall.outputSummary}.`
		: "";
	return `${index + 1}. Run \`${toolCall.name}\` successfully.${input}${output}`;
}

function createProcedure(trace: TaskExecutionTrace): string {
	const successful = trace.toolCalls.filter(
		(toolCall) => toolCall.status === "success",
	);
	if (successful.length === 0) {
		return "1. Reconstruct the task context.\n2. Identify the smallest verifiable next action.\n3. Execute and verify the result.";
	}
	return successful
		.map((toolCall, index) => summarizeSuccessfulToolStep(toolCall, index))
		.join("\n");
}

function createPitfalls(trace: TaskExecutionTrace): readonly string[] {
	const pitfalls = [
		"Do not assume stale file state; re-read files before editing.",
		"Treat failed tool calls as evidence, not noise.",
	];
	const failed = trace.toolCalls.filter(
		(toolCall) => toolCall.status === "failed" || toolCall.status === "partial",
	);
	for (const toolCall of failed) {
		pitfalls.push(
			`Previous \`${toolCall.name}\` call had status \`${toolCall.status}\`; verify that failure mode before reusing this procedure.`,
		);
	}
	if (trace.userCorrectionCount > 0) {
		pitfalls.push(
			"User correction occurred during the source task; preserve the corrected direction before applying the procedure.",
		);
	}
	return pitfalls;
}

function createTags(trace: TaskExecutionTrace): readonly string[] {
	const toolTags = [
		...new Set(trace.toolCalls.map((toolCall) => toolCall.name.toLowerCase())),
	].slice(0, 5);
	const goalTags = toKebabCase(trace.userGoal)
		.split("-")
		.filter((token) => token.length >= 4)
		.slice(0, 5);
	return [...new Set(["learned-skill", ...toolTags, ...goalTags])];
}

export function createLearnedSkillDraft(
	trace: TaskExecutionTrace,
	now: string = DEFAULT_NOW,
): LearnedSkillDraft {
	const name = createSkillName(trace.userGoal);
	const pitfalls = createPitfalls(trace);
	const body = [
		`# ${name}`,
		"",
		"## When to use",
		createDescription(trace.userGoal),
		"",
		"## Procedure",
		createProcedure(trace),
		"",
		"## Verification",
		"- Confirm the task-specific success condition.",
		"- Re-run the relevant command, test, or check when available.",
		"",
		"## Pitfalls",
		...pitfalls.map((pitfall) => `- ${pitfall}`),
		"",
		"## Source",
		`- Task: ${trace.id}`,
		`- Generated: ${now}`,
	].join("\n");

	return {
		name,
		description: createDescription(trace.userGoal),
		sourceTaskId: trace.id,
		body,
		createdAt: now,
		tags: createTags(trace),
	};
}
