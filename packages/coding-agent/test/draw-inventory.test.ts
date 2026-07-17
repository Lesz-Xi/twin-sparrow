import { describe, expect, test } from "vitest";
import {
	buildInventory,
	decodeInventoryHeader,
	encodeInventoryHeader,
	formatInventoryBlock,
	INVENTORY_HEADER_MAX_BASE64,
	type ShapeLike,
} from "../src/core/draw/inventory.js";

describe("buildInventory", () => {
	test("extracts ui-button shapes and ignores everything else", () => {
		const shapes: ShapeLike[] = [
			{ type: "geo", x: 0, y: 0, props: { w: 10 } },
			{
				type: "ui-button",
				x: 12.4,
				y: 40.6,
				props: { label: "Admit", variant: "primary" },
			},
			{
				type: "ui-button",
				x: 200,
				y: 40.6,
				props: { label: "Cancel", variant: "ghost" },
			},
		];
		const inv = buildInventory(shapes);
		expect(inv.total).toBe(2);
		expect(inv.truncated).toBe(false);
		expect(inv.buttons.map((b) => b.label)).toEqual(["Admit", "Cancel"]);
		expect(inv.buttons[0]).toMatchObject({ variant: "primary", x: 12, y: 41 });
	});

	test("sorts top-to-bottom then left-to-right", () => {
		const shapes: ShapeLike[] = [
			{ type: "ui-button", x: 300, y: 100, props: { label: "C" } },
			{ type: "ui-button", x: 10, y: 20, props: { label: "A" } },
			{ type: "ui-button", x: 200, y: 20, props: { label: "B" } },
		];
		expect(buildInventory(shapes).buttons.map((b) => b.label)).toEqual([
			"A",
			"B",
			"C",
		]);
	});

	test("falls back to defaults for malformed props without throwing", () => {
		const shapes: ShapeLike[] = [
			{ type: "ui-button", x: "nope", y: null, props: null },
			{ type: "ui-button", props: { label: "  ", variant: "bogus" } },
		];
		const inv = buildInventory(shapes);
		expect(inv.buttons).toEqual([
			{ kind: "button", label: "Button", variant: "primary", x: 0, y: 0 },
			{ kind: "button", label: "Button", variant: "primary", x: 0, y: 0 },
		]);
	});
});

describe("formatInventoryBlock", () => {
	test("emits nothing for an empty inventory", () => {
		expect(formatInventoryBlock(buildInventory([]))).toBe("");
	});

	test("renders a terse comma-joined components line", () => {
		const inv = buildInventory([
			{ type: "ui-button", x: 0, y: 0, props: { label: "Admit", variant: "primary" } },
			{ type: "ui-button", x: 0, y: 80, props: { label: "Cancel", variant: "ghost" } },
		]);
		expect(formatInventoryBlock(inv)).toBe(
			'components: Button "Admit" (primary), Button "Cancel" (ghost)',
		);
	});

	test("escapes quotes and collapses whitespace in labels", () => {
		const inv = buildInventory([
			{ type: "ui-button", x: 0, y: 0, props: { label: 'Say "hi"\n now' } },
		]);
		expect(formatInventoryBlock(inv)).toBe(
			'components: Button "Say \\"hi\\" now" (primary)',
		);
	});

	test("annotates truncation", () => {
		const block = formatInventoryBlock({
			buttons: [{ kind: "button", label: "A", variant: "primary", x: 0, y: 0 }],
			total: 5,
			truncated: true,
		});
		expect(block).toBe('components: Button "A" (primary) (partial — 1 of 5 shown)');
	});
});

describe("header codec", () => {
	test("round-trips through encode/decode", () => {
		const inv = buildInventory([
			{ type: "ui-button", x: 5, y: 5, props: { label: "Admit", variant: "danger" } },
		]);
		const header = encodeInventoryHeader(inv);
		expect(header).toBeDefined();
		const decoded = decodeInventoryHeader(header);
		expect(decoded).toMatchObject({
			total: 1,
			truncated: false,
			buttons: [{ label: "Admit", variant: "danger", x: 5, y: 5 }],
		});
	});

	test("survives Unicode labels (UTF-8-safe base64)", () => {
		const inv = buildInventory([
			{ type: "ui-button", x: 0, y: 0, props: { label: "承認 ✓" } },
		]);
		const decoded = decodeInventoryHeader(encodeInventoryHeader(inv));
		expect(decoded?.buttons[0]?.label).toBe("承認 ✓");
	});

	test("returns undefined when there is nothing to send", () => {
		expect(encodeInventoryHeader(buildInventory([]))).toBeUndefined();
	});

	test("drops trailing entries to fit the header budget and marks truncated", () => {
		const shapes: ShapeLike[] = Array.from({ length: 40 }, (_, i) => ({
			type: "ui-button",
			x: 0,
			y: i,
			props: { label: `Button-${i}`, variant: "primary" },
		}));
		const header = encodeInventoryHeader(buildInventory(shapes), 256);
		expect(header).toBeDefined();
		expect((header as string).length).toBeLessThanOrEqual(256);
		const decoded = decodeInventoryHeader(header, 256);
		expect(decoded?.total).toBe(40);
		expect(decoded?.truncated).toBe(true);
		expect(decoded?.buttons.length).toBeLessThan(40);
	});

	test("decode is malformed-safe and never throws", () => {
		expect(decodeInventoryHeader(undefined)).toBeUndefined();
		expect(decodeInventoryHeader("")).toBeUndefined();
		expect(decodeInventoryHeader("!!!not base64!!!")).toBeUndefined();
		expect(decodeInventoryHeader(toB64("{not json"))).toBeUndefined();
		expect(decodeInventoryHeader(toB64('{"buttons":"nope"}'))).toBeUndefined();
		expect(
			decodeInventoryHeader("A".repeat(INVENTORY_HEADER_MAX_BASE64 + 1)),
		).toBeUndefined();
	});
});

function toB64(s: string): string {
	return Buffer.from(s, "utf8").toString("base64");
}
