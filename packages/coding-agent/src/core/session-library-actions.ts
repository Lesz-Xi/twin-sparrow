/**
 * What the library's verbs do to session files. Every change is an append or
 * a move; nothing here deletes a session. `remove` moves an arc into the
 * holding folder (same volume, so a rename) with a sidecar saying when;
 * `restore` moves it back; `purge` hands arcs held past their time to the
 * macOS Trash and keeps any file the Trash does not take.
 *
 * Refs are absolute or relative paths, or session ids (a unique prefix will
 * do) looked up in the index. Whatever a ref resolves to must be a regular
 * `<folder>/<file>.jsonl` inside the sessions folder or the holding folder;
 * the index is derived data and is never trusted to name a path.
 */

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import {
	appendFile,
	type FileHandle,
	lstat,
	mkdir,
	open,
	readFile,
	realpath,
	rename,
	stat,
	unlink,
	writeFile,
} from "node:fs/promises";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
	sep,
} from "node:path";
import { getSessionsDir } from "../config.js";
import {
	getLibraryIndexPath,
	isProcessAlive,
	LIBRARY_NOTE_TYPE,
	type LibraryEntry,
	listRemovedArcs,
	patchLibraryIndex,
	REMOVED_SIDECAR_SUFFIX,
	readLibraryIndex,
	removedDirFor,
} from "./session-library.js";

/** Beside a session a running TUI holds open: its pid. */
export const LIVE_SUFFIX = ".live";
/** How long `purge` leaves a removed arc in the holding folder by default. */
export const DEFAULT_HOLD_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const TRASH_COMMAND = "/usr/bin/trash";
const TRASH_TIMEOUT_MS = 30_000;
const READ_CHUNK = 64 * 1024;
/** A session header is a few hundred bytes; past this the first line is not one. */
const HEADER_MAX_BYTES = 1024 * 1024;

export interface LibraryPaths {
	sessionsDir?: string;
	/** Default: beside `sessionsDir`. */
	removedDir?: string;
	indexPath?: string;
	lockTimeoutMs?: number;
}

export interface ActionFailure {
	ref: string;
	reason: string;
}

export interface ActionResult<T> {
	ok: T[];
	failed: ActionFailure[];
	/**
	 * Whether the index now reflects the done items. False when it was busy,
	 * missing, corrupt or newer; the files are still changed, and the next
	 * `library index` catches up.
	 */
	indexWritten: boolean;
}

export interface EditedArc {
	ref: string;
	id: string;
	path: string;
}

export interface MovedArc {
	ref: string;
	id: string;
	from: string;
	to: string;
}

export interface PurgedArc {
	path: string;
	removedAt: string;
}

interface Roots {
	sessionsDir: string;
	removedDir: string;
	indexPath: string;
	lockTimeoutMs?: number;
}

function rootsOf(options: LibraryPaths): Roots {
	const sessionsDir = options.sessionsDir ?? getSessionsDir();
	return {
		sessionsDir,
		removedDir: options.removedDir ?? removedDirFor(sessionsDir),
		indexPath: options.indexPath ?? getLibraryIndexPath(),
		lockTimeoutMs: options.lockTimeoutMs,
	};
}

const failure = (ref: string, reason: string): ActionFailure => ({
	ref,
	reason,
});

// ─── live sessions ──────────────────────────────────────────────────────

async function readLivePid(sessionPath: string): Promise<number | undefined> {
	try {
		const pid = Number.parseInt(
			(await readFile(`${sessionPath}${LIVE_SUFFIX}`, "utf8")).trim(),
			10,
		);
		return Number.isInteger(pid) && pid > 0 ? pid : undefined;
	} catch {
		return undefined;
	}
}

/** Marks a session as held open by `pid`; the library refuses to change it meanwhile. */
export async function markSessionLive(
	sessionPath: string,
	pid: number = process.pid,
): Promise<void> {
	await writeFile(`${sessionPath}${LIVE_SUFFIX}`, `${pid}\n`, "utf8");
}

/** Clears the marker, but only one `pid` wrote: never another process's. */
export async function clearSessionLive(
	sessionPath: string,
	pid: number = process.pid,
): Promise<void> {
	if ((await readLivePid(sessionPath)) !== pid) return;
	await unlink(`${sessionPath}${LIVE_SUFFIX}`).catch(() => {});
}

/** As clearSessionLive, for an exit path that cannot wait. */
export function clearSessionLiveSync(
	sessionPath: string,
	pid: number = process.pid,
): void {
	const marker = `${sessionPath}${LIVE_SUFFIX}`;
	try {
		if (Number.parseInt(readFileSync(marker, "utf8").trim(), 10) === pid) {
			unlinkSync(marker);
		}
	} catch {
		// No marker, or not readable: nothing of ours to clear.
	}
}

/** The pid holding the session open, when that process is still alive. */
export async function liveSessionPid(
	sessionPath: string,
): Promise<number | undefined> {
	const pid = await readLivePid(sessionPath);
	return pid !== undefined && isProcessAlive(pid) ? pid : undefined;
}

// ─── resolving a ref ────────────────────────────────────────────────────

type RootName = "sessions" | "removed";

interface Located {
	root: RootName;
	/** The path in the form a scan produces (the root as given), so it matches the index. */
	path: string;
	folder: string;
	file: string;
}

/**
 * Where `path` really is, if it is a `<folder>/<file>.jsonl` directly inside
 * one of the roots. Compared by real location, so a symlinked folder cannot
 * lead outside and `/var` vs `/private/var` spellings agree.
 */
async function locate(
	path: string,
	roots: Roots,
): Promise<Located | undefined> {
	const realFolder = await realpath(dirname(path)).catch(() => undefined);
	if (!realFolder) return undefined;
	for (const [root, dir] of [
		["sessions", roots.sessionsDir],
		["removed", roots.removedDir],
	] as const) {
		const realRoot = await realpath(dir).catch(() => undefined);
		if (!realRoot) continue;
		const rel = relative(realRoot, join(realFolder, basename(path)));
		if (!rel || rel.startsWith("..") || isAbsolute(rel)) continue;
		const parts = rel.split(sep);
		if (parts.length !== 2 || !parts[1].endsWith(".jsonl")) continue;
		const [folder, file] = parts as [string, string];
		return { root, path: join(dir, folder, file), folder, file };
	}
	return undefined;
}

interface Target extends Located {
	ref: string;
	entry?: LibraryEntry;
}

function looksLikePath(ref: string): boolean {
	return ref.includes("/") || ref.endsWith(".jsonl");
}

async function resolveRef(
	ref: string,
	roots: Roots,
	entries: readonly LibraryEntry[],
): Promise<Target | ActionFailure> {
	let path: string;
	let entry: LibraryEntry | undefined;
	if (looksLikePath(ref)) {
		path = resolve(ref);
	} else {
		const exact = entries.filter((e) => e.id === ref);
		const matches =
			exact.length > 0 ? exact : entries.filter((e) => e.id.startsWith(ref));
		if (!ref || matches.length === 0) {
			return failure(
				ref,
				"no arc with this id in the library index (run `library index`, or pass the path)",
			);
		}
		if (matches.length > 1) {
			return failure(ref, `ambiguous: ${matches.length} arcs match this id`);
		}
		entry = matches[0];
		path = entry.path;
	}
	const stats = await lstat(path).catch(() => undefined);
	if (!stats) return failure(ref, "no such file");
	if (!stats.isFile()) return failure(ref, "not a regular file");
	const located = await locate(path, roots);
	if (!located) {
		return failure(
			ref,
			"not a session in the sessions or holding folder (expected <folder>/<file>.jsonl)",
		);
	}
	entry ??= entries.find((e) => e.path === located.path);
	return { ...located, ref, ...(entry && { entry }) };
}

/**
 * The target's session id, read from its own header: a file without one is
 * not a session, and an index entry naming another id is stale (the ref
 * would act on the wrong arc).
 */
async function checkedSessionId(
	target: Target,
): Promise<string | ActionFailure> {
	const header = await readHeader(target.path);
	if (!header) {
		return failure(target.ref, "not a session file (no session header)");
	}
	if (target.entry && target.entry.id !== header.id) {
		return failure(
			target.ref,
			"the index is stale for this file; run `library index`",
		);
	}
	return header.id;
}

async function indexEntries(indexPath: string): Promise<LibraryEntry[]> {
	return (await readLibraryIndex(indexPath)).index?.entries ?? [];
}

// ─── appending from outside ─────────────────────────────────────────────

async function readExactly(
	handle: FileHandle,
	length: number,
	position: number,
): Promise<Buffer> {
	const buffer = Buffer.alloc(length);
	const { bytesRead } = await handle.read(buffer, 0, length, position);
	if (bytesRead !== length) {
		throw new Error(`short read at ${position}: ${bytesRead} of ${length}`);
	}
	return buffer;
}

/** The session header (the first line), or undefined when the file is not a session. */
async function readHeader(path: string): Promise<{ id: string } | undefined> {
	const handle = await open(path, "r");
	try {
		const { size } = await handle.stat();
		const chunks: Buffer[] = [];
		for (let at = 0; at < Math.min(size, HEADER_MAX_BYTES); at += READ_CHUNK) {
			const chunk = await readExactly(
				handle,
				Math.min(READ_CHUNK, size - at),
				at,
			);
			const newline = chunk.indexOf(0x0a);
			chunks.push(newline >= 0 ? chunk.subarray(0, newline) : chunk);
			if (newline >= 0) break;
		}
		// Decoded whole, so a character split across chunks survives.
		const header = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
			type?: unknown;
			id?: unknown;
		} | null;
		return header?.type === "session" && typeof header.id === "string"
			? { id: header.id }
			: undefined;
	} catch {
		return undefined;
	} finally {
		await handle.close();
	}
}

/** Where the line that ends just before `end` begins. */
async function lineStart(handle: FileHandle, end: number): Promise<number> {
	for (let pos = end; pos > 0; ) {
		const from = Math.max(0, pos - READ_CHUNK);
		const chunk = await readExactly(handle, pos - from, from);
		const newline = chunk.lastIndexOf(0x0a);
		if (newline >= 0) return from + newline + 1;
		pos = from;
	}
	return 0;
}

/**
 * The entry SessionManager would take as the leaf: the last line that
 * parses (a crash can leave a torn one), null when that is the header.
 * Scans back from the end, so memory follows the last line, not the file.
 */
async function findLeaf(
	path: string,
): Promise<{ parentId: string | null; endsWithNewline: boolean }> {
	const handle = await open(path, "r");
	try {
		const { size } = await handle.stat();
		const endsWithNewline =
			size === 0 || (await readExactly(handle, 1, size - 1))[0] === 0x0a;
		for (let end = size; end > 0; ) {
			const start = await lineStart(handle, end);
			const text = (await readExactly(handle, end - start, start)).toString(
				"utf8",
			);
			end = start - 1;
			if (!text.trim()) continue;
			let value: { type?: unknown; id?: unknown } | null;
			try {
				value = JSON.parse(text);
			} catch {
				continue;
			}
			if (typeof value !== "object" || value === null) continue;
			if (value.type === "session") break;
			return {
				parentId: typeof value.id === "string" ? value.id : null,
				endsWithNewline,
			};
		}
		return { parentId: null, endsWithNewline };
	} finally {
		await handle.close();
	}
}

/**
 * Appends one entry as the new leaf, the way SessionManager would: chained to
 * the current leaf, on a line of its own even after a torn last line. The id
 * is a full UUID, since the file's other ids are not read to avoid a clash.
 */
async function appendAsLeaf(
	path: string,
	build: (base: {
		id: string;
		parentId: string | null;
		timestamp: string;
	}) => Record<string, unknown>,
): Promise<void> {
	const { parentId, endsWithNewline } = await findLeaf(path);
	const entry = build({
		id: randomUUID(),
		parentId,
		timestamp: new Date().toISOString(),
	});
	await appendFile(
		path,
		`${endsWithNewline ? "" : "\n"}${JSON.stringify(entry)}\n`,
		"utf8",
	);
}

type Edit = { kind: "name"; name: string } | { kind: "note"; text: string };

async function editArc(
	ref: string,
	edit: Edit,
	options: LibraryPaths,
): Promise<ActionResult<EditedArc>> {
	const roots = rootsOf(options);
	const target = await resolveRef(
		ref,
		roots,
		await indexEntries(roots.indexPath),
	);
	if ("reason" in target)
		return { ok: [], failed: [target], indexWritten: true };
	if (target.root !== "sessions") {
		return {
			ok: [],
			failed: [failure(ref, "this arc is removed; restore it first")],
			indexWritten: true,
		};
	}
	const id = await checkedSessionId(target);
	if (typeof id !== "string")
		return { ok: [], failed: [id], indexWritten: true };
	const pid = await liveSessionPid(target.path);
	if (pid !== undefined) {
		return {
			ok: [],
			failed: [failure(ref, `open in a running session (pid ${pid})`)],
			indexWritten: true,
		};
	}

	// Stored trimmed, as the readers trim; an empty value clears the field.
	const value = (edit.kind === "name" ? edit.name : edit.text).trim();
	const before = await stat(target.path);
	await appendAsLeaf(target.path, (base) =>
		edit.kind === "name"
			? { type: "session_info", ...base, name: value }
			: {
					type: "custom",
					customType: LIBRARY_NOTE_TYPE,
					data: { text: value },
					...base,
				},
	);
	const after = await stat(target.path);

	const patched = await patchLibraryIndex(
		(entries) =>
			entries.map((entry) => {
				if (entry.path !== target.path) return entry;
				const { name: _name, note: _note, ...rest } = entry;
				const next: LibraryEntry = rest;
				const name = edit.kind === "name" ? value : entry.name;
				const note = edit.kind === "note" ? value : entry.note;
				if (name) next.name = name;
				if (note) next.note = note;
				// Advance the stamp only if the entry was current before the append;
				// a stale one keeps its old stamp so the next refresh re-reads it.
				if (
					entry.sizeBytes === before.size &&
					entry.mtimeMs === before.mtimeMs
				) {
					next.sizeBytes = after.size;
					next.mtimeMs = after.mtimeMs;
				}
				return next;
			}),
		roots,
	);
	return {
		ok: [{ ref, id, path: target.path }],
		failed: [],
		indexWritten: patched.written,
	};
}

/** Names an arc (a `session_info` entry, as /name writes); an empty name clears it. */
export function renameArc(
	ref: string,
	name: string,
	options: LibraryPaths = {},
): Promise<ActionResult<EditedArc>> {
	return editArc(ref, { kind: "name", name }, options);
}

/** Notes an arc (a `library-note` custom entry; the latest wins); empty text clears it. */
export function noteArc(
	ref: string,
	text: string,
	options: LibraryPaths = {},
): Promise<ActionResult<EditedArc>> {
	return editArc(ref, { kind: "note", text }, options);
}

// ─── moving arcs ────────────────────────────────────────────────────────

async function moveArcs(
	refs: readonly string[],
	direction: "remove" | "restore",
	options: LibraryPaths,
): Promise<ActionResult<MovedArc>> {
	const roots = rootsOf(options);
	const entries = await indexEntries(roots.indexPath);
	const ok: (MovedArc & { removedAt?: string })[] = [];
	const failed: ActionFailure[] = [];
	const from: RootName = direction === "remove" ? "sessions" : "removed";

	for (const ref of refs) {
		const target = await resolveRef(ref, roots, entries);
		if ("reason" in target) {
			failed.push(target);
			continue;
		}
		if (target.root !== from) {
			failed.push(
				failure(
					ref,
					direction === "remove" ? "already removed" : "not removed",
				),
			);
			continue;
		}
		const id = await checkedSessionId(target);
		if (typeof id !== "string") {
			failed.push(id);
			continue;
		}
		if (direction === "remove") {
			const pid = await liveSessionPid(target.path);
			if (pid !== undefined) {
				failed.push(failure(ref, `open in a running session (pid ${pid})`));
				continue;
			}
		}
		const destination = join(
			direction === "remove" ? roots.removedDir : roots.sessionsDir,
			target.folder,
			target.file,
		);
		// rename() would replace a file already there; never overwrite one.
		if (existsSync(destination)) {
			failed.push(
				failure(
					ref,
					direction === "remove"
						? `a removed copy is already held at ${destination}`
						: `a session already exists at ${destination}`,
				),
			);
			continue;
		}
		try {
			await mkdir(dirname(destination), { recursive: true });
			await rename(target.path, destination);
		} catch (error) {
			failed.push(
				failure(ref, error instanceof Error ? error.message : String(error)),
			);
			continue;
		}
		const sidecar = `${direction === "remove" ? destination : target.path}${REMOVED_SIDECAR_SUFFIX}`;
		let removedAt: string | undefined;
		if (direction === "remove") {
			removedAt = new Date().toISOString();
			// The move is done; without a sidecar the scan falls back to the
			// file's ctime, which the move just set, so a failed write is not fatal.
			await writeFile(sidecar, JSON.stringify({ at: removedAt }), "utf8").catch(
				() => {},
			);
		} else {
			await unlink(sidecar).catch(() => {});
		}
		ok.push({
			ref,
			id,
			from: target.path,
			to: destination,
			...(removedAt && { removedAt }),
		});
	}

	let indexWritten = true;
	if (ok.length > 0) {
		const moved = new Map(ok.map((m) => [m.from, m]));
		const patched = await patchLibraryIndex(
			(current) =>
				current.map((entry) => {
					const move = moved.get(entry.path);
					if (!move) return entry;
					const { removedAt: _held, ...rest } = entry;
					return {
						...rest,
						path: move.to,
						...(move.removedAt && { removedAt: move.removedAt }),
					};
				}),
			roots,
		);
		indexWritten = patched.written;
	}
	return {
		ok: ok.map(({ removedAt: _at, ...move }) => move),
		failed,
		indexWritten,
	};
}

/** Moves arcs into the holding folder; refuses a live one. Undo is `restoreArcs`. */
export function removeArcs(
	refs: readonly string[],
	options: LibraryPaths = {},
): Promise<ActionResult<MovedArc>> {
	return moveArcs(refs, "remove", options);
}

/** Moves held arcs back where they were; never over an existing file. */
export function restoreArcs(
	refs: readonly string[],
	options: LibraryPaths = {},
): Promise<ActionResult<MovedArc>> {
	return moveArcs(refs, "restore", options);
}

// ─── purging ────────────────────────────────────────────────────────────

export interface PurgeOptions extends LibraryPaths {
	/** Default DEFAULT_HOLD_DAYS. */
	olderThanDays?: number;
	now?: number;
	/** The Trash command; tests pass a stand-in. */
	trashCommand?: string;
}

function runTrash(
	command: string,
	paths: string[],
): Promise<{ error?: string }> {
	return new Promise((done) => {
		execFile(
			command,
			paths,
			{ timeout: TRASH_TIMEOUT_MS },
			(error, _stdout, stderr) => {
				if (!error) return done({});
				const detail = String(stderr).trim().split("\n")[0];
				done({ error: detail || error.message });
			},
		);
	});
}

/**
 * Moves arcs held longer than `olderThanDays` to the Trash. Reported done only
 * when the Trash command succeeded and the file left the holding folder; any
 * other outcome keeps the file (and its sidecar) where it is.
 */
export async function purgeRemoved(
	options: PurgeOptions = {},
): Promise<ActionResult<PurgedArc>> {
	const roots = rootsOf(options);
	const days = options.olderThanDays ?? DEFAULT_HOLD_DAYS;
	const cutoff = (options.now ?? Date.now()) - days * DAY_MS;
	const trashCommand = options.trashCommand ?? TRASH_COMMAND;
	const ok: PurgedArc[] = [];
	const failed: ActionFailure[] = [];

	for (const held of await listRemovedArcs(roots.removedDir)) {
		if (new Date(held.removedAt).getTime() > cutoff) continue;
		const sidecar = `${held.path}${REMOVED_SIDECAR_SUFFIX}`;
		const { error } = await runTrash(trashCommand, [
			held.path,
			...(existsSync(sidecar) ? [sidecar] : []),
		]);
		const stillHeld = existsSync(held.path);
		if (!error && !stillHeld) {
			ok.push(held);
		} else if (error) {
			failed.push(
				failure(
					held.path,
					stillHeld
						? `trash failed, kept: ${error}`
						: `trash failed (${error}) and the file is no longer in the holding folder`,
				),
			);
		} else {
			failed.push(
				failure(held.path, "trash reported success but the file is still held"),
			);
		}
	}

	let indexWritten = true;
	if (ok.length > 0) {
		const gone = new Set(ok.map((p) => p.path));
		indexWritten = (
			await patchLibraryIndex(
				(entries) => entries.filter((e) => !gone.has(e.path)),
				roots,
			)
		).written;
	}
	return { ok, failed, indexWritten };
}
