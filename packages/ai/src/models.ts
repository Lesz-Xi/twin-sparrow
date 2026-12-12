import { MODELS } from "./models.generated.js";
import type { Api, KnownProvider, Model, Usage } from "./types.js";

const modelRegistry: Map<string, Map<string, Model<Api>>> = new Map();

type BuiltInProvider = Extract<KnownProvider, keyof typeof MODELS>;
type ProviderModels<TProvider extends BuiltInProvider> =
	(typeof MODELS)[TProvider];

type ModelApi<
	TProvider extends BuiltInProvider,
	TModelId extends keyof ProviderModels<TProvider>,
> = ProviderModels<TProvider>[TModelId] extends { api: infer TApi }
	? TApi extends Api
		? TApi
		: never
	: never;

// Initialize registry from MODELS on module load
for (const [provider, models] of Object.entries(MODELS)) {
	const providerModels = new Map<string, Model<Api>>();
	for (const [id, model] of Object.entries(models)) {
		providerModels.set(id, model as Model<Api>);
	}
	modelRegistry.set(provider, providerModels);
}

export function getModel<
	TProvider extends BuiltInProvider,
	TModelId extends keyof ProviderModels<TProvider>,
>(provider: TProvider, modelId: TModelId): Model<ModelApi<TProvider, TModelId>>;
export function getModel(provider: KnownProvider, modelId: string): Model<Api>;
export function getModel(provider: KnownProvider, modelId: string): Model<Api> {
	const providerModels = modelRegistry.get(provider);
	return providerModels?.get(modelId) as Model<Api>;
}

export function getProviders(): KnownProvider[] {
	return Array.from(modelRegistry.keys()) as KnownProvider[];
}

export function getModels<TProvider extends BuiltInProvider>(
	provider: TProvider,
): Model<ModelApi<TProvider, keyof ProviderModels<TProvider>>>[];
export function getModels(provider: KnownProvider): Model<Api>[];
export function getModels(provider: KnownProvider): Model<Api>[] {
	const models = modelRegistry.get(provider);
	return models ? Array.from(models.values()) : [];
}

export function calculateCost<TApi extends Api>(
	model: Model<TApi>,
	usage: Usage,
): Usage["cost"] {
	usage.cost.input = (model.cost.input / 1000000) * usage.input;
	usage.cost.output = (model.cost.output / 1000000) * usage.output;
	usage.cost.cacheRead = (model.cost.cacheRead / 1000000) * usage.cacheRead;
	usage.cost.cacheWrite = (model.cost.cacheWrite / 1000000) * usage.cacheWrite;
	usage.cost.total =
		usage.cost.input +
		usage.cost.output +
		usage.cost.cacheRead +
		usage.cost.cacheWrite;
	return usage.cost;
}

function openaiModelLeafId(modelId: string): string {
	return modelId.includes("/") ? modelId.split("/").pop()! : modelId;
}

function isGpt6Family(modelId: string): boolean {
	return openaiModelLeafId(modelId).startsWith("gpt-6");
}

/**
 * GPT-6 Astra and its point releases (gpt-6-astra, gpt-6.2-astra,
 * gpt-6.3-astra, …), including suffixed variants such as gpt-6-astra-pro.
 */
const GPT6_ASTRA_PATTERN = /^gpt-6(?:\.\d+)?-astra(?:-|$)/;

/**
 * GPT-6 Sol point releases (gpt-6.1-sol, gpt-6.2-sol, …). The original
 * gpt-6-sol is deliberately excluded: it accepts `none`.
 */
const GPT6_SOL_POINT_RELEASE_PATTERN = /^gpt-6\.\d+-sol(?:-|$)/;

/**
 * Models that reject `reasoning.effort: "none"` with HTTP 400: every GPT-6
 * Astra release and the GPT-6 Sol point releases (6.1 observed; 6.2+ assumed,
 * since mapping `none` to `low` is the failure-safe direction).
 */
function rejectsNoneReasoningId(modelId: string): boolean {
	const id = openaiModelLeafId(modelId);
	return GPT6_ASTRA_PATTERN.test(id) || GPT6_SOL_POINT_RELEASE_PATTERN.test(id);
}

/**
 * Check if a model supports xhigh thinking level.
 *
 * Supported today:
 * - GPT-5.2 / GPT-5.3 / GPT-5.4 / GPT-5.5 / GPT-5.6 / GPT-6 model families
 * - Opus 4.6 models (xhigh maps to adaptive effort "max" on Anthropic-compatible providers)
 */
export function supportsXhigh<TApi extends Api>(model: Model<TApi>): boolean {
	if (
		model.id.includes("gpt-5.2") ||
		model.id.includes("gpt-5.3") ||
		model.id.includes("gpt-5.4") ||
		model.id.includes("gpt-5.5") ||
		model.id.includes("gpt-5.6") ||
		isGpt6Family(model.id)
	) {
		return true;
	}

	if (model.id.includes("opus-4-6") || model.id.includes("opus-4.6")) {
		return true;
	}

	return false;
}

/**
 * GPT-6 Astra (every release) and GPT-6 Sol point releases (6.1+) reject
 * `reasoning.effort: "none"` (HTTP 400). GPT-6 Sol and Luna accept `none`,
 * so this must remain model-specific.
 */
export function rejectsNoneReasoning<TApi extends Api>(
	model: Model<TApi>,
): boolean {
	return rejectsNoneReasoningId(model.id);
}

export type OpenAIReasoningEffort =
	| "none"
	| "minimal"
	| "low"
	| "medium"
	| "high"
	| "xhigh";

/**
 * Clamp OpenAI reasoning effort to what the selected model accepts.
 * GPT-5.2+ reject `minimal` (map to `low`). GPT-6 Astra and the GPT-6 Sol
 * point releases (6.1+) also reject `none`; GPT-6 Sol and Luna accept it.
 */
export function clampOpenAIReasoningEffort(
	modelId: string,
	effort: string,
): OpenAIReasoningEffort {
	const id = openaiModelLeafId(modelId);
	if (
		(id.startsWith("gpt-5.2") ||
			id.startsWith("gpt-5.3") ||
			id.startsWith("gpt-5.4") ||
			id.startsWith("gpt-5.5") ||
			id.startsWith("gpt-5.6") ||
			id.startsWith("gpt-6")) &&
		effort === "minimal"
	) {
		return "low";
	}
	if (rejectsNoneReasoningId(id) && effort === "none") return "low";
	if (id === "gpt-5.1" && effort === "xhigh") return "high";
	if (id === "gpt-5.1-codex-mini") {
		return effort === "high" || effort === "xhigh" ? "high" : "medium";
	}
	if (
		effort === "none" ||
		effort === "minimal" ||
		effort === "low" ||
		effort === "medium" ||
		effort === "high" ||
		effort === "xhigh"
	) {
		return effort;
	}
	return "medium";
}

/**
 * Check if two models are equal by comparing both their id and provider.
 * Returns false if either model is null or undefined.
 */
export function modelsAreEqual<TApi extends Api>(
	a: Model<TApi> | null | undefined,
	b: Model<TApi> | null | undefined,
): boolean {
	if (!a || !b) return false;
	return a.id === b.id && a.provider === b.provider;
}
