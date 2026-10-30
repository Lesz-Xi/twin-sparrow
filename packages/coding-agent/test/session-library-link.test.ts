import { type ChildProcess, spawn } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { setKeybindings } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.js";
import {
	buildLibraryEntry,
	LIBRARY_VERSION,
	LibraryEntryReader,
	readLibraryIndex,
	refreshLibrary,
} from "../src/core/session-library.js";
import {
	LIVE_SUFFIX,
	liveSessionPid,
	markSessionLive,
	removeArcs,
} from "../src/core/session-library-actions.js";
import {
	type FileEntry,
	type SessionInfo,
	SessionManager,
} from "../src/core/session-manager.js";
import {
	type SessionRemoval,
	SessionSelectorComponent,
} from "../src/modes/interactive/components/session-selector.js";
import {
	arcRecallFromLibraryEntry,
	formatSessionAnnouncement,
	listLibraryEntries,
	SessionLibraryLink,
	sessionInfoFromLibraryEntry,
} from "../src/modes/interactive/session-library-link.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const roots: string[] = [];
const children: ChildProcess[] = [];
const unreadable: string[] = [];
afterEach(() => {
	vi.restoreAllMocks();
	for (const child of children.splice(0)) child.kill();
	for (const path of unreadable.splice(0)) {
		if (existsSync(path)) chmodSync(path, 0o600);
	}
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

function workspace() {
	const root = mkdtempSync(join(tmpdir(), "ts-library-link-"));
	roots.push(root);
	const sessionsDir = join(root, "sessions");
	mkdirSync(sessionsDir);
	return {
		root,
		sessionsDir,
		indexPath: join(root, "session-library.json"),
	};
}

/** A session the real SessionManager wrote: a prompt and a reply, so its file exists. */
function realSession(sessionsDir: string, project: string, ask: string) {
	const folder = join(sessionsDir, `--${project}--`);
	mkdirSync(folder, { recursive: true });
	const manager = SessionManager.create(`/tmp/${project}`, folder);
	turn(manager, ask);
	const path = manager.getSessionFile();
	if (!path) throw new Error("expected a persisted session file");
	return { manager, path, folder };
}

function turn(manager: SessionManager, ask: string, reply = "On it.") {
	manager.appendMessage({
		role: "user",
		content: [{ type: "text", text: ask }],
		timestamp: Date.now(),
	});
	manager.appendMessage(fauxAssistantMessage(fauxText(reply)));
}

/** From here on the file can be appended to but not read: proof that nothing reads it. */
function makeUnreadable(path: string) {
	chmodSync(path, 0o200);
	unreadable.push(path);
}

async function indexEntry(indexPath: string, path: string) {
	return (await readLibraryIndex(indexPath)).index?.entries.find(
		(e) => e.path === path,
	);
}

/** A process that stays alive until the test ends. */
function liveProcess(): number {
	const child = spawn("sleep", ["30"], { stdio: "ignore" });
	children.push(child);
	return child.pid as number;
}

describe("session library link · the open session", () => {
	it("marks, announces and indexes the open session from memory, never from its file", async () => {
		const { sessionsDir, indexPath } = workspace();
		const s = realSession(sessionsDir, "p", "Wire the library into the TUI");
		await refreshLibrary({ sessionsDir, indexPath });
		makeUnreadable(s.path);

		const writes: string[] = [];
		const link = new SessionLibraryLink({
			write: (data) => writes.push(data),
			announce: true,
			indexPath,
		});
		await link.attach(s.manager);
		expect(await liveSessionPid(s.path)).toBe(process.pid);
		expect(writes).toEqual([
			`\x1b]1337;SetUserVar=twinSparrowSession=${Buffer.from(s.path).toString("base64")}\x07`,
		]);

		turn(s.manager, "Then announce it to 2041", "Done: SetUserVar.");
		link.turnEnded();
		await link.flush();
		const entry = await indexEntry(indexPath, s.path);
		expect(entry).toMatchObject({
			prompts: 2,
			messages: 4,
			recall: {
				lastAsk: "Then announce it to 2041",
				lastReply: "Done: SetUserVar.",
			},
		});
		// What memory wrote is exactly what reading the file gives.
		chmodSync(s.path, 0o600);
		expect(entry).toEqual(await buildLibraryEntry(s.path));

		link.releaseSync();
		expect(existsSync(`${s.path}${LIVE_SUFFIX}`)).toBe(false);
		expect(writes.at(-1)).toBe("\x1b]1337;SetUserVar=twinSparrowSession\x07");
	});

	it("folds only what a turn added", async () => {
		const { sessionsDir, indexPath } = workspace();
		const s = realSession(sessionsDir, "p", "Count the folds");
		const link = new SessionLibraryLink({
			write: () => {},
			announce: false,
			indexPath,
		});
		await link.attach(s.manager);
		const getEntries = vi.spyOn(s.manager, "getEntries");
		link.currentEntry();
		turn(s.manager, "One more turn");
		const entry = link.currentEntry();
		expect(entry?.prompts).toBe(2);
		expect(getEntries).toHaveBeenCalledTimes(2);
		chmodSync(s.path, 0o600);
		expect(entry).toEqual(await buildLibraryEntry(s.path));
	});

	it("says nothing to the terminal outside 2041", async () => {
		const { sessionsDir, indexPath } = workspace();
		const s = realSession(sessionsDir, "p", "Not in 2041");
		const write = vi.fn();
		const link = new SessionLibraryLink({ write, announce: false, indexPath });
		await link.attach(s.manager);
		link.releaseSync();
		expect(write).not.toHaveBeenCalled();
		expect(formatSessionAnnouncement(undefined)).toBe(
			"\x1b]1337;SetUserVar=twinSparrowSession\x07",
		);
	});

	it("leaves the entry and the marker alone while another live process holds the session", async () => {
		const { sessionsDir, indexPath } = workspace();
		const s = realSession(sessionsDir, "p", "Open in another tab");
		await refreshLibrary({ sessionsDir, indexPath });
		const other = liveProcess();
		await markSessionLive(s.path, other);
		const before = await indexEntry(indexPath, s.path);

		const link = new SessionLibraryLink({
			write: () => {},
			announce: false,
			indexPath,
		});
		await link.attach(s.manager);
		turn(s.manager, "Typed here as well");
		link.turnEnded();
		await link.flush();
		expect(await indexEntry(indexPath, s.path)).toEqual(before);
		link.releaseSync();
		expect(await liveSessionPid(s.path)).toBe(other);
	});

	it("lets go of the session it leaves, writing that session's pending turn first", async () => {
		const { sessionsDir, indexPath } = workspace();
		const a = realSession(sessionsDir, "p", "The arc being left");
		const b = realSession(sessionsDir, "p", "The arc resumed");
		await refreshLibrary({ sessionsDir, indexPath });
		const writes: string[] = [];
		const link = new SessionLibraryLink({
			write: (data) => writes.push(data),
			announce: true,
			indexPath,
			debounceMs: 60_000,
		});
		await link.attach(a.manager);
		turn(a.manager, "A last word before switching");
		link.turnEnded();
		await link.attach(b.manager);

		expect((await indexEntry(indexPath, a.path))?.recall.lastAsk).toBe(
			"A last word before switching",
		);
		expect(existsSync(`${a.path}${LIVE_SUFFIX}`)).toBe(false);
		expect(await liveSessionPid(b.path)).toBe(process.pid);
		expect(writes).toEqual([
			formatSessionAnnouncement(a.path),
			formatSessionAnnouncement(b.path),
		]);
		link.releaseSync();
	});

	it("writes no entry before the session's file exists", async () => {
		const { sessionsDir, indexPath } = workspace();
		realSession(sessionsDir, "p", "Something to index");
		await refreshLibrary({ sessionsDir, indexPath });
		const folder = join(sessionsDir, "--p--");
		const fresh = SessionManager.create("/tmp/p", folder);
		fresh.appendMessage({
			role: "user",
			content: [{ type: "text", text: "No reply yet" }],
			timestamp: Date.now(),
		});
		const link = new SessionLibraryLink({
			write: () => {},
			announce: false,
			indexPath,
		});
		await link.attach(fresh);
		expect(link.currentEntry()).toBeUndefined();
		expect(
			(await readLibraryIndex(indexPath)).index?.entries.map((e) => e.path),
		).not.toContain(fresh.getSessionFile());
		link.releaseSync();
	});
});

describe("session library link · listings", () => {
	it("lists one project's arcs from the index, the open one from memory, removed ones left out", async () => {
		const { sessionsDir, indexPath } = workspace();
		const a = realSession(sessionsDir, "p", "First arc in p");
		const b = realSession(sessionsDir, "p", "Second arc in p");
		const elsewhere = realSession(sessionsDir, "q", "An arc in q");
		const open = realSession(sessionsDir, "p", "The open arc");
		await refreshLibrary({ sessionsDir, indexPath });
		await removeArcs([a.path], { sessionsDir, indexPath });
		makeUnreadable(open.path);
		turn(open.manager, "Typed since the last index");

		const link = new SessionLibraryLink({
			write: () => {},
			announce: false,
			indexPath,
		});
		await link.attach(open.manager);
		const listed = await listLibraryEntries({
			sessionDir: open.folder,
			own: link.currentEntry(),
			sessionsDir,
			indexPath,
		});
		expect(listed?.map((e) => e.path).sort()).toEqual(
			[b.path, open.path].sort(),
		);
		expect(listed?.find((e) => e.path === open.path)).toMatchObject({
			prompts: 2,
			searchText: "The open arc\nTyped since the last index",
		});
		expect(
			(await listLibraryEntries({ sessionsDir, indexPath }))
				?.map((e) => e.path)
				.sort(),
		).toEqual([b.path, elsewhere.path, open.path].sort());
		link.releaseSync();
	});

	it("never reads the open session's file: it changed, yet nothing needs reading", async () => {
		const { sessionsDir, indexPath } = workspace();
		const open = realSession(
			sessionsDir,
			"p",
			"The open arc, long since indexed",
		);
		await refreshLibrary({ sessionsDir, indexPath });
		turn(open.manager, "A turn the index has not seen");
		const reader = new LibraryEntryReader();
		reader.add(open.manager.getHeader() as FileEntry);
		for (const entry of open.manager.getEntries()) reader.add(entry);
		const own = reader.result(open.path, statSync(open.path)) ?? undefined;

		const listed = await listLibraryEntries({
			own,
			sessionsDir,
			indexPath,
			maxBuild: 0,
		});
		expect(listed?.map((e) => e.prompts)).toEqual([2]);
		// Without `own`, the changed file would need reading: over the limit.
		expect(
			await listLibraryEntries({ sessionsDir, indexPath, maxBuild: 0 }),
		).toBeUndefined();
	});

	it("declines when the index cannot serve, so the caller scans as before", async () => {
		const { root, sessionsDir, indexPath } = workspace();
		const s = realSession(sessionsDir, "p", "An arc");
		// No index yet: building it whole is `library index`'s job, not a listing's.
		expect(
			await listLibraryEntries({ sessionsDir, indexPath, maxBuild: 0 }),
		).toBeUndefined();
		expect(existsSync(indexPath)).toBe(false);

		await refreshLibrary({ sessionsDir, indexPath });
		const elsewhere = join(root, "custom-sessions", "--p--");
		mkdirSync(elsewhere, { recursive: true });
		expect(
			await listLibraryEntries({
				sessionDir: elsewhere,
				sessionsDir,
				indexPath,
			}),
		).toBeUndefined();

		turn(s.manager, "Changed since");
		realSession(sessionsDir, "p", "And a new one");
		expect(
			await listLibraryEntries({ sessionsDir, indexPath, maxBuild: 1 }),
		).toBeUndefined();
		expect(
			await listLibraryEntries({ sessionsDir, indexPath, maxBuild: 2 }),
		).toHaveLength(2);

		writeFileSync(
			indexPath,
			JSON.stringify({
				version: LIBRARY_VERSION + 1,
				generatedAt: "",
				entries: [],
			}),
		);
		expect(
			await listLibraryEntries({ sessionsDir, indexPath }),
		).toBeUndefined();
	});

	it("maps an entry to the listing's record: the goal as title, forks kept, search over prompts, reply and note", async () => {
		const { sessionsDir, indexPath } = workspace();
		const folder = join(sessionsDir, "--p--");
		mkdirSync(folder);
		const path = join(folder, "fork.jsonl");
		const lines = [
			{
				type: "session",
				version: 3,
				id: "fork-1",
				timestamp: "2026-10-30T05:00:00.000Z",
				cwd: "/tmp/p",
				parentSession: "/s/parent.jsonl",
			},
			{
				type: "message",
				id: "m1",
				parentId: null,
				timestamp: "2026-10-30T06:00:00.000Z",
				message: {
					role: "user",
					content: [{ type: "text", text: "Hey" }],
					timestamp: Date.UTC(2026, 9, 30, 6),
				},
			},
			{
				type: "message",
				id: "m2",
				parentId: "m1",
				timestamp: "2026-10-30T06:01:00.000Z",
				message: {
					role: "user",
					content: [{ type: "text", text: "Build the library index for 2041" }],
					timestamp: Date.UTC(2026, 9, 30, 6, 1),
				},
			},
			{
				type: "message",
				id: "m3",
				parentId: "m2",
				timestamp: "2026-10-30T06:02:00.000Z",
				message: {
					role: "assistant",
					content: [{ type: "text", text: "Streaming it now." }],
					timestamp: Date.UTC(2026, 9, 30, 6, 2),
				},
			},
			{
				type: "custom",
				customType: "library-note",
				data: { text: "fork of the plan arc" },
				id: "n1",
				parentId: "m3",
				timestamp: "2026-10-30T06:03:00.000Z",
			},
		];
		writeFileSync(path, `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`);
		const entry = await buildLibraryEntry(path);
		if (!entry) throw new Error("expected an entry");
		const info: SessionInfo = sessionInfoFromLibraryEntry(entry);
		expect(info).toMatchObject({
			id: "fork-1",
			parentSessionPath: "/s/parent.jsonl",
			firstMessage: "Build the library index for 2041",
			messageCount: 3,
		});
		expect(info.allMessagesText).toBe(
			"Hey\nBuild the library index for 2041\nStreaming it now.\nfork of the plan arc",
		);
		expect(arcRecallFromLibraryEntry(entry)).toEqual({
			goal: "Build the library index for 2041",
			lastReply: "Streaming it now.",
			files: [],
			prompts: 2,
		});
		expect(dirname(info.path)).toBe(folder);
		expect(indexPath).toBeTruthy();
	});
});

describe("/resume · remove with undo", () => {
	const sessions: SessionInfo[] = ["a", "b"].map((id, i) => ({
		path: `/s/--p--/${id}.jsonl`,
		id,
		cwd: "/tmp/p",
		created: new Date(Date.UTC(2026, 9, 30, i)),
		modified: new Date(Date.UTC(2026, 9, 30, i)),
		messageCount: 2,
		firstMessage: `Arc ${id}`,
		allMessagesText: `Arc ${id}`,
	}));
	const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

	function selector(options: {
		removeSession?: (path: string) => Promise<SessionRemoval>;
		renameSession?: (path: string, name: string | undefined) => Promise<void>;
	}) {
		initTheme("light");
		const keybindings = new KeybindingsManager();
		setKeybindings(keybindings);
		const component = new SessionSelectorComponent(
			async () => sessions,
			async () => sessions,
			() => {},
			() => {},
			() => {},
			() => {},
			{ ...options, keybindings },
		);
		const screen = () => stripAnsi(component.render(100).join("\n"));
		return { component, screen };
	}

	it("removes on confirm, offers ctrl+z, and undoes the latest removal", async () => {
		const undo = vi.fn(async () => ({ ok: true, message: "Restored" }));
		const removeSession = vi.fn(
			async (): Promise<SessionRemoval> => ({
				ok: true,
				message: "Removed",
				undo,
			}),
		);
		const { component, screen } = selector({ removeSession });
		await settle();
		expect(screen()).toContain("ctrl+d remove");

		component.handleInput("\x04");
		expect(screen()).toContain("Remove session?");
		component.handleInput("\r");
		await settle();
		expect(removeSession).toHaveBeenCalledWith(sessions[1]?.path);
		expect(screen()).toContain("Removed · ctrl+z to undo");

		component.handleInput("\x1a");
		await settle();
		expect(undo).toHaveBeenCalledTimes(1);
		expect(screen()).toContain("Restored");
		component.handleInput("\x1a");
		await settle();
		expect(undo).toHaveBeenCalledTimes(1);
		expect(screen()).toContain("Nothing to undo");
	});

	it("shows a refused removal and a failed rename instead of throwing", async () => {
		const { component, screen } = selector({
			removeSession: async () => ({
				ok: false,
				error: "open in a running session (pid 42)",
			}),
			renameSession: async () => {
				throw new Error("open in a running session (pid 42)");
			},
		});
		await settle();
		component.handleInput("\x04");
		component.handleInput("\r");
		await settle();
		expect(screen()).toContain(
			"Failed to remove: open in a running session (pid 42)",
		);

		component.handleInput("\x12");
		for (const char of "New name") component.handleInput(char);
		component.handleInput("\r");
		await settle();
		expect(screen()).toContain(
			"Failed to rename: open in a running session (pid 42)",
		);
	});
});

describe("refresh limits", () => {
	it("leaves an unchanged index unwritten, reads no more than asked, and never reads a skipped file", async () => {
		const { sessionsDir, indexPath } = workspace();
		const a = realSession(sessionsDir, "p", "Arc a");
		const b = realSession(sessionsDir, "p", "Arc b");
		await refreshLibrary({ sessionsDir, indexPath });
		const written = statSync(indexPath).mtimeMs;
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(await refreshLibrary({ sessionsDir, indexPath })).toMatchObject({
			written: true,
			built: 0,
		});
		expect(statSync(indexPath).mtimeMs).toBe(written);

		turn(a.manager, "a changed");
		turn(b.manager, "b changed");
		expect(
			await refreshLibrary({ sessionsDir, indexPath, maxBuild: 1 }),
		).toMatchObject({
			written: false,
			deferred: 2,
		});
		makeUnreadable(b.path);
		const skipped = await refreshLibrary({
			sessionsDir,
			indexPath,
			skipBuild: new Set([b.path]),
		});
		expect(skipped).toMatchObject({ written: true, built: 1, failed: [] });
		expect((await indexEntry(indexPath, a.path))?.prompts).toBe(2);
		expect((await indexEntry(indexPath, b.path))?.prompts).toBe(1);
	});
});
