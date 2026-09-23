import { Text, type TUI, type ViewportRidgeModel } from "@twin-sparrow/tui";
import { describe, expect, it, vi } from "vitest";
import { TranscriptStateRidge } from "../src/modes/interactive/components/transcript-state-ridge.js";

describe("TranscriptStateRidge", () => {
	it("represents one context root followed only by Chief prompt boundaries", () => {
		let model: ViewportRidgeModel | undefined;
		const refreshViewportRidge = vi.fn();
		const ui = {
			setViewportRidge: (next: ViewportRidgeModel | undefined) => {
				model = next;
			},
			refreshViewportRidge,
		} as unknown as TUI;
		const ridge = new TranscriptStateRidge(ui);
		const firstPrompt = new Text("Begin", 0, 0);
		const proceedPrompt = new Text("Proceed, Chief", 0, 0);
		const compaction = new Text("Context compacted", 0, 0);

		ridge.attach();
		expect(model?.maxMarkers).toBeUndefined();
		expect(model?.markers()).toEqual([]);

		// Without compaction, the first Chief prompt is the structural root.
		ridge.recordPrompt({ component: firstPrompt, label: "Begin" });
		ridge.recordPrompt({ component: proceedPrompt, label: "Proceed, Chief" });
		expect(model?.markers()).toEqual([
			expect.objectContaining({
				component: firstPrompt,
				label: "Begin",
				root: true,
			}),
			expect.objectContaining({
				component: proceedPrompt,
				label: "Proceed, Chief",
			}),
		]);
		expect(model?.markers()[1]?.root).toBeUndefined();

		// Compaction begins a new represented epoch; later prompts follow it.
		ridge.recordRoot({ component: compaction, label: "Context compacted" });
		ridge.recordPrompt({ component: proceedPrompt, label: "Proceed, Chief" });
		expect(model?.markers()).toEqual([
			expect.objectContaining({
				component: compaction,
				label: "Context compacted",
				root: true,
			}),
			expect.objectContaining({
				component: proceedPrompt,
				label: "Proceed, Chief",
			}),
		]);

		ridge.clear();
		expect(model?.markers()).toEqual([]);
		expect(refreshViewportRidge).toHaveBeenCalled();
	});

	it("grows beyond five prompt checkpoints without semantic truncation", () => {
		let model: ViewportRidgeModel | undefined;
		const ui = {
			setViewportRidge: (next: ViewportRidgeModel | undefined) => {
				model = next;
			},
			refreshViewportRidge: vi.fn(),
		} as unknown as TUI;
		const ridge = new TranscriptStateRidge(ui);
		ridge.attach();

		for (let index = 0; index < 9; index += 1) {
			ridge.recordPrompt({
				component: new Text(`Prompt ${index + 1}`, 0, 0),
				label: `Prompt ${index + 1}`,
			});
		}

		expect(model?.markers()).toHaveLength(9);
		expect(model?.markers().map((marker) => marker.label)).toEqual(
			Array.from({ length: 9 }, (_, index) => `Prompt ${index + 1}`),
		);
		expect(model?.markers()[0]?.root).toBe(true);
	});
});
