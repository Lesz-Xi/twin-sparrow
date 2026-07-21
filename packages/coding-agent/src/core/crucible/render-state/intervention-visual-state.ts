import type { CompareContext } from "./types.js";

export type InterventionMode = "none" | "preview" | "applied" | "reverted";
export type PredictedEffectType = "direct" | "downstream" | "uncertain";

export type InterventionSectionKey =
	| "target"
	| "definition"
	| "assumptions"
	| "predicted-effects"
	| "compare-controls"
	| "execution";

export interface InterventionVisualState {
	headerTone: "preview" | "applied" | "reverted" | "idle";
	effectTone: "direct" | "downstream" | "uncertain";
	actionState: "disabled" | "preview-ready" | "apply-ready" | "applied";
	motionPreset: "none" | "preview" | "apply" | "compare";
	copyOrder: InterventionSectionKey[];
}

export function getInterventionVisualState(input: {
	mode: InterventionMode;
	predictedEffects: Array<{ effectType: PredictedEffectType }>;
	hasPreview: boolean;
	canApply: boolean;
	compare: CompareContext;
}): InterventionVisualState {
	const { mode, predictedEffects, hasPreview, canApply, compare } = input;
	return {
		headerTone: getHeaderTone(mode),
		effectTone: getEffectTone(predictedEffects),
		actionState: getActionState(mode, hasPreview, canApply),
		motionPreset: getMotionPreset(mode, compare),
		copyOrder: [
			"target",
			"definition",
			"assumptions",
			"predicted-effects",
			"compare-controls",
			"execution",
		],
	};
}

function getHeaderTone(
	mode: InterventionMode,
): InterventionVisualState["headerTone"] {
	switch (mode) {
		case "preview":
			return "preview";
		case "applied":
			return "applied";
		case "reverted":
			return "reverted";
		case "none":
			return "idle";
	}
}

function getEffectTone(
	predictedEffects: Array<{ effectType: PredictedEffectType }>,
): InterventionVisualState["effectTone"] {
	if (predictedEffects.some((effect) => effect.effectType === "uncertain")) {
		return "uncertain";
	}
	if (predictedEffects.some((effect) => effect.effectType === "downstream")) {
		return "downstream";
	}
	return "direct";
}

function getActionState(
	mode: InterventionMode,
	hasPreview: boolean,
	canApply: boolean,
): InterventionVisualState["actionState"] {
	if (mode === "applied") {
		return "applied";
	}
	if (canApply) {
		return "apply-ready";
	}
	if (hasPreview || mode === "preview") {
		return "preview-ready";
	}
	return "disabled";
}

function getMotionPreset(
	mode: InterventionMode,
	compare: CompareContext,
): InterventionVisualState["motionPreset"] {
	if (mode === "applied") {
		return "apply";
	}
	if (compare.mode !== "none") {
		return "compare";
	}
	if (mode === "preview") {
		return "preview";
	}
	return "none";
}
