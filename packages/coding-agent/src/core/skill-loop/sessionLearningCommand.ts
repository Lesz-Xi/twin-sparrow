import type { SessionEntry } from "../session-manager.js";
import {
	type LearnSkillFromSessionResult,
	learnSkillFromSessionEntries,
} from "./sessionLearning.js";
import type { SkillLoopStore } from "./skillStore.js";

export const LEARN_SKILL_FROM_SESSION_COMMAND = "learn-skill-from-session";
export const LEARN_SKILL_FROM_SESSION_ALIASES: readonly string[] = [
	"learn-skill",
];

export interface LearnSkillFromSessionCommandOptions {
	readonly now?: string;
}

export type LearnSkillFromSessionCommandResult =
	| {
			readonly handled: false;
	  }
	| {
			readonly handled: true;
			readonly status: "help" | "invalid";
			readonly output: string;
	  }
	| {
			readonly handled: true;
			readonly status: "executed";
			readonly output: string;
			readonly result: LearnSkillFromSessionResult;
	  };

interface ParsedLearnSkillCommand {
	readonly mode: "dry-run" | "save";
	readonly startEntryId?: string;
	readonly taskId?: string;
}

function tokenizeCommand(text: string): readonly string[] {
	return text.trim().split(/\s+/).filter(Boolean);
}

function commandNameMatches(name: string): boolean {
	return (
		name === LEARN_SKILL_FROM_SESSION_COMMAND ||
		LEARN_SKILL_FROM_SESSION_ALIASES.includes(name)
	);
}

function helpText(): string {
	return [
		"Usage: /learn-skill-from-session [--dry-run|--save] [--start-entry-id <id>] [--task-id <id>]",
		"",
		"Default mode is `--dry-run`; no learned skill is persisted unless `--save` is passed explicitly.",
	].join("\n");
}

function invalidText(reason: string): string {
	return [
		"Cannot run /learn-skill-from-session.",
		"",
		reason,
		"",
		helpText(),
	].join("\n");
}

function parseCommand(
	text: string,
):
	| { readonly kind: "not-command" }
	| { readonly kind: "help" }
	| { readonly kind: "invalid"; readonly reason: string }
	| { readonly kind: "parsed"; readonly command: ParsedLearnSkillCommand } {
	const tokens = tokenizeCommand(text);
	const rawName = tokens[0];
	if (!rawName?.startsWith("/")) return { kind: "not-command" };
	const name = rawName.slice(1);
	if (!commandNameMatches(name)) return { kind: "not-command" };

	let mode: ParsedLearnSkillCommand["mode"] = "dry-run";
	let startEntryId: string | undefined;
	let taskId: string | undefined;

	for (let index = 1; index < tokens.length; index += 1) {
		const token = tokens[index];
		switch (token) {
			case "--help":
			case "-h":
				return { kind: "help" };
			case "--dry-run":
				mode = "dry-run";
				break;
			case "--save":
				mode = "save";
				break;
			case "--start-entry-id":
			case "--start": {
				const value = tokens[index + 1];
				if (!value || value.startsWith("--"))
					return { kind: "invalid", reason: `${token} requires an entry ID.` };
				startEntryId = value;
				index += 1;
				break;
			}
			case "--task-id": {
				const value = tokens[index + 1];
				if (!value || value.startsWith("--"))
					return { kind: "invalid", reason: "--task-id requires a task ID." };
				taskId = value;
				index += 1;
				break;
			}
			default:
				return { kind: "invalid", reason: `Unknown option: ${token}.` };
		}
	}

	return { kind: "parsed", command: { mode, startEntryId, taskId } };
}

function formatLearningResult(result: LearnSkillFromSessionResult): string {
	switch (result.status) {
		case "no-trace":
			return [
				`No learned skill candidate created.`,
				"",
				`Reason: ${result.reason}`,
			].join("\n");
		case "skipped":
			return [
				`No learned skill candidate created.`,
				"",
				`Reason: ${result.reason}`,
			].join("\n");
		case "dry-run":
			return [
				"Learned skill dry-run generated.",
				"",
				`Name: ${result.draft.name}`,
				`Trigger score: ${result.trigger.score}`,
				`Validation: ${result.validation.valid ? "valid" : "invalid"}`,
				"",
				"Nothing was saved. Re-run with `--save` to persist this learned skill.",
			].join("\n");
		case "rejected":
			return [
				"Learned skill rejected.",
				"",
				`Name: ${result.draft.name}`,
				...result.validation.issues.map(
					(issue) => `- ${issue.severity}: ${issue.code} — ${issue.message}`,
				),
			].join("\n");
		case "saved":
			return [
				"Learned skill saved.",
				"",
				`Name: ${result.skill.name}`,
				`ID: ${result.skill.id}`,
				`Version: ${result.skill.version}`,
			].join("\n");
	}
}

export async function runLearnSkillFromSessionCommand(
	text: string,
	entries: readonly SessionEntry[],
	store: SkillLoopStore,
	options: LearnSkillFromSessionCommandOptions = {},
): Promise<LearnSkillFromSessionCommandResult> {
	const parsed = parseCommand(text);
	if (parsed.kind === "not-command") return { handled: false };
	if (parsed.kind === "help")
		return { handled: true, status: "help", output: helpText() };
	if (parsed.kind === "invalid")
		return {
			handled: true,
			status: "invalid",
			output: invalidText(parsed.reason),
		};

	const result = await learnSkillFromSessionEntries(entries, store, {
		mode: parsed.command.mode,
		now: options.now,
		startEntryId: parsed.command.startEntryId,
		taskId: parsed.command.taskId,
	});

	return {
		handled: true,
		status: "executed",
		output: formatLearningResult(result),
		result,
	};
}
