import type { GoalAutonomyLevel } from "../goal/goal-types.js";

export type ParsedGoalCommand =
	| { kind: "goal"; action: "status" }
	| { kind: "goal"; action: "pause" }
	| { kind: "goal"; action: "resume" }
	| { kind: "goal"; action: "clear" }
	| { kind: "goal"; action: "continue" }
	| { kind: "goal"; action: "autonomy"; level: GoalAutonomyLevel }
	| { kind: "goal"; action: "add-constraint"; constraint: string }
	| { kind: "goal"; action: "constraints" }
	| { kind: "goal"; action: "evidence" }
	| { kind: "goal"; action: "budget"; maxTurns: number }
	| { kind: "goal"; action: "set"; goal: string };

export type ParsedSubgoalCommand =
	| { kind: "subgoal"; action: "list" }
	| { kind: "subgoal"; action: "clear" }
	| { kind: "subgoal"; action: "remove"; index: number }
	| { kind: "subgoal"; action: "add"; text: string };

const GOAL_COMMAND_PATTERN = /^\/goal(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;
const SUBGOAL_COMMAND_PATTERN = /^\/subgoal(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;

function normalizeArgs(value: string | undefined): string {
	return value?.replace(/\s+/g, " ").trim() ?? "";
}

export function parseGoalCommand(
	text: string,
): ParsedGoalCommand | { error: string } | null {
	const match = GOAL_COMMAND_PATTERN.exec(text.trim());
	if (!match) {
		return null;
	}

	const mode = match[1]?.trim().toLowerCase();
	if (mode) {
		if (mode === "auto")
			return { kind: "goal", action: "autonomy", level: "bounded-auto" };
		if (mode === "manual")
			return { kind: "goal", action: "autonomy", level: "manual" };
		if (mode === "suggestive")
			return { kind: "goal", action: "autonomy", level: "suggestive" };
		if (mode === "continue") return { kind: "goal", action: "continue" };
		return {
			error:
				"Unsupported /goal mode. Supported forms: /goal <objective>, /goal status, /goal pause, /goal resume, /goal clear, /goal continue, /goal auto, /goal manual",
		};
	}

	const args = normalizeArgs(match[2]);
	if (!args) {
		return { kind: "goal", action: "status" };
	}

	const [verb = "", ...restParts] = args.split(" ");
	const rest = restParts.join(" ").trim();
	switch (verb.toLowerCase()) {
		case "status":
			return { kind: "goal", action: "status" };
		case "pause":
			return { kind: "goal", action: "pause" };
		case "resume":
			return { kind: "goal", action: "resume" };
		case "clear":
		case "stop":
		case "done":
			return { kind: "goal", action: "clear" };
		case "continue":
		case "next":
			return { kind: "goal", action: "continue" };
		case "constraint":
			return rest
				? { kind: "goal", action: "add-constraint", constraint: rest }
				: { kind: "goal", action: "constraints" };
		case "constraints":
			return { kind: "goal", action: "constraints" };
		case "evidence":
			return { kind: "goal", action: "evidence" };
		case "budget": {
			const maxTurns = Number.parseInt(rest, 10);
			if (
				!Number.isInteger(maxTurns) ||
				maxTurns <= 0 ||
				String(maxTurns) !== rest
			) {
				return { error: "Usage: /goal budget <positive-integer>" };
			}
			return { kind: "goal", action: "budget", maxTurns };
		}
		case "auto":
			return { kind: "goal", action: "autonomy", level: "bounded-auto" };
		case "manual":
			return { kind: "goal", action: "autonomy", level: "manual" };
		case "suggestive":
			return { kind: "goal", action: "autonomy", level: "suggestive" };
		case "set":
			if (!rest) {
				return { error: "Usage: /goal set <objective>" };
			}
			return { kind: "goal", action: "set", goal: rest };
		default:
			return { kind: "goal", action: "set", goal: args };
	}
}

export function parseSubgoalCommand(
	text: string,
): ParsedSubgoalCommand | { error: string } | null {
	const match = SUBGOAL_COMMAND_PATTERN.exec(text.trim());
	if (!match) {
		return null;
	}

	const mode = match[1]?.trim().toLowerCase();
	if (mode) {
		return {
			error:
				"Unsupported /subgoal mode. Supported forms: /subgoal <criterion>, /subgoal remove N, /subgoal clear",
		};
	}

	const args = normalizeArgs(match[2]);
	if (!args) {
		return { kind: "subgoal", action: "list" };
	}

	const [verb = "", ...restParts] = args.split(" ");
	const rest = restParts.join(" ").trim();
	switch (verb.toLowerCase()) {
		case "clear":
			return { kind: "subgoal", action: "clear" };
		case "remove": {
			if (!rest) {
				return { error: "Usage: /subgoal remove <n>" };
			}
			const first = rest.split(" ")[0];
			const index = Number.parseInt(first, 10);
			if (!Number.isInteger(index) || index <= 0 || String(index) !== first) {
				return { error: "/subgoal remove: <n> must be a positive integer" };
			}
			return { kind: "subgoal", action: "remove", index };
		}
		default:
			return { kind: "subgoal", action: "add", text: args };
	}
}
