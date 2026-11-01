import {
	type FocusSelection,
	isFocusMode,
	isFocusSelection,
} from "../focus-mode-context.js";
import type {
	CompanionRoutingDecision,
	CompanionRoutingSignal,
} from "./companion-routing.js";

export const TURN_ROUTING_ENTRY = "companion-routing-v2";
export interface TurnRoutingState {
	readonly decision: CompanionRoutingDecision;
	readonly selection: FocusSelection;
	readonly explicitCompanion?: "solaris" | "atoman";
}
function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
function signal(value: unknown): value is CompanionRoutingSignal {
	return (
		typeof value === "string" &&
		[
			"explicit_override",
			"distress",
			"urgency",
			"continuation",
			"mixed_continuity",
			"weak_continuity",
			"blended",
			"scored",
			"default",
		].includes(value)
	);
}
/** Validate persisted routing data; malformed/legacy records never acquire invented authority. */
export function parseTurnRoutingState(
	value: unknown,
): TurnRoutingState | undefined {
	if (
		!record(value) ||
		!isFocusSelection(value.selection) ||
		!record(value.decision)
	)
		return undefined;
	const d = value.decision;
	if (
		d.policyVersion !== 2 ||
		!isFocusMode(d.effectiveMode) ||
		!signal(d.signal) ||
		!["high", "medium", "low"].includes(String(d.certainty)) ||
		typeof d.preservedContinuity !== "boolean" ||
		typeof d.rationale !== "string" ||
		typeof d.decisionId !== "string" ||
		typeof d.arcId !== "string"
	)
		return undefined;
	if (
		d.orientation !== "solaris" &&
		d.orientation !== "atoman" &&
		d.orientation !== "blended"
	)
		return undefined;
	const certainty = d.certainty;
	if (certainty !== "high" && certainty !== "medium" && certainty !== "low")
		return undefined;
	const source = d.source;
	if (
		source !== "manual" &&
		source !== "auto" &&
		source !== "explicit" &&
		source !== "exception" &&
		source !== "continuity"
	)
		return undefined;
	const scope = d.scope;
	if (scope !== "arc" && scope !== "turn" && scope !== "none") return undefined;
	return {
		selection: value.selection,
		explicitCompanion:
			value.explicitCompanion === "solaris" ||
			value.explicitCompanion === "atoman"
				? value.explicitCompanion
				: undefined,
		decision: Object.freeze({
			orientation: d.orientation,
			certainty,
			signal: d.signal,
			preservedContinuity: d.preservedContinuity,
			rationale: d.rationale,
			effectiveMode: d.effectiveMode,
			policyVersion: 2,
			decisionId: d.decisionId,
			arcId: d.arcId,
			source,
			scope,
			selection: value.selection,
		}),
	};
}
