import {
	Container,
	setKeybindings,
	type Terminal,
	Text,
	TUI,
} from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.js";
import type { PlanStepSnapshot } from "../src/core/plan-steps/plan-steps.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import type { OperationRailComponent } from "../src/modes/interactive/components/operation-rail.js";
import { PlanTodoComponent } from "../src/modes/interactive/components/plan-todo.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { ToolTraceCardComponent } from "../src/modes/interactive/components/tool-trace-card.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	getEditorTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("dark", true));
class TestTerminal implements Terminal {
	columns = 100;
	rows = 30;
	kittyProtocolActive = false;
	input: (data: string) => void = () => {};
	writes: string[] = [];
	start(onInput: (data: string) => void): void {
		this.input = onInput;
	}
	stop(): void {}
	async drainInput(): Promise<void> {}
	write(data: string): void {
		this.writes.push(data);
	}
	moveBy(): void {}
	hideCursor(): void {}
	showCursor(): void {}
	clearLine(): void {}
	clearFromCursor(): void {}
	clearScreen(): void {}
	setTitle(): void {}
}
interface ModeFixture {
	ui: TUI;
	editor: CustomEditor;
	chatContainer: Container;
	operationDockContainer: Container;
	activeToolTraceCard: ToolTraceCardComponent;
	operationRail?: OperationRailComponent;
	planTodo?: PlanTodoComponent;
	operationRailExpanded: boolean;
	keybindings: KeybindingsManager;
	session: {
		isStreaming: boolean;
		getPlanStepSnapshot(): PlanStepSnapshot | undefined;
	};
	setupOperationRailInputHandler(): void;
	setupToolRowClickHandler(): void;
	toggleOperationRail(): void;
	syncOperationRail(): void;
	clearOperationRail(): void;
	executeAurelianControlInput(data: string): boolean;
	operationRailInputUnsubscribe?: () => void;
}
const fixtures: ModeFixture[] = [];
const flush = (): Promise<void> =>
	new Promise((resolve) => setImmediate(resolve));
async function settle(): Promise<void> {
	await flush();
	await flush();
}

function makeTool(id: string, ui: TUI, failed = false): ToolExecutionComponent {
	const tool = new ToolExecutionComponent(
		"bash",
		id,
		{ command: `test-${id}` },
		{},
		undefined,
		ui,
		"/tmp",
	);
	tool.setArgsComplete();
	tool.updateResult({
		content: [
			{
				type: "text",
				text: Array.from(
					{ length: 90 },
					(_, i) => `${id}-captured-line-${i}`,
				).join("\n"),
			},
		],
		isError: failed,
	});
	return tool;
}
async function createFixture(customToggle = false, ownList = false) {
	const terminal = new TestTerminal();
	const ui = new TUI(terminal, false);
	const keybindings = new KeybindingsManager(
		customToggle ? { "app.tools.expand": "ctrl+g" } : {},
	);
	setKeybindings(keybindings);
	const editor = new CustomEditor(ui, getEditorTheme(), keybindings);
	editor.setText("untouched draft");
	const submit = vi.fn();
	editor.onSubmit = submit;
	const escapeHandler = vi.fn();
	editor.onEscape = escapeHandler;
	const chat = new Container();
	const card = new ToolTraceCardComponent();
	const first = makeTool("first", ui, true);
	const second = makeTool("second", ui);
	card.addTool(first);
	card.addTool(second);
	chat.addChild(
		new Text(
			Array.from({ length: 20 }, (_, i) => `earlier-${i}`).join("\n"),
			0,
			0,
		),
	);
	chat.addChild(card);
	chat.addChild(
		new Text(
			Array.from({ length: 25 }, (_, i) => `later-${i}`).join("\n"),
			0,
			0,
		),
	);
	const mode = Object.assign(Object.create(InteractiveMode.prototype), {
		ui,
		editor,
		chatContainer: chat,
		operationDockContainer: new Container(),
		activeToolTraceCard: card,
		operationRailExpanded: false,
		keybindings,
		runtimeHost: {
			session: {
				isStreaming: false,
				getPlanStepSnapshot: () =>
					ownList
						? {
								source: "own",
								listId: "own:navigation",
								planLabel: "Work",
								steps: [
									{ id: "1", label: "Inspect captured work", status: "active" },
								],
							}
						: undefined,
				getPlanStepEffects: () =>
					new Map([
						[
							"1",
							{
								changed: [],
								checked: [],
								read: [],
								ran: [
									{
										toolCallId: "first",
										target: "test-first",
										label: "command",
										failed: true,
									},
									{
										toolCallId: "second",
										target: "test-second",
										label: "command",
										failed: false,
									},
								],
							},
						],
					]),
			},
		},
		maybeFlushDeferredViewportUpdatesAtBottom: vi.fn(),
	}) as ModeFixture;
	fixtures.push(mode);
	ui.addChild(chat);
	ui.addChild(mode.operationDockContainer);
	ui.addChild(editor);
	ui.setFocus(editor);
	editor.onAction("app.tools.expand", () => mode.toggleOperationRail());
	mode.setupOperationRailInputHandler();
	mode.setupToolRowClickHandler();
	ui.start();
	await settle();
	return {
		mode,
		ui,
		terminal,
		editor,
		card,
		first,
		second,
		submit,
		escape: escapeHandler,
		toggle: customToggle ? "\x07" : "\x0f",
	};
}
function requireRail(mode: ModeFixture): OperationRailComponent {
	if (!mode.operationRail) throw new Error("Missing operations index");
	return mode.operationRail;
}
function pointerAtIndexItem(
	ui: TUI,
	rail: OperationRailComponent,
	id: string,
): number {
	const frame = ui.getPaintedContentFrame();
	if (!frame) throw new Error("No painted frame");
	const row = frame.lines.findIndex(
		(_, index) => rail.resolveClick(frame.lines, index)?.id === id,
	);
	if (row < 0) throw new Error(`Item not painted: ${id}`);
	return row - frame.viewportTop + 1;
}

afterEach(() => {
	for (const mode of fixtures.splice(0)) {
		mode.operationRailInputUnsubscribe?.();
		mode.clearOperationRail();
		mode.planTodo?.dispose();
		mode.ui.stop();
	}
	setKeybindings(new KeybindingsManager());
});

describe("operations index focus and transcript navigation", () => {
	it("opens the failed capture from Ctrl+O and returns to an untouched composer", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		const rail = requireRail(f.mode);
		expect(rail.focused).toBe(true);
		expect(f.editor.focused).toBe(false);
		f.terminal.input("f");
		await settle();
		expect(rail.getSelectedId()).toBe("first");
		f.terminal.input("\r");
		await settle();
		expect(f.first.isExpanded()).toBe(true);
		expect(f.second.isExpanded()).toBe(false);
		expect(rail.isInspectingResult()).toBe(true);
		const frame = f.ui.getPaintedContentFrame();
		const header =
			frame?.lines.findIndex((line) =>
				stripAnsiForHitTest(line).includes("▾ Bash · Failed"),
			) ?? -1;
		expect(header).toBeGreaterThanOrEqual(f.ui.getViewportMetrics().top);
		expect(header).toBeLessThan(
			f.ui.getViewportMetrics().top + f.terminal.rows,
		);
		expect(f.ui.isViewportFrozen()).toBe(true);
		expect(f.submit).not.toHaveBeenCalled();
		f.terminal.input("\x1b");
		await settle();
		expect(f.editor.focused).toBe(true);
		expect(f.editor.getText()).toBe("untouched draft");
		expect(f.escape).not.toHaveBeenCalled();
		expect(f.ui.getViewportMetrics().atBottom).toBe(true);
	});

	it("forwards typing once and leaves Enter reserved for Open result while focused", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		f.terminal.input("x");
		await settle();
		expect(f.editor.getText()).toBe("untouched draftx");
		expect(f.editor.focused).toBe(true);
		expect(requireRail(f.mode).focused).toBe(false);
		expect(f.submit).not.toHaveBeenCalled();
	});

	it("keeps follow-tail when a live-working click does not target a tool", async () => {
		const f = await createFixture();
		f.mode.session.isStreaming = true;
		f.ui.setViewportRidge({
			markers: () => [
				{
					id: "current",
					component: f.mode.chatContainer,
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
		await settle();
		f.terminal.writes.length = 0;
		expect(f.ui.getViewportFollowState()).toBe("following");

		// Clicking the composer/footer while work is live is focus intent, not
		// transcript-reading intent. Continued output must not summon the return control.
		f.terminal.input(`\x1b[<0;10;${f.terminal.rows}M`);
		f.ui.addChild(new Text("continued live output", 0, 0));
		f.ui.requestRender({ repaint: true, preserveViewport: true });
		await settle();
		expect(f.ui.getViewportFollowState()).toBe("following");
		expect(f.ui.isViewportFrozen()).toBe(false);
		expect(f.terminal.writes.map(stripAnsiForHitTest).join("\n")).not.toContain(
			"  ↓  ",
		);
	});

	it("pins the viewport when a live-working click performs a tool action", async () => {
		const f = await createFixture();
		f.mode.session.isStreaming = true;
		const frame = f.ui.getPaintedContentFrame();
		if (!frame) throw new Error("No painted frame");
		const contentLine = frame.lines.findIndex(
			(line, index) =>
				index >= frame.viewportTop &&
				index < frame.viewportTop + frame.height &&
				/[▸▾].*Bash/.test(stripAnsiForHitTest(line)),
		);
		expect(contentLine).toBeGreaterThanOrEqual(frame.viewportTop);
		const screenRow = contentLine - frame.viewportTop + 1;

		f.terminal.input(`\x1b[<0;10;${screenRow}M`);
		await settle();
		expect(f.ui.getViewportFollowState()).toBe("reading");
		expect(f.first.isExpanded() || f.second.isExpanded()).toBe(true);
	});

	it("opens by a painted row click and consumes the release after the viewport moves", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		const rail = requireRail(f.mode);
		const screenRow = pointerAtIndexItem(f.ui, rail, "first");
		expect(screenRow).toBeGreaterThan(0);
		expect(screenRow).toBeLessThanOrEqual(f.terminal.rows);
		f.terminal.input(`\x1b[<0;10;${screenRow}M`);
		await settle();
		expect(f.first.isExpanded()).toBe(true);
		f.terminal.input(`\x1b[<0;10;${screenRow}m`);
		await settle();
		expect(f.first.isExpanded()).toBe(true);
		expect(rail.isInspectingResult()).toBe(true);
		expect(f.editor.getText()).toBe("untouched draft");
	});

	it("keeps result-reader Escape safe after using Show more", async () => {
		const f = await createFixture();
		f.mode.session.isStreaming = true;
		f.terminal.input(f.toggle);
		await settle();
		f.terminal.input("f");
		f.terminal.input("\r");
		await settle();
		let frame = f.ui.getPaintedContentFrame();
		if (!frame) throw new Error("No frame");
		const control = frame.lines.findIndex(
			(line) => stripAnsiForHitTest(line).trim() === "[+] Show more",
		);
		f.ui.scrollViewport(control - frame.viewportTop - 5);
		await settle();
		frame = f.ui.getPaintedContentFrame();
		if (!frame) throw new Error("No frame");
		const row = control - frame.viewportTop + 1;
		f.terminal.input(`\x1b[<0;10;${row}M`);
		f.terminal.input(`\x1b[<0;10;${row}m`);
		await settle();
		expect(requireRail(f.mode).focused).toBe(true);
		expect(requireRail(f.mode).isInspectingResult()).toBe(true);
		expect(f.first.render(90).map(stripAnsiForHitTest).join("\n")).toContain(
			"first-captured-line-40",
		);
		f.terminal.input("\x1b");
		await settle();
		expect(f.escape).not.toHaveBeenCalled();
		expect(f.editor.focused).toBe(true);
	});

	it("preserves group selection during streaming and rebinds it after reconstruction", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		const rail = requireRail(f.mode);
		rail.select("first");
		const latest = new ToolTraceCardComponent();
		latest.addTool(makeTool("latest", f.ui));
		f.mode.chatContainer.addChild(latest);
		f.mode.activeToolTraceCard = latest;
		f.mode.syncOperationRail();
		expect(rail.getTraceCard()).toBe(f.card);
		expect(rail.getSelectedId()).toBe("first");
		const reconstructed = new ToolTraceCardComponent();
		reconstructed.addTool(makeTool("first", f.ui, true));
		f.mode.chatContainer.removeChild(f.card);
		f.mode.chatContainer.addChild(reconstructed);
		f.mode.syncOperationRail();
		expect(rail.getTraceCard()).toBe(reconstructed);
		expect(rail.getSelectedId()).toBe("first");
	});

	it("does not run a delayed reveal after the rail is disposed", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		const rail = requireRail(f.mode);
		f.terminal.input("\r");
		f.mode.clearOperationRail();
		await settle();
		expect(f.mode.operationRail).toBeUndefined();
		expect(rail.focused).toBe(false);
		expect(f.editor.focused).toBe(true);
	});

	it("keeps native 2041 scroll controls inside the focused index", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		const before = f.ui.getViewportMetrics().top;
		expect(
			f.mode.executeAurelianControlInput(
				"\x1b]777;viewport=scrollLines;lines=-1\x07",
			),
		).toBe(true);
		await settle();
		expect(requireRail(f.mode).getSelectedId()).toBe("first");
		expect(f.ui.getViewportMetrics().top).toBe(before);
	});

	it("preserves a real bracketed paste when transferring focus to the editor", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		f.terminal.input("\x1b[200~xyz\x1b[201~");
		await settle();
		expect(f.editor.getText()).toBe("untouched draftxyz");
		expect(f.submit).not.toHaveBeenCalled();
	});

	it("does not steal input from an exclusive overlay", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		const rail = requireRail(f.mode);
		const selected = rail.getSelectedId();
		const overlay = f.ui.showOverlay(new Text("Exclusive dialog", 0, 0), {
			exclusive: true,
		});
		f.terminal.input("\x1b[A");
		f.terminal.input("\r");
		await settle();
		expect(rail.focused).toBe(false);
		expect(rail.getSelectedId()).toBe(selected);
		expect(f.second.isExpanded()).toBe(false);
		overlay.hide();
		await settle();
		expect(rail.focused).toBe(true);
	});

	it.each([false, true])(
		"opens an own-list receipt in the existing result reader (remapped toggle=%s)",
		async (remapped) => {
			const f = await createFixture(remapped, true);
			f.terminal.input(f.toggle);
			await settle();
			const todo = f.mode.planTodo;
			expect(todo).toBeInstanceOf(PlanTodoComponent);
			expect(todo?.focused).toBe(true);
			expect(todo?.isInspectingResult()).toBe(false);
			f.terminal.input("\r"); // disclose evidence explicitly
			await settle();
			expect(f.submit).not.toHaveBeenCalled();
			f.terminal.input("\x1b[B"); // active step → first Ran receipt
			f.terminal.input("\r");
			await settle();
			expect(todo?.isInspectingResult()).toBe(true);
			expect(f.first.isExpanded()).toBe(true);
			expect(f.second.isExpanded()).toBe(false);
			expect(
				f.ui
					.getPaintedContentFrame()
					?.lines.some((line) =>
						stripAnsiForHitTest(line).includes("first-captured-line-10"),
					),
			).toBe(true);
			f.terminal.input("\r");
			expect(f.submit).not.toHaveBeenCalled();
			f.terminal.input(f.toggle);
			await settle();
			expect(todo?.isInspectingResult()).toBe(false);
			f.terminal.input("\x1b");
			await settle();
			expect(f.editor.focused).toBe(true);
			expect(f.editor.getText()).toBe("untouched draft");
			expect(f.submit).not.toHaveBeenCalled();
		},
	);

	it("completion keeps an explicitly held list focused until Chief closes it", async () => {
		const f = await createFixture(false, true);
		f.terminal.input(f.toggle);
		await settle();
		const todo = f.mode.planTodo;
		f.mode.session.getPlanStepSnapshot = () => ({
			source: "own",
			listId: "own:navigation",
			planLabel: "Work",
			steps: [{ id: "1", label: "Inspect captured work", status: "done" }],
		});
		f.mode.syncOperationRail();
		await settle();
		expect(f.mode.planTodo).toBe(todo);
		expect(todo?.focused).toBe(true);
		f.terminal.input("\r");
		expect(f.submit).not.toHaveBeenCalled();
		f.terminal.input(f.toggle);
		await settle();
		expect(f.editor.focused).toBe(true);
		expect(f.editor.getText()).toBe("untouched draft");
	});

	it("uses a remapped toggle in both the editor and the index", async () => {
		const f = await createFixture(true);
		f.terminal.input(f.toggle);
		await settle();
		expect(requireRail(f.mode).focused).toBe(true);
		f.terminal.input("\r");
		await settle();
		f.terminal.input(f.toggle);
		await settle();
		expect(requireRail(f.mode).isInspectingResult()).toBe(false);
		expect(f.ui.getViewportMetrics().atBottom).toBe(true);
		f.terminal.input(f.toggle);
		await settle();
		expect(f.mode.operationRailExpanded).toBe(false);
		expect(f.editor.focused).toBe(true);
	});

	it("lets explicit navigation repaint supersede an already queued scroll-only frame", async () => {
		const f = await createFixture();
		f.terminal.input(f.toggle);
		await settle();
		f.terminal.input("f");
		await settle();
		f.ui.scrollViewport(-3); // queued cached viewport paint
		f.terminal.input("\r");
		await settle();
		expect(f.first.isExpanded()).toBe(true);
		const frame = f.ui.getPaintedContentFrame();
		expect(
			frame?.lines.some((line) =>
				stripAnsiForHitTest(line).includes("first-captured-line-10"),
			),
		).toBe(true);
		expect(requireRail(f.mode).isInspectingResult()).toBe(true);
	});
});
