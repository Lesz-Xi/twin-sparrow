import {
	type Component,
	Container,
	CURSOR_MARKER,
	setKeybindings,
	type Terminal,
	Text,
	TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import xterm from "@xterm/headless";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentSession } from "../src/core/agent-session.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { bandRow } from "../src/modes/interactive/components/composer-card.js";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";
import { emptyContinuitySnapshot } from "../src/modes/interactive/components/continuity-ribbon.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	InteractiveMode,
	ViewportBottomSpacer,
} from "../src/modes/interactive/interactive-mode.js";
import {
	getEditorTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

class WidthTerminal implements Terminal {
	columns = 100;
	rows = 16;
	writes: string[] = [];
	get kittyProtocolActive(): boolean {
		return false;
	}
	start(): void {}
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
	setMouseMotionReporting(): void {}
}

const flush = (): Promise<void> =>
	new Promise((resolve) => setImmediate(resolve));
let activeUi: TUI | undefined;
beforeEach(() => {
	vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "1");
	vi.stubEnv("AURELIAN_EVENT_BRIDGE", "1");
	vi.stubEnv("COLORTERM", "truecolor");
	initTheme("tungsten", true);
	setKeybindings(new KeybindingsManager());
});
afterEach(() => {
	activeUi?.stop();
	activeUi = undefined;
	vi.unstubAllEnvs();
});

function fixture() {
	const terminal = new WidthTerminal();
	const ui = new TUI(terminal, true);
	activeUi = ui;
	const transcript = new Text("transcript ".repeat(20), 0, 0);
	ui.addChild(transcript);
	const editor = new CustomEditor(
		ui,
		getEditorTheme(),
		new KeybindingsManager(),
	);
	editor.focused = true;
	const composer = new Container();
	composer.addChild(editor);
	ui.addChild(composer, { fullWidth: true });
	const footer: Component = {
		render: (width) => [bandRow("footer", width)],
		invalidate() {},
	};
	ui.addChild(footer, { fullWidth: true });
	ui.setFocus(editor);
	ui.setViewportRidge({
		minWidth: 72,
		markers: () => [{ id: "prompt", component: transcript, label: "Prompt" }],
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
	return { terminal, ui, transcript, editor, composer, footer };
}

function painted(ui: TUI) {
	const frame = ui.getPaintedContentFrame();
	if (!frame) throw new Error("Missing painted frame");
	return frame;
}

function input(ui: TUI, data: string): void {
	(ui as unknown as { handleInput(value: string): void }).handleInput(data);
}

describe("composer and transcript width ownership", () => {
	it("gives the actual editor and footer full width without removing the transcript gutter", async () => {
		const { ui, terminal, editor } = fixture();
		editor.setText("x".repeat(92));
		ui.requestRender();
		await flush();
		const frame = painted(ui);
		expect(frame.contentWidth).toBe(96);
		const prompt = frame.lines.find((line) =>
			stripAnsiForHitTest(line).includes("›"),
		);
		expect(prompt).toBeDefined();
		expect(visibleWidth(prompt ?? "")).toBe(terminal.columns);
		expect(frame.lines.slice(-4).map(visibleWidth)).toEqual([
			100, 100, 100, 100,
		]);
		// The draft fits one input row only at the terminal width, not width−4.
		expect(
			frame.lines
				.slice(-4)
				.map(stripAnsiForHitTest)
				.filter((line) => line.includes("x")),
		).toHaveLength(1);
		expect(terminal.writes.join("")).toContain("\x1b[97G");
		expect(frame.lines.join("")).not.toContain(CURSOR_MARKER);
	});

	it("paints the rightmost input cell and native caret in a headless terminal", async () => {
		const { ui, terminal, editor } = fixture();
		editor.setText("x".repeat(92));
		ui.requestRender();
		await flush();
		const screen = new xterm.Terminal({
			cols: terminal.columns,
			rows: terminal.rows,
			allowProposedApi: true,
		});
		try {
			await new Promise<void>((resolve) =>
				screen.write(terminal.writes.join(""), resolve),
			);
			const buffer = screen.buffer.active;
			const promptRow = painted(ui).lines.findIndex((line) =>
				stripAnsiForHitTest(line).includes("›"),
			);
			const row = buffer.getLine(buffer.baseY + promptRow);
			if (!row) throw new Error("Missing painted input row");
			const firstCell = row.getCell(0);
			if (!firstCell) throw new Error("Missing first input cell");
			expect(firstCell.isBgRGB()).toBe(true);
			for (let column = 0; column < terminal.columns; column++) {
				expect(row.getCell(column)?.getBgColor()).toBe(firstCell.getBgColor());
			}
			expect(buffer.cursorX).toBe(96);
			expect(buffer.cursorY).toBe(promptRow);
		} finally {
			screen.dispose();
		}
	});

	it.each([100, 72, 71, 40, 12, 3, 1])(
		"keeps equal full-width band edges at %i columns",
		async (width) => {
			const { ui, terminal } = fixture();
			terminal.columns = width;
			ui.requestRender();
			await flush();
			expect(painted(ui).lines.slice(-4).map(visibleWidth)).toEqual(
				Array(4).fill(width),
			);
		},
	);

	it("keeps navigation and its preview off composer rows, including short viewports", async () => {
		const { ui, terminal, transcript } = fixture();
		terminal.rows = 6;
		ui.setViewportRidge({
			markers: () =>
				Array.from({ length: 8 }, (_, i) => ({
					id: `prompt-${i}`,
					component: transcript,
					label: `Prompt ${i}`,
				})),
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
		terminal.writes = [];
		for (let row = 1; row <= terminal.rows; row++)
			input(ui, `\x1b[<35;99;${row}M`);
		await flush();
		const geometry = ui as unknown as {
			paintedViewportRidge?: { rowIds: ReadonlyMap<number, string> };
		};
		const rows = [...(geometry.paintedViewportRidge?.rowIds.keys() ?? [])];
		expect(rows.every((row) => row <= 2)).toBe(true);
		for (const line of painted(ui).lines.slice(-4))
			expect(line).not.toContain("─");
		for (const row of [3, 4, 5, 6]) {
			input(ui, `\x1b[<0;99;${row}M`);
			expect(ui.getViewportFollowState()).toBe("following");
		}
	});

	it("positions navigation targets using the same inherited widths as painting", async () => {
		const { ui } = fixture();
		ui.clear();
		const prefix = new Container();
		prefix.addChild({
			render: (width) =>
				Array.from({ length: width === 100 ? 8 : 12 }, () => "control"),
			invalidate() {},
		});
		ui.addChild(prefix, { fullWidth: true });
		const target = new Text("checkpoint", 0, 0);
		const history = new Container();
		history.addChild(target);
		history.addChild(
			new Text(
				Array.from({ length: 40 }, (_, i) => `history ${i}`).join("\n"),
				0,
				0,
			),
		);
		ui.addChild(history);
		ui.setViewportRidge({
			markers: () => [{ id: "target", component: target, label: "Checkpoint" }],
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
			paintedViewportRidge?: { rowIds: ReadonlyMap<number, string> };
		};
		const row = [...(geometry.paintedViewportRidge?.rowIds.keys() ?? [])][0];
		if (row === undefined) throw new Error("Missing checkpoint row");
		input(ui, `\x1b[<0;99;${row}M`);
		await flush();
		expect(ui.getViewportMetrics().top).toBe(6); // 8 control rows, minus the 2-row navigation context.
	});

	it("keeps a hovered checkpoint preview above the full-width band", async () => {
		const { ui, transcript } = fixture();
		transcript.setText("one\ntwo\nthree\nfour\nfive\nsix\nseven\neight");
		ui.requestRender();
		await flush();
		const before = painted(ui).lines.slice(-4).map(stripAnsiForHitTest);
		const geometry = ui as unknown as {
			paintedViewportRidge?: { rowIds: ReadonlyMap<number, string> };
		};
		const row = [...(geometry.paintedViewportRidge?.rowIds.keys() ?? [])][0];
		if (row === undefined) throw new Error("Missing checkpoint row");
		input(ui, `\x1b[<35;99;${row}M`);
		await flush();
		const physical = ui as unknown as { previousLines: readonly string[] };
		expect(physical.previousLines.join("")).toContain("╭");
		expect(physical.previousLines.slice(-4).map(stripAnsiForHitTest)).toEqual(
			before,
		);
	});

	it("measures bottom filler with the same widths as the painted controls", async () => {
		const { ui, terminal, transcript, composer, footer, editor } = fixture();
		editor.setText("x".repeat(92));
		ui.removeChild(composer);
		ui.removeChild(footer);
		ui.addChild(
			new ViewportBottomSpacer(
				ui,
				() => [transcript],
				() => [composer, footer],
			),
		);
		ui.addChild(composer, { fullWidth: true });
		ui.addChild(footer, { fullWidth: true });
		ui.requestRender();
		await flush();
		expect(painted(ui).lines).toHaveLength(terminal.rows);
		expect(stripAnsiForHitTest(painted(ui).lines.at(-3) ?? "")).toContain(
			"x".repeat(92),
		);
	});

	it("retains full-width rows through cached scroll, return-to-live and resize", async () => {
		const { ui, terminal, transcript, editor } = fixture();
		transcript.setText(
			Array.from({ length: 60 }, (_, i) => `history ${i}`).join("\n"),
		);
		editor.setText(`第二行 — café\n${"draft ".repeat(16)}`);
		ui.requestRender();
		await flush();
		const draft = editor.getText();
		ui.scrollViewport(-24);
		await flush();
		const anchor = ui.getViewportMetrics().top;
		ui.requestRender({ viewportOnly: true });
		await flush();
		expect(ui.getViewportMetrics().top).toBe(anchor);
		ui.scrollViewportToBottom();
		await flush();
		for (const width of [160, 60, 100]) {
			terminal.columns = width;
			ui.requestRender();
			await flush();
			const frame = painted(ui);
			expect(frame.contentWidth).toBe(width >= 72 ? width - 4 : width);
			expect(visibleWidth(frame.lines.at(-1) ?? "")).toBe(width);
			expect(frame.lines.every((line) => visibleWidth(line) <= width)).toBe(
				true,
			);
			expect(editor.getText()).toBe(draft);
		}
	});

	it("keeps classic scrollbar chrome off full-width controls", async () => {
		vi.stubEnv("AURELIAN_EMBEDDED_TERMINAL", "0");
		vi.stubEnv("AURELIAN_EVENT_BRIDGE", "0");
		const { ui, transcript } = fixture();
		ui.setViewportRidge(undefined);
		transcript.setText(
			Array.from({ length: 35 }, (_, i) => `history ${i}`).join("\n"),
		);
		ui.requestRender();
		await flush();
		expect(painted(ui).contentWidth).toBe(98);
		ui.scrollViewport(-1);
		await flush();
		const physical = ui as unknown as { previousLines: readonly string[] };
		const controlLines = physical.previousLines.filter((line) =>
			line.includes("48;2;48;48;45m"),
		);
		expect(controlLines.length).toBeGreaterThan(0);
		for (const line of controlLines)
			expect(line).not.toContain("48;2;58;57;53m");
		expect(painted(ui).lines.slice(-4).map(visibleWidth)).toEqual([
			100, 100, 100, 100,
		]);
	});

	it("preserves the full-width band after a non-exclusive overlay is composited", async () => {
		const { ui, terminal } = fixture();
		ui.showOverlay(new Text("peek", 0, 0), { width: 12, row: 4, col: 2 });
		ui.requestRender();
		await flush();
		const frame = painted(ui);
		const overlaid = frame.lines.find((line) =>
			stripAnsiForHitTest(line).includes("peek"),
		);
		expect(overlaid).toBeDefined();
		expect(visibleWidth(overlaid ?? "")).toBe(terminal.columns);
	});

	it("suppresses navigation for exclusive overlays and restores control widths afterward", async () => {
		const { ui } = fixture();
		const overlay = ui.showOverlay(
			{ render: (width) => ["o".repeat(width)], invalidate() {} },
			{ exclusive: true, width: "100%", maxHeight: "100%", margin: 0 },
		);
		ui.requestRender();
		await flush();
		expect(painted(ui).contentWidth).toBe(100);
		expect(painted(ui).lines[0]).toContain("o".repeat(100));
		overlay.hide();
		await flush();
		expect(painted(ui).contentWidth).toBe(96);
		expect(painted(ui).lines.slice(-4).map(visibleWidth)).toEqual([
			100, 100, 100, 100,
		]);
	});

	it("releases width ownership on removal and clear", async () => {
		const { ui, composer } = fixture();
		expect(ui.getComponentRenderWidth(composer, 96)).toBe(100);
		ui.removeChild(composer);
		ui.addChild(composer);
		expect(ui.getComponentRenderWidth(composer, 96)).toBe(96);
		ui.addChild(new Text("replacement", 0, 0), { fullWidth: true });
		ui.clear();
		ui.addChild(composer);
		expect(ui.getComponentRenderWidth(composer, 96)).toBe(96);
	});

	it("uses the full-width footer's painted focus target and retains ownership after extension replacement", async () => {
		const { ui, terminal, footer: oldFooter } = fixture();
		terminal.columns = 160;
		const session = {
			state: {
				model: { id: "test-model", reasoning: true },
				thinkingLevel: "high",
			},
			getContextUsage: () => ({ percent: 39 }),
		} as unknown as AgentSession;
		const data = {} as ReadonlyFooterDataProvider;
		const footer = new FooterComponent(session, data);
		footer.setComposerSurface(true);
		footer.setContinuity(emptyContinuitySnapshot({ focus: "curious" }));
		ui.removeChild(oldFooter);
		ui.addChild(footer, { fullWidth: true });
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			ui,
			footer,
			footerDataProvider: data,
		}) as {
			setExtensionFooter(factory: (() => Component) | undefined): void;
		};
		const replacement: Component = {
			render: (width) => [bandRow("extension", width)],
			invalidate() {},
		};
		mode.setExtensionFooter(() => replacement);
		await flush();
		expect(visibleWidth(painted(ui).lines.at(-1) ?? "")).toBe(160);
		mode.setExtensionFooter(undefined);
		await flush();
		const line = painted(ui).lines.at(-1) ?? "";
		const col = stripAnsiForHitTest(line).indexOf("curious focus");
		expect(col).toBeGreaterThan(0);
		expect(footer.isFocusItemAt(line, col)).toBe(true);
		expect(ui.getComponentRenderWidth(footer, 156)).toBe(160);
		expect(ui.getComponentRenderWidth(replacement, 156)).toBe(156);
	});

	it("hit-tests the reference header at the actual full-width right edge", async () => {
		const { ui, editor } = fixture();
		const aperture = new ContextAperture({
			cwd: () => "/tmp",
			invalidate: () => ui.requestRender(),
			shortcut: () => "f6",
			working: () => false,
			compacting: () => false,
			model() {},
			reasoning() {},
			send() {},
		});
		editor.contextAperture = aperture;
		aperture.toggle();
		ui.requestRender();
		await flush();
		const frame = painted(ui);
		const headerRow = frame.lines.findIndex((line) =>
			stripAnsiForHitTest(line).includes("+ Add reference"),
		);
		expect(headerRow).toBeGreaterThanOrEqual(0);
		expect(editor.handleContextClick(frame.lines, headerRow, 99, true)).toBe(
			true,
		);
		expect(aperture.active).toBe(false);
	});
});
