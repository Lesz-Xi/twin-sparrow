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

	it("registers OpenRouter GLM-5.3 Flash (Ox Alpha) and the free GLM-5.2 route", () => {
		const flash = MODELS.openrouter["z-ai/glm-5.3-flash"];
		const glm53 = MODELS.openrouter["z-ai/glm-5.3"];
		const glm52Free = MODELS.openrouter["z-ai/glm-5.2:free"];

		expect(flash).toMatchObject({
			id: "z-ai/glm-5.3-flash",
			name: "Z.ai: GLM 5.3 Flash (Ox Alpha)",
			api: "openai-completions",
			provider: "openrouter",
			baseUrl: "https://openrouter.ai/api/v1",
			reasoning: true,
			input: ["text", "image"],
			cost: {
				input: 0.075,
				output: 0.25,
				cacheRead: 0.015,
				cacheWrite: 0,
			},
			contextWindow: 1048576,
			maxTokens: 131072,
		});
		expect(flash.compat).toMatchObject({
			mandatoryReasoning: true,
			reasoningEffortMap: {
				minimal: "low",
				low: "low",
				medium: "high",
				high: "high",
				xhigh: "max",
			},
		});

		expect(glm53).toMatchObject({
			id: "z-ai/glm-5.3",
			name: "Z.ai: GLM 5.3",
			provider: "openrouter",
			reasoning: true,
			input: ["text"],
			cost: { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 0 },
			contextWindow: 1048576,
			maxTokens: 131072,
		});

		expect(glm52Free).toMatchObject({
			id: "z-ai/glm-5.2:free",
			name: "Z.ai: GLM 5.2 (free)",
			provider: "openrouter",
			reasoning: true,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
			contextWindow: 256000,
			maxTokens: 230400,
		});

		expect(supportsXhigh(flash)).toBe(false);
	});

	it("registers GLM-5.3 Flash on the direct Z.ai provider", () => {
		const flash = MODELS.zai["glm-5.3-flash"];
		expect(flash).toMatchObject({
			id: "glm-5.3-flash",
			name: "GLM-5.3-Flash (Ox Alpha)",
			api: "openai-completions",
			provider: "zai",
			baseUrl: "https://api.z.ai/api/coding/paas/v4",
			reasoning: true,
			input: ["text", "image"],
			cost: {
				input: 0.075,
				output: 0.25,
				cacheRead: 0.015,
				cacheWrite: 0,
			},
			contextWindow: 1048576,
			maxTokens: 131072,
		});
		expect(flash.compat).toMatchObject({
			supportsDeveloperRole: false,
			thinkingFormat: "zai",
			zaiToolStream: true,
		});
	});
});
