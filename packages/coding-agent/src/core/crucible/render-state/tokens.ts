import { getHighestPriorityOverlay } from "./precedence.js";
import type {
	BaseEpistemicState,
	OverlayState,
	SupportState,
} from "./types.js";

export interface EpistemicTokenSet {
	fillToken: string;
	borderToken: string;
	textToken: string;
	badgeToken?: string;
	iconToken?: string;
}

export function getEpistemicTokenSet(input: {
	base: BaseEpistemicState;
	highestOverlay: OverlayState | null;
	supportState: SupportState;
}): EpistemicTokenSet {
	const { base, highestOverlay, supportState } = input;
	return {
		fillToken: getFillToken(base),
		borderToken: getBorderToken(highestOverlay, supportState),
		textToken: getTextToken(base, supportState),
		badgeToken: getBadgeToken(highestOverlay, supportState),
		iconToken: getIconToken(base, highestOverlay, supportState),
	};
}

export function getEpistemicTokenSetFromOverlays(input: {
	base: BaseEpistemicState;
	overlays: readonly OverlayState[];
	supportState: SupportState;
}): EpistemicTokenSet {
	return getEpistemicTokenSet({
		base: input.base,
		highestOverlay: getHighestPriorityOverlay(input.overlays),
		supportState: input.supportState,
	});
}

function getFillToken(base: BaseEpistemicState): string {
	switch (base) {
		case "observed":
			return "crucible.semantic.fill.grounded";
		case "inferred":
			return "crucible.semantic.fill.analytical";
		case "latent":
			return "crucible.semantic.fill.structural";
	}
}

function getBorderToken(
	highestOverlay: OverlayState | null,
	supportState: SupportState,
): string {
	switch (highestOverlay) {
		case "intervened":
			return "crucible.semantic.border.intervention";
		case "counterfactual":
			return "crucible.semantic.border.counterfactual";
		case "uncertain":
			return supportState === "conflicted"
				? "crucible.semantic.border.conflict"
				: "crucible.semantic.border.caution";
	}
	if (supportState === "conflicted") {
		return "crucible.semantic.border.conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "crucible.semantic.border.caution";
	}
	return "crucible.semantic.border.base";
}

function getTextToken(
	base: BaseEpistemicState,
	supportState: SupportState,
): string {
	if (supportState === "conflicted") {
		return "crucible.semantic.text.conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "crucible.semantic.text.caution";
	}
	switch (base) {
		case "observed":
			return "crucible.semantic.text.grounded";
		case "inferred":
			return "crucible.semantic.text.analytical";
		case "latent":
			return "crucible.semantic.text.structural";
	}
}

function getBadgeToken(
	highestOverlay: OverlayState | null,
	supportState: SupportState,
): string | undefined {
	if (highestOverlay === "intervened") {
		return "crucible.semantic.badge.intervention";
	}
	if (highestOverlay === "counterfactual") {
		return "crucible.semantic.badge.counterfactual";
	}
	if (supportState === "conflicted") {
		return "crucible.semantic.badge.conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "crucible.semantic.badge.caution";
	}
	return undefined;
}

function getIconToken(
	base: BaseEpistemicState,
	highestOverlay: OverlayState | null,
	supportState: SupportState,
): string | undefined {
	if (highestOverlay === "intervened") {
		return "crucible.semantic.icon.intervention";
	}
	if (highestOverlay === "counterfactual") {
		return "crucible.semantic.icon.counterfactual";
	}
	if (supportState === "conflicted") {
		return "crucible.semantic.icon.conflict";
	}
	if (supportState === "weak" || supportState === "unknown") {
		return "crucible.semantic.icon.caution";
	}
	switch (base) {
		case "observed":
			return "crucible.semantic.icon.evidence";
		case "inferred":
			return "crucible.semantic.icon.inference";
		case "latent":
			return "crucible.semantic.icon.latent";
	}
}
