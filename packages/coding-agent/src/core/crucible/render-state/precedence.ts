import type { OverlayState } from "./types.js";

export const OVERLAY_PRECEDENCE: readonly OverlayState[] = [
	"intervened",
	"counterfactual",
	"uncertain",
	"changed",
	"selected",
	"focused",
	"hovered",
];

export function getHighestPriorityOverlay(
	overlays: readonly OverlayState[],
): OverlayState | null {
	for (const overlay of OVERLAY_PRECEDENCE) {
		if (overlays.includes(overlay)) {
			return overlay;
		}
	}
	return null;
}

export function hasOverlay(
	overlays: readonly OverlayState[],
	overlay: OverlayState,
): boolean {
	return overlays.includes(overlay);
}
