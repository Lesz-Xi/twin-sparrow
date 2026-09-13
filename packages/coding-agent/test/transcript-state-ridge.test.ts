import { Text, type TUI, type ViewportRidgeModel } from "@twin-sparrow/tui";
import { describe, expect, it, vi } from "vitest";
import { TranscriptStateRidge } from "../src/modes/interactive/components/transcript-state-ridge.js";

describe("TranscriptStateRidge", () => {
	it("hides empty startup and follows the live component independently of checkpoints", () => {
		let model: ViewportRidgeModel | undefined;
		const refreshViewportRidge = vi.fn();
		const ui = {
			setViewportRidge: (next: ViewportRidgeModel | undefined) => {
				model = next;
			},
			refreshViewportRidge,
		} as unknown as TUI;
		const ridge = new TranscriptStateRidge(ui);
		const prompt = new Text("Chief prompt", 0, 0);
		const streaming = new Text("Live response", 0, 0);
		const operation = new Text("Current operation", 0, 0);

		ridge.attach();
		expect(model?.maxMarkers).toBe(5);
		expect(model?.markers()).toEqual([
			expect.objectContaining({
				id: "transcript-state-current",
				component: undefined,
				current: true,
			}),
		]);

		ridge.record({
			component: prompt,
			label: "Chief prompt",
			description: "Chief · turn boundary",
		});
		ridge.setCurrentComponent(streaming);
		ridge.setCurrent("Working", "Live work state");
		expect(model?.markers().at(-1)).toEqual(
			expect.objectContaining({
				component: streaming,
				label: "Working",
				current: true,
			}),
		);

		// A newer semantic surface becomes the current navigation anchor.
		ridge.record({ component: operation, label: "Read file" });
		expect(model?.markers().at(-1)?.component).toBe(operation);

		ridge.clear();
		expect(model?.markers().at(-1)?.component).toBeUndefined();
		expect(refreshViewportRidge).toHaveBeenCalled();
	});
});
