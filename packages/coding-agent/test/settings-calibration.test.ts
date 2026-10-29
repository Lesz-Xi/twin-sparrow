import { SettingsList, visibleWidth } from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
	SETTINGS_SECTIONS,
	type SettingsCallbacks,
	type SettingsConfig,
	SettingsSelectorComponent,
} from "../src/modes/interactive/components/settings-selector.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	getSettingsListTheme,
	initTheme,
	theme,
} from "../src/modes/interactive/theme/theme.js";

const CONFIG: SettingsConfig = {
	autoCompact: true,
	showImages: true,
	autoResizeImages: true,
	blockImages: false,
	enableSkillCommands: true,
	steeringMode: "one-at-a-time",
	followUpMode: "all",
	transport: "auto",
	thinkingLevel: "high",
	availableThinkingLevels: ["off", "minimal", "low", "medium", "high", "xhigh"],
	currentTheme: "light",
	availableThemes: ["light", "dark"],
	hideThinkingBlock: false,
	collapseChangelog: false,
	doubleEscapeAction: "tree",
	treeFilterMode: "default",
	showHardwareCursor: false,
	editorPaddingX: 1,
	autocompleteMaxVisible: 15,
	quietStartup: false,
	clearOnShrink: false,
};

function callbacks(): SettingsCallbacks {
	return new Proxy({} as SettingsCallbacks, {
		get: (target, key) => {
			const store = target as unknown as Record<PropertyKey, unknown>;
			store[key] ??= vi.fn();
			return store[key];
		},
	});
}

beforeAll(() => initTheme("light", true));

describe("settings calibration sheet", () => {
	it("titles the sheet, groups settings under sections and draws values by kind", () => {
		const selector = new SettingsSelectorComponent(CONFIG, callbacks());
		const plain = selector.render(100).map(stripAnsiForHitTest);
		const text = plain.join("\n");
		expect(plain.find((line) => line.trim())).toMatch(
			/^CALIBRATION\s+type to search · ↵ change · esc$/,
		);
		expect(text).toContain("  COMPANION");
		expect(text).toMatch(/▸ Thinking level\s+▮▮▮▮▮ high/);
		expect(text).toMatch(/Hide thinking\s+□ off/);
		expect(text).toMatch(/Skill commands\s+■ on/);
		expect(text).toMatch(/Steering mode\s+‹ one-at-a-time ›/);
		// Settings follow their section order, not the order they were built in.
		const companion = plain.findIndex((line) => line.trim() === "COMPANION");
		const input = plain.findIndex((line) => line.trim() === "INPUT");
		expect(companion).toBeGreaterThan(0);
		expect(input).toBeGreaterThan(companion);
		// No border lines around the sheet.
		expect(text).not.toMatch(/─{4,}/);
		// The selected setting's description sits under the sheet.
		expect(text).toContain("Reasoning depth for thinking-capable models");
	});

	it("puts every setting the selector builds in exactly one section", () => {
		const ids = SETTINGS_SECTIONS.flatMap((section) => section.ids);
		expect(new Set(ids).size).toBe(ids.length);
		const list = new SettingsSelectorComponent(
			CONFIG,
			callbacks(),
		).getSettingsList() as unknown as {
			items: { id: string; section?: string }[];
		};
		for (const item of list.items) {
			expect(ids, item.id).toContain(item.id);
			expect(item.section, item.id).toBeDefined();
		}
	});

	it("paints the selected row edge to edge and stays within any width", () => {
		const list = new SettingsList(
			[
				{
					id: "level",
					label: "Editor padding",
					currentValue: "1",
					values: ["0", "1", "2", "3"],
					section: "INTERFACE",
					display: { kind: "level", scale: ["0", "1", "2", "3"] },
				},
				{
					id: "switch",
					label: "Show images",
					currentValue: "true",
					values: ["true", "false"],
					section: "INTERFACE",
					display: { kind: "switch" },
				},
			],
			10,
			getSettingsListTheme(),
			() => {},
			() => {},
			{ calibration: { title: "CALIBRATION" } },
		);
		const rows = list.render(60);
		const selected = rows.find((row) => stripAnsiForHitTest(row).includes("▸"));
		expect(selected?.startsWith(theme.getBgAnsi("selectedBg"))).toBe(true);
		expect(visibleWidth(selected ?? "")).toBe(60);
		expect(stripAnsiForHitTest(selected ?? "")).toMatch(
			/▸ Editor padding\s+▮▮▮ 1/,
		);
		for (const width of [1, 10, 24, 60, 120])
			for (const row of list.render(width))
				expect(visibleWidth(row)).toBeLessThanOrEqual(width);
	});

	it("still cycles and reports a switch through the same callbacks", () => {
		const calls = callbacks();
		const selector = new SettingsSelectorComponent(CONFIG, calls);
		const list = selector.getSettingsList();
		// Down to "Hide thinking" (second in COMPANION), then toggle it.
		list.handleInput("\x1b[B");
		list.handleInput(" ");
		expect(calls.onHideThinkingBlockChange).toHaveBeenCalledWith(true);
		expect(stripAnsiForHitTest(selector.render(100).join("\n"))).toMatch(
			/Hide thinking\s+■ on/,
		);
	});

	it("leaves lists that do not opt in exactly as they were", () => {
		const list = new SettingsList(
			[
				{
					id: "a",
					label: "Auto-compact",
					currentValue: "true",
					values: ["true", "false"],
				},
			],
			10,
			getSettingsListTheme(),
			() => {},
			() => {},
		);
		const text = list.render(80).map(stripAnsiForHitTest).join("\n");
		expect(text).toContain("▶Auto-compact  true");
		expect(text).toContain("Enter/Space to change · Esc to cancel");
		expect(text).not.toContain("■");
	});
});
