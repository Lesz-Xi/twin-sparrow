import {
	Container,
	type Terminal,
	Text,
	TUI,
	type ViewportRidgeMarker,
	visibleWidth,
} from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { resolveToolRowClick } from "../src/modes/interactive/components/tool-row-hit-test.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

const ED2 = "\x1b[2J";
const ED3 = "\x1b[3J";

class FakeTerminal implements Terminal {
	writes: string[] = [];
	mouseMotionStates: boolean[] = [];
	constructor(
		public cols = 100,
		public rowCount = 12,
	) {}
	start(): void {}
	stop(): void {}
	async drainInput(): Promise<void> {}
	write(data: string): void {
		this.writes.push(data);
	}
	get columns(): number {
		return this.cols;
	}
	get rows(): number {
		return this.rowCount;
	}
	get kittyProtocolActive(): boolean {
		return false;
	}
	moveBy(): void {}
	hideCursor(): void {}
	showCursor(): void {}
	clearLine(): void {}
	clearFromCursor(): void {}
	clearScreen(): void {}
	setTitle(): void {}
	setMouseMotionReporting(enabled: boolean): void {
		this.mouseMotionStates.push(enabled);
	}
	/** All output since the last mark. */
	takeOutput(): string {
		const out = this.writes.join("");
		this.writes = [];
		return out;
	}
}

function flush(): Promise<void> {
	// TUI renders are scheduled via setImmediate (kept off process.nextTick so
	// input/timers are never starved) — tests flush on the same phase.
	return new Promise((resolve) => setImmediate(resolve));
}

function makeRows(count: number, tag: string): Text[] {
	return Array.from(
		{ length: count },
		(_, i) => new Text(`${tag} row ${i}`, 0, 0),
	);
}

function requiredFixture<T>(value: T | null | undefined, label: string): T {
	if (value === null || value === undefined) {
		throw new Error(`Missing repaint fixture: ${label}`);
	}
	return value;
}

function makeReadTool(
	id: string,
	path: string,
	body: string,
	ui: TUI,
): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"read",
		id,
		{ path },
		{},
		undefined,
		ui,
		"/tmp",
	);
	tool.setArgsComplete();
	tool.updateResult({
		content: [{ type: "text", text: body }],
		isError: false,
	});
	return tool;
}

let activeUi: TUI | undefined;
afterEach(() => {
	activeUi?.stop();
	activeUi = undefined;
	vi.unstubAllEnvs();
});

function sendTuiInput(ui: TUI, data: string): void {
	(ui as unknown as { handleInput(input: string): void }).handleInput(data);
}

describe("checked repaint fixtures", () => {
	it.each([null, undefined])(
		"rejects missing fixture %s before use",
		(value) => {
			expect(() => requiredFixture(value, "missing value")).toThrow(
				"Missing repaint fixture: missing value",
			);
		},
	);

	it("preserves valid values, including falsy values and object identity", () => {
		const value = { row: 0 };
		expect(requiredFixture(value, "row")).toBe(value);
		expect(requiredFixture(0, "zero")).toBe(0);
		expect(requiredFixture(false, "false")).toBe(false);
		expect(requiredFixture("", "empty string")).toBe("");
	});
});

describe("host wheel sensitivity", () => {
	it.each([
		{
			name: "Aurelian",
			embedded: "1",
			host: "aurelian",
			override: "",
			expectedLines: 3,
		},
		{
			name: "generic terminals",
			embedded: "0",
			host: "generic",
			override: "",
			expectedLines: 4,
		},
		{
			name: "an explicit one-line override",
			embedded: "1",
			host: "aurelian",
			override: "1",
			expectedLines: 1,
		},
	])(
		"scrolls $expectedLines lines per wheel event for $name",
		async (testCase) => {
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", testCase.embedded);
			vi.stubEnv("AURELIAN_EVENT_BRIDGE", "0");
			vi.stubEnv("PI_TUI_HOST", testCase.host);
			vi.stubEnv("PI_TUI_MOUSE_SCROLL_LINES", testCase.override);
			const term = new FakeTerminal(100, 12);
			const ui = new TUI(term, false);
			activeUi = ui;
			for (const row of makeRows(50, "sensitivity")) ui.addChild(row);
			ui.requestRender();
			await flush();
			const bottomTop = ui.getViewportMetrics().bottomTop;

			sendTuiInput(ui, "\x1b[<64;40;6M");
			await flush();

			expect(ui.getViewportMetrics().top).toBe(
				bottomTop - testCase.expectedLines,
			);
		},
	);
});

describe("continuous downward scrolling", () => {
	it("does not clear unchanged tall content for repeated wheel-down at bottom", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(50, "tail")) ui.addChild(row);
		ui.requestRender();
		await flush();
		term.takeOutput();
		for (let index = 0; index < 12; index += 1) {
			sendTuiInput(ui, "\x1b[<65;40;6M");
			await flush();
		}
		const output = term.takeOutput();
		expect(output).not.toContain(ED2);
		expect(output).not.toContain(ED3);
		expect(ui.getViewportFollowState()).toBe("following");
	});

	it("does not clear on redundant host render requests at the live edge", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(50, "host")) ui.addChild(row);
		ui.requestRender();
		await flush();
		term.takeOutput();
		for (let index = 0; index < 8; index += 1) {
			ui.scrollViewport(3);
			ui.requestRender();
			await flush();
		}
		expect(term.takeOutput()).not.toContain(ED2);
	});

	it("returns to following through an in-place viewport paint without clearing", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(50, "return")) ui.addChild(row);
		ui.requestRender();
		await flush();
		ui.scrollViewport(-9);
		await flush();
		term.takeOutput();
		for (let index = 0; index < 4; index += 1) {
			ui.scrollViewport(3);
			await flush();
		}
		const output = term.takeOutput();
		expect(output).not.toContain(ED2);
		expect(output).not.toContain(ED3);
		expect(ui.getViewportFollowState()).toBe("following");
		expect(ui.getPaintedContentFrame()?.lines.length).toBe(50);
	});
});

describe("reader-owned viewport and semantic state ruler", () => {
	it("preserves the exact reading anchor and returns through the bottom control", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(40, "history")) ui.addChild(row);
		ui.setViewportRidge({
			minWidth: 72,
			markers: () => [
				{
					id: "current",
					component: ui.children[0],
					label: "Current",
					current: true,
				},
			],
			styles: {
				tick: (text) => text,
				marker: (text) => text,
				active: (text) => text,
				current: (text) => text,
				unseen: (text) => text,
				error: (text) => text,
				previewBorder: (text) => text,
				previewText: (text) => text,
				returnControl: (text) => text,
			},
		});
		ui.requestRender();
		await flush();

		ui.scrollViewport(-5);
		await flush();
		expect(ui.getViewportFollowState()).toBe("reading");

		// A small scroll still inside the live bottom screenful shows no ↓.
		expect(term.takeOutput()).not.toContain("↓");

		// Scrolling a full screenful up reveals the return control.
		ui.scrollViewport(-15);
		await flush();
		const heldTop = ui.getViewportMetrics().top;
		expect(ui.getViewportFollowState()).toBe("reading");

		for (let index = 0; index < 5; index += 1) {
			ui.addChild(new Text(`live output ${index}`, 0, 0));
			ui.noteViewportOutputPending();
			ui.requestRender({ repaint: true, preserveViewport: true });
			await flush();
			expect(ui.getViewportMetrics().top).toBe(heldTop);
		}
		expect(ui.getPendingViewportUpdateCount()).toBe(5);
		const rawReturnOutput = term.takeOutput();
		expect(rawReturnOutput).toContain("\x1b[1m↓\x1b[22m");
		const returnOutput = stripAnsiForHitTest(rawReturnOutput);
		expect(returnOutput).toContain("  ↓  ");
		expect(returnOutput).not.toContain("╭───╮");
		expect(returnOutput).not.toContain("│ ↓ │");
		expect(returnOutput).not.toContain("╰───╯");

		// The fixed bottom-center control is a direct return to the live edge.
		sendTuiInput(ui, "\u001b[<0;50;11M");
		await flush();
		expect(ui.getViewportFollowState()).toBe("following");
		expect(ui.getViewportMetrics().atBottom).toBe(true);
		expect(ui.getPendingViewportUpdateCount()).toBe(0);

		// End remains the keyboard-equivalent path.
		ui.scrollViewport(-3);
		await flush();
		sendTuiInput(ui, "\u001b[F");
		await flush();
		expect(ui.getViewportFollowState()).toBe("following");
	});

	it("holds the painted transcript snapshot through live growth until explicit return", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(40, "source");
		for (const row of rows) ui.addChild(row);
		ui.requestRender();
		await flush();

		ui.scrollViewport(-9);
		await flush();
		const heldTop = ui.getViewportMetrics().top;
		const heldLine = stripAnsiForHitTest(
			ui.getPaintedContentFrame()?.lines[heldTop] ?? "",
		);
		expect(ui.getViewportFollowState()).toBe("reading");
		expect(heldLine).toContain(`source row ${heldTop}`);
		term.takeOutput();

		const heldSourceRow = rows[heldTop];
		if (!heldSourceRow) throw new Error("Held source row was not found");
		heldSourceRow.setText("source row replaced by live edit");
		ui.addChild(new Text("new Chief prompt at live edge", 0, 0));
		ui.requestRender();
		await flush();
		await new Promise<void>((resolve) => setTimeout(resolve, 160));
		await flush();

		const heldFrame = ui.getPaintedContentFrame();
		expect(ui.getViewportMetrics().top).toBe(heldTop);
		expect(heldFrame?.lines).toHaveLength(40);
		expect(stripAnsiForHitTest(heldFrame?.lines[heldTop] ?? "")).toBe(heldLine);
		expect(heldFrame?.lines.join("\n")).not.toContain(
			"new Chief prompt at live edge",
		);
		expect(term.takeOutput()).not.toContain("source row replaced by live edit");

		ui.scrollViewportToBottom();
		await flush();
		const liveFrame = ui.getPaintedContentFrame();
		expect(ui.getViewportFollowState()).toBe("following");
		expect(liveFrame?.lines).toHaveLength(41);
		expect(liveFrame?.lines.join("\n")).toContain(
			"source row replaced by live edit",
		);
		expect(liveFrame?.lines.join("\n")).toContain(
			"new Chief prompt at live edge",
		);
	});

	it("keeps pre-compaction source readable until the reader returns live", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(48, "pre-compaction source")) ui.addChild(row);
		ui.requestRender();
		await flush();

		ui.scrollViewport(-1_000);
		await flush();
		expect(ui.getViewportFollowState()).toBe("reading");
		expect(ui.getViewportMetrics().top).toBe(0);
		const before = ui.getPaintedContentFrame();
		expect(before?.lines.join("\n")).toContain("pre-compaction source row 0");
		term.takeOutput();

		ui.clear();
		ui.addChild(new Text("[compaction]", 0, 0));
		for (const row of makeRows(24, "post-compaction live")) ui.addChild(row);
		ui.requestRender();
		await flush();
		await new Promise<void>((resolve) => setTimeout(resolve, 160));
		await flush();

		const held = ui.getPaintedContentFrame();
		expect(ui.getViewportFollowState()).toBe("reading");
		expect(ui.getViewportMetrics().top).toBe(0);
		expect(held?.lines).toHaveLength(48);
		expect(held?.lines.join("\n")).toContain("pre-compaction source row 0");
		expect(held?.lines.join("\n")).not.toContain("[compaction]");
		expect(term.takeOutput()).not.toContain("[compaction]");

		ui.scrollViewportToBottom();
		await flush();
		const live = ui.getPaintedContentFrame();
		expect(ui.getViewportFollowState()).toBe("following");
		expect(live?.lines).toHaveLength(25);
		expect(live?.lines.join("\n")).toContain("[compaction]");
		expect(live?.lines.join("\n")).toContain("post-compaction live row 23");
	});

	it("navigates stable marker components and keeps hover traffic out of focus", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		const input: string[] = [];
		ui.setFocus({
			render: () => [],
			invalidate: () => {},
			handleInput: (data: string) => input.push(data),
		});
		for (const row of makeRows(18, "before")) ui.addChild(row);
		const checkpoint = new Text(
			[
				"Which one here should I upload?",
				"",
				"Upload main.tex.",
				"",
				"Do not upload:",
				" • main 2.tex unless it is specifically needed",
			].join("\n"),
			0,
			0,
		);
		ui.addChild(checkpoint);
		for (const row of makeRows(28, "after")) ui.addChild(row);
		ui.setViewportRidge({
			minWidth: 72,
			markers: () => [
				{
					id: "checkpoint",
					component: checkpoint,
					label: "Earlier checkpoint",
					description: "Stable semantic anchor",
				},
				{ id: "current", label: "Current", current: true },
			],
			styles: {
				tick: (text) => text,
				marker: (text) => text,
				active: (text) => text,
				current: (text) => text,
				unseen: (text) => text,
				error: (text) => text,
				previewBorder: (text) => text,
				previewText: (text) => text,
				returnControl: (text) => text,
			},
		});
		ui.requestRender();
		await flush();
		for (const row of makeRows(8, "later growth")) ui.addChild(row);
		ui.requestRender({ repaint: true, preserveViewport: true });
		await flush();

		// Wheel traffic in the ruler gutter still scrolls the transcript; a
		// secondary-button press cannot accidentally activate a semantic state.
		sendTuiInput(ui, "\u001b[<2;99;5M");
		await flush();
		expect(ui.getViewportFollowState()).toBe("following");
		sendTuiInput(ui, "\u001b[<64;99;5M");
		await flush();
		expect(ui.getViewportFollowState()).toBe("reading");
		sendTuiInput(ui, "\u001b[F");
		await flush();

		// Probe only the owned right cluster. Hover shows the component's actual
		// transcript body, and motion must never reach the focused editor.
		for (let row = 1; row <= term.rows; row += 1) {
			sendTuiInput(ui, `\u001b[<35;99;${row}M`);
			await flush();
		}
		expect(input).toEqual([]);
		const previewOutput = term.takeOutput();
		expect(previewOutput).toContain("Which one here should I upload?");
		expect(previewOutput).toContain("Upload main.tex.");

		for (let row = 1; row <= term.rows; row += 1) {
			sendTuiInput(ui, `\u001b[<0;99;${row}M`);
			await flush();
			if (ui.getViewportFollowState() === "reading") break;
		}
		expect(ui.getViewportFollowState()).toBe("reading");
		expect(ui.getViewportMetrics().top).toBe(16);

		// A clicked marker gives the ruler keyboard focus. Down selects current;
		// Enter returns to the live edge and releases buffered output ownership.
		sendTuiInput(ui, "\u001b[B");
		sendTuiInput(ui, "\r");
		await flush();
		expect(ui.getViewportFollowState()).toBe("following");
		expect(ui.getViewportMetrics().atBottom).toBe(true);
	});

	it("grows beyond five checkpoints without moving a hovered target", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(10, "before root")) ui.addChild(row);
		const root = new Text("context root", 0, 0);
		const second = new Text("second prompt", 0, 0);
		ui.addChild(root);
		ui.addChild(second);
		for (const row of makeRows(20, "live growth")) ui.addChild(row);
		let markers: ViewportRidgeMarker[] = [
			{
				id: "root",
				component: root,
				label: "Context root",
				root: true,
			},
		];
		ui.setViewportRidge({
			minWidth: 72,
			markers: () => markers,
			styles: {
				tick: String,
				marker: String,
				active: String,
				current: String,
				unseen: String,
				error: String,
				previewBorder: String,
				previewText: String,
				returnControl: String,
			},
		});
		ui.requestRender();
		await flush();

		const geometry = ui as unknown as {
			paintedViewportRidge?: {
				rowIds: ReadonlyMap<number, string>;
			};
		};
		const paintedRows = (): ReadonlyMap<number, string> =>
			geometry.paintedViewportRidge?.rowIds ?? new Map();
		const rowFor = (id: string): number | undefined =>
			[...paintedRows()].find(([, markerId]) => markerId === id)?.[0];
		const initialLatestRow = rowFor("root");

		markers = [
			{ id: "root", component: root, label: "Context root", root: true },
			{ id: "prompt-2", component: second, label: "Second prompt" },
		];
		ui.refreshViewportRidge();
		await flush();
		expect(rowFor("prompt-2")).toBe(initialLatestRow);

		const rootRow = rowFor("root");
		if (rootRow === undefined) throw new Error("Root marker was not painted");
		sendTuiInput(ui, `\u001b[<35;99;${rootRow}M`);
		await flush();
		const hoveredRows = [...paintedRows()];

		markers = [
			{ id: "root", component: root, label: "Context root", root: true },
			...Array.from({ length: 7 }, (_, index) => ({
				id: `prompt-${index + 2}`,
				component: second,
				label: `Prompt ${index + 2}`,
			})),
		];
		ui.refreshViewportRidge();
		await flush();
		expect([...paintedRows()]).toEqual(hoveredRows);

		// Leaving the owned gutter releases the interaction snapshot and admits
		// all checkpoints that fit, rather than enforcing an arbitrary five-tick cap.
		sendTuiInput(ui, `\u001b[<35;50;${rootRow}M`);
		await flush();
		expect(geometry.paintedViewportRidge?.rowIds.size).toBe(8);
		expect(rowFor("root")).toBe(3);
		expect(rowFor("prompt-8")).toBe(10);

		// The root is structural: it returns to the exact transcript top even when
		// its preview component begins lower in the rendered component tree.
		sendTuiInput(ui, `\u001b[<0;99;${rowFor("root")}M`);
		await flush();
		expect(ui.getViewportFollowState()).toBe("reading");
		expect(ui.getViewportMetrics().top).toBe(0);
	});

	it.each([
		["standalone", "0", "0"],
		["Aurelian embedded", "1", "1"],
	])(
		"keeps the right cluster in the %s viewport path",
		async (_name, embedded, bridge) => {
			vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", embedded);
			vi.stubEnv("AURELIAN_EVENT_BRIDGE", bridge);
			const term = new FakeTerminal(100, 12);
			const ui = new TUI(term, false);
			activeUi = ui;
			for (const row of makeRows(30, "path")) ui.addChild(row);
			ui.setViewportRidge({
				minWidth: 72,
				markers: () => [
					{
						id: "current",
						component: ui.children[0],
						label: "Current",
						current: true,
					},
				],
				styles: {
					tick: (text) => text,
					marker: (text) => text,
					active: (text) => text,
					current: (text) => text,
					unseen: (text) => text,
					error: (text) => text,
					previewBorder: (text) => text,
					previewText: (text) => text,
					returnControl: (text) => text,
				},
			});
			ui.requestRender();
			await flush();
			expect(ui.getPaintedContentFrame()?.contentWidth).toBe(96);
			expect(term.mouseMotionStates).toContain(true);
			const output = stripAnsiForHitTest(term.takeOutput());
			expect(output).toContain("─ ");
			expect(output).not.toContain("   │");
			const geometry = ui as unknown as {
				paintedViewportRidge?: {
					startCol: number;
					rowIds: ReadonlyMap<number, string>;
				};
			};
			expect(geometry.paintedViewportRidge?.startCol).toBe(96);
			expect([
				...requiredFixture(
					geometry.paintedViewportRidge,
					"painted viewport ridge",
				).rowIds.keys(),
			]).toEqual([6]);
			// Blank edge above the cluster must not become a navigation target.
			sendTuiInput(ui, "\u001b[<0;99;1M");
			expect(ui.getViewportFollowState()).toBe("following");
			term.rowCount = 40;
			ui.requestRender({ repaint: true, preserveViewport: true });
			await flush();
			expect(geometry.paintedViewportRidge?.rowIds.size).toBe(1);
			// Removing transcript anchors hides startup chrome and releases width.
			ui.setViewportRidge({
				markers: () => [{ id: "current", label: "Ready", current: true }],
				styles: {
					tick: String,
					marker: String,
					active: String,
					current: String,
					unseen: String,
					error: String,
					previewBorder: String,
					previewText: String,
					returnControl: String,
				},
			});
			ui.requestRender();
			await flush();
			expect(geometry.paintedViewportRidge).toBeUndefined();
			expect(ui.getPaintedContentFrame()?.contentWidth).toBe(100);
		},
	);

	it("hides the ruler but keeps the return control below its useful width", async () => {
		const term = new FakeTerminal(60, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(30, "narrow")) ui.addChild(row);
		ui.setViewportRidge({
			minWidth: 72,
			markers: () => [
				{
					id: "current",
					component: ui.children[0],
					label: "Current",
					current: true,
				},
			],
			styles: {
				tick: (text) => text,
				marker: (text) => text,
				active: (text) => text,
				current: (text) => text,
				unseen: (text) => text,
				error: (text) => text,
				previewBorder: (text) => text,
				previewText: (text) => text,
				returnControl: (text) => text,
			},
		});
		ui.requestRender();
		await flush();
		ui.scrollViewport(-15);
		ui.noteViewportOutputPending();
		await flush();
		expect(term.mouseMotionStates).not.toContain(true);
		expect(ui.getPaintedContentFrame()?.contentWidth).toBe(60);
		const returnOutput = stripAnsiForHitTest(term.takeOutput());
		expect(returnOutput).toContain("  ↓  ");
		expect(returnOutput).not.toContain("╭───╮");
		expect(returnOutput).not.toContain("│ ↓ │");
		expect(returnOutput).not.toContain("╰───╯");
	});
});

describe("in-place repaint (no ED 2 screen blank)", () => {
	it("expand-style repaint rewrites rows absolutely without \\x1b[2J", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(40, "A");
		for (const row of rows) ui.addChild(row);

		ui.requestRender();
		await flush();
		term.takeOutput(); // first render may clear — not under test

		// Accordion-shaped change: a mid row mutates and content height grows.
		requiredFixture(rows[20], "row 20").setText("A row 20 EXPANDED");
		ui.addChild(new Text("appended body line", 0, 0));
		ui.requestRender({ repaint: true, preserveViewport: true });
		await flush();

		const out = term.takeOutput();
		expect(out).not.toContain(ED2);
		expect(out).not.toContain(ED3);
		// Absolute per-row rewrite addressing must be present.
		// biome-ignore lint/suspicious/noControlCharactersInRegex: assert emitted terminal control sequences
		expect(out).toMatch(/\x1b\[\d+;1H\x1b\[2K/);
	});

	it("defers ordinary content paints while reading but permits an explicit in-place repaint", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(60, "B");
		for (const row of rows) ui.addChild(row);

		ui.requestRender();
		await flush();
		ui.scrollViewport(-10); // user scrolls up → manual viewport
		await flush();
		expect(ui.isViewportFrozen()).toBe(true);
		term.takeOutput();

		// Ordinary streaming/loader growth stays behind the reader-held snapshot.
		const liveTail = rows[59];
		if (!liveTail) throw new Error("Live tail row was not found");
		liveTail.setText("B row 59 stream growth");
		ui.requestRender();
		await flush();
		expect(term.takeOutput()).not.toContain("B row 59 stream growth");

		// A direct reading action such as expanding an accordion is allowed to
		// repaint the current frame, but must remain in-place and avoid ED 2/3.
		const expandedRow = rows[49];
		if (!expandedRow) throw new Error("Expandable row was not found");
		expandedRow.setText("B row 49 explicitly expanded");
		ui.requestRender({ repaint: true, preserveViewport: true });
		await flush();

		const out = term.takeOutput();
		expect(out).not.toContain(ED2);
		expect(out).not.toContain(ED3);
		// biome-ignore lint/suspicious/noControlCharactersInRegex: assert emitted terminal control sequences
		expect(out).toMatch(/\x1b\[\d+;1H\x1b\[2K/);
	});
});

describe("scrolled hit-test frame (dead-click regression)", () => {
	it("getPaintedContentFrame returns FULL content after idle viewport scrolls", async () => {
		const term = new FakeTerminal(100, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		for (const row of makeRows(50, "C")) ui.addChild(row);

		ui.requestRender();
		await flush();
		ui.scrollViewport(-9); // wheel up → viewport-only diff render
		await flush();
		ui.scrollViewport(-9);
		await flush();

		const metrics = ui.getViewportMetrics();
		expect(metrics.top).toBeGreaterThan(0);
		const frame = requiredFixture(
			ui.getPaintedContentFrame(),
			"scrolled content frame",
		);
		expect(frame).not.toBeNull();
		// The regression: previousLines held a height-sized slice; full-content
		// indices (metrics.top + screenRow) then indexed past the array.
		expect(frame.lines.length).toBe(metrics.contentLines);
		// Full-content index must land on the row the user sees at screen row 0.
		expect(stripAnsiForHitTest(frame.lines[metrics.top] ?? "")).toContain(
			`C row ${metrics.top}`,
		);
	});

	it("a › header click resolves after scrolling up (idle)", async () => {
		const term = new FakeTerminal(120, 12);
		const ui = new TUI(term, false);
		activeUi = ui;

		for (const row of makeRows(20, "top")) ui.addChild(row);
		const card = new ToolTraceCardComponent();
		const tool = makeReadTool(
			"t1",
			"/tmp/alpha/SKILL.md",
			"# Alpha\nbody\n",
			ui,
		);
		card.addTool(tool);
		const chat = new Container();
		chat.addChild(card);
		ui.addChild(chat);
		for (const row of makeRows(20, "bottom")) ui.addChild(row);

		ui.requestRender();
		await flush();
		// Scroll up until the tool header (around content index 20) is inside
		// the visible window.
		for (let i = 0; i < 8 && ui.getViewportMetrics().top > 14; i++) {
			ui.scrollViewport(-3);
			await flush();
		}

		const frame = requiredFixture(
			ui.getPaintedContentFrame(),
			"clickable content frame",
		);
		expect(frame).not.toBeNull();
		const metrics = ui.getViewportMetrics();
		expect(frame.lines.length).toBe(metrics.contentLines);

		// Locate the painted header row (full-content index) like a user click:
		// contentLine = metrics.top + (screenRow - 1).
		const headerIndex = frame.lines.findIndex((line) => {
			const plain = stripAnsiForHitTest(line);
			return /▸\s+Read SKILL\.md/.test(plain);
		});
		expect(headerIndex).toBeGreaterThanOrEqual(0);
		// Header must be inside the visible window for a real click.
		expect(headerIndex).toBeGreaterThanOrEqual(metrics.top);
		expect(headerIndex).toBeLessThan(metrics.top + metrics.height);

		// Hit testing needs the component tree, not TUI's private input handler.
		const clickRoot = new Container();
		for (const child of ui.children) clickRoot.addChild(child);
		const hit = resolveToolRowClick({
			root: clickRoot,
			contentWidth: frame.contentWidth,
			contentLine: headerIndex,
			paintedLine: frame.lines[headerIndex],
			paintedLines: frame.lines,
		});
		expect(hit?.tool).toBe(tool);
	});
});

describe("image-plane policy on in-place repaint", () => {
	const IMAGE_LINE = "\x1b_Gf=100,a=T;payload\x1b\\";

	it("skips a STABLE image row (no rewrite addressing for it) and avoids \\x1b[2J", async () => {
		const term = new FakeTerminal(100, 10);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(9, "img");
		const image = new Text(IMAGE_LINE, 0, 0);
		// Image at content index 2 → physical row 3 (1-based) in a short frame.
		ui.addChild(requiredFixture(rows[0], "image prefix row 0"));
		ui.addChild(requiredFixture(rows[1], "image prefix row 1"));
		ui.addChild(image);
		for (let i = 2; i < 9; i++)
			ui.addChild(requiredFixture(rows[i], `image row ${i}`));

		ui.requestRender();
		await flush();
		term.takeOutput();

		requiredFixture(rows[5], "image row 5").setText("img row 5 changed");
		ui.requestRender({ repaint: true, preserveViewport: true });
		await flush();

		const out = term.takeOutput();
		expect(out).not.toContain(ED2);
		// The stable image row must never be EL-rewritten (plane restack).
		expect(out).not.toContain("\x1b[3;1H");
		// Non-image rows are rewritten.
		expect(out).toContain("\x1b[1;1H");
	});

	it("falls back to the clear path when the image row moves", async () => {
		const term = new FakeTerminal(100, 10);
		const ui = new TUI(term, false);
		activeUi = ui;
		const container = new Container();
		ui.addChild(container);
		const image = new Text(IMAGE_LINE, 0, 0);
		const filler = makeRows(8, "mv");
		container.addChild(requiredFixture(filler[0], "moving image prefix row"));
		container.addChild(image);
		for (let i = 1; i < 8; i++)
			container.addChild(requiredFixture(filler[i], `moving image row ${i}`));

		ui.requestRender();
		await flush();
		term.takeOutput();

		// Move the image: insert a row above it → image shifts down one row.
		container.children.splice(1, 0, new Text("inserted above image", 0, 0));
		ui.requestRender({ repaint: true, preserveViewport: true });
		await flush();

		const out = term.takeOutput();
		expect(out).toContain(ED2);
	});
});

/**
 * Minimal physical-cursor emulation over emitted escape sequences.
 * Tracks the ROW the terminal cursor is on and records where visible text
 * lands — enough to catch relative-move desync after absolute-addressed
 * frames (the frozen-transcript regression).
 */
function emulateWrites(
	writes: readonly string[],
	height: number,
): { finalRow: number; records: Array<{ row: number; text: string }> } {
	let row = 0;
	const records: Array<{ row: number; text: string }> = [];
	const tokenRe =
		// biome-ignore lint/suspicious/noControlCharactersInRegex: ANSI parsing
		/\x1b\[([0-9;?]*)([A-Za-z])|\x1b.|([^\x1b]+)/g;
	for (const chunk of writes) {
		tokenRe.lastIndex = 0;
		let match = tokenRe.exec(chunk);
		while (match) {
			const [, params, final, text] = match;
			if (final) {
				const nums = (params ?? "")
					.split(";")
					.map((p) => Number.parseInt(p, 10));
				const n = Number.isFinite(nums[0]) ? (nums[0] as number) : 1;
				if (final === "H" || final === "f") {
					row = Math.max(
						0,
						(Number.isFinite(nums[0]) ? (nums[0] as number) : 1) - 1,
					);
				} else if (final === "A") {
					row = Math.max(0, row - Math.max(1, n));
				} else if (final === "B") {
					row = Math.min(height - 1, row + Math.max(1, n));
				}
				// EL/ED/SGR/G/2026 — no row change.
			} else if (text) {
				for (const segment of text.split("\n")) {
					const visible = segment.replace(/\r/g, "");
					if (visible.trim().length > 0) {
						records.push({ row, text: visible });
					}
					if (segment !== text.split("\n").at(-1)) {
						// handled below
					}
				}
				const newlineCount = text.split("\n").length - 1;
				// Re-walk to attribute rows correctly: simple two-pass — record
				// segments with incremental rows.
				if (newlineCount > 0) {
					// Recompute records for this chunk precisely.
					for (
						let k = records.length - 1, seen = 0;
						k >= 0 &&
						seen <
							text
								.split("\n")
								.filter((s) => s.replace(/\r/g, "").trim().length > 0).length;
						k--, seen++
					) {
						records.pop();
					}
					let localRow = row;
					const segments = text.split("\n");
					for (let s = 0; s < segments.length; s++) {
						const visible = (segments[s] ?? "").replace(/\r/g, "");
						if (visible.trim().length > 0) {
							records.push({ row: localRow, text: visible });
						}
						if (s < segments.length - 1) {
							localRow = Math.min(height - 1, localRow + 1);
						}
					}
					row = localRow;
				}
			}
			match = tokenRe.exec(chunk);
		}
	}
	return { finalRow: row, records };
}

describe("short-frame in-place cursor parity (frozen transcript regression)", () => {
	it("parks the cursor at end-of-content, and the next streamed row lands on the correct physical row", async () => {
		const HEIGHT = 12;
		const term = new FakeTerminal(80, HEIGHT);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(5, "S"); // SHORT frame: 5 rows in a 12-row viewport
		for (const row of rows) ui.addChild(row);

		ui.requestRender();
		await flush();

		// Repaint-shaped render on the short frame (expand toggle / ctrl+o).
		ui.requestRender({ repaint: true, preserveViewport: true });
		await flush();
		const afterRepaint = emulateWrites(term.writes, HEIGHT);
		// Clear path leaves the cursor at end-of-content (row 4); the in-place
		// path must park there too — NOT at the viewport bottom (row 11).
		expect(afterRepaint.finalRow).toBe(4);

		// Streamed append: relative soft moves must land the new row at row 5.
		ui.addChild(new Text("S row 5 appended", 0, 0));
		ui.requestRender();
		await flush();
		const after = emulateWrites(term.writes, HEIGHT);
		const appended = after.records.filter((r) =>
			r.text.includes("S row 5 appended"),
		);
		expect(appended.length).toBeGreaterThan(0);
		expect(appended.at(-1)?.row).toBe(5);
	});

	it("manual-branch in-place on a short frame keeps parity too", async () => {
		const HEIGHT = 10;
		const term = new FakeTerminal(80, HEIGHT);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(4, "M");
		for (const row of rows) ui.addChild(row);

		ui.requestRender();
		await flush();
		// scrollViewportToBottom on submit sets viewportNeedsFullRedraw even
		// when nothing is scrolled — routes through the manual/in-place branch.
		ui.scrollViewportToBottom();
		requiredFixture(rows[3], "manual row 3").setText("M row 3 edited");
		ui.requestRender();
		await flush();
		expect(emulateWrites(term.writes, HEIGHT).finalRow).toBe(3);

		ui.addChild(new Text("M row 4 appended", 0, 0));
		ui.requestRender();
		await flush();
		const after = emulateWrites(term.writes, HEIGHT);
		const appended = after.records.filter((r) =>
			r.text.includes("M row 4 appended"),
		);
		expect(appended.at(-1)?.row).toBe(4);
	});
});

describe("Working-tick live line patch", () => {
	it("rewrites one cached line without walking new content or clearing", async () => {
		const term = new FakeTerminal(80, 10);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(8, "L");
		for (const row of rows) ui.addChild(row);

		ui.requestRender();
		await flush();
		term.takeOutput();

		const frame = requiredFixture(
			ui.getPaintedContentFrame(),
			"short live frame",
		);
		expect(frame).not.toBeNull();
		const previous = requiredFixture(
			frame.lines.find((line) => stripAnsiForHitTest(line).includes("L row 7")),
			"short live line",
		);
		expect(previous).toBeDefined();
		const next = previous.replace("L row 7", "L row 7 patched");
		expect(ui.patchLiveLine(previous, next)).toBe(true);

		const out = term.takeOutput();
		expect(out).not.toContain(ED2);
		expect(out).not.toContain(ED3);
		expect(out).toContain("L row 7 patched");

		const after = ui.getPaintedContentFrame();
		expect(
			after?.lines.some((line) =>
				stripAnsiForHitTest(line).includes("L row 7 patched"),
			),
		).toBe(true);
	});

	it("patches the Working line on a tall cached frame (scrollbar reserved)", async () => {
		const term = new FakeTerminal(80, 10);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(40, "T");
		for (const row of rows) ui.addChild(row);

		ui.requestRender();
		await flush();
		term.takeOutput();

		const frame = requiredFixture(
			ui.getPaintedContentFrame(),
			"tall live frame",
		);
		expect(frame).not.toBeNull();
		const previous = requiredFixture(
			frame.lines.find((line) =>
				stripAnsiForHitTest(line).includes("T row 39"),
			),
			"tall live line",
		);
		expect(previous).toBeDefined();
		const next = previous.replace("T row 39", "T row 39 patched");
		expect(ui.patchLiveLine(previous, next)).toBe(true);
		expect(term.takeOutput()).not.toContain(ED2);
		expect(
			ui
				.getPaintedContentFrame()
				?.lines.some((line) =>
					stripAnsiForHitTest(line).includes("T row 39 patched"),
				),
		).toBe(true);
	});

	it("patches the Working line without clearing the painted state ruler", async () => {
		const term = new FakeTerminal(80, 12);
		const ui = new TUI(term, false);
		activeUi = ui;
		const rows = makeRows(40, "R");
		for (const row of rows) ui.addChild(row);
		ui.setViewportRidge({
			minWidth: 72,
			markers: () => [
				{
					id: "current",
					component: ui.children[0],
					label: "Current",
					current: true,
				},
			],
			styles: {
				tick: (text) => text,
				marker: (text) => text,
				active: (text) => text,
				current: (text) => text,
				unseen: (text) => text,
				error: (text) => text,
				previewBorder: (text) => text,
				previewText: (text) => text,
				returnControl: (text) => text,
			},
		});
		ui.requestRender();
		await flush();
		term.takeOutput();

		const frame = requiredFixture(
			ui.getPaintedContentFrame(),
			"ruler live frame",
		);
		expect(frame).not.toBeNull();
		const previous = requiredFixture(
			frame.lines.find((line) =>
				stripAnsiForHitTest(line).includes("R row 39"),
			),
			"ruler live line",
		);
		expect(previous).toBeDefined();
		const next = previous.replace("R row 39", "R row 39 patched");
		expect(ui.patchLiveLine(previous, next)).toBe(true);

		// Content-span patch: no full-row clear, so ruler cells stay painted.
		const out = term.takeOutput();
		expect(out).not.toContain("\x1b[2K");
		expect(out).toContain("R row 39 patched");
	});

	it("accepts raw component-rendered lines by matching the reset-normalized render cache", async () => {
		const term = new FakeTerminal(80, 10);
		const ui = new TUI(term, false);
		activeUi = ui;
		const row = new Text("stable row", 0, 0);
		ui.addChild(row);

		ui.requestRender();
		await flush();
		term.takeOutput();

		const contentWidth = ui.contentRenderWidth;
		const previous = requiredFixture(
			row.render(contentWidth)[0],
			"raw cached line",
		);
		expect(previous).toBeDefined();
		row.setText("\x1b[33mstable row patched");
		const next = requiredFixture(
			row.render(contentWidth)[0],
			"raw updated line",
		);
		expect(next).toBeDefined();
		expect(ui.patchLiveLine(previous, next)).toBe(true);
		const out = term.takeOutput();
		expect(out).not.toContain(ED2);
		expect(out).not.toContain(ED3);
		expect(out).toContain("stable row patched");
		expect(out).toContain("\x1b[0m\x1b]8;;\x07");
		expect(
			ui
				.getPaintedContentFrame()
				?.lines.some((line) =>
					stripAnsiForHitTest(line).includes("stable row patched"),
				),
		).toBe(true);
	});

	it("clips raw live patches before writing to the terminal", async () => {
		const term = new FakeTerminal(20, 10);
		const ui = new TUI(term, false);
		activeUi = ui;
		const row = new Text("short", 0, 0);
		ui.addChild(row);

		ui.requestRender();
		await flush();
		term.takeOutput();

		const previous = requiredFixture(
			row.render(ui.contentRenderWidth)[0],
			"clipped original line",
		);
		expect(previous).toBeDefined();
		expect(ui.patchLiveLine(previous, `\x1b[33m${"x".repeat(80)}`)).toBe(true);
		const patchedLine = ui
			.getPaintedContentFrame()
			?.lines.find((line) => stripAnsiForHitTest(line).includes("x"));
		expect(patchedLine).toBeDefined();
		expect(
			visibleWidth(requiredFixture(patchedLine, "clipped painted line")),
		).toBeLessThanOrEqual(20);
	});
});
