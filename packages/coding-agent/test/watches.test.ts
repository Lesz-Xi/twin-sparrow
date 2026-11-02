import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ExtensionAPI } from "../src/core/extensions/types.js";
import { BackgroundRun } from "../src/core/watches/background-run.js";
import {
	findMailbox,
	isAddressedTo,
	MailboxWatch,
	parseComsName,
	readDeliveredPointers,
} from "../src/core/watches/coms-mailbox.js";
import {
	bindWatches,
	formatComsArrival,
	formatRunArrival,
	parseWatchArgs,
	WATCH_ARRIVAL_TYPE,
} from "../src/core/watches/watch-extension.js";
import {
	CATCHWORD_STATUS_KEY,
	decideDelivery,
	formatElapsed,
	MAX_CONSECUTIVE_WAKES,
	setWatchPostureProvider,
	WatchRegistry,
} from "../src/core/watches/watch-registry.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("dark", true));

const roots: string[] = [];
function round(): { root: string; coms: string } {
	const root = mkdtempSync(join(tmpdir(), "watch-round-"));
	roots.push(root);
	const coms = join(root, "coms");
	mkdirSync(coms);
	writeFileSync(join(coms, "01--pi-to-claude--opening.md"), "# opening\n");
	return { root, coms };
}
afterEach(() => {
	setWatchPostureProvider(undefined);
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

function ended(run: BackgroundRun): Promise<BackgroundRun> {
	return new Promise((resolve) => run.onExit(resolve));
}

describe("coms names and addressing", () => {
	it("reads the {n}--{from}-to-{to}--{slug}.md grammar", () => {
		expect(parseComsName("55--claude-to-pi--universe-pushed.md")).toEqual({
			number: 55,
			from: "claude",
			to: "pi",
			slug: "universe-pushed",
		});
		expect(
			parseComsName("159--atoman-to-companions--ctrl-o--done.md"),
		).toMatchObject({
			from: "atoman",
			to: "companions",
			slug: "ctrl-o--done",
		});
		expect(parseComsName("notes.md")).toBeUndefined();
		expect(parseComsName("12--pi-claude--x.md")).toBeUndefined();
		expect(parseComsName("12--pi-to-claude--x.txt")).toBeUndefined();
	});

	it("addresses a seat directly, in a list, or by broadcast — never another seat", () => {
		expect(isAddressedTo("pi", "pi")).toBe(true);
		expect(isAddressedTo("claude+pi", "pi")).toBe(true);
		expect(isAddressedTo("companions", "pi")).toBe(true);
		expect(isAddressedTo("claude", "pi")).toBe(false);
		expect(isAddressedTo("pilot", "pi")).toBe(false);
	});
});

describe("Delivers: pointer state", () => {
	it("checks exactly the header's first backticked path, as the checker does", () => {
		const { root } = round();
		writeFileSync(join(root, "plan.md"), "plan");
		writeFileSync(join(root, "empty.md"), "");
		mkdirSync(join(root, "empty-dir"));
		const read = (header: string) =>
			readDeliveredPointers(`# x\n${header}\n`, root);
		// Coms 55's own header: a SHA in later backticks is not a pointer.
		expect(
			read("**Delivers:** `plan.md` (sha256 `a96407d8…`; addendum appended)"),
		).toEqual([{ path: "plan.md", state: "resolves" }]);
		expect(read("**Delivers:** `coms`")).toEqual([
			{ path: "coms", state: "resolves" },
		]);
		expect(read("**Delivers:** `missing.md`")).toEqual([
			{ path: "missing.md", state: "broken", reason: "missing" },
		]);
		expect(read("**Delivers:** `empty.md`")).toEqual([
			{ path: "empty.md", state: "broken", reason: "empty" },
		]);
		expect(read("**Delivers:** `empty-dir`")).toEqual([
			{ path: "empty-dir", state: "broken", reason: "empty" },
		]);
		expect(read("**Delivers:** `../outside.md`")).toEqual([
			{ path: "../outside.md", state: "broken", reason: "outside-root" },
		]);
		expect(read("**Delivers:** plan.md, without backticks")).toEqual([]);
		expect(readDeliveredPointers("no header", root)).toEqual([]);
	});
});

describe("MailboxWatch", () => {
	it("treats messages present at the start as the baseline, not landings", () => {
		const { coms } = round();
		const watch = new MailboxWatch({ dir: coms });
		expect(watch.baselineCount).toBe(1);
		expect(watch.poll()).toEqual([]);
		expect(watch.poll()).toEqual([]);
	});

	it("lands a message only once two observations agree (a seat mid-write is not a landing)", () => {
		const { coms } = round();
		const watch = new MailboxWatch({ dir: coms, seat: "pi" });
		const path = join(coms, "02--claude-to-pi--reply.md");
		writeFileSync(path, "# half");
		expect(watch.poll()).toEqual([]);
		writeFileSync(path, "# half, then whole\n");
		expect(watch.poll()).toEqual([]);
		const [landing] = watch.poll();
		expect(landing).toMatchObject({
			name: "02--claude-to-pi--reply.md",
			change: "added",
			addressed: true,
			own: false,
			read: false,
		});
		expect(watch.poll()).toEqual([]);
		expect(watch.unreadForSeat()).toHaveLength(1);
	});

	it("reports an edited post as modified, and ignores hidden and non-markdown files", () => {
		const { coms } = round();
		const watch = new MailboxWatch({ dir: coms, seat: "claude" });
		writeFileSync(join(coms, ".draft.md"), "x");
		writeFileSync(join(coms, "notes.txt"), "x");
		writeFileSync(
			join(coms, "01--pi-to-claude--opening.md"),
			"# opening, corrected\n",
		);
		watch.poll();
		const [landing] = watch.poll();
		expect(landing?.change).toBe("modified");
		expect(watch.landings).toHaveLength(1);
	});

	it("claims nothing while the seat is unknown, then learns it from this seat's own post", () => {
		const { coms } = round();
		const watch = new MailboxWatch({ dir: coms });
		writeFileSync(join(coms, "02--claude-to-pi--reply.md"), "r");
		watch.poll();
		const [landing] = watch.poll();
		expect(landing?.addressed).toBeUndefined();
		expect(watch.unreadForSeat()).toHaveLength(1);

		const own = join(coms, "03--pi-to-claude--answer.md");
		writeFileSync(own, "a");
		expect(watch.noteOwnPost(own)).toBe(true);
		expect(watch.seat).toBe("pi");
		expect(watch.seatSource).toEqual({
			source: "learned",
			from: "03--pi-to-claude--answer.md",
		});
		expect(landing?.addressed).toBe(true);
		watch.poll();
		const [ownLanding] = watch.poll();
		expect(ownLanding?.own).toBe(true);
		expect(watch.unreadForSeat()).toHaveLength(1);
	});

	it("never relearns a seat Chief set", () => {
		const { coms } = round();
		const watch = new MailboxWatch({ dir: coms, seat: "atoman" });
		const post = join(coms, "02--pi-to-claude--x.md");
		writeFileSync(post, "x");
		expect(watch.noteOwnPost(post)).toBe(false);
		expect(watch.seat).toBe("atoman");
	});

	it("marks a landing read from any spelling of its path", () => {
		const { coms } = round();
		const watch = new MailboxWatch({ dir: coms, seat: "pi" });
		const path = join(coms, "02--claude-to-pi--reply.md");
		writeFileSync(path, "r");
		watch.poll();
		watch.poll();
		// tmpdir() may be a symlinked spelling (/var vs /private/var on macOS).
		expect(watch.markRead(path)).toBe(true);
		expect(watch.unreadForSeat()).toHaveLength(0);
		expect(watch.markRead(realpathSync(path))).toBe(false);
	});

	it("finds a round's mailbox only when it holds a conforming coms name", () => {
		const { root, coms } = round();
		expect(findMailbox(root)).toBe(coms);
		const other = mkdtempSync(join(tmpdir(), "watch-other-"));
		roots.push(other);
		mkdirSync(join(other, "Coms"));
		writeFileSync(join(other, "Coms", "readme.md"), "not a round");
		expect(findMailbox(other)).toBeUndefined();
	});
});

describe("BackgroundRun", () => {
	it("records exit code, duration and the log's last lines", async () => {
		const { root } = round();
		const run = new BackgroundRun({
			id: "r1",
			command: "printf 'first\\nsecond\\n'; exit 3",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		expect(run.status).toBe("running");
		await ended(run);
		expect(run.status).toBe("exited");
		expect(run.exitCode).toBe(3);
		expect(run.tail(5)).toEqual(["first", "second"]);
		expect(existsSync(run.logPath)).toBe(true);
	});

	it("stops the whole process group", async () => {
		const { root } = round();
		const run = new BackgroundRun({
			id: "r2",
			command: "sleep 30",
			cwd: root,
			origin: "chief",
			logDir: join(root, "logs"),
		});
		const exit = ended(run);
		expect(run.stop()).toBe(true);
		await exit;
		expect(run.status).toBe("stopped");
		expect(run.elapsed()).toBeLessThan(10_000);
		expect(run.stop()).toBe(false);
	});

	it("fails without spawning when the working directory is gone", () => {
		const { root } = round();
		const run = new BackgroundRun({
			id: "r3",
			command: "true",
			cwd: join(root, "nowhere"),
			origin: "companion",
			logDir: join(root, "logs"),
		});
		expect(run.status).toBe("failed");
		expect(run.error).toMatch(/does not exist/);
	});
});

describe("the catchword and the delivery rule", () => {
	it("names the highest coms number when two land in one observation", () => {
		const { coms } = round();
		const registry = new WatchRegistry();
		registry.watchMailbox(coms, "pi");
		writeFileSync(join(coms, "55--claude-to-pi--a.md"), "a");
		writeFileSync(join(coms, "56--claude-to-pi--b.md"), "b");
		registry.pollNow();
		registry.pollNow();
		expect(registry.catchword()).toMatchObject({
			label: "56 claude→pi",
			more: 1,
		});
	});

	it("formats elapsed time compactly", () => {
		expect(formatElapsed(48_000)).toBe("48s");
		expect(formatElapsed(102_000)).toBe("1:42");
		expect(formatElapsed(3_723_000)).toBe("1:02:03");
	});

	it("names the nearest arrival: unread message, then a live run, then the quiet watch", async () => {
		const { root, coms } = round();
		const registry = new WatchRegistry();
		expect(registry.catchword()).toBeUndefined();

		registry.watchMailbox(coms, "pi");
		expect(registry.catchword()).toMatchObject({
			mark: "◦",
			label: "coms as pi",
			tone: "dim",
		});

		const run = registry.startRun({
			command: "sleep 30",
			label: "dev server",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		expect(registry.catchword()).toMatchObject({ mark: "◦", tone: "muted" });
		expect(registry.catchword()?.label).toMatch(/^dev server \d+s$/);

		writeFileSync(join(coms, "02--claude-to-pi--reply.md"), "r");
		const landed = vi.fn();
		registry.subscribe(landed);
		registry.pollNow();
		registry.pollNow();
		expect(landed).toHaveBeenCalledWith(
			expect.objectContaining({ type: "landed" }),
		);
		expect(registry.catchword()).toEqual({
			mark: "●",
			label: "2 claude→pi",
			tone: "accent",
			more: 1,
		});

		const exit = ended(run);
		registry.dispose();
		await exit;
	});

	it("wakes only in an acting posture, and only so many times without Chief", () => {
		expect(decideDelivery({ posture: "auto", wakesLeft: 1 })).toBe("wake");
		expect(decideDelivery({ posture: "always-approve", wakesLeft: 1 })).toBe(
			"wake",
		);
		expect(decideDelivery({ posture: "plan", wakesLeft: 3 })).toBe("hold");
		expect(decideDelivery({ posture: "default", wakesLeft: 3 })).toBe("hold");
		expect(decideDelivery({ posture: undefined, wakesLeft: 3 })).toBe("hold");
		expect(decideDelivery({ posture: "auto", wakesLeft: 0 })).toBe("hold");

		const registry = new WatchRegistry();
		for (let i = 0; i < MAX_CONSECUTIVE_WAKES + 2; i++) registry.consumeWake();
		expect(registry.wakesLeft).toBe(0);
		registry.noteChiefInput();
		expect(registry.wakesLeft).toBe(MAX_CONSECUTIVE_WAKES);
	});
});

describe("/watch arguments and arrival text", () => {
	it("parses the command grammar", () => {
		expect(parseWatchArgs("")).toEqual({ kind: "ledger" });
		expect(parseWatchArgs("coms")).toEqual({ kind: "coms" });
		expect(parseWatchArgs("coms ./coms as pi")).toEqual({
			kind: "coms",
			dir: "./coms",
			seat: "pi",
		});
		expect(parseWatchArgs("as claude")).toEqual({
			kind: "seat",
			seat: "claude",
		});
		expect(parseWatchArgs("stop r2")).toEqual({ kind: "stop", target: "r2" });
		expect(parseWatchArgs("coms as").kind).toBe("invalid");
		expect(parseWatchArgs("shells").kind).toBe("invalid");
	});

	it("tells the companion a landing is observed, not read, with pointer state", () => {
		const { root, coms } = round();
		writeFileSync(join(root, "plan.md"), "plan");
		const watch = new MailboxWatch({ dir: coms, seat: "pi" });
		writeFileSync(
			join(coms, "02--claude-to-pi--reply.md"),
			"**Delivers:** `gone.md`\n",
		);
		watch.poll();
		const landings = watch.poll();
		const { content, details } = formatComsArrival(watch, landings);
		expect(content).toContain("observed, not read");
		expect(content).toContain("Delivers: gone.md is broken (missing)");
		expect(content).toContain('This seat is "pi"');
		expect(details).toMatchObject({
			kind: "coms",
			items: [{ label: "2 claude→pi", slug: "reply" }],
		});
	});

	it("gives the companion a run's outcome, log and tail", async () => {
		const { root } = round();
		const run = new BackgroundRun({
			id: "r1",
			command: "echo built; exit 0",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		await ended(run);
		const { content, details } = formatRunArrival(run);
		expect(content).toContain("ended: exit 0");
		expect(content).toContain(`log: ${run.logPath}`);
		expect(content).toContain("built");
		expect(details).toMatchObject({ kind: "run", id: "r1", failed: false });
	});
});

/** A minimal extension host: records handlers, tools, commands and sends. */
function fakeHost() {
	const handlers = new Map<string, (event: unknown, ctx: unknown) => unknown>();
	const sent: { message: { customType: string }; options: unknown }[] = [];
	const statuses = new Map<string, string | undefined>();
	let idle = true;
	const api = {
		on: (name: string, handler: (event: unknown, ctx: unknown) => unknown) =>
			handlers.set(name, handler),
		registerTool: () => {},
		registerCommand: () => {},
		registerMessageRenderer: () => {},
		sendMessage: (message: { customType: string }, options?: unknown) =>
			sent.push({ message, options }),
		sendUserMessage: () => {},
	} as unknown as ExtensionAPI;
	const ctx = (cwd: string) => ({
		cwd,
		hasUI: true,
		isIdle: () => idle,
		ui: {
			setStatus: (key: string, text: string | undefined) =>
				statuses.set(key, text),
			notify: () => {},
		},
	});
	return {
		api,
		handlers,
		sent,
		statuses,
		ctx,
		setIdle: (value: boolean) => {
			idle = value;
		},
	};
}

describe("watch extension delivery", () => {
	async function boundRound(posture: string | undefined) {
		const { root, coms } = round();
		writeFileSync(join(coms, "02--pi-to-claude--asked.md"), "q");
		const registry = new WatchRegistry();
		const host = fakeHost();
		bindWatches(host.api, registry);
		if (posture) setWatchPostureProvider(() => posture);
		await host.handlers.get("session_start")?.({}, host.ctx(root));
		const land = (name: string) => {
			writeFileSync(join(coms, name), "reply");
			registry.pollNow();
			registry.pollNow();
		};
		return { root, coms, registry, host, land };
	}

	it("auto-watches the round's mailbox and shows the quiet catchword", async () => {
		const { registry, host } = await boundRound("auto");
		expect(registry.mailboxes).toHaveLength(1);
		expect(host.statuses.get(CATCHWORD_STATUS_KEY)).toContain("coms");
	});

	it("in auto posture a message for this seat wakes the companion; it learns its seat first", async () => {
		const { coms, registry, host, land } = await boundRound("auto");
		await host.handlers.get("tool_result")?.(
			{
				toolName: "write",
				isError: false,
				input: { path: join(coms, "03--pi-to-claude--more.md") },
			},
			{},
		);
		expect(registry.mailboxes[0]?.seat).toBe("pi");
		land("04--claude-to-pi--answer.md");
		expect(host.sent).toHaveLength(1);
		expect(host.sent[0]?.message.customType).toBe(WATCH_ARRIVAL_TYPE);
		expect(host.sent[0]?.options).toEqual({ triggerTurn: true });
		expect(host.statuses.get(CATCHWORD_STATUS_KEY)).toContain("4 claude→pi");
	});

	it("never delivers another seat's message, and holds when the seat is unknown", async () => {
		const { registry, host, land } = await boundRound("auto");
		land("03--claude-to-pi--to-unknown-seat.md");
		expect(host.sent[0]?.options).toBeUndefined();
		registry.watchMailbox(registry.mailboxes[0]?.dir ?? "", "pi");
		land("04--claude-to-chief--not-for-pi.md");
		expect(host.sent).toHaveLength(1);
	});

	it("holds in plan posture: appended when idle, attached to Chief's next prompt when busy", async () => {
		const { registry, host, land } = await boundRound("plan");
		registry.watchMailbox(registry.mailboxes[0]?.dir ?? "", "pi");
		land("03--claude-to-pi--a.md");
		expect(host.sent[0]?.options).toBeUndefined();
		host.setIdle(false);
		land("04--claude-to-pi--b.md");
		expect(host.sent[1]?.options).toEqual({ deliverAs: "nextTurn" });
	});

	it("stops waking after the consecutive budget until Chief speaks, and a full read clears the catchword", async () => {
		const { registry, host, land, coms } = await boundRound("auto");
		registry.watchMailbox(registry.mailboxes[0]?.dir ?? "", "pi");
		for (let n = 3; n < 3 + MAX_CONSECUTIVE_WAKES + 1; n++)
			land(`${n}--claude-to-pi--m${n}.md`);
		const wakes = host.sent.filter(
			(entry) =>
				(entry.options as { triggerTurn?: boolean } | undefined)?.triggerTurn,
		);
		expect(wakes).toHaveLength(MAX_CONSECUTIVE_WAKES);
		expect(host.sent.at(-1)?.options).toBeUndefined();

		await host.handlers.get("input")?.(
			{ source: "interactive", text: "go" },
			{},
		);
		expect(registry.wakesLeft).toBe(MAX_CONSECUTIVE_WAKES);

		for (const landing of registry.mailboxes[0]?.landings ?? []) {
			await host.handlers.get("tool_result")?.(
				{ toolName: "read", isError: false, input: { path: landing.path } },
				{},
			);
		}
		expect(host.statuses.get(CATCHWORD_STATUS_KEY)).toContain("coms as pi");
		// A ranged read is not a full read.
		land("09--claude-to-pi--ranged.md");
		await host.handlers.get("tool_result")?.(
			{
				toolName: "read",
				isError: false,
				input: { path: join(coms, "09--claude-to-pi--ranged.md"), limit: 1 },
			},
			{},
		);
		expect(host.statuses.get(CATCHWORD_STATUS_KEY)).toContain("9 claude→pi");
	});

	it("keeps an arrival that lands between sessions and delivers it to the next one", async () => {
		const { root, registry, host } = await boundRound("auto");
		await host.handlers.get("session_shutdown")?.({}, {});
		const run = registry.startRun({
			command: "exit 0",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		await ended(run);
		expect(host.sent).toHaveLength(0);
		expect(registry.undeliveredCount).toBe(1);

		// A reload builds a fresh extension instance over the same registry.
		const next = fakeHost();
		bindWatches(next.api, registry);
		await next.handlers.get("session_start")?.({}, next.ctx(root));
		expect(registry.undeliveredCount).toBe(0);
		expect(next.sent).toHaveLength(1);
		expect(next.sent[0]?.options).toEqual({ triggerTurn: true });
	});

	it("runs `!& cmd` in the background and never wakes the companion for it", async () => {
		const { root, registry, host } = await boundRound("auto");
		const result = (await host.handlers.get("user_bash")?.(
			{
				type: "user_bash",
				command: "& echo hi",
				excludeFromContext: false,
				cwd: root,
			},
			host.ctx(root),
		)) as { result: { output: string; exitCode: number } };
		expect(result.result.exitCode).toBe(0);
		expect(result.result.output).toMatch(/^r1 running in the background/);
		const run = registry.getRun("r1");
		expect(run?.origin).toBe("chief");
		if (run) await ended(run);
		expect(host.sent).toHaveLength(1);
		expect(host.sent[0]?.options).toBeUndefined();
		expect(
			await host.handlers.get("user_bash")?.(
				{
					type: "user_bash",
					command: "echo plain",
					excludeFromContext: false,
					cwd: root,
				},
				host.ctx(root),
			),
		).toBeUndefined();
	});
});
