import { getHighestPriorityOverlay } from "./precedence.js";
import { getSupportState } from "./support-state.js";
import type {
	DeltaSummary,
	EpistemicState,
	ProvenanceSummary,
} from "./types.js";

export type EdgeSupportType = "grounded" | "inferred" | "weak" | "conflicted";
export type EdgePathRole = "upstream" | "downstream" | "active-causal-path";

export interface EdgeVisualState {
	strokeToken: string;
	strokeStyle: "solid" | "dashed" | "dotted";
	emphasisToken?: string;
	markerKeys: string[];
	motionPreset: "none" | "highlight" | "compare" | "propagation";
}

export function getEdgeVisualState(input: {
	supportType: EdgeSupportType;
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	isHighlightedPath?: boolean;
	pathRole?: EdgePathRole;
}): EdgeVisualState {
	const {
		supportType,
		epistemic,
		provenance,
		delta,
		isHighlightedPath = false,
		pathRole,
	} = input;
	const highestOverlay = getHighestPriorityOverlay(epistemic.overlays);
	const supportState = getSupportState(epistemic, provenance);
	const effectiveSupport = resolveEffectiveSupportType(
		supportType,
		supportState,
	);

	return {
		strokeToken: getStrokeToken(effectiveSupport),
		strokeStyle: getStrokeStyle(effectiveSupport),
		emphasisToken: getEmphasisToken(
			highestOverlay,
			effectiveSupport,
			isHighlightedPath,
			pathRole,
			delta,
		),
		markerKeys: getMarkerKeys(highestOverlay, effectiveSupport, delta),
		motionPreset: getMotionPreset(highestOverlay, isHighlightedPath, delta),
	};
}

function resolveEffectiveSupportType(
	supportType: EdgeSupportType,
	supportState: ReturnType<typeof getSupportState>,
): EdgeSupportType {
	if (supportState === "conflicted") {
		return "conflicted";
	}
	if (supportType === "conflicted") {
		return "conflicted";
	}
	if (
		supportType === "weak" ||
		supportState === "weak" ||
		supportState === "unknown"
	) {
		return "weak";
	}
	if (supportType === "grounded" || supportState === "direct") {
		return "grounded";
	}
	return "inferred";
}

function getStrokeToken(supportType: EdgeSupportType): string {
	switch (supportType) {
		case "grounded":
			return "crucible.edge.stroke.grounded";
		case "inferred":
			return "crucible.edge.stroke.inferred";
		case "weak":
			return "crucible.edge.stroke.weak";
		case "conflicted":
			return "crucible.edge.stroke.conflict";
	}
}

function getStrokeStyle(
	supportType: EdgeSupportType,
): EdgeVisualState["strokeStyle"] {
	switch (supportType) {
		case "grounded":
			return "solid";
		case "inferred":
			return "dashed";
		case "weak":
			return "dotted";
		case "conflicted":
			return "dashed";
	}
}

function getEmphasisToken(
	highestOverlay: EpistemicState["overlays"][number] | null,
	supportType: EdgeSupportType,
	isHighlightedPath: boolean,
	pathRole: EdgePathRole | undefined,
	delta?: DeltaSummary,
): string | undefined {
	if (highestOverlay === "intervened") {
		return "crucible.edge.emphasis.intervention";
	}
	if (highestOverlay === "counterfactual") {
		return "crucible.edge.emphasis.counterfactual";
	}
	if (supportType === "conflicted") {
		return "crucible.edge.emphasis.conflict";
	}
	if (isHighlightedPath) {
		if (pathRole === "active-causal-path") {
			return "crucible.edge.emphasis.active-path";
		}
		return "crucible.edge.emphasis.path";
	}
	if (delta?.changed) {
		return "crucible.edge.emphasis.delta";
	}
	return undefined;
}

function getMarkerKeys(
	highestOverlay: EpistemicState["overlays"][number] | null,
	supportType: EdgeSupportType,
	delta?: DeltaSummary,
): string[] {
	const markerKeys: string[] = [];
	if (highestOverlay === "intervened") {
		markerKeys.push("intervened");
	} else if (highestOverlay === "counterfactual") {
		markerKeys.push("counterfactual");
	}
	if (supportType === "conflicted") {
		markerKeys.push("conflict");
	} else if (supportType === "weak") {
		markerKeys.push("weak-support");
	}
	if (delta?.changed) {
		markerKeys.push("changed");
	}
	return markerKeys;
}

function getMotionPreset(
	highestOverlay: EpistemicState["overlays"][number] | null,
	isHighlightedPath: boolean,
	delta?: DeltaSummary,
): EdgeVisualState["motionPreset"] {
	if (highestOverlay === "intervened") {
		return "propagation";
	}
	if (highestOverlay === "counterfactual" || delta?.changed) {
		return "compare";
	}
	if (isHighlightedPath) {
		return "highlight";
	}
	return "none";
}
