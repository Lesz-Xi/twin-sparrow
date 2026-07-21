import { getSupportState } from "./support-state.js";
import type { EpistemicState, SupportStrength } from "./types.js";

export type ProvenanceSectionKey =
	| "support-verdict"
	| "source-evidence"
	| "assumptions"
	| "limitations"
	| "conflicts"
	| "interpretation"
	| "navigation";

export interface ProvenanceVisualState {
	frameToken: string;
	sourceSectionTone: "documentary" | "empty";
	interpretationTone: "subordinate" | "suppressed";
	warningTone: "none" | "caution" | "conflict";
	copyOrder: ProvenanceSectionKey[];
}

export function getProvenanceVisualState(input: {
	epistemic: EpistemicState;
	supportStrength: SupportStrength;
	sources: Array<{ id: string }>;
	assumptions?: string[];
	limitations?: string[];
	conflicts?: string[];
	interpretation?: string;
}): ProvenanceVisualState {
	const {
		epistemic,
		supportStrength,
		sources,
		assumptions,
		limitations,
		conflicts,
		interpretation,
	} = input;
	const supportState = getSupportState(
		{ ...epistemic, supportStrength },
		{
			sourceCount: sources.length,
			hasDirectEvidence: sources.length > 0,
			hasConflicts: (conflicts?.length ?? 0) > 0,
			hasAssumptions: (assumptions?.length ?? 0) > 0,
		},
	);
	const warningTone = getWarningTone(supportState, limitations, conflicts);
	const hasDirectEvidence = sources.length > 0;

	return {
		frameToken: getFrameToken(supportState),
		sourceSectionTone: hasDirectEvidence ? "documentary" : "empty",
		interpretationTone:
			hasDirectEvidence && interpretation ? "subordinate" : "suppressed",
		warningTone,
		copyOrder: getCopyOrder(
			hasDirectEvidence,
			assumptions,
			limitations,
			conflicts,
			interpretation,
		),
	};
}

function getFrameToken(
	supportState: ReturnType<typeof getSupportState>,
): string {
	switch (supportState) {
		case "conflicted":
			return "crucible.provenance.frame.conflict";
		case "weak":
		case "unknown":
			return "crucible.provenance.frame.caution";
		case "direct":
			return "crucible.provenance.frame.direct";
		case "indirect":
			return "crucible.provenance.frame.indirect";
	}
}

function getWarningTone(
	supportState: ReturnType<typeof getSupportState>,
	limitations: readonly string[] | undefined,
	conflicts: readonly string[] | undefined,
): ProvenanceVisualState["warningTone"] {
	if (supportState === "conflicted" || (conflicts?.length ?? 0) > 0) {
		return "conflict";
	}
	if (
		supportState === "weak" ||
		supportState === "unknown" ||
		(limitations?.length ?? 0) > 0
	) {
		return "caution";
	}
	return "none";
}

function getCopyOrder(
	hasDirectEvidence: boolean,
	assumptions: readonly string[] | undefined,
	limitations: readonly string[] | undefined,
	conflicts: readonly string[] | undefined,
	interpretation: string | undefined,
): ProvenanceSectionKey[] {
	const copyOrder: ProvenanceSectionKey[] = [
		"support-verdict",
		"source-evidence",
	];
	if ((assumptions?.length ?? 0) > 0) {
		copyOrder.push("assumptions");
	}
	if ((limitations?.length ?? 0) > 0) {
		copyOrder.push("limitations");
	}
	if ((conflicts?.length ?? 0) > 0) {
		copyOrder.push("conflicts");
	}
	if (hasDirectEvidence && interpretation) {
		copyOrder.push("interpretation");
	}
	copyOrder.push("navigation");
	return copyOrder;
}
