import { describe, expect, it } from "vitest";
import { MODELS } from "../src/models.generated.ts";
import { supportsXhigh } from "../src/models.ts";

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

	it("registers GPT-5.6 Sol/Terra/Luna for ChatGPT subscription (openai-codex)", () => {
		const sol = MODELS["openai-codex"]["gpt-5.6-sol"];
		const terra = MODELS["openai-codex"]["gpt-5.6-terra"];
		const luna = MODELS["openai-codex"]["gpt-5.6-luna"];

		expect(sol).toMatchObject({
			id: "gpt-5.6-sol",
			name: "GPT-5.6 Sol",
			api: "openai-codex-responses",
			provider: "openai-codex",
			baseUrl: "https://chatgpt.com/backend-api",
			reasoning: true,
			input: ["text", "image"],
			cost: { input: 5, output: 30, cacheRead: 0.5, cacheWrite: 0 },
			contextWindow: 272000,
			maxTokens: 128000,
		});
		expect(terra).toMatchObject({
			id: "gpt-5.6-terra",
			name: "GPT-5.6 Terra",
			provider: "openai-codex",
			cost: { input: 2.5, output: 15, cacheRead: 0.25, cacheWrite: 0 },
		});
		expect(luna).toMatchObject({
			id: "gpt-5.6-luna",
			name: "GPT-5.6 Luna",
			provider: "openai-codex",
			cost: { input: 1, output: 6, cacheRead: 0.1, cacheWrite: 0 },
		});

		// Platform API (openai) catalog is intentionally not extended for subscription-only rollout
		expect(
			(MODELS.openai as Record<string, unknown>)["gpt-5.6-sol"],
		).toBeUndefined();

		expect(supportsXhigh(sol)).toBe(true);
		expect(supportsXhigh(terra)).toBe(true);
		expect(supportsXhigh(luna)).toBe(true);
	});
});
