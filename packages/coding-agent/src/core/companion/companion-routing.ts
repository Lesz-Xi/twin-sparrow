import type { AssistantCompanion } from "@twin-sparrow/ai";
import type { FocusSelection, WorkMode } from "./routing-policy.js";
import {
	isRoutingContinuation,
	type RoutingPolicyResult,
	type RoutingSignal,
	resolveRoutingPolicy,
} from "./routing-policy.js";

export type CompanionRoutingCertainty = "high" | "medium" | "low";
export type CompanionRoutingSignal = RoutingSignal;
/** Legacy fields remain readable; authoritative session decisions carry the extra provenance. */
export interface CompanionRoutingDecision {
	readonly orientation: AssistantCompanion;
	readonly certainty: CompanionRoutingCertainty;
	readonly signal: CompanionRoutingSignal;
	readonly preservedContinuity: boolean;
	readonly rationale: string;
	readonly effectiveMode?: WorkMode;
	readonly source?: RoutingPolicyResult["source"];
	readonly scope?: RoutingPolicyResult["scope"];
	readonly policyVersion?: number;
	readonly decisionId?: string;
	readonly arcId?: string;
	readonly selection?: FocusSelection;
}
export interface CompanionRoutingOptions {
	readonly focusMode?: FocusSelection;
	readonly previousMode?: WorkMode;
	readonly focusChanged?: boolean;
	readonly implementationApproved?: boolean;
	readonly explicitCompanion?: "solaris" | "atoman";
}
export function routeAssistantCompanion(
	text: string,
	current?: AssistantCompanion,
	options: CompanionRoutingOptions = {},
): CompanionRoutingDecision {
	return resolveRoutingPolicy({
		text,
		current,
		focus: options.focusMode,
		previousMode: options.previousMode,
		focusChanged: options.focusChanged,
		implementationApproved: options.implementationApproved,
		explicitCompanion: options.explicitCompanion,
	});
}
export const isCompanionContinuationSignal = isRoutingContinuation;
export function detectAssistantCompanion(text: string): AssistantCompanion {
	return routeAssistantCompanion(text).orientation;
}
export function detectAssistantCompanionWithContinuity(
	text: string,
	current: AssistantCompanion,
): AssistantCompanion {
	return routeAssistantCompanion(text, current).orientation;
}
