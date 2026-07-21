import { type Component, truncateToWidth } from "@twin-sparrow/tui";
import type { CrucibleVerifierFailure } from "../../../core/crucible/crucible-orchestrator.js";
import {
	type CompareContext,
	type DeltaSummary,
	type EdgeSupportType,
	type EpistemicState,
	getEdgeVisualState,
	getEpistemicBadges,
	getEpistemicTokenSetFromOverlays,
	getHighestPriorityOverlay,
	getNodeVisualState,
	getSupportState,
	type ProvenanceSummary,
} from "../../../core/crucible/render-state/index.js";
import type { Theme, ThemeColor } from "../theme/theme.js";

type FailureClassification = CrucibleVerifierFailure["classification"];

export interface CausalNodeComponentOptions {
	label: string;
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	compare?: CompareContext;
	valueLabel?: string;
	failureClassification?: FailureClassification;
}

export interface CausalEdgeComponentOptions {
	label: string;
	supportType: EdgeSupportType;
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	isHighlightedPath?: boolean;
	pathRole?: "upstream" | "downstream" | "active-causal-path";
	failureClassification?: FailureClassification;
}

export interface EpistemicStateSummaryComponentOptions {
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	compare?: CompareContext;
	compact?: boolean;
	failureClassification?: FailureClassification;
}

export class CausalNodeComponent implements Component {
	constructor(
		private options: CausalNodeComponentOptions,
		private theme: Theme,
	) {}

	invalidate(): void {
		// stateless
	}

	render(width: number): string[] {
		const visualState = getNodeVisualState(this.options);
		const supportState = getSupportState(
			this.options.epistemic,
			this.options.provenance,
		);
		const tokenSet = getEpistemicTokenSetFromOverlays({
			base: this.options.epistemic.base,
			overlays: this.options.epistemic.overlays,
			supportState,
		});
		const [leftBorder, rightBorder] = getBorderPair(
			visualState.borderToken,
			this.options.failureClassification,
		);
		const badgeText = formatBadges([
			...visualState.badgeKeys,
			...getFailureCueBadges(this.options.failureClassification),
		]);
		const summaryParts = [this.options.label];
		if (this.options.valueLabel) {
			summaryParts.push(this.theme.fg("muted", this.options.valueLabel));
		}
		if (badgeText) {
			summaryParts.push(badgeText);
		}
		const line = `${colorizeBorder(this.theme, tokenSet.borderToken, leftBorder)} ${this.theme.fg(resolveTextColor(tokenSet.textToken), this.options.label)}${this.options.valueLabel ? ` ${this.theme.fg("muted", this.options.valueLabel)}` : ""}${badgeText ? ` ${badgeText}` : ""} ${colorizeBorder(this.theme, tokenSet.borderToken, rightBorder)}`;
		return [truncateToWidth(line, Math.max(1, width))];
	}
}

export class CausalEdgeComponent implements Component {
	constructor(
		private options: CausalEdgeComponentOptions,
		private theme: Theme,
	) {}

	invalidate(): void {
		// stateless
	}

	render(width: number): string[] {
		const visualState = getEdgeVisualState(this.options);
		const lineColor = resolveStrokeColor(visualState.strokeToken);
		const markers = [
			...visualState.markerKeys,
			...getFailureCueMarkers(this.options.failureClassification),
		];
		const markerText =
			markers.length > 0 ? ` ${formatMarkerKeys(markers)}` : "";
		const line = `${this.theme.fg(lineColor, this.options.label)}${markerText}`;
		return [truncateToWidth(line, Math.max(1, width))];
	}
}

export class EpistemicStateSummaryComponent implements Component {
	constructor(
		private options: EpistemicStateSummaryComponentOptions,
		private theme: Theme,
	) {}

	invalidate(): void {
		// stateless
	}

	render(width: number): string[] {
		const highestOverlay = getHighestPriorityOverlay(
			this.options.epistemic.overlays,
		);
		const supportState = getSupportState(
			this.options.epistemic,
			this.options.provenance,
		);
		const badges = [
			...getEpistemicBadges({
				epistemic: this.options.epistemic,
				provenance: this.options.provenance,
				delta: this.options.delta,
				compact: this.options.compact ?? true,
			}),
			...getFailureCueBadges(this.options.failureClassification),
		];
		const primary = highestOverlay
			? toTitleLabel(highestOverlay)
			: toTitleLabel(this.options.epistemic.base);
		const support = this.theme.fg(
			resolveSupportColor(supportState),
			toTitleLabel(supportState),
		);
		const badgeText = formatBadges(badges);
		const line = `${this.theme.fg("muted", "State:")} ${this.theme.fg("text", primary)} ${this.theme.fg("dim", "·")} ${support}${badgeText ? ` ${badgeText}` : ""}`;
		return [truncateToWidth(line, Math.max(1, width))];
	}
}

function getBorderPair(
	borderToken: string,
	failureClassification?: FailureClassification,
): readonly [string, string] {
	if (isEnvironmentBoundFailure(failureClassification)) {
		return ["{", "}"] as const;
	}
	if (isVerificationFailure(failureClassification)) {
		return ["⟨", "⟩"] as const;
	}
	if (borderToken.includes("intervention")) {
		return ["⟦", "⟧"] as const;
	}
	if (borderToken.includes("counterfactual")) {
		return ["⟪", "⟫"] as const;
	}
	if (borderToken.includes("conflict") || borderToken.includes("caution")) {
		return ["⟨", "⟩"] as const;
	}
	return ["[", "]"] as const;
}

function formatBadges(badges: readonly string[]): string {
	return badges.map((badge) => `[${toTitleLabel(badge)}]`).join(" ");
}

function formatMarkerKeys(markers: readonly string[]): string {
	return markers.map((marker) => `[${toTitleLabel(marker)}]`).join(" ");
}

function getFailureCueBadges(
	failureClassification?: FailureClassification,
): string[] {
	if (isEnvironmentBoundFailure(failureClassification)) {
		return ["environment"];
	}
	if (isVerificationFailure(failureClassification)) {
		return ["verification"];
	}
	return [];
}

function getFailureCueMarkers(
	failureClassification?: FailureClassification,
): string[] {
	return getFailureCueBadges(failureClassification);
}

function isEnvironmentBoundFailure(
	failureClassification?: FailureClassification,
): boolean {
	return (
		failureClassification === "missing-dependency" ||
		failureClassification === "module-resolution"
	);
}

function isVerificationFailure(
	failureClassification?: FailureClassification,
): boolean {
	return (
		failureClassification !== undefined &&
		!isEnvironmentBoundFailure(failureClassification)
	);
}

function toTitleLabel(value: string): string {
	return value
		.split(/[-_]/g)
		.map((segment) =>
			segment.length > 0
				? `${segment.charAt(0).toUpperCase()}${segment.slice(1)}`
				: segment,
		)
		.join(" ");
}

function resolveTextColor(textToken: string): ThemeColor {
	if (textToken.includes("conflict")) return "error";
	if (textToken.includes("caution")) return "warning";
	if (textToken.includes("analytical")) return "accent";
	if (textToken.includes("structural")) return "muted";
	return "text";
}

function resolveBorderColor(borderToken: string): ThemeColor {
	if (borderToken.includes("intervention")) return "success";
	if (borderToken.includes("counterfactual")) return "accent";
	if (borderToken.includes("conflict")) return "error";
	if (borderToken.includes("caution")) return "warning";
	return "borderAccent";
}

function colorizeBorder(
	theme: Theme,
	borderToken: string,
	value: string,
): string {
	return theme.fg(resolveBorderColor(borderToken), value);
}

function resolveStrokeColor(strokeToken: string): ThemeColor {
	if (strokeToken.includes("conflict")) return "error";
	if (strokeToken.includes("weak")) return "warning";
	if (strokeToken.includes("inferred")) return "accent";
	return "text";
}

function resolveSupportColor(supportState: string): ThemeColor {
	if (supportState === "conflicted") return "error";
	if (supportState === "weak" || supportState === "unknown") return "warning";
	if (supportState === "direct") return "success";
	return "muted";
}
