import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import {
	type FileEntry,
	parseSessionEntries,
} from "../../../core/session-manager.js";

/**
 * What a thread was about, drawn only from its own record so it can be
 * trusted at a glance: the goal it set out with (a compaction's Goal when the
 * thread was compacted, else its first substantive prompt, so an opening
 * "Hey" does not stand in for the work), the latest ask and reply, and the
 * files it changed. Nothing is generated or inferred.
 */
export interface ArcRecall {
	readonly goal?: string;
	/** The most recent prompt, when it is not the goal itself. */
	readonly lastAsk?: string;
	/** The first line of the latest reply. */
	readonly lastReply?: string;
	/** Files the thread changed, most recent last (at most three); failed edits don't count. */
	readonly files: readonly string[];
	readonly prompts: number;
}

const MAX_FILES = 3;
/** A prompt this long or longer can stand for the thread's goal. */
const GOAL_MIN_WORDS = 4;
const CHANGE_TOOLS = new Set(["edit", "write"]);

function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.filter(
			(part): part is { type: "text"; text: string } =>
				typeof part === "object" &&
				part !== null &&
				(part as { type?: unknown }).type === "text" &&
				typeof (part as { text?: unknown }).text === "string",
		)
		.map((part) => part.text)
		.join("\n");
}

/** The first non-empty line, whitespace collapsed. */
function firstLine(text: string): string | undefined {
	const line = text
		.split("\n")
		.map((candidate) => candidate.replace(/\s+/g, " ").trim())
		.find((candidate) => candidate.length > 0);
	return line || undefined;
}

/** The first line under a "## Goal" heading in a compaction summary. */
function compactionGoal(summary: string): string | undefined {
	const match = /^#{1,3}\s*Goal\s*$/im.exec(summary);
	if (!match) return undefined;
	return firstLine(summary.slice(match.index + match[0].length));
}

export function buildArcRecall(entries: readonly FileEntry[]): ArcRecall {
	let firstAsk: string | undefined;
	let firstSubstantialAsk: string | undefined;
	let lastAsk: string | undefined;
	let lastReply: string | undefined;
	let goalFromCompaction: string | undefined;
	let openingCommand: string | undefined;
	let prompts = 0;
	const files: string[] = [];
	// An edit or write counts once its result comes back without an error.
	const pendingChanges = new Map<string, string>();

	for (const entry of entries) {
		if (entry.type === "compaction") {
			goalFromCompaction = compactionGoal(entry.summary) ?? goalFromCompaction;
			continue;
		}
		if (entry.type === "custom_message") {
			if (prompts === 0) openingCommand = entry.customType;
			continue;
		}
		if (entry.type !== "message") continue;
		const message = entry.message as { role?: string; content?: unknown };
		if (message.role === "user") {
			const ask = firstLine(textOf(message.content));
			if (!ask) continue;
			prompts += 1;
			firstAsk ??= ask;
			if (ask.split(" ").length >= GOAL_MIN_WORDS) firstSubstantialAsk ??= ask;
			lastAsk = ask;
		} else if (message.role === "assistant") {
			const reply = firstLine(textOf(message.content));
			if (reply) lastReply = reply;
			if (!Array.isArray(message.content)) continue;
			for (const part of message.content as {
				type?: string;
				id?: string;
				name?: string;
				arguments?: { path?: unknown; file_path?: unknown };
			}[]) {
				if (part.type !== "toolCall" || !CHANGE_TOOLS.has(part.name ?? ""))
					continue;
				// The edit and write tools accept either argument name.
				const path = part.arguments?.file_path ?? part.arguments?.path;
				if (typeof path !== "string" || !path || !part.id) continue;
				pendingChanges.set(part.id, path);
			}
		} else if (message.role === "toolResult") {
			const result = message as { toolCallId?: string; isError?: boolean };
			const path = result.toolCallId
				? pendingChanges.get(result.toolCallId)
				: undefined;
			if (!path || result.isError) continue;
			const name = basename(path);
			const seen = files.indexOf(name);
			if (seen >= 0) files.splice(seen, 1);
			files.push(name);
		}
	}

	const goal =
		goalFromCompaction ??
		firstSubstantialAsk ??
		firstAsk ??
		(openingCommand ? `/${openingCommand}` : undefined);
	return {
		...(goal && { goal }),
		...(lastAsk && lastAsk !== goal && { lastAsk }),
		...(lastReply && { lastReply }),
		files: files.slice(-MAX_FILES),
		prompts,
	};
}

/** Reads a session file and recalls it; throws when the file cannot be read. */
export async function readArcRecall(sessionPath: string): Promise<ArcRecall> {
	const content = await readFile(sessionPath, "utf8");
	return buildArcRecall(parseSessionEntries(content));
}
