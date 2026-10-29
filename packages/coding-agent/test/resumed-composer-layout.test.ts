import { Container, type Terminal, Text, TUI } from "@twin-sparrow/tui";
import xterm from "@xterm/headless";
import { describe, expect, it, vi } from "vitest";
import type { AgentSession } from "../src/core/agent-session.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import {
	getEditorTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

class ScreenTerminal implements Terminal {
	readonly screen: InstanceType<typeof xterm.Terminal>;
	constructor(
		public columns: number,
		public rows: number,
	) {
		this.screen = new xterm.Terminal({
			cols: columns,
			rows,
			allowProposedApi: true,
		});
	}
	start(): void {}
	stop(): void {}
	async drainInput(): Promise<void> {}
	write(data: string): void {
		this.screen.write(data);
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
	async flush(): Promise<void> {
		await new Promise<void>((resolve) => setImmediate(resolve));
		await new Promise<void>((resolve) => this.screen.write("", resolve));
	}
	lines(): string[] {
		return Array.from(
			{ length: this.rows },
			(_, i) =>
				this.screen.buffer.active
					.getLine(this.screen.buffer.active.viewportY + i)
					?.translateToString(true) ?? "",
		);
	}
}
const DRAFT =
	"Perfect. Chief, I try to choose images from my Photos (not just files/folders) and it display this: [Image #1] , does it supports: png, jpg, etc. ? Also, can we make sure it support 5 images and files/folders as a references, Chief? Also, can we also make sure that it supports a shortcut command of: command + v of me trying to paste a clipboard screenshot images that I copied?";

describe.each(["dark", "light"] as const)(
	"restored composer physical layout (%s)",
	(theme) => {
		it("keeps one left inset across fresh, resumed, narrow and resized physical terminal frames", async () => {
			initTheme(theme, true);
			const terminal = new ScreenTerminal(168, 24);
			const ui = new TUI(terminal, true);
			const history = new Container();
			const editor = new CustomEditor(
				ui,
				getEditorTheme(),
				new KeybindingsManager(),
			);
			editor.contextAperture = new ContextAperture({
				cwd: () => "/tmp",
				invalidate: () => ui.requestRender(),
				shortcut: () => "F6",
				working: () => false,
				compacting: () => false,
				model: vi.fn(),
				reasoning: vi.fn(),
				send: vi.fn(),
			});
			const session = {
				state: {
					model: { id: "test-model", reasoning: true },
					thinkingLevel: "high",
				},
				getContextUsage: () => ({ percent: 0 }),
			} as unknown as AgentSession;
			const footer = new FooterComponent(
				session,
				{} as ReadonlyFooterDataProvider,
			);
			footer.setComposerSurface(true);
			ui.addChild(history);
			ui.addChild(editor);
			ui.addChild(footer);
			ui.setFocus(editor);
			try {
				for (const columns of [168, 80, 32, 168]) {
					terminal.columns = columns;
					terminal.screen.resize(columns, 24);
					history.clear();
					for (let i = 0; i < 100; i++)
						history.addChild(new Text(`Restored message ${i}`, 0, 0));
					editor.setText(DRAFT);
					ui.requestRender(true);
					await terminal.flush();
					const rows = terminal.lines();
					// At rest the band is one quiet row, the prompt, one quiet row:
					// no aperture header, no border.
					expect(rows.join("\n")).not.toContain("+ Add reference");
					expect(rows.join("\n")).not.toMatch(/[╭╮╰╯│]/);
					const promptRow = rows.findIndex((line) => line.includes("›"));
					expect(promptRow).toBeGreaterThan(0);
					// The band ends on one quiet row above the footer.
					expect(rows.at(-2)?.trim()).toBe("");
					// The TUI may reserve a scrollbar column, so derive the painted
					// geometry from the frame instead of terminal columns.
					const contentCol = rows[promptRow].indexOf("›");
					// One left edge for the prompt and the footer text.
					expect(contentCol).toBeGreaterThan(0);
					expect(rows.at(-1)?.indexOf("test-model")).toBe(contentCol);
					// The band is surface from the terminal edge; the footer line
					// under it stays on the terminal's own background.
					const buffer = terminal.screen.buffer.active;
					const bg = (row: number, col: number) =>
						buffer
							.getLine(buffer.viewportY + row)
							?.getCell(col)
							?.getBgColorMode() ?? 0;
					expect(bg(promptRow, 0)).not.toBe(0);
					expect(bg(rows.length - 2, 0)).not.toBe(0);
					expect(bg(rows.length - 1, 0)).toBe(0);
					// The band opens on one quiet row (the wrapped draft may add an
					// overflow line inside it); above that, the transcript.
					let bandTop = promptRow;
					while (bandTop > 0 && bg(bandTop - 1, 0) !== 0) bandTop -= 1;
					expect(rows[bandTop]?.trim()).toBe("");
					expect(bandTop).toBeGreaterThanOrEqual(promptRow - 2);
					expect(editor.getText()).toBe(DRAFT);
					ui.requestRender();
					await terminal.flush();
					expect(terminal.lines()).toEqual(rows);
				}
			} finally {
				ui.stop();
				terminal.screen.dispose();
			}
		});
	},
);
