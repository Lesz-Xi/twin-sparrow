import { getHighestPriorityOverlay } from "./precedence.js";
import { getSupportState } from "./support-state.js";
import type {
	CompareContext,
	DeltaSummary,
	EpistemicState,
	ProvenanceSummary,
} from "./types.js";

export type InspectorSectionKey =
	| "identity"
	| "epistemic-summary"
	| "provenance-summary"
	| "warnings"
	| "mechanism"
	| "interpretation"
	| "related-actions";

export interface InspectorVisualState {
	headerAccentToken: string;
	summaryBadgeKeys: string[];
	warningTone: "none" | "caution" | "conflict";
	copyOrder: InspectorSectionKey[];
}

export function getInspectorVisualState(input: {
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	compare?: CompareContext;
	warnings?: string[];
}): InspectorVisualState {
	const { epistemic, provenance, delta, compare, warnings } = input;
	const highestOverlay = getHighestPriorityOverlay(epistemic.overlays);
	const supportState = getSupportState(epistemic, provenance);
	const warningTone = getWarningTone(supportState, warnings);

	return {
		headerAccentToken: getHeaderAccentToken(
			highestOverlay,
			supportState,
			compare,
		),
		summaryBadgeKeys: getSummaryBadgeKeys(
			highestOverlay,
			epistemic,
			supportState,
			delta,
		),
		warningTone,
		copyOrder: getCopyOrder(warningTone, provenance),
	};
}

function getHeaderAccentToken(
	highestOverlay: EpistemicState["overlays"][number] | null,
	supportState: ReturnType<typeof getSupportState>,
	compare?: CompareContext,
): string {
	if (highestOverlay === "intervened") {
		return "crucible.inspector.header.intervention";
	}
	if (highestOverlay === "counterfactual") {
		return "crucible.inspector.header.counterfactual";
	}
	if (supportState === "conflicted") {
		return "crucible.inspector.header.conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "crucible.inspector.header.caution";
	}
	if (compare?.mode !== undefined && compare.mode !== "none") {
		return "crucible.inspector.header.compare";
	}
	return "crucible.inspector.header.base";
}

function getSummaryBadgeKeys(
	highestOverlay: EpistemicState["overlays"][number] | null,
	epistemic: EpistemicState,
	supportState: ReturnType<typeof getSupportState>,
	delta?: DeltaSummary,
): string[] {
	const badgeKeys: string[] = [];
	if (highestOverlay === "intervened") {
		badgeKeys.push("intervened");
	} else if (highestOverlay === "counterfactual") {
		badgeKeys.push("counterfactual");
	}
	badgeKeys.push(epistemic.base);
	if (supportState === "conflicted") {
		badgeKeys.push("conflict");
	} else if (supportState === "weak" || supportState === "unknown") {
		badgeKeys.push("weak-support");
	}
	if (delta?.changed) {
		badgeKeys.push("changed");
	}
	return badgeKeys;
}

function getWarningTone(
	supportState: ReturnType<typeof getSupportState>,
	warnings: readonly string[] | undefined,
): InspectorVisualState["warningTone"] {
	if (supportState === "conflicted") {
		return "conflict";
	}
	if (
		supportState === "weak" ||
		supportState === "unknown" ||
		(warnings?.length ?? 0) > 0
	) {
		return "caution";
	}
	return "none";
}

function getCopyOrder(
	warningTone: InspectorVisualState["warningTone"],
	provenance?: ProvenanceSummary,
): InspectorSectionKey[] {
	const baseOrder: InspectorSectionKey[] = [
		"identity",
		"epistemic-summary",
		"provenance-summary",
	];
	if (warningTone !== "none") {
		baseOrder.push("warnings");
	}
	if (
		provenance?.hasDirectEvidence === false ||
		provenance?.hasAssumptions ||
		provenance?.hasConflicts
	) {
		baseOrder.push("mechanism", "interpretation", "related-actions");
		return baseOrder;
	}
	baseOrder.push("mechanism", "interpretation", "related-actions");
	return baseOrder;
}
