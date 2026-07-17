import { describe, expect, it } from "vitest";
import { MODELS } from "../src/models.generated.ts";
import {
	buildParams,
	getAnthropicStopError,
	supportsAdaptiveThinking,
} from "../src/providers/anthropic.ts";

const fable = MODELS.anthropic["claude-fable-5"];

describe("Anthropic Fable 5", () => {
	it("uses adaptive thinking when reasoning is enabled", () => {
		const params = buildParams(fable, { messages: [] }, false, {
			thinkingEnabled: true,
			effort: "high",
		});

		expect(supportsAdaptiveThinking(fable.id)).toBe(true);
		expect(params.thinking).toEqual({ type: "adaptive" });
		expect(params.output_config).toEqual({ effort: "high" });
	});

	it("does not send the unsupported disabled thinking mode", () => {
		const params = buildParams(fable, { messages: [] }, false, {
			thinkingEnabled: false,
		});

		expect(params.thinking).toBeUndefined();
	});

	it("preserves actionable safety stop reasons", () => {
		expect(getAnthropicStopError("refusal")).toBe(
			"Request refused by Anthropic's safety classifier",
		);
		expect(getAnthropicStopError("sensitive")).toBe(
			"Request blocked by Anthropic's safety filter",
		);
		expect(getAnthropicStopError("end_turn")).toBeUndefined();
	});
});
