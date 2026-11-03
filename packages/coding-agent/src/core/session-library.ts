/**
 * The session library: one small index of every session (an "arc"), so a
 * surface can list, search and recall arcs without reading gigabytes of
 * transcripts. The index is derived data. Every field comes from a session's
 * own file, so it can always be rebuilt, and its writers merge by freshness so
 * concurrent writers (several TUIs, a full refresh) converge.
 *
 * Contract for readers (2041's Library): `session-library.json`, version 1.
 * A reader that sees a newer version must not guess; a writer that sees one
 * must not overwrite it.
 */

import { randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import {
	mkdir,
	open,
	readdir,
	readFile,
	rename,
	stat,
	unlink,
	writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { getAgentDir, getSessionsDir } from "../config.js";
import { ArcRecallReader, type GoalSource } from "./arc-recall.js";
import {
	entryActivityTime,
	type FileEntry,
	type SessionHeader,
} from "./session-manager.js";

export const LIBRARY_VERSION = 1;
/** Custom session entry holding Chief's note on an arc; the latest one wins. */
export const LIBRARY_NOTE_TYPE = "library-note";

/**
 * What an arc holds, decided by its content (never its size):
 * - an arc that changed files did work, whatever was said: always `arc`
 * - `empty`: no prompt and no opening command
 * - `command-only`: opened by a command (e.g. /wake-up), no prompt after it
 * - `greeting`: one or two prompts, each a greeting of three words or fewer
 * - `arc`: anything else
 */
export type ArcKind = "arc" | "greeting" | "command-only" | "empty";

export interface LibraryEntry {
	id: string;
	path: string;
	cwd: string;
	/** The working folder's name; empty for old sessions without a cwd. */
	project: string;
	/** Chief's name for the arc (the latest session_info). */
	name?: string;
	created: string;
	/** Last activity (a user or assistant message), else creation, else file time. */
	modified: string;
	sizeBytes: number;
	mtimeMs: number;
	/** The session this one was forked from. */
	parentSessionPath?: string;
	prompts: number;
	/** Message entries of any role, counted as the session listing counts them. */
	messages: number;
	kind: ArcKind;
	recall: {
		goal?: string;
		goalSource?: GoalSource;
		lastAsk?: string;
		lastReply?: string;
		files: string[];
	};
	note?: string;
	/** First lines of the user's prompts, in order, capped at SEARCH_TEXT_MAX. */
	searchText: string;
	/** Set while the arc sits in the holding folder (written by `library remove`). */
	removedAt?: string;
}

export interface LibraryIndex {
	version: typeof LIBRARY_VERSION;
	generatedAt: string;
	entries: LibraryEntry[];
}

/** Why an index could not be used as it is. */
export type IndexProblem = "missing" | "corrupt" | "newer";

const SEARCH_TEXT_MAX = 4096;
const GREETING_MAX_WORDS = 3;
const GREETING_MAX_PROMPTS = 2;
/** Words a greeting is made of; a prompt counts as one only if every word is here. */
const GREETING_WORDS = new Set([
	"hey",
	"hi",
	"hello",
	"hiya",
	"howdy",
	"yo",
	"sup",
	"good",
	"morning",
	"afternoon",
	"evening",
	"there",
	"again",
	"chief",
	"twin",
]);
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_LOCK_TIMEOUT_MS = 2000;
/** A lock older than this, or held by a dead process, is broken. */
const LOCK_STALE_MS = 30_000;

export function getLibraryIndexPath(): string {
	return join(getAgentDir(), "session-library.json");
}

/**
 * Where removed arcs wait before the Trash: beside the sessions folder, so
 * the two never pair wrongly and a move between them is a rename on one
 * volume. It mirrors the sessions folder's `<folder>/<file>.jsonl` layout.
 */
export function removedDirFor(sessionsDir: string): string {
	return join(dirname(sessionsDir), "sessions-removed");
}

/**
 * Sidecar beside a held session, `{ at }`: when it was removed. Where it came
 * from is not stored; the holding folder mirrors the sessions folder, so the
 * way back is always the same relative path.
 */
export const REMOVED_SIDECAR_SUFFIX = ".removed";

export interface RemovedSidecar {
	at: string;
}

export async function readRemovedSidecar(
	heldPath: string,
): Promise<RemovedSidecar | undefined> {
	try {
		const data = JSON.parse(
			await readFile(`${heldPath}${REMOVED_SIDECAR_SUFFIX}`, "utf8"),
		) as Partial<RemovedSidecar> | null;
		return typeof data?.at === "string" &&
			!Number.isNaN(new Date(data.at).getTime())
			? { at: data.at }
			: undefined;
	} catch {
		return undefined;
	}
}

export function isGreeting(prompt: string): boolean {
	const words = prompt
		.toLowerCase()
		.split(/\s+/)
		.map((word) => word.replace(/[^\p{L}]/gu, ""))
		.filter(Boolean);
	return (
		words.length > 0 &&
		words.length <= GREETING_MAX_WORDS &&
		words.every((word) => GREETING_WORDS.has(word))
	);
}

export function classifyArc(
	prompts: number,
	allGreetings: boolean,
	openingCommand: string | undefined,
	changedFiles = 0,
): ArcKind {
	if (changedFiles > 0) return "arc";
	if (prompts === 0) return openingCommand ? "command-only" : "empty";
	if (prompts <= GREETING_MAX_PROMPTS && allGreetings) return "greeting";
	return "arc";
}

/** A line only worth parsing when it is short or might hold what the library reads. */
const SKIPPABLE_LINE_BYTES = 256 * 1024;
const CUSTOM_ENTRY_PREFIX = '{"type":"custom",';

/**
 * True for a large custom entry other than a library note. Other extensions
 * keep their state in custom entries (a shadow ledger reached 92 MB on one
 * line), and the library reads none of them; parsing one costs several
 * times its size in memory. The writer puts `type` then `customType` first.
 */
function isSkippableLine(line: string): boolean {
	return (
		line.length > SKIPPABLE_LINE_BYTES &&
		line.startsWith(CUSTOM_ENTRY_PREFIX) &&
		!line.slice(0, 256).includes(`"customType":"${LIBRARY_NOTE_TYPE}"`)
	);
}

/** Parsed entries of a session file, read as a stream; malformed lines are skipped. */
async function* readEntries(path: string): AsyncGenerator<FileEntry> {
	const stream = createReadStream(path, { encoding: "utf8" });
	const lines = createInterface({
		input: stream,
		crlfDelay: Number.POSITIVE_INFINITY,
	});
	try {
		for await (const line of lines) {
			if (!line.trim() || isSkippableLine(line)) continue;
			try {
				yield JSON.parse(line) as FileEntry;
			} catch {
				// Skip malformed lines, as session listing does.
			}
		}
	} finally {
		lines.close();
		stream.destroy();
	}
}

function noteText(data: unknown): string | undefined {
	const text = (data as { text?: unknown } | undefined)?.text;
	return typeof text === "string" ? text.trim() || undefined : undefined;
}

function isoOrUndefined(time: number | string | undefined): string | undefined {
	if (time === undefined) return undefined;
	const value = new Date(time);
	return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
}

/**
 * The entry rule as a fold over a session's entries, header first, so the
 * same rule reads a file as a stream and a live session from memory, and a
 * live session can be read on: feed only the entries added since.
 */
export class LibraryEntryReader {
	private header: SessionHeader | undefined;
	private notASession = false;
	private readonly recall = new ArcRecallReader();
	private name: string | undefined;
	private note: string | undefined;
	private lastActivity: number | undefined;
	private searchText = "";
	private allGreetings = true;
	private promptsSeen = 0;
	private messages = 0;

	/** False once the first entry turns out not to be a session header. */
	add(entry: FileEntry): boolean {
		if (this.notASession) return false;
		if (!this.header) {
			if (entry.type !== "session") {
				this.notASession = true;
				return false;
			}
			this.header = entry;
			return true;
		}
		this.recall.add(entry);
		if (entry.type === "message") this.messages += 1;
		if (entry.type === "session_info") {
			this.name = entry.name?.trim() || undefined;
		} else if (
			entry.type === "custom" &&
			entry.customType === LIBRARY_NOTE_TYPE
		) {
			this.note = noteText(entry.data);
		}
		const activity = entryActivityTime(entry);
		if (activity !== undefined) {
			this.lastActivity = Math.max(this.lastActivity ?? 0, activity);
		}
		if (this.recall.prompts > this.promptsSeen) {
			this.promptsSeen = this.recall.prompts;
			const prompt = this.recall.latestPrompt ?? "";
			if (!isGreeting(prompt)) this.allGreetings = false;
			if (this.searchText.length < SEARCH_TEXT_MAX) {
				this.searchText =
					`${this.searchText}${this.searchText ? "\n" : ""}${prompt}`.slice(
						0,
						SEARCH_TEXT_MAX,
					);
			}
		}
		return true;
	}

	/** The entry as read so far; null when no session header was read. */
	result(
		path: string,
		stats: { size: number; mtimeMs: number },
	): LibraryEntry | null {
		const header = this.header;
		if (!header) return null;
		const fileTime = new Date(stats.mtimeMs).toISOString();
		const created = isoOrUndefined(header.timestamp) ?? fileTime;
		const modified =
			(this.lastActivity && this.lastActivity > 0
				? isoOrUndefined(this.lastActivity)
				: undefined) ??
			isoOrUndefined(header.timestamp) ??
			fileTime;
		const cwd = typeof header.cwd === "string" ? header.cwd : "";
		const parentSessionPath =
			typeof header.parentSession === "string" && header.parentSession
				? header.parentSession
				: undefined;
		const arc = this.recall.result();
		const goalSource = this.recall.goalSource();
		return {
			id: header.id,
			path,
			cwd,
			project: cwd ? basename(cwd) : "",
			...(this.name && { name: this.name }),
			created,
			modified,
			sizeBytes: stats.size,
			mtimeMs: stats.mtimeMs,
			...(parentSessionPath && { parentSessionPath }),
			prompts: arc.prompts,
			messages: this.messages,
			kind: classifyArc(
				arc.prompts,
				this.allGreetings,
				this.recall.openingCommand,
				arc.files.length,
			),
			recall: {
				...(arc.goal && { goal: arc.goal }),
				...(goalSource && { goalSource }),
				...(arc.lastAsk && { lastAsk: arc.lastAsk }),
				...(arc.lastReply && { lastReply: arc.lastReply }),
				files: [...arc.files],
			},
			...(this.note && { note: this.note }),
			searchText: this.searchText,
		};
	}
}

/**
 * Reads one session file as a stream into its library entry. Memory follows
 * the longest line, not the file: single lines reach 92 MB. Measured on the
 * real store (1,705 sessions, 7.4 GB, 2026-10-30): the full build needs
 * 256–384 MB of live heap (it completes under --max-old-space-size=384, not
 * 256); uncapped, V8 lets RSS drift to ~1 GB. Run it with a heap cap; a
 * long-lived process reads its own session from memory (LibraryEntryReader).
 * Returns null when the file is not a session (no header). Throws when the
 * file cannot be read.
 */
export async function buildLibraryEntry(
	path: string,
): Promise<LibraryEntry | null> {
	const stats = await stat(path);
	const reader = new LibraryEntryReader();
	for await (const entry of readEntries(path)) {
		if (!reader.add(entry)) return null;
	}
	return reader.result(path, stats);
}

// ─── the index file ─────────────────────────────────────────────────────

const KINDS = new Set<ArcKind>(["arc", "greeting", "command-only", "empty"]);

function isLibraryEntry(value: unknown): value is LibraryEntry {
	const entry = value as Partial<LibraryEntry> | null;
	return (
		typeof entry === "object" &&
		entry !== null &&
		typeof entry.id === "string" &&
		typeof entry.path === "string" &&
		typeof entry.cwd === "string" &&
		typeof entry.project === "string" &&
		typeof entry.created === "string" &&
		typeof entry.modified === "string" &&
		typeof entry.sizeBytes === "number" &&
		typeof entry.mtimeMs === "number" &&
		typeof entry.prompts === "number" &&
		typeof entry.messages === "number" &&
		(entry.parentSessionPath === undefined ||
			typeof entry.parentSessionPath === "string") &&
		typeof entry.kind === "string" &&
		KINDS.has(entry.kind) &&
		typeof entry.searchText === "string" &&
		typeof entry.recall === "object" &&
		entry.recall !== null &&
		Array.isArray(entry.recall.files)
	);
}

/** Reads and validates the index; invalid entries are dropped, never trusted. */
export async function readLibraryIndex(
	indexPath: string = getLibraryIndexPath(),
): Promise<{ index?: LibraryIndex; problem?: IndexProblem }> {
	let raw: string;
	try {
		raw = await readFile(indexPath, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") {
			return { problem: "missing" };
		}
		throw error;
	}
	let data: Partial<LibraryIndex> & { version?: unknown };
	try {
		data = JSON.parse(raw);
	} catch {
		return { problem: "corrupt" };
	}
	if (typeof data !== "object" || data === null) return { problem: "corrupt" };
	if (typeof data.version === "number" && data.version > LIBRARY_VERSION) {
		return { problem: "newer" };
	}
	if (data.version !== LIBRARY_VERSION || !Array.isArray(data.entries)) {
		return { problem: "corrupt" };
	}
	return {
		index: {
			version: LIBRARY_VERSION,
			generatedAt: typeof data.generatedAt === "string" ? data.generatedAt : "",
			entries: data.entries.filter(isLibraryEntry),
		},
	};
}

/** Writes the whole index atomically: readers see the old file or the new one, never half. */
async function writeLibraryIndex(
	indexPath: string,
	entries: LibraryEntry[],
): Promise<void> {
	await mkdir(dirname(indexPath), { recursive: true });
	const index: LibraryIndex = {
		version: LIBRARY_VERSION,
		generatedAt: new Date().toISOString(),
		entries,
	};
	const tmp = `${indexPath}.${process.pid}.${randomUUID()}.tmp`;
	await writeFile(tmp, JSON.stringify(index), "utf8");
	try {
		await rename(tmp, indexPath);
	} catch (error) {
		await unlink(tmp).catch(() => {});
		throw error;
	}
}

export function isProcessAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
}

/** Removes a lock left by a dead process or held past LOCK_STALE_MS; true when gone. */
async function breakStaleLock(lockPath: string): Promise<boolean> {
	const stats = await stat(lockPath).catch(() => undefined);
	if (!stats) return true;
	let holder: { pid?: unknown } | undefined;
	try {
		holder = JSON.parse(await readFile(lockPath, "utf8"));
	} catch {
		holder = undefined;
	}
	const stale =
		Date.now() - stats.mtimeMs > LOCK_STALE_MS ||
		(typeof holder?.pid === "number" && !isProcessAlive(holder.pid));
	if (!stale) return false;
	await unlink(lockPath).catch(() => {});
	return true;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs `fn` holding the index's lockfile. Gives up after `timeoutMs` rather
 * than block a turn. Breaking a stale lock can race another breaker; the
 * worst case is two atomic writers, and writers merge by freshness, so the
 * index still converges.
 */
export async function withLibraryLock<T>(
	indexPath: string,
	fn: () => Promise<T>,
	timeoutMs: number = DEFAULT_LOCK_TIMEOUT_MS,
): Promise<{ acquired: true; value: T } | { acquired: false }> {
	const lockPath = `${indexPath}.lock`;
	const token = `${process.pid}:${randomUUID()}`;
	const deadline = Date.now() + timeoutMs;
	await mkdir(dirname(indexPath), { recursive: true });
	for (;;) {
		try {
			const handle = await open(lockPath, "wx");
			try {
				await handle.writeFile(
					JSON.stringify({ pid: process.pid, token, at: Date.now() }),
				);
			} finally {
				await handle.close();
			}
			break;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
			if (await breakStaleLock(lockPath)) continue;
			if (Date.now() >= deadline) return { acquired: false };
			await sleep(25);
		}
	}
	try {
		return { acquired: true, value: await fn() };
	} finally {
		// Release only our own lock, never one a breaker handed to someone else.
		const current = await readFile(lockPath, "utf8").catch(() => "");
		if (current.includes(token)) await unlink(lockPath).catch(() => {});
	}
}

/**
 * Merges what this writer built into what is on disk now. For a path both
 * know, the fresher record (by file mtime) wins; an entry this writer did not
 * scan survives only while its file exists (another process added it).
 * Exported for tests: the rule that makes concurrent writers converge.
 */
export function mergeEntries(
	mine: Iterable<LibraryEntry>,
	current: readonly LibraryEntry[],
	scanned: ReadonlyMap<string, unknown>,
): LibraryEntry[] {
	const byPath = new Map<string, LibraryEntry>();
	for (const entry of mine) byPath.set(entry.path, entry);
	for (const entry of current) {
		const ours = byPath.get(entry.path);
		if (ours) {
			if (entry.mtimeMs > ours.mtimeMs) byPath.set(entry.path, entry);
			continue;
		}
		if (!scanned.has(entry.path) && existsSync(entry.path)) {
			byPath.set(entry.path, entry);
		}
	}
	// ISO timestamps sort lexically; newest first.
	return [...byPath.values()].sort((a, b) =>
		b.modified.localeCompare(a.modified),
	);
}

interface FileStamp {
	sizeBytes: number;
	mtimeMs: number;
	/** Set for a file in the holding folder: its sidecar's time, else its ctime (the move). */
	removedAt?: string;
}

/** Every `*.jsonl` one level under `root` (one folder per working directory). */
async function scanFolder(
	root: string,
	files: Map<string, FileStamp>,
	held: boolean,
): Promise<void> {
	let folders: string[];
	try {
		folders = (await readdir(root, { withFileTypes: true }))
			.filter((entry) => entry.isDirectory())
			.map((entry) => join(root, entry.name));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
		throw error;
	}
	for (const folder of folders) {
		const names = await readdir(folder).catch(() => [] as string[]);
		await Promise.all(
			names
				.filter((name) => name.endsWith(".jsonl"))
				.map(async (name) => {
					const path = join(folder, name);
					const stats = await stat(path).catch(() => undefined);
					if (!stats?.isFile()) return;
					const stamp: FileStamp = {
						sizeBytes: stats.size,
						mtimeMs: stats.mtimeMs,
					};
					if (held) {
						stamp.removedAt =
							(await readRemovedSidecar(path))?.at ??
							new Date(stats.ctimeMs).toISOString();
					}
					files.set(path, stamp);
				}),
		);
	}
}

/** Held arcs, with when each was removed: what `library purge` weighs. */
export async function listRemovedArcs(
	removedDir: string,
): Promise<{ path: string; removedAt: string }[]> {
	const files = new Map<string, FileStamp>();
	await scanFolder(removedDir, files, true);
	return [...files].map(([path, stamp]) => ({
		path,
		removedAt: stamp.removedAt ?? new Date(stamp.mtimeMs).toISOString(),
	}));
}

/** Live sessions and held (removed) ones; a held file's entry carries `removedAt`. */
async function scanSessionFiles(
	sessionsDir: string,
	removedDir: string,
): Promise<Map<string, FileStamp>> {
	const files = new Map<string, FileStamp>();
	await scanFolder(sessionsDir, files, false);
	await scanFolder(removedDir, files, true);
	return files;
}

function withRemovedAt(
	entry: LibraryEntry,
	removedAt: string | undefined,
): LibraryEntry {
	if (entry.removedAt === removedAt) return entry;
	const { removedAt: _previous, ...rest } = entry;
	return removedAt ? { ...rest, removedAt } : rest;
}

async function runPool<T>(
	items: readonly T[],
	concurrency: number,
	work: (item: T) => Promise<void>,
): Promise<void> {
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const item = items[next++] as T;
			await work(item);
		}
	};
	await Promise.all(
		Array.from(
			{ length: Math.max(1, Math.min(concurrency, items.length)) },
			worker,
		),
	);
}

export interface RefreshOptions {
	sessionsDir?: string;
	/** The holding folder (default: beside `sessionsDir`); its arcs carry `removedAt`. */
	removedDir?: string;
	indexPath?: string;
	/** Rebuild every entry instead of reusing unchanged ones. */
	full?: boolean;
	/**
	 * Read at most this many files; with more to read, nothing is read or
	 * written and `deferred` says how many. A TUI uses it to stay light and
	 * leaves a large rebuild to `library index`.
	 */
	maxBuild?: number;
	/**
	 * Files never read here, whatever their stamp: a TUI's own session, which
	 * it writes from memory. Their entries on disk are kept as they are.
	 */
	skipBuild?: ReadonlySet<string>;
	concurrency?: number;
	lockTimeoutMs?: number;
	onProgress?: (done: number, total: number) => void;
}

export interface RefreshResult {
	/** Session files found. */
	total: number;
	/** Entries read from their files this run. */
	built: number;
	/** Entries kept because their file is unchanged. */
	reused: number;
	/** Entries whose file is gone. */
	dropped: number;
	/** Files that could not be read; a previous entry is kept when there is one. */
	failed: { path: string; error: string }[];
	/** Files that needed reading when `maxBuild` stopped the refresh. */
	deferred?: number;
	/** False when the lock was not acquired or a newer index is in place. */
	written: boolean;
	problem?: IndexProblem;
	durationMs: number;
}

/**
 * Brings the index in line with the session files: re-reads only files whose
 * size or mtime changed, drops entries whose file is gone, and writes under
 * the lock, merged with whatever another writer stored meanwhile.
 */
export async function refreshLibrary(
	options: RefreshOptions = {},
): Promise<RefreshResult> {
	const started = Date.now();
	const sessionsDir = options.sessionsDir ?? getSessionsDir();
	const indexPath = options.indexPath ?? getLibraryIndexPath();
	const files = await scanSessionFiles(
		sessionsDir,
		options.removedDir ?? removedDirFor(sessionsDir),
	);
	const prior = await readLibraryIndex(indexPath);
	const base = {
		total: files.size,
		built: 0,
		reused: 0,
		dropped: 0,
		failed: [] as { path: string; error: string }[],
	};
	if (prior.problem === "newer") {
		return {
			...base,
			written: false,
			problem: "newer",
			durationMs: Date.now() - started,
		};
	}

	const priorByPath = new Map<string, LibraryEntry>(
		options.full ? [] : (prior.index?.entries ?? []).map((e) => [e.path, e]),
	);
	const fresh = new Map<string, LibraryEntry>();
	const toBuild: string[] = [];
	let remarked = 0;
	// Skipped files leave the merge's scan set too, so whatever entry another
	// writer (their own TUI) stores for them survives.
	const scanned = new Map(files);
	for (const path of options.skipBuild ?? []) scanned.delete(path);
	for (const [path, stamp] of scanned) {
		const old = priorByPath.get(path);
		if (
			old &&
			old.sizeBytes === stamp.sizeBytes &&
			old.mtimeMs === stamp.mtimeMs
		) {
			const kept = withRemovedAt(old, stamp.removedAt);
			if (kept !== old) remarked += 1;
			fresh.set(path, kept);
			base.reused += 1;
		} else {
			toBuild.push(path);
		}
	}
	base.dropped = [...priorByPath.keys()].filter(
		(path) => !files.has(path),
	).length;
	if (options.maxBuild !== undefined && toBuild.length > options.maxBuild) {
		return {
			...base,
			written: false,
			deferred: toBuild.length,
			durationMs: Date.now() - started,
		};
	}

	// Nothing differs from the index read at the start: leave the file alone
	// (another writer's newer records are already in it).
	if (
		prior.index &&
		toBuild.length === 0 &&
		base.dropped === 0 &&
		remarked === 0
	) {
		return { ...base, written: true, durationMs: Date.now() - started };
	}

	let done = 0;
	await runPool(
		toBuild,
		options.concurrency ?? DEFAULT_CONCURRENCY,
		async (path) => {
			try {
				const entry = await buildLibraryEntry(path);
				if (entry) {
					fresh.set(path, withRemovedAt(entry, files.get(path)?.removedAt));
					base.built += 1;
				}
			} catch (error) {
				base.failed.push({
					path,
					error: error instanceof Error ? error.message : String(error),
				});
				const old = priorByPath.get(path);
				if (old) fresh.set(path, old);
			}
			done += 1;
			options.onProgress?.(done, toBuild.length);
		},
	);

	const outcome = await withLibraryLock(
		indexPath,
		async () => {
			const current = await readLibraryIndex(indexPath);
			if (current.problem === "newer") return "newer" as const;
			await writeLibraryIndex(
				indexPath,
				mergeEntries(fresh.values(), current.index?.entries ?? [], scanned),
			);
			return "written" as const;
		},
		options.lockTimeoutMs,
	);
	const written = outcome.acquired && outcome.value === "written";
	return {
		...base,
		written,
		...(outcome.acquired &&
			outcome.value === "newer" && { problem: "newer" as const }),
		durationMs: Date.now() - started,
	};
}

/**
 * Applies `mutate` to the index's entries under the lock (actions: a move,
 * a rename, a note). Entries it returns are written as they are. Only an
 * existing, valid index is patched: a missing or corrupt one is left for a
 * refresh to build whole (a patch would publish a one-arc library), and a
 * newer one is never overwritten.
 */
export async function patchLibraryIndex(
	mutate: (entries: LibraryEntry[]) => LibraryEntry[],
	options: { indexPath?: string; lockTimeoutMs?: number } = {},
): Promise<{ written: boolean; problem?: IndexProblem }> {
	const indexPath = options.indexPath ?? getLibraryIndexPath();
	const outcome = await withLibraryLock(
		indexPath,
		async () => {
			const current = await readLibraryIndex(indexPath);
			if (!current.index) return current.problem ?? "missing";
			const next = mutate([...current.index.entries]);
			next.sort((a, b) => b.modified.localeCompare(a.modified));
			await writeLibraryIndex(indexPath, next);
			return "written" as const;
		},
		options.lockTimeoutMs,
	);
	if (!outcome.acquired) return { written: false };
	return outcome.value === "written"
		? { written: true }
		: { written: false, problem: outcome.value };
}

/**
 * Stores one entry (a TUI's own session, built from memory) in place of the
 * index's record for that path, unless the index already holds a fresher one.
 * A missing session file (`entry` null) drops the record. Never blocks long:
 * when the lock is busy it returns `written: false`, and the next turn or
 * refresh catches up.
 */
export function writeLibraryEntry(
	sessionPath: string,
	entry: LibraryEntry | null,
	options: { indexPath?: string; lockTimeoutMs?: number } = {},
): Promise<{ written: boolean; problem?: IndexProblem }> {
	// Only this session changes; dropping other vanished files is refresh's job.
	return patchLibraryIndex((entries) => {
		const others = entries.filter((e) => e.path !== sessionPath);
		const known = entries.find((e) => e.path === sessionPath);
		if (entry) {
			others.push(
				!known || entry.mtimeMs >= known.mtimeMs
					? withRemovedAt(entry, known?.removedAt)
					: known,
			);
		}
		return others;
	}, options);
}

/** Re-reads one session file into the index. A TUI writes its own from memory instead. */
export async function updateLibraryEntry(
	sessionPath: string,
	options: { indexPath?: string; lockTimeoutMs?: number } = {},
): Promise<{ written: boolean; problem?: IndexProblem }> {
	const entry = existsSync(sessionPath)
		? await buildLibraryEntry(sessionPath)
		: null;
	return writeLibraryEntry(sessionPath, entry, options);
}
