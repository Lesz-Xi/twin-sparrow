import type { ResourceDiagnostic } from "./diagnostics.js";
import { formatSkillsForPrompt, type Skill } from "./skills.js";
import { countTextTokens } from "./token-budget.js";
import { resolveSkillBudgetPolicy } from "./tools/runtime-budget-policy.js";

export interface SkillManifestBudgetMeasurement {
	readonly visibleSkillCount: number;
	readonly tokenCount: number;
	readonly maxTokens: number;
	readonly exceeded: boolean;
	readonly exact: boolean;
	readonly method: string;
}

export interface MeasureSkillManifestBudgetOptions {
	readonly maxTokens?: number;
	readonly modelId?: string;
}

export function measureSkillManifestBudget(
	skills: readonly Skill[],
	options: MeasureSkillManifestBudgetOptions = {},
): SkillManifestBudgetMeasurement {
	const maxTokens =
		options.maxTokens ?? resolveSkillBudgetPolicy().maxManifestTokens;
	const manifest = formatSkillsForPrompt(skills);
	const count = countTextTokens(manifest, { modelId: options.modelId });
	const visibleSkillCount = skills.filter(
		(skill) => !skill.disableModelInvocation,
	).length;

	return {
		visibleSkillCount,
		tokenCount: count.tokens,
		maxTokens,
		exceeded: count.tokens > maxTokens,
		exact: count.exact,
		method: count.method,
	};
}

export function createSkillManifestBudgetDiagnostic(
	measurement: SkillManifestBudgetMeasurement,
): ResourceDiagnostic | undefined {
	if (!measurement.exceeded) {
		return undefined;
	}

	const overflowTokens = measurement.tokenCount - measurement.maxTokens;
	const tokenQualifier = measurement.exact ? "" : "about ";
	return {
		type: "warning",
		message: [
			`Skill manifest exceeds token budget: ${tokenQualifier}${measurement.tokenCount} tokens`,
			`across ${measurement.visibleSkillCount} model-visible skill${measurement.visibleSkillCount === 1 ? "" : "s"}`,
			`(limit ${measurement.maxTokens}; ${overflowTokens} over; ${measurement.method}).`,
			"Classify deliberate orchestrators with disable-model-invocation instead of truncating the manifest.",
		].join(" "),
	};
}
