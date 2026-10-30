import { parseKey, visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { CustomEditor } from "../src/modes/interactive/components/custom-editor.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	InteractiveMode,
	StartupBannerComponent,
} from "../src/modes/interactive/interactive-mode.js";
import {
	getEditorTheme,
	initTheme,
	theme,
} from "../src/modes/interactive/theme/theme.js";

const NOW = new Date(2026, 9, 30, 20, 15);
const ARCS = [
	{
		title: "Start-screen redesign",
		modified: new Date(NOW.getTime() - 7 * 60_000),
		path: "/s/a.jsonl",
	},
	{
		title: "Damasio · somatic markers",
		modified: new Date(NOW.getTime() - 2 * 86_400_000),
		path: "/s/b.jsonl",
	},
	{
		title: "Firecrawl routing policy",
		modified: new Date(NOW.getTime() - 5 * 86_400_000),
		path: "/s/c.jsonl",
	},
];

function banner() {
	const component = new StartupBannerComponent({
		cwd: "/tmp/Twin-Sparrow",
		version: "4.12",
		now: () => NOW,
	});
	component.setRecentArcs(ARCS);
	return component;
}

function mode(
	onScreen = true,
	state: { streaming?: boolean; referencesAttached?: boolean } = {},
) {
	const startupBannerComponent = banner();
	const children = onScreen ? [startupBannerComponent] : [];
	const handleHotkeysCommand = vi.fn();
	const handleResumeSession = vi.fn(async () => {});
	const requestRender = vi.fn();
	const instance = Object.assign(Object.create(InteractiveMode.prototype), {
		startupBannerComponent,
		chatContainer: { children },
		keybindings: new KeybindingsManager(),
		ui: { requestRender },
		runtimeHost: {
			session: { isStreaming: Boolean(state.streaming), isCompacting: false },
		},
		contextAperture: { idle: !state.referencesAttached },
		handleHotkeysCommand,
		handleResumeSession,
	}) as { tryStartScreenKey(data: string): boolean };
	return {
		instance,
		startupBannerComponent,
		handleHotkeysCommand,
		handleResumeSession,
	};
}

beforeAll(() => initTheme("light", true));

describe("start screen threads", () => {
	it("marks the selected thread with the band and the Enter key", () => {
		const component = banner();
		const rows = component.render(100);
		const plain = rows.map(stripAnsiForHitTest);
		const first = plain.findIndex((line) =>
			line.includes("Start-screen redesign"),
		);
		expect(plain[first]).toMatch(
			/^ {2}│ ▸ Start-screen redesign 7m ago\s+↵ │$/,
		);
		expect(rows[first]).toContain(theme.getBgAnsi("selectedBg"));
		expect(plain[first + 1]).toMatch(
			/^ {2}│ {3}Damasio · somatic markers 2d ago\s+│$/,
		);
		component.moveArcSelection(1);
		const moved = component.render(100).map(stripAnsiForHitTest);
		expect(moved[first + 1]).toMatch(/^ {2}│ ▸ Damasio/);
		expect(component.getSelectedArc()?.path).toBe("/s/b.jsonl");
		component.moveArcSelection(-1);
		component.moveArcSelection(-1);
		expect(component.getSelectedArc()?.path).toBe("/s/c.jsonl");
	});

	it("holds the threads in a ruled card, the selected one banded from rule to rule", () => {
		const component = banner();
		const rows = component.render(100);
		const plain = rows.map(stripAnsiForHitTest);
		const top = plain.findIndex((line) => line.trim().startsWith("┌"));
		const bottom = plain.findIndex((line) => line.trim().startsWith("└"));
		// Inset two, then the card across the 96 content columns.
		expect(plain[top]).toBe(`  ┌${"─".repeat(94)}┐`);
		expect(plain[bottom]).toBe(`  └${"─".repeat(94)}┘`);
		const inside = plain.slice(top + 1, bottom);
		expect(inside).toHaveLength(ARCS.length);
		for (const line of inside) {
			expect(line).toMatch(/^ {2}│ .* │$/);
			expect(visibleWidth(line)).toBe(100 - 2);
		}
		// The tint starts right after the left rule and runs to the right rule.
		const band = rows[top + 1] ?? "";
		const tint = theme.getBgAnsi("selectedBg");
		const ruleColour = theme.getFgAnsi("border");
		expect(band).toContain(`${ruleColour}│`);
		const tinted = band.slice(band.indexOf(tint) + tint.length);
		const untint = tinted.indexOf("\x1b[49m");
		expect(stripAnsiForHitTest(tinted.slice(0, untint))).toMatch(
			/^ ▸ Start-screen redesign 7m ago\s+↵ $/,
		);
		expect(stripAnsiForHitTest(tinted.slice(untint))).toBe("│");
		// The rules are hairlines, in the theme's border colour.
		expect(rows[top]).toContain(ruleColour);
	});

	it("offers nothing to select when the threads cannot be resumed", () => {
		const component = new StartupBannerComponent({
			cwd: "/tmp",
			version: "4.12",
			now: () => NOW,
		});
		component.setRecentArcs(ARCS.map(({ path: _path, ...arc }) => arc));
		const text = component.render(100).map(stripAnsiForHitTest).join("\n");
		expect(component.hasResumableArcs()).toBe(false);
		expect(text).not.toContain("▸");
		expect(text).not.toContain("↵");
	});
});

describe("empty-prompt keys", () => {
	it("opens the key list on ?, however the terminal encodes it", () => {
		const { instance, handleHotkeysCommand } = mode(false);
		expect(parseKey("?")).toBe("?");
		expect(instance.tryStartScreenKey("?")).toBe(true);
		expect(handleHotkeysCommand).toHaveBeenCalledOnce();
	});

	it("walks the threads with the arrows and resumes the chosen one on Enter", () => {
		const { instance, handleResumeSession } = mode();
		expect(instance.tryStartScreenKey("\x1b[B")).toBe(true);
		expect(instance.tryStartScreenKey("\r")).toBe(true);
		expect(handleResumeSession).toHaveBeenCalledWith("/s/b.jsonl");
	});

	it("starts only one switch, however many times Enter is pressed", () => {
		const { instance, handleResumeSession } = mode();
		expect(instance.tryStartScreenKey("\r")).toBe(true);
		expect(instance.tryStartScreenKey("\r")).toBe(false);
		expect(handleResumeSession).toHaveBeenCalledOnce();
	});

	it("never trades attached references for another session", () => {
		const { instance, handleResumeSession } = mode(true, {
			referencesAttached: true,
		});
		expect(instance.tryStartScreenKey("\r")).toBe(false);
		expect(handleResumeSession).not.toHaveBeenCalled();
	});

	it("lets ? begin a message while a turn is running", () => {
		const { instance, handleHotkeysCommand } = mode(false, { streaming: true });
		expect(instance.tryStartScreenKey("?")).toBe(false);
		expect(handleHotkeysCommand).not.toHaveBeenCalled();
	});

	it("hands up/down back to history once anything enters it", () => {
		const editor = new CustomEditor(
			{ terminal: { rows: 24, columns: 80 }, requestRender: () => {} } as never,
			getEditorTheme(),
			new KeybindingsManager(),
		);
		const onHistoryAdd = vi.fn();
		editor.onHistoryAdd = onHistoryAdd;
		editor.addToHistory("!git status");
		expect(onHistoryAdd).toHaveBeenCalledOnce();
	});

	it("leaves the arrows and Enter alone once the start screen is gone", () => {
		const { instance, handleResumeSession } = mode(false);
		expect(instance.tryStartScreenKey("\x1b[A")).toBe(false);
		expect(instance.tryStartScreenKey("\r")).toBe(false);
		expect(handleResumeSession).not.toHaveBeenCalled();
		expect(instance.tryStartScreenKey("x")).toBe(false);
	});
});
