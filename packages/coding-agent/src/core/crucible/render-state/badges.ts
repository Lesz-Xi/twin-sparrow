import { getHighestPriorityOverlay, hasOverlay } from "./precedence.js";
import { getSupportState } from "./support-state.js";
import type {
	BadgeKey,
	DeltaSummary,
	EpistemicState,
	ProvenanceSummary,
} from "./types.js";

const COMPACT_BADGE_LIMIT = 2;

export function getEpistemicBadges(input: {
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	compact?: boolean;
}): BadgeKey[] {
	const { epistemic, provenance, delta, compact = false } = input;
	const supportState = getSupportState(epistemic, provenance);
	const badges: BadgeKey[] = [];
	const highestOverlay = getHighestPriorityOverlay(epistemic.overlays);

	if (highestOverlay === "intervened") {
		badges.push("intervened");
	} else if (highestOverlay === "counterfactual") {
		badges.push("counterfactual");
	}

	if (supportState === "conflicted") {
		badges.push("conflict");
	} else if (supportState === "weak") {
		badges.push("weak-support");
	}

	if (shouldIncludeBaseBadge(epistemic, badges)) {
		badges.push(epistemic.base);
	}

	if (shouldIncludeChangedBadge(epistemic, delta, compact, badges)) {
		badges.push("changed");
	}

	return compact ? badges.slice(0, COMPACT_BADGE_LIMIT) : badges;
}

function shouldIncludeBaseBadge(
	epistemic: EpistemicState,
	badges: readonly BadgeKey[],
): boolean {
	if (badges.includes("intervened") || badges.includes("counterfactual")) {
		return false;
	}
	if (epistemic.base !== "latent") {
		return false;
	}
	return true;
}

function shouldIncludeChangedBadge(
	epistemic: EpistemicState,
	delta: DeltaSummary | undefined,
	compact: boolean,
	badges: readonly BadgeKey[],
): boolean {
	if (!delta?.changed) {
		return false;
	}
	if (hasOverlay(epistemic.overlays, "changed")) {
		return true;
	}
	if (compact) {
		return badges.length === 0;
	}
	return true;
}
