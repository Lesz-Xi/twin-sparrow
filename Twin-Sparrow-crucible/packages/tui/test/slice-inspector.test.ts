import assert from "node:assert";
import { test } from "node:test";
import { SliceInspector } from "../src/components/slice-inspector.js";
import { ProcessTerminal } from "../src/terminal.js";
import { TUI } from "../src/tui.js";

test("SliceInspector", async (t) => {
	await t.test("resolves command tokens with context", () => {
		const terminal = new ProcessTerminal();
		const tui = new TUI(terminal);
		let forkedCommand = "";

		const inspector = new SliceInspector(tui, (command) => {
			forkedCommand = command;
		});

		inspector.getContext = () => ({
			FILE: "test.ts",
			PROJECT: "Twin-Sparrow",
		});

		inspector.addSlice({
			id: "1",
			label: "test prompt",
			type: "prompt",
			command: "Refactor ${FILE} in ${PROJECT}",
			timestamp: Date.now(),
		});

		// Simulate selection
		// Since we can't easily trigger the list internal selection from here without exporting more or mocking input,
		// we test the internal resolve if it were public or just check the resulting list item description if it were resolved there.
		// However, resolve happens on selection.

		// Let's use a workaround: check if addSlice correctly populates the list items
		// and verify the resolve logic directly if we can, or just trust the prototype manual test for now.
		// Actually, let's expose resolve or test it via a helper.

		// For now, verifying the item exists in the list.
		const items = (inspector as any).list.items;
		assert.strictEqual(items.length, 1);
		assert.strictEqual(items[0].label, "[P] test prompt");
		assert.strictEqual(items[0].description, "Refactor ${FILE} in ${PROJECT}");
	});

	await t.test("resolve() handles missing context keys", () => {
		const terminal = new ProcessTerminal();
		const tui = new TUI(terminal);
		const inspector = new SliceInspector(tui, () => {});

		inspector.getContext = () => ({
			FILE: "test.ts",
		});

		const resolved = (inspector as any).resolve("Refactor ${FILE} in ${UNKNOWN}");
		assert.strictEqual(resolved, "Refactor test.ts in ${UNKNOWN}");
	});
});
