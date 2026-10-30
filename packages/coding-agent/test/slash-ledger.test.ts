import {
	CombinedAutocompleteProvider,
	SelectList,
	visibleWidth,
} from "@twin-sparrow/tui";
import { beforeAll, describe, expect, it } from "vitest";
import { bandRow } from "../src/modes/interactive/components/composer-card.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	getSelectListTheme,
	initTheme,
	theme,
} from "../src/modes/interactive/theme/theme.js";

const ITEMS = [
	{
		value: "resume",
		label: "resume",
		description: "Resume a different session",
	},
	{
		value: "model",
		label: "model",
		description: "Select model",
		hint: "ctrl+l",
	},
	{ value: "settings", label: "settings", description: "Open settings menu" },
	{
		value: "tree",
		label: "tree",
		description: "Navigate session tree",
		hint: "f9",
	},
];

function ledger(maxVisible = 10, title?: string) {
	return new SelectList(ITEMS, maxVisible, getSelectListTheme(), {
		minPrimaryColumnWidth: 12,
		maxPrimaryColumnWidth: 32,
		ledger: title ? { title } : {},
	});
}

beforeAll(() => initTheme("light", true));

describe("slash list ledger grammar", () => {
	it("heads the list with the position alone, right-aligned", () => {
		const list = ledger();
		list.setSelectedIndex(1);
		const [head] = list.render(80).map(stripAnsiForHitTest);
		expect(head).toMatch(/^\s+2 \/ 4$/);
		expect(visibleWidth(head ?? "")).toBe(80);
		list.setFilter("mo");
		expect(stripAnsiForHitTest(list.render(80)[0] ?? "")).toMatch(
			/^\s+1 \/ 1$/,
		);
	});

	it("still sets an optional title on the left for callers that want one", () => {
		const [head] = ledger(10, "COMMANDS").render(80).map(stripAnsiForHitTest);
		expect(head).toMatch(/^COMMANDS · 4\s+1 \/ 4$/);
	});

	it("reads marker, name, description and a right-aligned hint, one column each", () => {
		const list = ledger();
		const rows = list.render(80).slice(1);
		const plain = rows.map(stripAnsiForHitTest);
		expect(plain[0]?.startsWith("▸ resume")).toBe(true);
		expect(plain[1]?.startsWith("  model")).toBe(true);
		// Descriptions share a column; hints end on the right edge.
		const descriptionCol = plain[0]?.indexOf("Resume a different");
		expect(plain[1]?.indexOf("Select model")).toBe(descriptionCol);
		expect(plain[1]?.trimEnd().endsWith("ctrl+l")).toBe(true);
		expect(plain[3]?.trimEnd().endsWith("f9")).toBe(true);
		expect(plain[1]?.trimEnd().length).toBe(80);
		// No "(n/N)" trailer: the title row carries the position.
		expect(plain.join("\n")).not.toMatch(/\(\d+\/\d+\)/);
	});

	it("paints the selected row edge to edge on the selection band", () => {
		const list = ledger();
		const selected = list.render(60)[1] ?? "";
		expect(selected.startsWith(theme.getBgAnsi("selectedBg"))).toBe(true);
		expect(visibleWidth(selected)).toBe(60);
		expect(selected).toContain(theme.bold(theme.fg("text", "resume")));
	});

	it("stays inside the width it is given, however narrow", () => {
		const list = ledger(2);
		for (const width of [1, 8, 20, 33, 80])
			for (const line of list.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
	});

	it("leaves lists that do not opt in exactly as they were", () => {
		const list = new SelectList(ITEMS, 2, getSelectListTheme(), {
			minPrimaryColumnWidth: 12,
			maxPrimaryColumnWidth: 32,
		});
		const plain = list.render(80).map(stripAnsiForHitTest);
		expect(plain[0]?.startsWith("→ resume")).toBe(true);
		expect(plain.at(-1)?.trim()).toBe("(1/4)");
		expect(plain.join("\n")).not.toContain("ctrl+l");
		expect(plain.join("\n")).not.toContain("COMMANDS");
	});
});

describe("hints reach the list and the band keeps its surface", () => {
	it("passes a command's hint through slash autocomplete", async () => {
		const provider = new CombinedAutocompleteProvider([
			{ name: "model", description: "Select model", hint: "ctrl+l" },
			{ name: "settings", description: "Open settings menu" },
		]);
		const suggestions = await provider.getSuggestions(["/mo"], 0, 3, {
			signal: new AbortController().signal,
		});
		expect(suggestions?.items[0]).toMatchObject({
			value: "model",
			hint: "ctrl+l",
		});
		const other = await provider.getSuggestions(["/se"], 0, 3, {
			signal: new AbortController().signal,
		});
		expect(other?.items[0]).not.toHaveProperty("hint");
	});

	it("restores the band surface after a selected row ends its own fill", () => {
		const row = bandRow(theme.bg("selectedBg", "x"), 12);
		expect(row).toContain(`\x1b[49m${theme.getBgAnsi("editorSurfaceBg")}`);
		expect(visibleWidth(row)).toBe(12);
	});
});
