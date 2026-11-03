/**
 * `twin-sparrow library <verb>`: the session library from the command line,
 * for 2041 (which spawns it and reads `--json`) and for Chief. It is
 * non-interactive: results on stdout, progress and failures on stderr.
 * Exit codes: 0 done, 1 something failed, 2 usage.
 */

import chalk from "chalk";
import { APP_NAME } from "../config.js";
import {
	type ArcKind,
	getLibraryIndexPath,
	type LibraryEntry,
	readLibraryIndex,
	refreshLibrary,
} from "../core/session-library.js";
import {
	type ActionResult,
	DEFAULT_HOLD_DAYS,
	noteArc,
	purgeRemoved,
	removeArcs,
	renameArc,
	restoreArcs,
} from "../core/session-library-actions.js";

export type LibraryCommand =
	| { verb: "help" }
	| { verb: "index"; full: boolean; json: boolean }
	| {
			verb: "list";
			query?: string;
			project?: string;
			kind?: ArcKind;
			removed: boolean;
			json: boolean;
	  }
	| { verb: "rename" | "note"; ref: string; text: string; json: boolean }
	| { verb: "remove" | "restore"; refs: string[]; json: boolean }
	| { verb: "purge"; olderThanDays: number; json: boolean };

const KINDS: readonly ArcKind[] = ["arc", "greeting", "command-only", "empty"];

export function libraryUsage(): string {
	return `${chalk.bold("Usage:")}
  ${APP_NAME} library index [--full]
  ${APP_NAME} library list [--query <text>] [--project <name>] [--kind <kind>] [--removed]
  ${APP_NAME} library rename <id|path> <name>
  ${APP_NAME} library note <id|path> <text>
  ${APP_NAME} library remove <id|path>...
  ${APP_NAME} library restore <id|path>...
  ${APP_NAME} library purge [--older-than ${DEFAULT_HOLD_DAYS}d]

The library indexes every session ("arc") in one small file, so it can be
listed, searched and recalled without reading the transcripts.

  index    Refresh the index (re-reads changed sessions only; --full rebuilds).
  list     Print arcs from the index, newest first.
  rename   Name an arc. An empty name clears it.
  note     Note an arc; the note lives in the session itself. Empty text clears it.
  remove   Move arcs to the holding folder. A session open in a running TUI is refused.
  restore  Move held arcs back. Never over an existing file.
  purge    Move arcs held longer than the limit (default ${DEFAULT_HOLD_DAYS} days) to the Trash.
           A file the Trash does not take is kept.

An id may be a unique prefix. Add --json for machine-readable output.
Exit codes: 0 done, 1 something failed, 2 usage.`;
}

/** Parses the words after `library`; a string is a usage error. */
export function parseLibraryArgs(
	args: readonly string[],
): LibraryCommand | string {
	const [verb, ...rest] = args;
	if (!verb || verb === "-h" || verb === "--help" || verb === "help") {
		return { verb: "help" };
	}
	const valueFlags: Record<string, readonly string[]> = {
		list: ["--query", "--project", "--kind"],
		purge: ["--older-than"],
	};
	const boolFlags: Record<string, readonly string[]> = {
		index: ["--full"],
		list: ["--removed"],
	};
	if (
		!["index", "list", "rename", "note", "remove", "restore", "purge"].includes(
			verb,
		)
	) {
		return `unknown library command: ${verb}`;
	}

	const values = new Map<string, string>();
	const bools = new Set<string>();
	const positional: string[] = [];
	let json = false;
	for (let i = 0; i < rest.length; i++) {
		const arg = rest[i] as string;
		if (arg === "--") {
			positional.push(...rest.slice(i + 1));
			break;
		}
		if (arg === "-h" || arg === "--help") return { verb: "help" };
		if (arg === "--json") {
			json = true;
		} else if (valueFlags[verb]?.includes(arg)) {
			const value = rest[i + 1];
			if (value === undefined) return `${arg} needs a value`;
			values.set(arg, value);
			i += 1;
		} else if (boolFlags[verb]?.includes(arg)) {
			bools.add(arg);
		} else if (arg.startsWith("-") && arg.length > 1) {
			return `unknown option for library ${verb}: ${arg}`;
		} else {
			positional.push(arg);
		}
	}

	switch (verb) {
		case "index":
			if (positional.length > 0) return "library index takes no arguments";
			return { verb, full: bools.has("--full"), json };
		case "list": {
			if (positional.length > 0) return "library list takes no arguments";
			const kind = values.get("--kind");
			if (kind !== undefined && !KINDS.includes(kind as ArcKind)) {
				return `--kind must be one of: ${KINDS.join(", ")}`;
			}
			return {
				verb,
				...(values.has("--query") && { query: values.get("--query") }),
				...(values.has("--project") && { project: values.get("--project") }),
				...(kind !== undefined && { kind: kind as ArcKind }),
				removed: bools.has("--removed"),
				json,
			};
		}
		case "rename":
		case "note": {
			const [ref, ...words] = positional;
			if (!ref || words.length === 0) {
				return `library ${verb} needs an id and ${verb === "rename" ? "a name" : "text"}`;
			}
			return { verb, ref, text: words.join(" "), json };
		}
		case "remove":
		case "restore":
			if (positional.length === 0) return `library ${verb} needs an id`;
			return { verb, refs: positional, json };
		case "purge": {
			if (positional.length > 0) return "library purge takes no arguments";
			const raw = values.get("--older-than") ?? `${DEFAULT_HOLD_DAYS}d`;
			const match = /^(\d+)d$/.exec(raw);
			if (!match) return "--older-than takes days, like 30d";
			return { verb, olderThanDays: Number(match[1]), json };
		}
	}
	return `unknown library command: ${verb}`;
}

/** The `list` filter: a case-insensitive phrase over what Chief would recall an arc by. */
export function filterLibraryEntries(
	entries: readonly LibraryEntry[],
	filter: {
		query?: string;
		project?: string;
		kind?: ArcKind;
		removed?: boolean;
	},
): LibraryEntry[] {
	const query = filter.query?.trim().toLowerCase();
	return entries.filter((entry) => {
		if (Boolean(entry.removedAt) !== Boolean(filter.removed)) return false;
		if (filter.project !== undefined && entry.project !== filter.project) {
			return false;
		}
		if (filter.kind !== undefined && entry.kind !== filter.kind) return false;
		if (!query) return true;
		return [
			entry.name,
			entry.note,
			entry.recall.goal,
			entry.recall.lastAsk,
			entry.project,
			entry.searchText,
		].some((field) => field?.toLowerCase().includes(query));
	});
}

const writeJson = (value: unknown) =>
	process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);

function reportAction<T>(
	result: ActionResult<T>,
	json: boolean,
	describe: (item: T) => string,
): number {
	if (json) {
		writeJson(result);
	} else {
		for (const item of result.ok) console.log(describe(item));
		for (const { ref, reason } of result.failed) {
			console.error(chalk.red(`${ref}: ${reason}`));
		}
		if (!result.indexWritten) {
			console.error(
				chalk.yellow(
					`The index was not updated; run \`${APP_NAME} library index\`.`,
				),
			);
		}
	}
	return result.failed.length > 0 ? 1 : 0;
}

function describeEntry(entry: LibraryEntry): string {
	const day = entry.modified.slice(0, 10);
	const title = entry.name ?? entry.recall.goal ?? "(no prompt)";
	const project = entry.project || "—";
	return `${day}  ${entry.id.slice(0, 8)}  ${project.padEnd(18).slice(0, 18)}  ${title}`;
}

export async function runLibraryCommand(
	command: LibraryCommand,
): Promise<number> {
	switch (command.verb) {
		case "help":
			console.log(libraryUsage());
			return 0;
		case "index": {
			const tty = process.stderr.isTTY;
			let lastShown = 0;
			const result = await refreshLibrary({
				full: command.full,
				onProgress: (done, total) => {
					if (tty) {
						process.stderr.write(`\rindexing ${done}/${total}`);
					} else if (
						done === total ||
						done - lastShown >= Math.max(1, Math.floor(total / 10))
					) {
						lastShown = done;
						process.stderr.write(`indexing ${done}/${total}\n`);
					}
				},
			});
			if (tty && result.built + result.failed.length > 0) {
				process.stderr.write("\n");
			}
			if (command.json) {
				writeJson(result);
			} else {
				console.log(
					`${result.total} arc${result.total === 1 ? "" : "s"}: ${result.built} read, ${result.reused} unchanged, ${result.dropped} gone (${(result.durationMs / 1000).toFixed(1)} s)`,
				);
				for (const { path, error } of result.failed) {
					console.error(chalk.red(`${path}: ${error}`));
				}
				if (!result.written) {
					console.error(
						chalk.red(
							result.problem === "newer"
								? "Not written: a newer index format is in place."
								: "Not written: the index is locked by another writer.",
						),
					);
				}
			}
			return result.written && result.failed.length === 0 ? 0 : 1;
		}
		case "list": {
			const indexPath = getLibraryIndexPath();
			const { index, problem } = await readLibraryIndex(indexPath);
			if (!index) {
				const reason =
					problem === "newer"
						? "the index is a newer format than this version reads"
						: `no usable index at ${indexPath}; run \`${APP_NAME} library index\``;
				if (command.json) writeJson({ entries: [], problem });
				else console.error(chalk.red(reason));
				return 1;
			}
			const entries = filterLibraryEntries(index.entries, command);
			if (command.json) writeJson({ entries });
			else for (const entry of entries) console.log(describeEntry(entry));
			return 0;
		}
		case "rename":
		case "note": {
			const result =
				command.verb === "rename"
					? await renameArc(command.ref, command.text)
					: await noteArc(command.ref, command.text);
			return reportAction(result, command.json, (arc) =>
				command.text.trim()
					? `${command.verb === "rename" ? "Named" : "Noted"} ${arc.id.slice(0, 8)}`
					: `Cleared the ${command.verb === "rename" ? "name" : "note"} of ${arc.id.slice(0, 8)}`,
			);
		}
		case "remove":
		case "restore": {
			const result =
				command.verb === "remove"
					? await removeArcs(command.refs)
					: await restoreArcs(command.refs);
			return reportAction(result, command.json, (arc) =>
				command.verb === "remove"
					? `Removed ${arc.id.slice(0, 8)}: held in ${arc.to}; \`library restore\` undoes it`
					: `Restored ${arc.id.slice(0, 8)}`,
			);
		}
		case "purge": {
			const result = await purgeRemoved({
				olderThanDays: command.olderThanDays,
			});
			const code = reportAction(
				result,
				command.json,
				(arc) => `Moved to the Trash: ${arc.path}`,
			);
			if (
				!command.json &&
				result.ok.length === 0 &&
				result.failed.length === 0
			) {
				console.log(`Nothing held longer than ${command.olderThanDays} days.`);
			}
			return code;
		}
	}
}

/** Handles `library …`; false for any other command line. */
export async function handleLibraryCommand(args: string[]): Promise<boolean> {
	if (args[0] !== "library") return false;
	const command = parseLibraryArgs(args.slice(1));
	if (typeof command === "string") {
		console.error(chalk.red(command));
		console.error(libraryUsage());
		process.exitCode = 2;
		return true;
	}
	process.exitCode = await runLibraryCommand(command);
	return true;
}
