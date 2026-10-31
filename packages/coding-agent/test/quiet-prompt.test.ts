import { writeFileSync } from "node:fs";
import {
	CURSOR_MARKER,
	setKeybindings,
	type TUI,
	visibleWidth,
} from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { AgentSession } from "../src/core/agent-session.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import {
	bandInset,
	bandRow,
} from "../src/modes/interactive/components/composer-card.js";
import { emptyContinuitySnapshot } from "../src/modes/interactive/components/continuity-ribbon.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	getEditorTheme,
	initTheme,
	theme,
} from "../src/modes/interactive/theme/theme.js";

function fixture(percent: number | null = 39) {
	const session = {
		state: {
			model: { id: "test-model", reasoning: true },
			thinkingLevel: "high",
		},
		isStreaming: false,
		isCompacting: false,
		getContextUsage: () => ({ percent }),
	} as unknown as AgentSession;
	const data = {} as ReadonlyFooterDataProvider;
	const footer = new FooterComponent(session, data);
	const tui = {
		terminal: { rows: 24, columns: 80 },
		requestRender: vi.fn(),
	} as unknown as TUI;
	const editor = new CustomEditor(
		tui,
		getEditorTheme(),
		new KeybindingsManager(),
		{ placeholder: "Think with your companion, @mention references, /think-different" },
	);
	return { session, footer, editor };
}

const captures: Array<{ theme: string; state: string; lines: string[] }> = [];
// The footer names real bound keys; install the app bindings as the TUI does.
beforeAll(() => setKeybindings(new KeybindingsManager()));

describe.each(["dark", "light"] as const)("Quiet Instrument %s", (name) => {
	it("preserves focus/cursor, draft, resizing, multiline and history", () => {
		initTheme(name, true);
		const { editor, footer } = fixture();
		editor.focused = true;
		editor.setText("Explain the mechanism.");
		const focused = editor.render(80);
		// One quiet surface row, the prompt, one quiet row: no border, no extras.
		expect(focused).toHaveLength(3);
		expect(focused[0]).toBe(bandRow("", 80));
		expect(focused[2]).toBe(bandRow("", 80));
		expect(focused.join("")).not.toMatch(/[╭╮╰╯│─]/);
		// Band rows pad themselves; erase-to-EOL would repaint past the band.
		expect(focused.join("")).not.toContain("\x1b[K");
		expect(editor.render(60).join("")).not.toContain("\x1b[K");
		expect(focused.join("")).toContain(CURSOR_MARKER);
		expect(focused.join("")).toContain(theme.fg("accent", "› "));
		captures.push({
			theme: name,
			state: "focused · ready",
			lines: [...focused, ...footer.render(80)],
		});
		editor.focused = false;
		expect(editor.render(80).join("")).not.toContain(CURSOR_MARKER);
		captures.push({
			theme: name,
			state: "unfocused",
			lines: [...editor.render(80), ...footer.render(80)],
		});
		editor.focused = true;
		editor.setText("First line\n第二行 — café\nThird line");
		for (const width of [12, 24, 48, 80, 120]) {
			for (const line of editor.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
		expect(editor.getText()).toBe("First line\n第二行 — café\nThird line");
		editor.setText("");
		editor.addToHistory("previous command");
		editor.handleInput("\x1b[A");
		expect(editor.getText()).toBe("previous command");
		editor.handleInput("\x7f");
		expect(editor.getText()).toBe("previous comman");
	});

	it("keeps the band's edge row uniform across focus and selectors", () => {
		initTheme(name, true);
		const { editor } = fixture();
		const quiet = editor.render(80)[0];
		expect(quiet).toBe(editor.render(80)[0]);
		editor.focused = true;
		const active = quiet;
		expect(editor.render(80)[0]).toBe(active);
		expect(editor.render(80)[0]).toBe(active);
		const selector = vi
			.spyOn(editor, "isShowingAutocomplete")
			.mockReturnValue(true);
		expect(editor.render(80)[0]).toBe(quiet);
		selector.mockRestore();
		expect(editor.render(80)[0]).toBe(active);
		editor.focused = false;
		expect(editor.render(80)[0]).toBe(quiet);
		for (const width of [1, 2, 3, 24]) {
			editor.focused = true;
			expect(visibleWidth(editor.render(width)[0])).toBe(width);
		}
		for (const line of editor.render(80)) expect(visibleWidth(line)).toBe(80);
	});

	it("paints a minimal full-width band; the reference key lives in the footer", () => {
		initTheme(name, true);
		const { editor, footer } = fixture();
		const inset = bandInset(80);
		const frame = editor.render(80);
		expect(stripAnsiForHitTest(frame[0])).toBe(" ".repeat(80));
		expect(frame[0]).toContain(theme.getBgAnsi("editorSurfaceBg"));
		expect(frame.join("\n")).not.toContain("f6");
		expect(stripAnsiForHitTest(footer.render(100)[0])).toContain("f6 reference");
		const inputRow = frame.find((line) => line.includes("›"));
		if (!inputRow) throw new Error("expected a prompt row in the card frame");
		expect(inputRow).toContain(
			theme.fg("muted", "Think with your companion, @mention references, /think-different"),
		);
		expect(stripAnsiForHitTest(inputRow).indexOf("›")).toBe(inset);
		// Edge to edge: every band row spans the terminal, the last one quiet.
		for (const line of frame) expect(visibleWidth(line)).toBe(80);
		expect(stripAnsiForHitTest(frame.at(-1) ?? "")).toBe(" ".repeat(80));
		editor.focused = true;
		editor.setText("x");
		expect(editor.render(80).join("")).not.toContain("Think with your companion");
		editor.setText("");
		expect(editor.render(80).join("")).toContain("Think with your companion");
	});

	it("keeps the band on narrow terminals with a tighter inset", () => {
		initTheme(name, true);
		const { editor } = fixture();
		const frame = editor.render(30);
		expect(stripAnsiForHitTest(frame[0])).toBe(" ".repeat(30));
		const inputRow = frame.find((line) => line.includes("›"));
		expect(stripAnsiForHitTest(inputRow ?? "").indexOf("›")).toBe(
			bandInset(30),
		);
	});

	it("keeps operational state, then model configuration, with key hints right-aligned", () => {
		initTheme(name, true);
		const { footer } = fixture();
		footer.setContinuity(
			emptyContinuitySnapshot({
				focus: "curious",
				posture: "plan",
				nextHint: "duplicate",
				liveness: "working",
			}),
		);
		const line = stripAnsiForHitTest(footer.render(80)[0]);
		// The focus item is the last hint to yield, the posture key next to last.
		expect(line).toMatch(
			/^working · plan · test-model · high · 39% ctx\s+curious focus · ~ autonomy$/,
		);
		expect(line.length).toBe(80);
		for (const width of [0, 1, 8, 16, 24, 48, 80]) {
			for (const row of footer.render(width))
				expect(visibleWidth(row)).toBeLessThanOrEqual(width);
		}
	});

	it("names a posture only when it departs from the default", () => {
		initTheme(name, true);
		const { footer } = fixture(0);
		footer.setAutonomyPosture("auto");
		const rest = stripAnsiForHitTest(footer.render(100)[0]);
		expect(rest).toMatch(
			/^test-model · high · 0% ctx\s+f6 reference · ~ autonomy · \? keys$/,
		);
		expect(rest).not.toContain("ready");
		for (const posture of ["default", "plan", "always-approve"] as const) {
			footer.setAutonomyPosture(posture);
			expect(stripAnsiForHitTest(footer.render(100)[0])).toMatch(
				new RegExp(`^${posture} · test-model · high · 0% ctx`),
			);
		}
	});

	it("reflects real work, compaction, review and errors without inventing a global block", () => {
		initTheme(name, true);
		const { footer, session } = fixture();
		Object.assign(session, { isStreaming: true });
		expect(stripAnsiForHitTest(footer.render(80)[0])).toMatch(/^working/);
		Object.assign(session, { isCompacting: true });
		expect(stripAnsiForHitTest(footer.render(80)[0])).toMatch(/^compacting/);
		Object.assign(session, { isStreaming: false, isCompacting: false });
		footer.setContinuity(emptyContinuitySnapshot({ liveness: "plan" }));
		expect(stripAnsiForHitTest(footer.render(80)[0])).toMatch(/^review/);
		footer.setContinuity(emptyContinuitySnapshot({ liveness: "error" }));
		expect(footer.render(80)[0]).toContain(theme.fg("error", "error"));
		footer.setContinuity(
			emptyContinuitySnapshot({ artifactGate: { state: "blocked" } }),
		);
		const quiet = stripAnsiForHitTest(footer.render(80)[0]);
		expect(quiet).toMatch(/^test-model/);
		expect(quiet).not.toContain("blocked");
	});

	it.each([null, 0, 70, 70.1, 90, 90.1, Number.NaN])(
		"uses shared attention thresholds at %s",
		(percent) => {
			initTheme(name, true);
			const { footer, editor } = fixture(percent);
			const row = footer.render(80)[0];
			const warning = percent !== null && percent > 70;
			expect(row).toContain("ctx");
			if (percent === null || !Number.isFinite(percent)) {
				expect(row).toContain("? ctx");
			} else if (!warning) {
				expect(row).toContain(theme.fg("muted", `${Math.round(percent)}% ctx`));
			}
			if (warning) {
				expect(row).toContain(
					theme.fg(
						percent > 90 ? "error" : "warning",
						`${Math.round(percent)}% ctx`,
					),
				);
			}
			if (percent === 90.1) {
				editor.focused = true;
				editor.setText("Inspect before continuing.");
				captures.push({
					theme: name,
					state: "context attention",
					lines: [...editor.render(80), row],
				});
			}
		},
	);
});

it("retains project and branch in the existing on-demand session inspector", () => {
	const children: Array<{ render(width: number): string[] }> = [];
	const mode = Object.assign(Object.create(InteractiveMode.prototype), {
		runtimeHost: {
			session: {
				getSessionStats: () => ({ tokens: { input: 0, output: 0, total: 0 } }),
				sessionManager: {
					getSessionName: () => "Research",
					getCwd: () => "/tmp/workspace",
				},
			},
		},
		footerDataProvider: { getGitBranch: () => "feature/quiet" },
		formatWorkingStateBlock: () => "",
		chatContainer: {
			addChild: (child: { render(width: number): string[] }) =>
				children.push(child),
		},
		ui: { requestRender: vi.fn() },
	}) as { handleSessionCommand(): void };
	mode.handleSessionCommand();
	const text = children
		.flatMap((child) => child.render(120))
		.map(stripAnsiForHitTest)
		.join("\n");
	expect(text).toContain("Workspace: /tmp/workspace");
	expect(text).toContain("Branch: feature/quiet");
	expect(text).toContain("Name: Research");
});

it("exports actual themed render output only when visual capture is requested", () => {
	if (process.env.QUIET_PROMPT_CAPTURE)
		writeFileSync(process.env.QUIET_PROMPT_CAPTURE, JSON.stringify(captures));
});
