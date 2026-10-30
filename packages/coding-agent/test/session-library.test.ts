import {
	appendFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	unlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it } from "vitest";
import {
	buildLibraryEntry,
	classifyArc,
	isGreeting,
	LIBRARY_NOTE_TYPE,
	LIBRARY_VERSION,
	type LibraryEntry,
	mergeEntries,
	readLibraryIndex,
	refreshLibrary,
	updateLibraryEntry,
	withLibraryLock,
} from "../src/core/session-library.js";
import { SessionManager } from "../src/core/session-manager.js";

const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

/** A temporary agent root: `sessions/` (one folder per project) and an index path. */
function workspace() {
	const root = mkdtempSync(join(tmpdir(), "ts-library-"));
	roots.push(root);
	const sessionsDir = join(root, "sessions");
	mkdirSync(sessionsDir);
	return { root, sessionsDir, indexPath: join(root, "session-library.json") };
}

let ids = 0;
const header = (cwd: string) => ({
	type: "session",
	version: 3,
	id: `session-${++ids}`,
	timestamp: "2026-10-30T05:00:00.000Z",
	cwd,
});
const user = (text: string, at = Date.UTC(2026, 9, 30, 6)) => ({
	type: "message",
	message: { role: "user", content: [{ type: "text", text }], timestamp: at },
});
const reply = (text: string, at = Date.UTC(2026, 9, 30, 6, 1)) => ({
	type: "message",
	message: {
		role: "assistant",
		content: [{ type: "text", text }],
		timestamp: at,
	},
});

/** Writes a session file under `<sessionsDir>/<project>/`. */
function session(
	sessionsDir: string,
	project: string,
	name: string,
	entries: unknown[],
	cwd = `/Users/lesz/Developer/${project}`,
): string {
	const folder = join(sessionsDir, `--${project}--`);
	mkdirSync(folder, { recursive: true });
	const path = join(folder, `${name}.jsonl`);
	writeFileSync(
		path,
		`${[header(cwd), ...entries].map((e) => JSON.stringify(e)).join("\n")}\n`,
	);
	return path;
}

describe("session library · what an arc holds", () => {
	it("knows a greeting by its words, not its length", () => {
		for (const text of ["Hey", "Hey, Chief", "hi there", "Good morning!", "yo"])
			expect(isGreeting(text)).toBe(true);
		for (const text of [
			"Hey, fix the footer",
			"ok thanks",
			"Hey chief good morning there",
			"",
		])
			expect(isGreeting(text)).toBe(false);
	});

	it("classifies by content: empty, command-only, greeting, arc", () => {
		expect(classifyArc(0, true, undefined)).toBe("empty");
		expect(classifyArc(0, true, "wake-up")).toBe("command-only");
		expect(classifyArc(1, true, undefined)).toBe("greeting");
		expect(classifyArc(2, true, undefined)).toBe("greeting");
		expect(classifyArc(3, true, undefined)).toBe("arc");
		expect(classifyArc(1, false, undefined)).toBe("arc");
		// A wake-up that went on to change files did work: never offered for removal.
		expect(classifyArc(0, true, "wake-up", 2)).toBe("arc");
		expect(classifyArc(1, true, undefined, 1)).toBe("arc");
	});
});

describe("session library · reading one session", () => {
	it("recalls the goal with its source, the last exchange, name and note", async () => {
		const { sessionsDir } = workspace();
		const path = session(sessionsDir, "Twin-Sparrow", "a", [
			user("Hey"),
			reply("Hello, Chief."),
			user("Create a structured plan on critical thinking in the Age of AI"),
			reply("Here's the plan.\nPhase 1 …", Date.UTC(2026, 9, 30, 7)),
			{ type: "session_info", name: "Critical thinking" },
			{
				type: "custom",
				customType: LIBRARY_NOTE_TYPE,
				data: { text: "draft" },
			},
			{
				type: "custom",
				customType: LIBRARY_NOTE_TYPE,
				data: { text: " Read Phase 1 first. " },
			},
			"{ not json",
		]);
		const entry = (await buildLibraryEntry(path)) as LibraryEntry;
		expect(entry).toMatchObject({
			path,
			cwd: "/Users/lesz/Developer/Twin-Sparrow",
			project: "Twin-Sparrow",
			name: "Critical thinking",
			note: "Read Phase 1 first.",
			prompts: 2,
			kind: "arc",
			created: "2026-10-30T05:00:00.000Z",
			modified: "2026-10-30T07:00:00.000Z",
			recall: {
				goal: "Create a structured plan on critical thinking in the Age of AI",
				goalSource: "first-prompt",
				lastReply: "Here's the plan.",
				files: [],
			},
		});
		expect(entry.searchText).toBe(
			"Hey\nCreate a structured plan on critical thinking in the Age of AI",
		);
	});

	it("takes a compaction's goal, and names a command-opened arc by its command", async () => {
		const { sessionsDir } = workspace();
		const compacted = session(sessionsDir, "x", "c", [
			user("hey"),
			{ type: "compaction", summary: "## Goal\nShip the calibration sheet.\n" },
		]);
		expect((await buildLibraryEntry(compacted))?.recall).toMatchObject({
			goal: "Ship the calibration sheet.",
			goalSource: "compaction",
		});
		const woken = session(sessionsDir, "x", "w", [
			{
				type: "custom_message",
				customType: "wake-up",
				content: "…",
				display: false,
			},
			reply("Awake."),
		]);
		const entry = await buildLibraryEntry(woken);
		expect(entry?.kind).toBe("command-only");
		expect(entry?.recall).toMatchObject({
			goal: "/wake-up",
			goalSource: "opening-command",
		});
		expect(
			(
				await buildLibraryEntry(
					session(sessionsDir, "x", "g", [user("Hey, Chief"), reply("Hi.")]),
				)
			)?.kind,
		).toBe("greeting");
		expect(
			(await buildLibraryEntry(session(sessionsDir, "x", "e", [])))?.kind,
		).toBe("empty");
	});

	it("reads a file the real SessionManager wrote", async () => {
		const { sessionsDir } = workspace();
		const folder = join(sessionsDir, "--real--");
		mkdirSync(folder);
		const manager = SessionManager.create("/tmp/real-project", folder);
		manager.appendMessage({
			role: "user",
			content: [{ type: "text", text: "Find the scroll bug in the plan card" }],
			timestamp: Date.now(),
		});
		manager.appendMessage(
			fauxAssistantMessage(fauxText("It is mouse mode 1003.")),
		);
		manager.appendSessionInfo("Scroll bug");
		const file = manager.getSessionFile();
		if (!file) throw new Error("expected a persisted session file");
		const entry = await buildLibraryEntry(file);
		expect(entry).toMatchObject({
			cwd: "/tmp/real-project",
			project: "real-project",
			name: "Scroll bug",
			kind: "arc",
			recall: {
				goal: "Find the scroll bug in the plan card",
				lastReply: "It is mouse mode 1003.",
			},
		});
		expect(entry?.id).toBe(manager.getSessionId());
	});

	it("streams a large session and still reads its tail", async () => {
		const { sessionsDir } = workspace();
		const path = session(sessionsDir, "big", "huge", [
			user("Render the shader foam pass"),
		]);
		const blob = "x".repeat(4 * 1024 * 1024);
		for (let i = 0; i < 5; i++)
			appendFileSync(path, `${JSON.stringify(reply(blob))}\n`);
		appendFileSync(path, `${JSON.stringify(user("Hold the horizon still"))}\n`);
		appendFileSync(path, `${JSON.stringify(reply("Horizon fixed in v7."))}\n`);
		const entry = await buildLibraryEntry(path);
		expect(entry?.sizeBytes).toBeGreaterThan(20 * 1024 * 1024);
		expect(entry?.recall).toMatchObject({
			goal: "Render the shader foam pass",
			lastAsk: "Hold the horizon still",
			lastReply: "Horizon fixed in v7.",
		});
	});

	it("skips large foreign custom entries but still reads a large note", async () => {
		const { sessionsDir } = workspace();
		const ledger = "y".repeat(400 * 1024);
		const path = session(sessionsDir, "p", "ledger", [
			user("An arc with a big extension ledger"),
			{ type: "custom", customType: "shadow-ledger.v1", data: { ledger } },
			{
				type: "custom",
				customType: LIBRARY_NOTE_TYPE,
				data: { text: `keep ${"z".repeat(300 * 1024)}` },
			},
			reply("Done."),
		]);
		const entry = await buildLibraryEntry(path);
		expect(entry?.note?.startsWith("keep ")).toBe(true);
		expect(entry?.recall.lastReply).toBe("Done.");
	});

	it("is not fooled by a file that is not a session", async () => {
		const { sessionsDir } = workspace();
		const folder = join(sessionsDir, "--x--");
		mkdirSync(folder);
		const path = join(folder, "notes.jsonl");
		writeFileSync(path, `${JSON.stringify(user("not a header"))}\n`);
		expect(await buildLibraryEntry(path)).toBeNull();
		await expect(
			buildLibraryEntry(join(folder, "gone.jsonl")),
		).rejects.toThrow();
	});
});

describe("session library · the index", () => {
	it("builds, then reuses unchanged files, rebuilds changed ones and drops vanished ones", async () => {
		const { sessionsDir, indexPath } = workspace();
		const a = session(sessionsDir, "p", "a", [
			user("First arc about the footer"),
		]);
		const b = session(sessionsDir, "p", "b", [
			user("Second arc about the banner"),
		]);
		const c = session(sessionsDir, "q", "c", [user("Hey")]);

		const first = await refreshLibrary({ sessionsDir, indexPath });
		expect(first).toMatchObject({
			total: 3,
			built: 3,
			reused: 0,
			dropped: 0,
			written: true,
		});
		const { index } = await readLibraryIndex(indexPath);
		expect(index?.version).toBe(LIBRARY_VERSION);
		expect(index?.entries.map((e) => e.path).sort()).toEqual([a, b, c].sort());

		expect(await refreshLibrary({ sessionsDir, indexPath })).toMatchObject({
			built: 0,
			reused: 3,
		});

		appendFileSync(
			b,
			`${JSON.stringify(user("And the threads", Date.UTC(2026, 9, 30, 9)))}\n`,
		);
		unlinkSync(c);
		const third = await refreshLibrary({ sessionsDir, indexPath });
		expect(third).toMatchObject({
			total: 2,
			built: 1,
			reused: 1,
			dropped: 1,
			written: true,
		});
		const after = (await readLibraryIndex(indexPath)).index?.entries ?? [];
		expect(after.map((e) => e.path)).toEqual([b, a]); // newest first
		expect(after[0]?.searchText).toContain("And the threads");
		expect(existsSync(`${indexPath}.lock`)).toBe(false);
	});

	it("rebuilds a corrupt index, refuses to overwrite a newer one, and drops malformed entries", async () => {
		const { sessionsDir, indexPath } = workspace();
		session(sessionsDir, "p", "a", [user("An arc about the composer")]);

		writeFileSync(indexPath, "{ broken");
		expect((await readLibraryIndex(indexPath)).problem).toBe("corrupt");
		expect((await refreshLibrary({ sessionsDir, indexPath })).written).toBe(
			true,
		);
		expect((await readLibraryIndex(indexPath)).index?.entries).toHaveLength(1);

		const good = JSON.parse(readFileSync(indexPath, "utf8"));
		good.entries.push({ path: 42 });
		writeFileSync(indexPath, JSON.stringify(good));
		expect((await readLibraryIndex(indexPath)).index?.entries).toHaveLength(1);

		const newer = JSON.stringify({ version: LIBRARY_VERSION + 1, entries: [] });
		writeFileSync(indexPath, newer);
		const result = await refreshLibrary({ sessionsDir, indexPath });
		expect(result).toMatchObject({ written: false, problem: "newer" });
		expect(readFileSync(indexPath, "utf8")).toBe(newer);
	});

	it("breaks a dead holder's lock, but waits out a live one and gives up without writing", async () => {
		const { sessionsDir, indexPath } = workspace();
		session(sessionsDir, "p", "a", [user("An arc about locks and writers")]);
		const lockPath = `${indexPath}.lock`;

		writeFileSync(
			lockPath,
			JSON.stringify({ pid: 2_147_483_000, token: "dead" }),
		);
		expect((await refreshLibrary({ sessionsDir, indexPath })).written).toBe(
			true,
		);
		expect(existsSync(lockPath)).toBe(false);

		writeFileSync(
			lockPath,
			JSON.stringify({ pid: process.pid, token: "live" }),
		);
		// `full` makes each refresh need a write; an unchanged one would not take the lock.
		const busy = await refreshLibrary({
			sessionsDir,
			indexPath,
			full: true,
			lockTimeoutMs: 80,
		});
		expect(busy.written).toBe(false);
		expect(readFileSync(lockPath, "utf8")).toContain("live");

		// An old lock is stale whoever holds it.
		const old = (Date.now() - 60_000) / 1000;
		utimesSync(lockPath, old, old);
		expect(
			(await refreshLibrary({ sessionsDir, indexPath, full: true })).written,
		).toBe(true);
		expect(existsSync(lockPath)).toBe(false);
	});

	it("converges when several writers run at once", async () => {
		const { sessionsDir, indexPath } = workspace();
		const paths = Array.from({ length: 12 }, (_, i) =>
			session(sessionsDir, `p${i % 3}`, `s${i}`, [
				user(`Arc number ${i} about something real`),
			]),
		);
		const late = paths[5] as string;
		await Promise.all([
			refreshLibrary({ sessionsDir, indexPath, lockTimeoutMs: 5000 }),
			refreshLibrary({
				sessionsDir,
				indexPath,
				lockTimeoutMs: 5000,
				full: true,
			}),
			(async () => {
				appendFileSync(
					late,
					`${JSON.stringify(user("A later turn on arc five", Date.UTC(2026, 9, 31)))}\n`,
				);
				await updateLibraryEntry(late, { indexPath, lockTimeoutMs: 5000 });
			})(),
		]);
		await refreshLibrary({ sessionsDir, indexPath });
		const entries = (await readLibraryIndex(indexPath)).index?.entries ?? [];
		expect(entries.map((e) => e.path).sort()).toEqual([...paths].sort());
		expect(entries.find((e) => e.path === late)?.searchText).toContain(
			"A later turn on arc five",
		);
		expect(existsSync(`${indexPath}.lock`)).toBe(false);
	});

	it("updates one session without touching the others, and never resurrects a deleted one", async () => {
		const { sessionsDir, indexPath } = workspace();
		const a = session(sessionsDir, "p", "a", [user("Arc a about the sidebar")]);
		const b = session(sessionsDir, "p", "b", [user("Arc b about the sidecar")]);
		await refreshLibrary({ sessionsDir, indexPath });
		const before = (await readLibraryIndex(indexPath)).index?.entries.find(
			(e) => e.path === b,
		);

		appendFileSync(
			a,
			`${JSON.stringify({ type: "session_info", name: "Sidebar" })}\n`,
		);
		expect(await updateLibraryEntry(a, { indexPath })).toEqual({
			written: true,
		});
		const entries = (await readLibraryIndex(indexPath)).index?.entries ?? [];
		expect(entries.find((e) => e.path === a)?.name).toBe("Sidebar");
		expect(entries.find((e) => e.path === b)).toEqual(before);

		unlinkSync(a);
		await updateLibraryEntry(a, { indexPath });
		expect(
			(await readLibraryIndex(indexPath)).index?.entries.map((e) => e.path),
		).toEqual([b]);
	});

	it("runs a held function under the lock and releases it", async () => {
		const { indexPath } = workspace();
		const outcome = await withLibraryLock(indexPath, async () =>
			existsSync(`${indexPath}.lock`),
		);
		expect(outcome).toEqual({ acquired: true, value: true });
		expect(existsSync(`${indexPath}.lock`)).toBe(false);
	});
});

describe("session library · the merge rule", () => {
	const entry = (
		path: string,
		mtimeMs: number,
		modified: string,
	): LibraryEntry => ({
		id: path,
		path,
		cwd: "/p",
		project: "p",
		created: modified,
		modified,
		sizeBytes: 1,
		mtimeMs,
		prompts: 1,
		messages: 1,
		kind: "arc",
		recall: { files: [] },
		searchText: "",
	});

	it("keeps the fresher record when a slower writer lands after a quicker one", () => {
		const { root } = workspace();
		const onDisk = join(root, "exists.jsonl");
		writeFileSync(onDisk, "");
		const stale = entry("/s/x.jsonl", 100, "2026-10-30T01:00:00.000Z");
		const fresher = entry("/s/x.jsonl", 200, "2026-10-30T02:00:00.000Z");
		const scanned = new Map([["/s/x.jsonl", {}]]);
		expect(mergeEntries([stale], [fresher], scanned)).toEqual([fresher]);
		expect(mergeEntries([fresher], [stale], scanned)).toEqual([fresher]);
		// Added by another writer after this one scanned: kept while its file exists.
		const added = entry(onDisk, 300, "2026-10-30T03:00:00.000Z");
		const gone = entry(
			join(root, "gone.jsonl"),
			300,
			"2026-10-30T03:00:00.000Z",
		);
		expect(
			mergeEntries([stale], [added, gone], scanned).map((e) => e.path),
		).toEqual([onDisk, "/s/x.jsonl"]);
	});
});
