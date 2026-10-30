import { spawnSync } from "node:child_process";
import {
	appendFileSync,
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	filterLibraryEntries,
	handleLibraryCommand,
	parseLibraryArgs,
	runLibraryCommand,
} from "../src/cli/library-command.js";
import { ENV_AGENT_DIR } from "../src/config.js";
import {
	buildLibraryEntry,
	LIBRARY_NOTE_TYPE,
	type LibraryEntry,
	patchLibraryIndex,
	REMOVED_SIDECAR_SUFFIX,
	readLibraryIndex,
	refreshLibrary,
} from "../src/core/session-library.js";
import {
	clearSessionLive,
	LIVE_SUFFIX,
	liveSessionPid,
	markSessionLive,
	noteArc,
	purgeRemoved,
	removeArcs,
	renameArc,
	restoreArcs,
} from "../src/core/session-library-actions.js";
import { SessionManager } from "../src/core/session-manager.js";

const roots: string[] = [];
afterEach(() => {
	vi.restoreAllMocks();
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

/** A temporary agent root: `sessions/`, the holding folder beside it, and an index path. */
function workspace() {
	const root = mkdtempSync(join(tmpdir(), "ts-library-actions-"));
	roots.push(root);
	const sessionsDir = join(root, "sessions");
	mkdirSync(sessionsDir);
	return {
		root,
		removedDir: join(root, "sessions-removed"),
		paths: { sessionsDir, indexPath: join(root, "session-library.json") },
	};
}

/** A session the real SessionManager wrote, under `<sessionsDir>/--<project>--/`. */
function realSession(sessionsDir: string, project: string, ask: string) {
	const folder = join(sessionsDir, `--${project}--`);
	mkdirSync(folder, { recursive: true });
	const manager = SessionManager.create(`/tmp/${project}`, folder);
	manager.appendMessage({
		role: "user",
		content: [{ type: "text", text: ask }],
		timestamp: Date.now(),
	});
	manager.appendMessage(fauxAssistantMessage(fauxText("On it.")));
	const path = manager.getSessionFile();
	if (!path) throw new Error("expected a persisted session file");
	return {
		path,
		folder,
		id: manager.getSessionId(),
		leaf: manager.getLeafId(),
	};
}

/** A hand-written session with a chosen id. */
function plainSession(
	sessionsDir: string,
	project: string,
	id: string,
): string {
	const folder = join(sessionsDir, `--${project}--`);
	mkdirSync(folder, { recursive: true });
	const path = join(folder, `${id}.jsonl`);
	const lines = [
		{
			type: "session",
			version: 3,
			id,
			timestamp: "2026-10-30T05:00:00.000Z",
			cwd: `/tmp/${project}`,
		},
		{
			type: "message",
			id: `${id}-m1`,
			parentId: null,
			timestamp: "2026-10-30T06:00:00.000Z",
			message: {
				role: "user",
				content: [{ type: "text", text: `Work on ${id}` }],
				timestamp: Date.UTC(2026, 9, 30, 6),
			},
		},
	];
	writeFileSync(path, `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`);
	return path;
}

const lastLine = (path: string) =>
	JSON.parse(readFileSync(path, "utf8").trimEnd().split("\n").at(-1) as string);

async function indexEntry(indexPath: string, path: string) {
	return (await readLibraryIndex(indexPath)).index?.entries.find(
		(e) => e.path === path,
	);
}

/** A stand-in for /usr/bin/trash, so no test touches Chief's Trash. */
function trashScript(root: string, name: string, body: string): string {
	const path = join(root, name);
	writeFileSync(path, `#!/bin/sh\n${body}\n`);
	chmodSync(path, 0o755);
	return path;
}

/** A pid that belonged to a process that has exited. */
const deadPid = () => spawnSync("true").pid as number;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("library actions · rename and note", () => {
	it("names and notes an arc as entries on its leaf, which SessionManager and a rebuild read back", async () => {
		const { paths } = workspace();
		const s = realSession(
			paths.sessionsDir,
			"p",
			"Find the scroll bug in the plan card",
		);
		await refreshLibrary(paths);

		expect(await renameArc(s.path, "  Scroll bug  ", paths)).toEqual({
			ok: [{ ref: s.path, id: s.id, path: s.path }],
			failed: [],
			indexWritten: true,
		});
		const named = lastLine(s.path);
		expect(named).toMatchObject({
			type: "session_info",
			name: "Scroll bug",
			parentId: s.leaf,
		});
		expect(named.id).toMatch(UUID);

		// By id prefix this time.
		expect(
			(await noteArc(s.id.slice(0, 8), "Root cause: mode 1003", paths)).ok,
		).toHaveLength(1);
		const noted = lastLine(s.path);
		expect(noted).toMatchObject({
			type: "custom",
			customType: LIBRARY_NOTE_TYPE,
			data: { text: "Root cause: mode 1003" },
			parentId: named.id,
		});

		const reopened = SessionManager.open(s.path, s.folder);
		expect(reopened.getSessionName()).toBe("Scroll bug");
		expect(reopened.getLeafId()).toBe(noted.id);

		// The patched entry is exactly what a rebuild produces, so refresh reuses it.
		const patched = await indexEntry(paths.indexPath, s.path);
		expect(patched).toEqual(await buildLibraryEntry(s.path));
		expect(patched).toMatchObject({
			name: "Scroll bug",
			note: "Root cause: mode 1003",
		});
		expect(await refreshLibrary(paths)).toMatchObject({ built: 0, reused: 1 });

		await renameArc(s.id, "", paths);
		const cleared = await indexEntry(paths.indexPath, s.path);
		expect(cleared?.name).toBeUndefined();
		expect(cleared?.note).toBe("Root cause: mode 1003");
		expect(cleared).toEqual(await buildLibraryEntry(s.path));
	});

	it("appends after a torn last line on a line of its own, chained to the last whole entry", async () => {
		const { paths } = workspace();
		const s = realSession(paths.sessionsDir, "p", "Survive a crash mid-write");
		const torn = '{"type":"message","id":"torn","parentId":';
		appendFileSync(s.path, torn);

		expect((await renameArc(s.path, "After a crash", paths)).ok).toHaveLength(
			1,
		);
		const raw = readFileSync(s.path, "utf8").trimEnd().split("\n");
		expect(raw.at(-2)).toBe(torn);
		expect(JSON.parse(raw.at(-1) as string)).toMatchObject({
			type: "session_info",
			parentId: s.leaf,
		});
		expect(SessionManager.open(s.path, s.folder).getSessionName()).toBe(
			"After a crash",
		);
	});

	it("refuses a live session, and lets a dead holder's marker go", async () => {
		const { paths } = workspace();
		const s = realSession(paths.sessionsDir, "p", "Arc open in a running TUI");
		await refreshLibrary(paths);
		const before = readFileSync(s.path, "utf8");

		await markSessionLive(s.path);
		expect(await liveSessionPid(s.path)).toBe(process.pid);
		for (const result of [
			await renameArc(s.path, "Nope", paths),
			await noteArc(s.path, "Nope", paths),
			await removeArcs([s.path], paths),
		]) {
			expect(result.ok).toEqual([]);
			expect(result.failed[0]?.reason).toBe(
				`open in a running session (pid ${process.pid})`,
			);
		}
		expect(readFileSync(s.path, "utf8")).toBe(before);

		// Only the writer clears its marker.
		await clearSessionLive(s.path, process.pid + 1);
		expect(existsSync(`${s.path}${LIVE_SUFFIX}`)).toBe(true);
		const dead = deadPid();
		await markSessionLive(s.path, dead);
		expect(await liveSessionPid(s.path)).toBeUndefined();
		expect((await renameArc(s.path, "Now it can", paths)).ok).toHaveLength(1);
		await clearSessionLive(s.path, dead);
		expect(existsSync(`${s.path}${LIVE_SUFFIX}`)).toBe(false);
	});

	it("still changes the file without an index, and says the index was not updated", async () => {
		const { paths } = workspace();
		const s = realSession(paths.sessionsDir, "p", "No index yet");
		expect(await renameArc(s.path, "Named early", paths)).toMatchObject({
			ok: [{ id: s.id }],
			indexWritten: false,
		});
		expect(existsSync(paths.indexPath)).toBe(false);
		expect(lastLine(s.path).name).toBe("Named early");
	});
});

describe("library actions · refs", () => {
	it("acts only on a regular <folder>/<file>.jsonl inside the library's folders", async () => {
		const { root, paths } = workspace();
		const elsewhere = join(root, "elsewhere");
		mkdirSync(elsewhere);
		const outside = join(elsewhere, "x.jsonl");
		writeFileSync(
			outside,
			`${JSON.stringify({ type: "session", id: "outside" })}\n`,
		);
		const outsideBefore = readFileSync(outside, "utf8");
		const inside = realSession(paths.sessionsDir, "p", "A real arc");

		const symlinkedFile = join(inside.folder, "link.jsonl");
		symlinkSync(outside, symlinkedFile);
		symlinkSync(elsewhere, join(paths.sessionsDir, "--linked--"));
		mkdirSync(join(paths.sessionsDir, "a", "b"), { recursive: true });
		writeFileSync(join(paths.sessionsDir, "a", "b", "deep.jsonl"), "{}\n");
		const notASession = join(inside.folder, "notes.jsonl");
		writeFileSync(notASession, '{"hello":1}\n');

		const reasons = async (ref: string) =>
			(await renameArc(ref, "x", paths)).failed.map((f) => f.reason);
		const notInside =
			"not a session in the sessions or holding folder (expected <folder>/<file>.jsonl)";
		expect(await reasons(outside)).toEqual([notInside]);
		expect(
			await reasons(join(inside.folder, "..", "..", "elsewhere", "x.jsonl")),
		).toEqual([notInside]);
		expect(
			await reasons(join(paths.sessionsDir, "--linked--", "x.jsonl")),
		).toEqual([notInside]);
		expect(
			await reasons(join(paths.sessionsDir, "a", "b", "deep.jsonl")),
		).toEqual([notInside]);
		expect(await reasons(symlinkedFile)).toEqual(["not a regular file"]);
		expect(await reasons(join(inside.folder, "missing.jsonl"))).toEqual([
			"no such file",
		]);
		expect(await reasons(notASession)).toEqual([
			"not a session file (no session header)",
		]);
		expect(readFileSync(outside, "utf8")).toBe(outsideBefore);
		expect(
			(
				await removeArcs(
					[join(paths.sessionsDir, "--linked--", "x.jsonl")],
					paths,
				)
			).failed,
		).toHaveLength(1);
		expect(existsSync(outside)).toBe(true);
	});

	it("resolves ids through the index: exact, a unique prefix, never an ambiguous or stale one", async () => {
		const { paths } = workspace();
		const one = plainSession(paths.sessionsDir, "p", "arc-alpha-1");
		plainSession(paths.sessionsDir, "p", "arc-alpha-2");
		await refreshLibrary(paths);

		const reason = async (ref: string) =>
			(await renameArc(ref, "x", paths)).failed[0]?.reason;
		expect(await reason("arc-alpha")).toBe("ambiguous: 2 arcs match this id");
		expect(await reason("arc-beta")).toMatch(/^no arc with this id/);
		expect((await renameArc("arc-alpha-1", "Exact", paths)).ok[0]?.path).toBe(
			one,
		);
		expect(
			(await renameArc("arc-alpha-", "Still ambiguous", paths)).ok,
		).toEqual([]);

		// An index entry naming another id than the file's header is stale: refuse.
		await patchLibraryIndex(
			(entries) =>
				entries.map((e) => (e.path === one ? { ...e, id: "ghost" } : e)),
			paths,
		);
		expect(await reason("ghost")).toBe(
			"the index is stale for this file; run `library index`",
		);
		expect((await removeArcs(["ghost"], paths)).failed[0]?.reason).toMatch(
			/stale/,
		);
		expect(existsSync(one)).toBe(true);
	});
});

describe("library actions · remove, restore, purge", () => {
	it("removes into the holding folder and restores, never over an existing file", async () => {
		const { removedDir, paths } = workspace();
		const a = realSession(paths.sessionsDir, "p", "Arc a about the sidebar");
		const b = realSession(paths.sessionsDir, "p", "Arc b about the sidecar");
		await refreshLibrary(paths);
		const heldA = join(removedDir, "--p--", basename(a.path));
		const heldB = join(removedDir, "--p--", basename(b.path));

		const removed = await removeArcs([a.id, b.path], paths);
		expect(removed).toEqual({
			ok: [
				{ ref: a.id, id: a.id, from: a.path, to: heldA },
				{ ref: b.path, id: b.id, from: b.path, to: heldB },
			],
			failed: [],
			indexWritten: true,
		});
		expect([existsSync(a.path), existsSync(b.path)]).toEqual([false, false]);
		const at = JSON.parse(
			readFileSync(`${heldA}${REMOVED_SIDECAR_SUFFIX}`, "utf8"),
		).at;
		expect(new Date(at).getTime()).toBeGreaterThan(Date.now() - 60_000);
		expect(await indexEntry(paths.indexPath, heldA)).toMatchObject({
			id: a.id,
			removedAt: at,
		});

		// A refresh finds them in the holding folder, unchanged, and keeps them marked.
		expect(await refreshLibrary(paths)).toMatchObject({
			built: 0,
			reused: 2,
			dropped: 0,
		});
		expect((await indexEntry(paths.indexPath, heldA))?.removedAt).toBe(at);

		expect((await restoreArcs([a.id], paths)).ok).toEqual([
			{ ref: a.id, id: a.id, from: heldA, to: a.path },
		]);
		expect(existsSync(a.path)).toBe(true);
		expect(existsSync(`${heldA}${REMOVED_SIDECAR_SUFFIX}`)).toBe(false);
		expect(
			(await indexEntry(paths.indexPath, a.path))?.removedAt,
		).toBeUndefined();

		// Something new took b's place: restoring b must not replace it.
		writeFileSync(b.path, "occupied\n");
		expect((await restoreArcs([b.id], paths)).failed[0]?.reason).toBe(
			`a session already exists at ${b.path}`,
		);
		expect(readFileSync(b.path, "utf8")).toBe("occupied\n");
		expect(existsSync(heldB)).toBe(true);

		expect((await removeArcs([heldB], paths)).failed[0]?.reason).toBe(
			"already removed",
		);
		expect((await restoreArcs([a.id], paths)).failed[0]?.reason).toBe(
			"not removed",
		);

		// Nor may removing replace a copy already held.
		writeFileSync(heldA, "held copy\n");
		expect((await removeArcs([a.id], paths)).failed[0]?.reason).toBe(
			`a removed copy is already held at ${heldA}`,
		);
		expect(existsSync(a.path)).toBe(true);
		expect(readFileSync(heldA, "utf8")).toBe("held copy\n");
	});

	it("purges only arcs held past the limit, and keeps any the Trash does not take", async () => {
		const { root, removedDir, paths } = workspace();
		const old1 = realSession(paths.sessionsDir, "p", "An old arc to purge");
		const old2 = realSession(paths.sessionsDir, "q", "Another old arc");
		const young = realSession(paths.sessionsDir, "p", "Removed just now");
		await refreshLibrary(paths);
		const held = (await removeArcs([old1.id, old2.id, young.id], paths)).ok.map(
			(m) => m.to,
		);
		expect(held).toHaveLength(3);
		const longAgo = new Date(
			Date.now() - 40 * 24 * 60 * 60 * 1000,
		).toISOString();
		for (const path of held.slice(0, 2)) {
			writeFileSync(
				`${path}${REMOVED_SIDECAR_SUFFIX}`,
				JSON.stringify({ at: longAgo }),
			);
		}

		const refusing = trashScript(
			root,
			"trash-refuses",
			'echo "no Trash here" >&2\nexit 1',
		);
		const failed = await purgeRemoved({ ...paths, trashCommand: refusing });
		expect(failed.ok).toEqual([]);
		expect(failed.failed.map((f) => f.reason)).toEqual([
			"trash failed, kept: no Trash here",
			"trash failed, kept: no Trash here",
		]);
		for (const path of held) {
			expect(existsSync(path)).toBe(true);
			expect(existsSync(`${path}${REMOVED_SIDECAR_SUFFIX}`)).toBe(true);
		}

		const lying = trashScript(root, "trash-lies", "exit 0");
		expect(
			(await purgeRemoved({ ...paths, trashCommand: lying })).failed[0]?.reason,
		).toBe("trash reported success but the file is still held");

		const trashDir = join(root, "Trash");
		mkdirSync(trashDir);
		const moving = trashScript(
			root,
			"trash-moves",
			`mv -- "$@" "${trashDir}/"`,
		);
		const purged = await purgeRemoved({ ...paths, trashCommand: moving });
		expect(purged.failed).toEqual([]);
		expect(purged.ok.map((p) => p.path).sort()).toEqual(
			held.slice(0, 2).sort(),
		);
		expect(purged.indexWritten).toBe(true);
		expect(readdirSync(trashDir).sort()).toEqual(
			held
				.slice(0, 2)
				.flatMap((p) => [
					basename(p),
					`${basename(p)}${REMOVED_SIDECAR_SUFFIX}`,
				])
				.sort(),
		);
		expect(existsSync(held[2] as string)).toBe(true);
		const remaining = (
			await readLibraryIndex(paths.indexPath)
		).index?.entries.map((e) => e.path);
		expect(remaining).toEqual([held[2]]);
		expect(dirname(held[2] as string)).toBe(join(removedDir, "--p--"));
	});

	it("patches only an existing, valid index", async () => {
		const { paths } = workspace();
		const keep = (entries: LibraryEntry[]) => entries;
		expect(await patchLibraryIndex(keep, paths)).toEqual({
			written: false,
			problem: "missing",
		});
		expect(existsSync(paths.indexPath)).toBe(false);
		writeFileSync(paths.indexPath, "{ not json");
		expect(await patchLibraryIndex(keep, paths)).toEqual({
			written: false,
			problem: "corrupt",
		});
		expect(readFileSync(paths.indexPath, "utf8")).toBe("{ not json");
	});
});

describe("library CLI", () => {
	it("parses each verb, and turns a bad command line into a usage error", () => {
		expect(parseLibraryArgs([])).toEqual({ verb: "help" });
		expect(parseLibraryArgs(["index", "--full", "--json"])).toEqual({
			verb: "index",
			full: true,
			json: true,
		});
		expect(parseLibraryArgs(["rename", "abc", "Scroll", "bug"])).toEqual({
			verb: "rename",
			ref: "abc",
			text: "Scroll bug",
			json: false,
		});
		expect(
			parseLibraryArgs(["note", "abc", "--", "--not-a-flag"]),
		).toMatchObject({ text: "--not-a-flag" });
		expect(parseLibraryArgs(["rename", "abc", ""])).toMatchObject({ text: "" });
		expect(parseLibraryArgs(["remove", "a", "b"])).toMatchObject({
			refs: ["a", "b"],
		});
		expect(parseLibraryArgs(["purge"])).toMatchObject({ olderThanDays: 30 });
		expect(parseLibraryArgs(["purge", "--older-than", "7d"])).toMatchObject({
			olderThanDays: 7,
		});
		expect(
			parseLibraryArgs(["list", "--kind", "greeting", "--query", "sidebar"]),
		).toMatchObject({
			kind: "greeting",
			query: "sidebar",
			removed: false,
		});
		for (const bad of [
			["frobnicate"],
			["rename", "abc"],
			["remove"],
			["purge", "--older-than", "7"],
			["purge", "--older-than"],
			["list", "--kind", "nope"],
			["list", "--bogus"],
			["index", "extra"],
		]) {
			expect(typeof parseLibraryArgs(bad)).toBe("string");
		}
	});

	it("filters by phrase, project, kind and removal", () => {
		const entry = (over: Partial<LibraryEntry>): LibraryEntry => ({
			id: "x",
			path: "/x",
			cwd: "/tmp/p",
			project: "p",
			created: "",
			modified: "",
			sizeBytes: 0,
			mtimeMs: 0,
			prompts: 1,
			messages: 2,
			kind: "arc",
			recall: { files: [] },
			searchText: "",
			...over,
		});
		const entries = [
			entry({ id: "named", name: "Scroll Bug" }),
			entry({ id: "noted", note: "about the SIDEBAR", project: "q" }),
			entry({ id: "hi", kind: "greeting", searchText: "hey" }),
			entry({
				id: "gone",
				name: "scroll",
				removedAt: "2026-10-30T00:00:00.000Z",
			}),
		];
		const ids = (filter: Parameters<typeof filterLibraryEntries>[1]) =>
			filterLibraryEntries(entries, filter).map((e) => e.id);
		expect(ids({ query: "scroll" })).toEqual(["named"]);
		expect(ids({ query: "sidebar" })).toEqual(["noted"]);
		expect(ids({ project: "q" })).toEqual(["noted"]);
		expect(ids({ kind: "greeting" })).toEqual(["hi"]);
		expect(ids({ removed: true })).toEqual(["gone"]);
	});

	it("runs end to end against the agent folder, with JSON on stdout", async () => {
		const { root } = workspace();
		const previous = process.env[ENV_AGENT_DIR];
		process.env[ENV_AGENT_DIR] = root;
		const out: string[] = [];
		vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
			out.push(String(chunk));
			return true;
		});
		vi.spyOn(process.stderr, "write").mockImplementation(() => true);
		vi.spyOn(console, "error").mockImplementation(() => {});
		const run = async (...args: string[]) => {
			out.length = 0;
			const command = parseLibraryArgs(args);
			if (typeof command === "string") throw new Error(command);
			const code = await runLibraryCommand(command);
			return { code, json: out.length ? JSON.parse(out.join("")) : undefined };
		};
		try {
			const s = realSession(join(root, "sessions"), "p", "An arc for the CLI");
			expect(await run("index", "--json")).toMatchObject({
				code: 0,
				json: { total: 1, written: true },
			});
			expect(
				(await run("list", "--json")).json.entries.map(
					(e: LibraryEntry) => e.id,
				),
			).toEqual([s.id]);
			expect((await run("rename", s.id, "Via the CLI", "--json")).code).toBe(0);
			expect((await run("remove", s.id, "--json")).json.ok[0].to).toBe(
				join(root, "sessions-removed", "--p--", basename(s.path)),
			);
			expect((await run("list", "--json")).json.entries).toEqual([]);
			expect(
				(await run("list", "--removed", "--json")).json.entries[0],
			).toMatchObject({
				id: s.id,
				name: "Via the CLI",
			});
			expect((await run("restore", s.id, "--json")).code).toBe(0);
			expect(existsSync(s.path)).toBe(true);
			expect((await run("rename", "no-such-arc", "x", "--json")).code).toBe(1);
			expect((await run("purge", "--json")).json).toEqual({
				ok: [],
				failed: [],
				indexWritten: true,
			});
		} finally {
			if (previous === undefined) delete process.env[ENV_AGENT_DIR];
			else process.env[ENV_AGENT_DIR] = previous;
		}
	});

	it("leaves every other command line to the rest of main", async () => {
		expect(await handleLibraryCommand(["--help"])).toBe(false);
		expect(await handleLibraryCommand(["install", "npm:x"])).toBe(false);
	});
});
