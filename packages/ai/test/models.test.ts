import { describe, expect, it } from "vitest";
import { MODELS } from "../src/models.generated.ts";

describe("model registry", () => {
	it("registers Claude Sonnet 5 for the direct Anthropic provider", () => {
		const model = MODELS.anthropic["claude-sonnet-5"];

		expect(model).toMatchObject({
			id: "claude-sonnet-5",
			name: "Claude Sonnet 5",
			api: "anthropic-messages",
			provider: "anthropic",
			baseUrl: "https://api.anthropic.com",
			reasoning: true,
			input: ["text", "image"],
			cost: {
				input: 2,
				output: 10,
				cacheRead: 0.2,
				cacheWrite: 2.5,
			},
			contextWindow: 1000000,
			maxTokens: 128000,
		});
	});
});
