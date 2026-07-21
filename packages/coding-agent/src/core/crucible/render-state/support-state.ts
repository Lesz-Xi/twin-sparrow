import type {
	EpistemicState,
	ProvenanceSummary,
	SupportState,
} from "./types.js";

export function getSupportState(
	epistemic: EpistemicState,
	provenance?: ProvenanceSummary,
): SupportState {
	if (provenance?.hasConflicts || epistemic.supportStrength === "conflicted") {
		return "conflicted";
	}
	if (provenance?.hasDirectEvidence) {
		return "direct";
	}
	if (epistemic.supportStrength === "weak") {
		return "weak";
	}
	if (epistemic.supportStrength === "unknown") {
		return "unknown";
	}
	return "indirect";
}
