import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setKeybindings, type TUI, visibleWidth } from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AgentSession } from "../src/core/agent-session.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import type { BackgroundRun } from "../src/core/watches/background-run.js";
import {
	CATCHWORD_STATUS_KEY,
	WATCH_MARKS,
	WatchRegistry,
} from "../src/core/watches/watch-registry.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { WatchCard } from "../src/modes/interactive/components/watch-card.js";
import {
	formatCatchword,
	ledgerRows,
	WatchLedgerComponent,
} from "../src/modes/interactive/components/watch-ledger.js";
import {
	getEditorTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
	setKeybindings(new KeybindingsManager());
});

const roots: string[] = [];
const registries: WatchRegistry[] = [];
afterEach(() => {
	for (const registry of registries.splice(0)) registry.dispose();
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

function footer(catchword?: string): FooterComponent {
	const session = {
		state: {
			model: { id: "gpt-6.1-sol", reasoning: true },
			thinkingLevel: "xhigh",
		},
		getContextUsage: () => ({ percent: 59 }),
		sessionManager: { getCwd: () => "/tmp/w", getSessionName: () => undefined },
	} as unknown as AgentSession;
	const statuses = new Map<string, string>();
	if (catchword) statuses.set(CATCHWORD_STATUS_KEY, catchword);
	const data = {
		getGitBranch: () => "main",
		getSidecarContextDisplay: () => undefined,
		getExtensionStatuses: () => statuses,
	} as unknown as ReadonlyFooterDataProvider;
	return new FooterComponent(session, data);
}

const plain = (line: string | undefined) => stripAnsiForHitTest(line ?? "");

describe("the catchword at the foot of the prompt", () => {
	it("draws nothing new at rest: no watch, the footer is byte-for-byte unchanged", () => {
		const statusless = footer();
		const empty = footer(undefined);
		for (const width of [24, 48, 90, 160])
			expect(empty.render(width)).toEqual(statusless.render(width));
		expect(plain(statusless.render(160)[0])).not.toMatch(/[⯌⯍⯎◇]/);
	});

	it("takes the lower-right corner and is the last thing on the line", () => {
		const word = formatCatchword({
			mark: "⯌",
			label: "55 claude→pi",
			tone: "accent",
			more: 1,
		});
		const line = plain(footer(word).render(160)[0]).trimEnd();
		expect(line.endsWith("⯌ 55 claude→pi +1")).toBe(true);
		expect(line).toContain("59% ctx");
		expect(line).toContain("? keys");
	});

	it("outlasts every hint as the terminal narrows, and every line fits", () => {
		const word = formatCatchword({
			mark: "◇",
			label: "full tests 1:42",
			tone: "muted",
			more: 0,
		});
		const component = footer(word);
		for (const width of [1, 12, 24, 36, 48, 60, 90, 120, 160]) {
			const [line] = component.render(width);
			expect(visibleWidth(line ?? "")).toBeLessThanOrEqual(width);
		}
		const narrow = plain(component.render(48)[0]);
		expect(narrow).toContain("◇ full tests 1:42");
		expect(narrow).not.toContain("? keys");
		expect(narrow).toContain("ctx");
	});

	it("is a click target that opens the ledger", () => {
		const word = formatCatchword({
			mark: "⯌",
			label: "55 claude→pi",
			tone: "accent",
			more: 0,
		});
		const component = footer(word);
		const [line] = component.render(120);
		const text = plain(line);
		const column = text.indexOf("⯌");
		expect(component.isCatchwordAt(line, column)).toBe(true);
		expect(component.isCatchwordAt(line, text.indexOf("59% ctx"))).toBe(false);
		expect(component.isCatchwordAt("some other line", column)).toBe(false);
	});
});

function round() {
	const root = mkdtempSync(join(tmpdir(), "watch-ui-"));
	roots.push(root);
	const coms = join(root, "coms");
	mkdirSync(coms);
	writeFileSync(join(coms, "01--pi-to-claude--opening.md"), "o");
	writeFileSync(join(root, "plan.md"), "plan");
	const registry = new WatchRegistry();
	registries.push(registry);
	registry.watchMailbox(coms, "pi");
	writeFileSync(
		join(coms, "02--claude-to-pi--universe-pushed.md"),
		"**Delivers:** `plan.md` (sha256 `a96407d8…`)\n",
	);
	registry.pollNow();
	registry.pollNow();
	return { root, coms, registry };
}

function ended(run: BackgroundRun): Promise<BackgroundRun> {
	return new Promise((resolve) => run.onExit(resolve));
}

function ledger(registry: WatchRegistry) {
	const tui = { requestRender: vi.fn() } as unknown as TUI;
	const actions = {
		onHand: vi.fn(),
		onStopRun: vi.fn((run: BackgroundRun) => run.stop()),
		onUnwatch: vi.fn(),
		onMarkRead: vi.fn(),
		onClose: vi.fn(),
	};
	const component = new WatchLedgerComponent(registry, tui, actions);
	return { component, actions };
}

const text = (lines: string[]) =>
	lines.map((line) => plain(line).trimEnd()).join("\n");

describe("the coms marks", () => {
	it("are four-pointed cusps, one cell each, never a run's shape", () => {
		expect([
			WATCH_MARKS.awaits,
			WATCH_MARKS.held,
			WATCH_MARKS.watching,
		]).toEqual(["\u2BCC", "\u2BCD", "\u2BCE"]);
		for (const mark of Object.values(WATCH_MARKS))
			expect(visibleWidth(mark)).toBe(1);
		const runs = [WATCH_MARKS.live, WATCH_MARKS.succeeded, WATCH_MARKS.failed];
		for (const coms of [
			WATCH_MARKS.awaits,
			WATCH_MARKS.held,
			WATCH_MARKS.watching,
		])
			expect(runs).not.toContain(coms);
	});

	it("open the mailbox row with ⯎", () => {
		const { registry } = round();
		const { component } = ledger(registry);
		expect(text(component.render(140))).toMatch(
			/⯎ coms\s+watch-ui-\w+\/coms\s+as pi/,
		);
		component.dispose();
	});
});

describe("the /watch ledger", () => {
	it("leads with the unread message for this seat, then live runs, the watch, and history", async () => {
		const { root, registry } = round();
		const done = registry.startRun({
			command: "echo done",
			cwd: root,
			origin: "chief",
			logDir: join(root, "logs"),
		});
		await ended(done);
		registry.startRun({
			command: "sleep 30",
			label: "dev server",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		expect(ledgerRows(registry).map((row) => row.kind)).toEqual([
			"landing",
			"run",
			"mailbox",
			"run",
		]);
		const { component } = ledger(registry);
		const list = text(component.render(120));
		expect(list).toContain("Watches  4");
		expect(list).toMatch(/⯌ 2 claude→pi\s+universe-pushed\s+unread · just now/);
		expect(list).toMatch(/◇ r2\s+dev server\s+sleep 30\s+running · \d+s/);
		expect(list).toMatch(
			/coms\s+watch-ui-\w+\/coms\s+as pi\s+watching · 2 messages · wakes 3\/3/,
		);
		expect(list).toMatch(/✓ r1\s+echo done\s+echo done\s+exit 0/);
		component.dispose();
	});

	it("marks a message held for Chief, and an exhausted wake count, in the list", () => {
		const { registry } = round();
		const landing = registry.mailboxes[0]?.landings[0];
		if (landing) registry.markDelivery([landing], "held");
		registry.setWakeLimit(1);
		registry.consumeWake();
		const { component } = ledger(registry);
		const list = text(component.render(140));
		expect(list).toMatch(
			/⯍ 2 claude→pi\s+universe-pushed\s+unread · waits for you/,
		);
		expect(list).toMatch(/wakes 0\/1/);
		component.dispose();
	});

	it("opens a message's account: route, read state, delivered pointers; ↵ hands it over", () => {
		const { registry } = round();
		const { component, actions } = ledger(registry);
		component.handleInput("\r");
		const detail = text(component.render(120));
		expect(detail).toContain("2  claude → pi  universe-pushed");
		expect(detail).toContain("not yet — observed, not read");
		expect(detail).toMatch(/delivers\s+plan\.md resolves$/m);
		expect(detail).not.toContain("a96407d8");
		component.handleInput("\r");
		expect(actions.onHand).toHaveBeenCalledWith(
			expect.objectContaining({ name: "02--claude-to-pi--universe-pushed.md" }),
		);
		expect(actions.onClose).toHaveBeenCalled();
		component.dispose();
	});

	it("shows a run's last lines — never 'no output available' while the log has output — and x stops it", async () => {
		const { root, registry } = round();
		const run = registry.startRun({
			command: "echo warming; echo listening on 5173; sleep 30",
			label: "dev server",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		await vi.waitFor(() => expect(run.tail(5)).toContain("listening on 5173"));
		const { component, actions } = ledger(registry);
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		const detail = text(component.render(120));
		expect(detail).toMatch(/r1\s+dev server/);
		expect(detail).toContain("last lines");
		expect(detail).toContain("listening on 5173");
		expect(detail).toMatch(/log\s+\S+r1\.log/);
		expect(detail).toContain("by the companion");
		const exit = ended(run);
		component.handleInput("x");
		expect(actions.onStopRun).toHaveBeenCalledWith(run);
		await exit;
		expect(run.status).toBe("stopped");
		component.handleInput("\x1b");
		expect(text(component.render(120))).toContain("Watches");
		component.dispose();
	});

	it("offers no hand-over for this seat's own post or another seat's message", () => {
		const { coms, registry } = round();
		writeFileSync(join(coms, "03--pi-to-claude--our-answer.md"), "ours");
		writeFileSync(join(coms, "04--claude-to-chief--for-chief.md"), "chief");
		registry.pollNow();
		registry.pollNow();
		const { component, actions } = ledger(registry);
		// Rows: 2 (awaits), mailbox, then history newest first: 4 (chief), 3 (ours).
		component.handleInput("\x1b[B");
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		const chief = text(component.render(140));
		expect(chief).toContain("4  claude → chief");
		expect(chief).toContain("for chief — not this seat's to read");
		expect(chief).not.toContain("ask companion");
		component.handleInput("\r");
		expect(actions.onHand).not.toHaveBeenCalled();
		component.handleInput("\x1b");
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		const ours = text(component.render(140));
		expect(ours).toContain("3  pi → claude");
		expect(ours).toContain("your post — this seat wrote it");
		expect(ours).toMatch(/esc back$/m);
		component.handleInput("d");
		expect(actions.onMarkRead).not.toHaveBeenCalled();
		component.dispose();
	});

	it("offers to ask the companion to read a message that awaits this seat", () => {
		const { registry } = round();
		const landing = registry.mailboxes[0]?.landings[0];
		if (landing) registry.markDelivery([landing], "woke");
		const { component } = ledger(registry);
		component.handleInput("\r");
		const detail = text(component.render(140));
		expect(detail).toContain("↵ ask companion to read · d mark read · esc");
		expect(detail).toContain(
			"not yet — observed, not read · the companion was woken with it",
		);
		component.dispose();
	});

	it("explains the mailbox watch and its limit", () => {
		const { registry } = round();
		const { component } = ledger(registry);
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		const detail = text(component.render(120));
		expect(detail).toMatch(/seat\s+pi\s+set by you/);
		expect(detail).toMatch(
			/watching\s+since just now · 1 messages then · 2 now/,
		);
		expect(detail).toContain("A landing is not a read receipt or an approval.");
		expect(detail).toMatch(
			/wakes\s+3 of 3 wakes left; your next message refills them\./,
		);
		component.dispose();
	});

	it("marks a failed run ✗ and a succeeded one ✓", async () => {
		const { root, registry } = round();
		const failing = registry.startRun({
			command: "exit 2",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		await ended(failing);
		const passing = registry.startRun({
			command: "true",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		await ended(passing);
		const { component } = ledger(registry);
		const list = text(component.render(140));
		expect(list).toMatch(/✗ r1\s+exit 2/);
		expect(list).toMatch(/✓ r2\s+true/);
		expect(list).not.toMatch(/[●◦✕]/);
		component.dispose();
	});

	it("fits every width, empty or full", async () => {
		const empty = new WatchRegistry();
		registries.push(empty);
		const { registry, root } = round();
		registry.startRun({
			command: "sleep 30",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		for (const target of [empty, registry]) {
			const { component } = ledger(target);
			for (const width of [1, 4, 12, 24, 40, 80, 120]) {
				for (const line of component.render(width))
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
			}
			component.handleInput("\r");
			for (const width of [1, 12, 40, 120]) {
				for (const line of component.render(width))
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
			}
			component.dispose();
		}
	});
});

describe("the watches card", () => {
	function stage(registry: WatchRegistry, shown: () => boolean = () => true) {
		const kb = new KeybindingsManager();
		setKeybindings(kb);
		const tui = {
			terminal: { rows: 40, columns: 100 },
			requestRender: vi.fn(),
		} as unknown as TUI;
		const editor = new CustomEditor(tui, getEditorTheme(), kb);
		editor.focused = true;
		const card = new WatchCard(registry, tui, shown);
		// The interactive mode stacks them: the card, its parting row, the prompt.
		const frame = (width = 100) => [
			...card.render(width),
			...editor.render(width),
		];
		return { card, editor, frame };
	}
	const rows = (lines: string[]) => lines.map((line) => plain(line).trimEnd());
	/** Click the first occurrence of `word` in the frame. */
	function click(
		card: WatchCard,
		frame: string[],
		word: string | RegExp,
		press = true,
	): boolean {
		const lines = rows(frame);
		const row = lines.findIndex((line) =>
			typeof word === "string" ? line.includes(word) : word.test(line),
		);
		expect(row, `no line with ${String(word)}`).toBeGreaterThanOrEqual(0);
		const line = lines[row] ?? "";
		const column =
			typeof word === "string" ? line.indexOf(word) : line.search(word);
		return card.handleClick(frame, row, column + 1, press);
	}

	it("draws nothing at rest: a watched mailbox alone adds no rows", () => {
		const { registry } = round();
		const landing = registry.mailboxes[0]?.landings[0];
		if (landing) registry.dismissLanding(landing.path);
		const { card } = stage(registry);
		expect(card.render(100)).toEqual([]);
		card.dispose();
	});

	it("is a band of its own above the prompt card, parted from it by one row of the terminal's background", () => {
		const { registry } = round();
		const { card, editor, frame } = stage(registry);
		const painted = card.render(100);
		const lines = rows(painted);
		expect(lines[0]).toBe("");
		expect(lines[1]).toMatch(
			/^ {2}⯌ 2 claude→pi\s+universe-pushed\s+unread · just now$/,
		);
		expect(lines[2]).toBe("");
		// The parting row is bare: no band surface, nothing drawn.
		expect(painted.at(-1)).toBe("");
		// The prompt card holds only the prompt.
		expect(rows(editor.render(100))).toEqual([
			"",
			expect.stringMatching(/^ {2}›/),
			"",
		]);
		expect(rows(frame()).slice(4)).toEqual(rows(editor.render(100)));
		// The foot names only the standing watch while the card is mounted.
		expect(registry.hasSurface).toBe(true);
		expect(registry.catchword({ standing: true })?.label).toBe("coms as pi");
		card.dispose();
		expect(registry.hasSurface).toBe(false);
	});

	it("never takes a key: with the ledger open the prompt keeps every letter typed", () => {
		const { registry } = round();
		const { card, editor } = stage(registry);
		expect(registry.openSurface()).toBe(true);
		expect(card.isOpen).toBe(true);
		expect("handleInput" in card).toBe(false);
		for (const key of ["x", "d", " ", "o", "k"]) editor.handleInput(key);
		editor.handleInput("!");
		expect(editor.getText()).toBe("xd ok!");
		expect(card.isOpen).toBe(true);
		card.dispose();
	});

	it("the catchword toggles it: open, then folded, and the registry says which", () => {
		const { registry } = round();
		const { card, frame } = stage(registry);
		expect(registry.surfaceOpen).toBe(false);
		expect(registry.toggleSurface()).toBe(true);
		expect(card.isOpen).toBe(true);
		expect(registry.surfaceOpen).toBe(true);
		const open = rows(frame());
		expect(open[1]).toMatch(/^ {2}Watches {2}2\s+\[x\]$/);
		// A quiet row parts the header from the list.
		expect(open[2]).toBe("");
		expect(open.some((line) => /⯌ 2 claude→pi/.test(line))).toBe(true);
		expect(registry.toggleSurface()).toBe(true);
		expect(card.isOpen).toBe(false);
		expect(registry.surfaceOpen).toBe(false);
		expect(rows(frame())[1]).toMatch(/^ {2}⯌ 2 claude→pi/);
		card.dispose();
	});

	it("answers the pointer: a row opens its account, its words act, back and close fold it", () => {
		const { registry } = round();
		const { card, frame } = stage(registry);
		registry.openSurface();
		expect(click(card, frame(), "⯌ 2 claude→pi")).toBe(true);
		const account = rows(frame()).join("\n");
		expect(account).toContain("2  claude → pi  universe-pushed");
		expect(account).toMatch(/ask companion to read · mark read · \[←\]$/m);
		expect(account).not.toContain("↵");
		// The release of the same gesture is consumed, never acted on twice.
		expect(click(card, frame(), "[←]", false)).toBe(true);
		expect(rows(frame()).join("\n")).toContain("universe-pushed");
		click(card, frame(), "mark read");
		expect(registry.mailboxes[0]?.landings[0]?.read).toBe(true);
		expect(rows(frame()).join("\n")).toMatch(/universe-pushed\s+\[←\]$/m);
		click(card, frame(), "[←]");
		expect(rows(frame())[1]).toMatch(/Watches/);
		click(card, frame(), "[x]");
		expect(card.isOpen).toBe(false);
		card.dispose();
	});

	it("hands a waiting letter to the companion with one click, and folds", () => {
		const { registry } = round();
		const handed: string[] = [];
		const unbind = registry.bindDeliverer((event) => {
			if (event.type === "hand") handed.push(event.landing.name);
		});
		const { card, frame } = stage(registry);
		registry.openSurface();
		click(card, frame(), "⯌ 2 claude→pi");
		click(card, frame(), "ask companion to read");
		expect(handed).toEqual(["02--claude-to-pi--universe-pushed.md"]);
		expect(card.isOpen).toBe(false);
		unbind();
		card.dispose();
	});

	it("a letter handed over says so and offers no second hand-over until that one is over", () => {
		const { registry } = round();
		const unbind = registry.bindDeliverer(() => {});
		const landing = registry.mailboxes[0]?.landings.at(-1);
		if (!landing) throw new Error("no landing");
		landing.delivery = "held";
		expect(registry.catchword()?.label).toContain("waits for you");
		const { card, frame } = stage(registry);
		registry.openSurface();
		click(card, frame(), "2 claude→pi");
		click(card, frame(), "ask companion to read");
		expect(rows(frame()).join("\n")).toMatch(
			/2 claude→pi\s+universe-pushed\s+unread · companion asked/,
		);
		expect(registry.catchword()?.label).not.toContain("waits for you");
		click(card, frame(), "2 claude→pi");
		const account = rows(frame()).join("\n");
		expect(account).not.toContain("ask companion to read");
		expect(account).toMatch(/mark read · \[←\]$/m);
		expect(account).toContain("the companion has been asked to read it");
		registry.settleHandOvers();
		expect(rows(frame()).join("\n")).toContain("ask companion to read");
		expect(registry.catchword()?.label).toContain("waits for you");
		unbind();
		card.dispose();
	});

	it("a click on a shut card's row opens that row's account; stop stops a live run", async () => {
		const { root, coms, registry } = round();
		for (const n of [3, 4, 5])
			writeFileSync(join(coms, `0${n}--claude-to-pi--more-${n}.md`), `m${n}`);
		registry.pollNow();
		registry.pollNow();
		const run = registry.startRun({
			command: "sleep 30",
			label: "full gate",
			cwd: root,
			origin: "companion",
			logDir: join(root, "logs"),
		});
		const { card, frame } = stage(registry);
		const shut = rows(card.render(100));
		// Four letters and one run: the newest letter, and the run, stay in view.
		expect(shut[1]).toContain("⯌ 5 claude→pi");
		expect(shut[2]).toMatch(/◇ r\d\s+full gate\s+sleep 30\s+running/);
		expect(shut[3]).toBe("  +3 more · /watch opens the ledger");
		click(card, frame(), "full gate");
		expect(card.isOpen).toBe(true);
		expect(rows(frame()).join("\n")).toContain("command   sleep 30");
		const exit = ended(run);
		click(card, frame(), /stop · \[←\]$/);
		await exit;
		expect(run.status).toBe("stopped");
		card.dispose();
	});

	it("the +N more line opens the whole ledger", () => {
		const { coms, registry } = round();
		for (const n of [3, 4, 5])
			writeFileSync(join(coms, `0${n}--claude-to-pi--more-${n}.md`), `m${n}`);
		registry.pollNow();
		registry.pollNow();
		const { card, frame } = stage(registry);
		click(card, frame(), "+2 more");
		expect(rows(frame())[1]).toMatch(/^ {2}Watches {2}5/);
		card.dispose();
	});

	it("misses nothing outside it: a click on the prompt or the transcript is not the card's", () => {
		const { registry } = round();
		const { card, frame } = stage(registry);
		const painted = frame();
		const prompt = rows(painted).findIndex((line) => line.includes("›"));
		expect(card.handleClick(painted, prompt, 5, true)).toBe(false);
		expect(card.handleClick(["transcript", ...painted], 0, 2, true)).toBe(
			false,
		);
		expect(card.isOpen).toBe(false);
		card.dispose();
	});

	it("yields while something stands in for the prompt: no card, and /watch opens the ledger over the prompt", () => {
		const { registry } = round();
		let shown = false;
		const { card } = stage(registry, () => shown);
		expect(card.render(100)).toEqual([]);
		expect(registry.hasSurface).toBe(false);
		expect(registry.toggleSurface()).toBe(false);
		expect(card.isOpen).toBe(false);
		shown = true;
		expect(registry.toggleSurface()).toBe(true);
		expect(card.isOpen).toBe(true);
		card.dispose();
	});

	it("lets go of the registry: a newer card retires the last, and dispose is final and idempotent", () => {
		const { registry } = round();
		const oldTui = { requestRender: vi.fn() } as unknown as TUI;
		const newTui = { requestRender: vi.fn() } as unknown as TUI;
		const old = new WatchCard(registry, oldTui);
		const fresh = new WatchCard(registry, newTui);
		vi.mocked(oldTui.requestRender).mockClear();
		// A registry change reaches only the card on screen.
		registry.setWakeLimit(5);
		registry.watchMailbox(registry.mailboxes[0]?.dir ?? "", "pi");
		expect(oldTui.requestRender).not.toHaveBeenCalled();
		expect(newTui.requestRender).toHaveBeenCalled();
		expect(old.render(100)).toEqual([]);
		old.open();
		expect(old.isOpen).toBe(false);
		// The retired card's late dispose must not unmount its successor.
		old.dispose();
		expect(registry.hasSurface).toBe(true);
		fresh.dispose();
		fresh.dispose();
		expect(registry.hasSurface).toBe(false);
		vi.mocked(newTui.requestRender).mockClear();
		registry.watchMailbox(registry.mailboxes[0]?.dir ?? "", "pi");
		expect(newTui.requestRender).not.toHaveBeenCalled();
	});

	it("fits every width, open or shut, and keeps its words clickable when narrow", () => {
		const { registry } = round();
		const { card, frame } = stage(registry);
		for (const width of [12, 30, 60, 100, 160]) {
			for (const line of card.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
		card.open();
		for (const width of [12, 30, 60, 100, 160]) {
			for (const line of card.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
		click(card, frame(60), "⯌ 2");
		// Too narrow for the route and the words: the words take their own line.
		const narrow = frame(60);
		expect(rows(narrow).join("\n")).toMatch(
			/^ {2}ask companion to read · mark/m,
		);
		click(card, narrow, "ask companion to read");
		expect(card.isOpen).toBe(false);
		card.dispose();
	});
});
