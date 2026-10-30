import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { type FileEntry, parseSessionEntries } from "./session-manager.js";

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

/** Where a recalled goal was taken from, so a reader can weigh it. */
export type GoalSource = "compaction" | "first-prompt" | "opening-command";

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
export function firstLine(text: string): string | undefined {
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

/**
 * The recall rule, fed one entry at a time so a session can be read as a
 * stream (sessions reach hundreds of MB). `buildArcRecall` folds a parsed
 * list through it; the session library reads it entry by entry.
 */
export class ArcRecallReader {
	private firstAsk: string | undefined;
	private firstSubstantialAsk: string | undefined;
	private lastAsk: string | undefined;
	private lastReply: string | undefined;
	private goalFromCompaction: string | undefined;
	private opening: string | undefined;
	private promptCount = 0;
	private readonly files: string[] = [];
	// An edit or write counts once its result comes back without an error.
	private readonly pendingChanges = new Map<string, string>();

	add(entry: FileEntry): void {
		if (entry.type === "compaction") {
			this.goalFromCompaction =
				compactionGoal(entry.summary) ?? this.goalFromCompaction;
			return;
		}
		if (entry.type === "custom_message") {
			if (this.promptCount === 0) this.opening = entry.customType;
			return;
		}
		if (entry.type !== "message") return;
		const message = entry.message as { role?: string; content?: unknown };
		if (message.role === "user") {
			const ask = firstLine(textOf(message.content));
			if (!ask) return;
			this.promptCount += 1;
			this.firstAsk ??= ask;
			if (ask.split(" ").length >= GOAL_MIN_WORDS)
				this.firstSubstantialAsk ??= ask;
			this.lastAsk = ask;
		} else if (message.role === "assistant") {
			const reply = firstLine(textOf(message.content));
			if (reply) this.lastReply = reply;
			if (!Array.isArray(message.content)) return;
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
				this.pendingChanges.set(part.id, path);
			}
		} else if (message.role === "toolResult") {
			const result = message as { toolCallId?: string; isError?: boolean };
			const path = result.toolCallId
				? this.pendingChanges.get(result.toolCallId)
				: undefined;
			if (result.toolCallId) this.pendingChanges.delete(result.toolCallId);
			if (!path || result.isError) return;
			const name = basename(path);
			const seen = this.files.indexOf(name);
			if (seen >= 0) this.files.splice(seen, 1);
			this.files.push(name);
		}
	}

	/** User prompts with text, so far. */
	get prompts(): number {
		return this.promptCount;
	}

	/** The first line of the most recent prompt, as read so far. */
	get latestPrompt(): string | undefined {
		return this.lastAsk;
	}

	/** The custom message that opened the thread before any prompt (e.g. "wake-up"). */
	get openingCommand(): string | undefined {
		return this.opening;
	}

	goalSource(): GoalSource | undefined {
		if (this.goalFromCompaction) return "compaction";
		if (this.firstSubstantialAsk ?? this.firstAsk) return "first-prompt";
		return this.opening ? "opening-command" : undefined;
	}

	result(): ArcRecall {
		const goal =
			this.goalFromCompaction ??
			this.firstSubstantialAsk ??
			this.firstAsk ??
			(this.opening ? `/${this.opening}` : undefined);
		return {
			...(goal && { goal }),
			...(this.lastAsk && this.lastAsk !== goal && { lastAsk: this.lastAsk }),
			...(this.lastReply && { lastReply: this.lastReply }),
			files: this.files.slice(-MAX_FILES),
			prompts: this.promptCount,
		};
	}
}

export function buildArcRecall(entries: readonly FileEntry[]): ArcRecall {
	const reader = new ArcRecallReader();
	for (const entry of entries) reader.add(entry);
	return reader.result();
}

/** Reads a session file and recalls it; throws when the file cannot be read. */
export async function readArcRecall(sessionPath: string): Promise<ArcRecall> {
	const content = await readFile(sessionPath, "utf8");
	return buildArcRecall(parseSessionEntries(content));
}
