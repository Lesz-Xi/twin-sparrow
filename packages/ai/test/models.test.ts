import { describe, expect, it } from "vitest";
import { MODELS } from "../src/models.generated.ts";
import {
	clampOpenAIReasoningEffort,
	rejectsNoneReasoning,
	supportsXhigh,
} from "../src/models.ts";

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

	it("registers GPT-6 Sol and Luna for ChatGPT subscription and the API", () => {
		const codexSol = MODELS["openai-codex"]["gpt-6-sol"];
		const codexLuna = MODELS["openai-codex"]["gpt-6-luna"];
		const apiSol = MODELS.openai["gpt-6-sol"];
		const apiLuna = MODELS.openai["gpt-6-luna"];

		expect(codexSol).toMatchObject({
			id: "gpt-6-sol",
			name: "GPT-6 Sol",
			api: "openai-codex-responses",
			provider: "openai-codex",
			baseUrl: "https://chatgpt.com/backend-api",
			reasoning: true,
			input: ["text", "image"],
			cost: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 0 },
			contextWindow: 272000,
			maxTokens: 128000,
		});
		expect(codexLuna).toMatchObject({
			id: "gpt-6-luna",
			name: "GPT-6 Luna",
			api: "openai-codex-responses",
			provider: "openai-codex",
			baseUrl: "https://chatgpt.com/backend-api",
			cost: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0 },
			contextWindow: 272000,
			maxTokens: 128000,
		});
		expect(apiSol).toMatchObject({
			id: "gpt-6-sol",
			name: "GPT-6 Sol",
			api: "openai-responses",
			provider: "openai",
			baseUrl: "https://api.openai.com/v1",
			cost: { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
			contextWindow: 1050000,
			maxTokens: 128000,
		});
		expect(apiLuna).toMatchObject({
			id: "gpt-6-luna",
			name: "GPT-6 Luna",
			api: "openai-responses",
			provider: "openai",
			baseUrl: "https://api.openai.com/v1",
			cost: {
				input: 0.1,
				output: 0.5,
				cacheRead: 0.01,
				cacheWrite: 0.125,
			},
			contextWindow: 1050000,
			maxTokens: 128000,
		});

		expect(supportsXhigh(codexSol)).toBe(true);
		expect(supportsXhigh(codexLuna)).toBe(true);
		expect(rejectsNoneReasoning(codexSol)).toBe(false);
		expect(rejectsNoneReasoning(apiLuna)).toBe(false);
	});

	it("registers GPT-6 Astra for ChatGPT subscription, API, Azure, and OpenRouter", () => {
		const codex = MODELS["openai-codex"]["gpt-6-astra"];
		const api = MODELS.openai["gpt-6-astra"];
		const azure = MODELS["azure-openai-responses"]["gpt-6-astra"];
		const openrouter = MODELS.openrouter["openai/gpt-6-astra"];
		const openrouterPro = MODELS.openrouter["openai/gpt-6-astra-pro"];
		const sol = MODELS["openai-codex"]["gpt-5.6-sol"];

		expect(codex).toMatchObject({
			id: "gpt-6-astra",
			name: "GPT-6 Astra",
			api: "openai-codex-responses",
			provider: "openai-codex",
			baseUrl: "https://chatgpt.com/backend-api",
			reasoning: true,
			input: ["text", "image"],
			cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 0 },
			contextWindow: 1050000,
			maxTokens: 128000,
		});
		expect(api).toMatchObject({
			id: "gpt-6-astra",
			name: "GPT-6 Astra",
			api: "openai-responses",
			provider: "openai",
			baseUrl: "https://api.openai.com/v1",
			cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
			contextWindow: 1050000,
			maxTokens: 128000,
		});
		expect(azure).toMatchObject({
			id: "gpt-6-astra",
			provider: "azure-openai-responses",
			api: "azure-openai-responses",
			cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
			contextWindow: 1050000,
		});
		expect(openrouter).toMatchObject({
			id: "openai/gpt-6-astra",
			name: "OpenAI: GPT-6 Astra",
			provider: "openrouter",
			cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
			contextWindow: 1050000,
			maxTokens: 128000,
		});
		expect(openrouter.compat).toMatchObject({
			mandatoryReasoning: true,
			reasoningEffortMap: {
				minimal: "low",
				low: "low",
				medium: "medium",
				high: "high",
				xhigh: "xhigh",
			},
		});
		expect(openrouterPro).toMatchObject({
			id: "openai/gpt-6-astra-pro",
			name: "OpenAI: GPT-6 Astra Pro",
			provider: "openrouter",
			compat: { mandatoryReasoning: true },
		});

		expect(supportsXhigh(codex)).toBe(true);
		expect(supportsXhigh(api)).toBe(true);
		expect(supportsXhigh(openrouter)).toBe(true);
		expect(rejectsNoneReasoning(codex)).toBe(true);
		expect(rejectsNoneReasoning(api)).toBe(true);
		expect(rejectsNoneReasoning(openrouterPro)).toBe(true);
		expect(rejectsNoneReasoning(sol)).toBe(false);
	});

	it("registers GPT-6.2 Sol, GPT-6.2 Astra, and GPT-6.3 Astra for ChatGPT subscription (openai-codex)", () => {
		const sol62 = MODELS["openai-codex"]["gpt-6.2-sol"];
		const astra62 = MODELS["openai-codex"]["gpt-6.2-astra"];
		const astra63 = MODELS["openai-codex"]["gpt-6.3-astra"];
		const codexRoute = {
			api: "openai-codex-responses",
			provider: "openai-codex",
			baseUrl: "https://chatgpt.com/backend-api",
			reasoning: true,
			input: ["text", "image"],
			maxTokens: 128000,
		};

		expect(sol62).toMatchObject({
			...codexRoute,
			id: "gpt-6.2-sol",
			name: "GPT-6.2 Sol",
			cost: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 0 },
			contextWindow: 500000,
		});
		expect(astra62).toMatchObject({
			...codexRoute,
			id: "gpt-6.2-astra",
			name: "GPT-6.2 Astra",
			cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 0 },
			contextWindow: 272000,
		});
		expect(astra63).toMatchObject({
			...codexRoute,
			id: "gpt-6.3-astra",
			name: "GPT-6.3 Astra",
			cost: { input: 10, output: 50, cacheRead: 1, cacheWrite: 0 },
			contextWindow: 272000,
		});

		// Subscription-only for now: no API/Azure/OpenRouter routes without verified pricing.
		for (const id of ["gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.3-astra"]) {
			expect((MODELS.openai as Record<string, unknown>)[id]).toBeUndefined();
		}

		expect(supportsXhigh(sol62)).toBe(true);
		expect(supportsXhigh(astra62)).toBe(true);
		expect(supportsXhigh(astra63)).toBe(true);
		expect(rejectsNoneReasoning(sol62)).toBe(false);
		expect(rejectsNoneReasoning(astra62)).toBe(true);
		expect(rejectsNoneReasoning(astra63)).toBe(true);
	});

	it("applies model-specific GPT-6 reasoning constraints", () => {
		expect(clampOpenAIReasoningEffort("gpt-6-astra", "none")).toBe("low");
		expect(clampOpenAIReasoningEffort("gpt-6-astra", "minimal")).toBe("low");
		expect(clampOpenAIReasoningEffort("openai/gpt-6-astra", "xhigh")).toBe(
			"xhigh",
		);
		expect(clampOpenAIReasoningEffort("gpt-6-sol", "none")).toBe("none");
		expect(clampOpenAIReasoningEffort("gpt-6-sol", "minimal")).toBe("low");
		expect(clampOpenAIReasoningEffort("gpt-6-luna", "none")).toBe("none");
		expect(clampOpenAIReasoningEffort("gpt-6-luna", "minimal")).toBe("low");
		expect(clampOpenAIReasoningEffort("gpt-5.6-sol", "none")).toBe("none");
		expect(clampOpenAIReasoningEffort("gpt-5.6-sol", "minimal")).toBe("low");
	});

	it("applies the Astra none-rejection to every GPT-6 Astra point release", () => {
		for (const id of [
			"gpt-6.2-astra",
			"gpt-6.3-astra",
			"openai/gpt-6.3-astra",
			"gpt-6-astra-pro",
		]) {
			expect(clampOpenAIReasoningEffort(id, "none")).toBe("low");
			expect(clampOpenAIReasoningEffort(id, "minimal")).toBe("low");
			expect(clampOpenAIReasoningEffort(id, "xhigh")).toBe("xhigh");
		}
		expect(clampOpenAIReasoningEffort("gpt-6.2-sol", "none")).toBe("none");
		expect(clampOpenAIReasoningEffort("gpt-6.2-sol", "minimal")).toBe("low");
		expect(clampOpenAIReasoningEffort("gpt-6.2-sol", "xhigh")).toBe("xhigh");
		// Prefix look-alikes are not Astra.
		expect(clampOpenAIReasoningEffort("gpt-6-astral", "none")).toBe("none");
		expect(clampOpenAIReasoningEffort("gpt-6.2-sol-astra", "none")).toBe(
			"none",
		);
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
