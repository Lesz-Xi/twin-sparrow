export type BaseEpistemicState = "observed" | "inferred" | "latent";

export type OverlayState =
	| "intervened"
	| "counterfactual"
	| "uncertain"
	| "changed"
	| "selected"
	| "focused"
	| "hovered";

export type SupportStrength =
	| "strong"
	| "moderate"
	| "weak"
	| "conflicted"
	| "unknown";

export interface EpistemicState {
	base: BaseEpistemicState;
	overlays: OverlayState[];
	supportStrength?: SupportStrength;
}

export interface ProvenanceSummary {
	sourceCount: number;
	hasDirectEvidence: boolean;
	hasConflicts: boolean;
	hasAssumptions: boolean;
	summary?: string;
}

export interface DeltaSummary {
	changed: boolean;
	baselineId?: string;
	changedFields?: string[];
}

export interface CompareContext {
	mode: "none" | "actual-vs-intervened" | "actual-vs-counterfactual";
	baselineLabel?: string;
	candidateLabel?: string;
}

export type SupportState =
	| "direct"
	| "indirect"
	| "weak"
	| "conflicted"
	| "unknown";

export type BadgeKey =
	| "observed"
	| "inferred"
	| "latent"
	| "intervened"
	| "counterfactual"
	| "weak-support"
	| "conflict"
	| "changed";

export interface NodeVisualState {
	fillToken: string;
	borderToken: string;
	ringToken?: string;
	badgeKeys: BadgeKey[];
	iconKey?: string;
	pathEmphasis: "none" | "subtle" | "active";
	motionPreset: "none" | "focus" | "preview" | "compare";
}
