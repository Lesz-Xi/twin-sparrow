import { getEpistemicBadges } from "./badges.js";
import { getHighestPriorityOverlay, hasOverlay } from "./precedence.js";
import { getSupportState } from "./support-state.js";
import type {
	CompareContext,
	DeltaSummary,
	EpistemicState,
	NodeVisualState,
	ProvenanceSummary,
} from "./types.js";

export function getNodeVisualState(input: {
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	compare?: CompareContext;
}): NodeVisualState {
	const { epistemic, provenance, delta, compare } = input;
	const highestOverlay = getHighestPriorityOverlay(epistemic.overlays);
	const supportState = getSupportState(epistemic, provenance);

	return {
		fillToken: getFillToken(epistemic.base, compare),
		borderToken: getBorderToken(highestOverlay, supportState, compare),
		ringToken: getRingToken(epistemic),
		badgeKeys: getEpistemicBadges({
			epistemic,
			provenance,
			delta,
			compact: true,
		}),
		iconKey: getIconKey(epistemic, supportState),
		pathEmphasis: getPathEmphasis(epistemic, delta, compare),
		motionPreset: getMotionPreset(epistemic, compare),
	};
}

function getFillToken(
	base: EpistemicState["base"],
	compare?: CompareContext,
): string {
	const compareSuffix =
		compare?.mode === "actual-vs-counterfactual" ? ".compare" : "";
	switch (base) {
		case "observed":
			return `crucible.node.fill.grounded${compareSuffix}`;
		case "inferred":
			return `crucible.node.fill.analytical${compareSuffix}`;
		case "latent":
			return `crucible.node.fill.structural${compareSuffix}`;
	}
}

function getBorderToken(
	highestOverlay: EpistemicState["overlays"][number] | null,
	supportState: ReturnType<typeof getSupportState>,
	compare?: CompareContext,
): string {
	switch (highestOverlay) {
		case "intervened":
			return "crucible.node.border.intervention";
		case "counterfactual":
			return "crucible.node.border.counterfactual";
		case "uncertain":
			return supportState === "conflicted"
				? "crucible.node.border.conflict"
				: "crucible.node.border.caution";
	}

	if (supportState === "conflicted") {
		return "crucible.node.border.conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "crucible.node.border.caution";
	}
	if (compare?.mode === "actual-vs-counterfactual") {
		return "crucible.node.border.compare";
	}
	return "crucible.node.border.base";
}

function getRingToken(epistemic: EpistemicState): string | undefined {
	if (hasOverlay(epistemic.overlays, "focused")) {
		return "crucible.node.ring.focused";
	}
	if (hasOverlay(epistemic.overlays, "selected")) {
		return "crucible.node.ring.selected";
	}
	if (hasOverlay(epistemic.overlays, "hovered")) {
		return "crucible.node.ring.hovered";
	}
	return undefined;
}

function getIconKey(
	epistemic: EpistemicState,
	supportState: ReturnType<typeof getSupportState>,
): string | undefined {
	if (supportState === "conflicted") {
		return "conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "caution";
	}
	if (hasOverlay(epistemic.overlays, "intervened")) {
		return "intervention";
	}
	if (hasOverlay(epistemic.overlays, "counterfactual")) {
		return "counterfactual";
	}
	if (epistemic.base === "latent") {
		return "latent";
	}
	if (epistemic.base === "inferred") {
		return "inference";
	}
	return provenanceIcon(epistemic.base);
}

function provenanceIcon(base: EpistemicState["base"]): string | undefined {
	return base === "observed" ? "evidence" : undefined;
}

function getPathEmphasis(
	epistemic: EpistemicState,
	delta?: DeltaSummary,
	compare?: CompareContext,
): NodeVisualState["pathEmphasis"] {
	if (hasOverlay(epistemic.overlays, "intervened")) {
		return "active";
	}
	if (delta?.changed || compare?.mode !== "none") {
		return "subtle";
	}
	return "none";
}

function getMotionPreset(
	epistemic: EpistemicState,
	compare?: CompareContext,
): NodeVisualState["motionPreset"] {
	if (hasOverlay(epistemic.overlays, "intervened")) {
		return "preview";
	}
	if (compare?.mode !== undefined && compare.mode !== "none") {
		return "compare";
	}
	if (
		hasOverlay(epistemic.overlays, "selected") ||
		hasOverlay(epistemic.overlays, "focused")
	) {
		return "focus";
	}
	return "none";
}
