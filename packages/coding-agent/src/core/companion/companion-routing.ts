import type { AssistantCompanion } from "@twin-sparrow/ai";
import { type FocusMode, getFocusModeContext } from "../focus-mode-context.js";

export type CompanionRoutingCertainty = "high" | "medium" | "low";
export type CompanionRoutingSignal =
	| "explicit_override"
	| "distress"
	| "urgency"
	| "continuation"
	| "mixed_continuity"
	| "weak_continuity"
	| "blended"
	| "scored"
	| "default";

export interface CompanionRoutingDecision {
	orientation: AssistantCompanion;
	certainty: CompanionRoutingCertainty;
	signal: CompanionRoutingSignal;
	preservedContinuity: boolean;
	rationale: string;
}

export interface CompanionRoutingOptions {
	focusMode?: FocusMode;
}

const SOLARIS_OVERRIDE = /\bsolaris\s+mode\b|\bsola\s+mode\b/i;
const ATOMAN_OVERRIDE = /\batoman\s+mode\b|\bato\s+mode\b/i;
const SOLARIS_REQUEST =
	/\b(?:talk|speak|connect|switch|swap)\s+(?:me\s+)?(?:to|with|over\s+to)\s+(?:solaris|sola)\b|\b(?:let\s+me\s+talk|let\s+me\s+speak)\s+(?:to|with)\s+(?:solaris|sola)\b|\b(?:want|need|bring)\s+(?:me\s+)?(?:to\s+)?(?:talk\s+(?:to|with)\s+)?(?:solaris|sola)\b/i;
const ATOMAN_REQUEST =
	/\b(?:talk|speak|connect|switch|swap)\s+(?:me\s+)?(?:to|with|over\s+to)\s+(?:atoman|ato)\b|\b(?:let\s+me\s+talk|let\s+me\s+speak)\s+(?:to|with)\s+(?:atoman|ato)\b|\b(?:want|need|bring)\s+(?:me\s+)?(?:to\s+)?(?:talk\s+(?:to|with)\s+)?(?:atoman|ato)\b/i;
/** Bare / soft call: "Solaris", "Actually, Solaris", "rather Atoman", "Atoman please" */
const SOLARIS_SOFT_CALL =
	/^(?:(?:actually|rather|instead|now|ok|okay|alright|please)\s*[,:]?\s*)*(?:solaris|sola)(?:\s+please)?[.!?]*$/i;
const ATOMAN_SOFT_CALL =
	/^(?:(?:actually|rather|instead|now|ok|okay|alright|please)\s*[,:]?\s*)*(?:atoman|ato)(?:\s+please)?[.!?]*$/i;
/** Mid-sentence soft handoff: "actually solaris", "give me atoman" */
const SOLARIS_SOFT_HANDOFF =
	/\b(?:actually|rather|instead)\s*[,:]?\s*(?:solaris|sola)\b|\b(?:give|get)\s+me\s+(?:solaris|sola)\b|\bback\s+to\s+(?:solaris|sola)\b/i;
const ATOMAN_SOFT_HANDOFF =
	/\b(?:actually|rather|instead)\s*[,:]?\s*(?:atoman|ato)\b|\b(?:give|get)\s+me\s+(?:atoman|ato)\b|\bback\s+to\s+(?:atoman|ato)\b/i;
const COMPANION_TOGGLE_REQUEST =
	/^switch(?:\s+(?:him|her|them|it))?(?:\s*,?\s*chief)?[.!?]*$/i;

const CONTINUITY_ACKNOWLEDGMENT_SIGNALS = new Set([
	"continue",
	"continue chief",
	"cool",
	"cool chief",
	"go ahead",
	"go ahead chief",
	"good",
	"good chief",
	"got it",
	"got it chief",
	"great",
	"great chief",
	"nice",
	"nice chief",
	"ok",
	"ok chief",
	"okay",
	"okay chief",
	"perfect",
	"perfect chief",
	"proceed",
	"proceed chief",
	"right",
	"right chief",
	"sounds good",
	"sounds good chief",
	"sure",
	"sure chief",
	"thank you",
	"thank you chief",
	"thanks",
	"thanks chief",
	"yes",
	"yes chief",
	"yes proceed",
	"yes proceed chief",
	"yep",
	"yep chief",
]);

const NEW_ARC_SIGNALS = [
	/\banother (?:thing|task|question|issue)\b/i,
	/\bdifferent (?:thing|task|question|issue)\b/i,
	/\bsomething else\b/i,
	/\bon a different note\b/i,
	/\bnew (?:task|question|issue|topic|arc)\b/i,
	/\bswitch(?:ing)? gears\b/i,
	/\bunrelated\b/i,
	/\bseparate(?:ly)?\b/i,
] as const;

const DISTRESS_SIGNALS = [
	/\boverwhelm(?:ed|ing)?\b/i,
	/\bdistress(?:ed)?\b/i,
	/\banxious\b/i,
	/\bflood(?:ed|ing)?\b/i,
	/\bspiral(?:ing)?\b/i,
	/\bburn(?:ed|ing)?\s*out\b/i,
] as const;

const URGENCY_SIGNALS = [
	/\burgent\b/i,
	/\basap\b/i,
	/\bright now\b/i,
	/\bimmediately\b/i,
	/\bi need this\b/i,
	/\bdo it\b/i,
	/\bship it\b/i,
	/\bnow\b/i,
] as const;

const SOLARIS_SIGNALS = [
	/\bexplor(?:e|ing|ation)\b/i,
	/\bmeaning\b/i,
	/\bphilosoph(?:y|ical)\b/i,
	/\bidentity\b/i,
	/\breflect(?:ion|ive)?\b/i,
	/\bexplain\b/i,
	/\bunderstand\b/i,
	/\bintuition\b/i,
	/\bspiritual\b/i,
	/\bconcept(?:ual)?\b/i,
	/\bsensemak(?:e|ing)\b/i,
	/\bwhy\b/i,
	/\byin\b/i,
] as const;

const ATOMAN_SIGNALS = [
	/\bship(?:ping)?\b/i,
	/\bbuild(?:ing)?\b/i,
	/\bimplement(?:ation|ing)?\b/i,
	/\bdebug(?:ging)?\b/i,
	/\bfix(?:ing|ed)?\b/i,
	/\brefactor(?:ing)?\b/i,
	/\brename\b/i,
	/\bpatch\b/i,
	/\brestore\b/i,
	/\bwire\b/i,
	/\bverify\b/i,
	/\btest(?:ing)?\b/i,
	/\bcheck(?:ing)?\b/i,
	/\bmake sure\b/i,
	/\bpolish\b/i,
	/\bnext move\b/i,
	/\bdecision\b/i,
	/\bexecute\b/i,
	/\bconcrete\b/i,
	/\byang\b/i,
] as const;

function countSignals(text: string, signals: readonly RegExp[]): number {
	let score = 0;
	for (const signal of signals) {
		if (signal.test(text)) {
			score += 1;
		}
	}
	return score;
}

function hasSignal(text: string, signals: readonly RegExp[]): boolean {
	return signals.some((signal) => signal.test(text));
}

function normalizeCompanionSignal(text: string): string {
	return text
		.toLowerCase()
		.replace(/[.!?,]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function wordCount(text: string): number {
	if (!text) {
		return 0;
	}
	return text.split(" ").filter(Boolean).length;
}

function hasExplicitOverride(
	text: string,
	current?: AssistantCompanion,
): AssistantCompanion | null {
	const trimmed = text.trim();
	if (
		SOLARIS_OVERRIDE.test(trimmed) ||
		SOLARIS_REQUEST.test(trimmed) ||
		SOLARIS_SOFT_CALL.test(trimmed) ||
		SOLARIS_SOFT_HANDOFF.test(trimmed)
	) {
		return "solaris";
	}
	if (
		ATOMAN_OVERRIDE.test(trimmed) ||
		ATOMAN_REQUEST.test(trimmed) ||
		ATOMAN_SOFT_CALL.test(trimmed) ||
		ATOMAN_SOFT_HANDOFF.test(trimmed)
	) {
		return "atoman";
	}
	if (
		current &&
		current !== "blended" &&
		COMPANION_TOGGLE_REQUEST.test(trimmed)
	) {
		return current === "solaris" ? "atoman" : "solaris";
	}
	return null;
}

function hasAnyDirectionalSignal(text: string): boolean {
	return (
		hasSignal(text, DISTRESS_SIGNALS) ||
		hasSignal(text, URGENCY_SIGNALS) ||
		hasSignal(text, SOLARIS_SIGNALS) ||
		hasSignal(text, ATOMAN_SIGNALS)
	);
}

function buildScoredDecision(
	orientation: Exclude<AssistantCompanion, "blended">,
	score: number,
	opposingScore: number,
): CompanionRoutingDecision {
	const certainty: CompanionRoutingCertainty =
		score >= 2 || score - opposingScore >= 2 ? "high" : "medium";
	const displayName = orientation === "solaris" ? "Solaris" : "Atoman";
	return {
		orientation,
		certainty,
		signal: "scored",
		preservedContinuity: false,
		rationale: `The routing signal leans ${displayName}, so ${displayName} leads this turn.`,
	};
}

export function isCompanionContinuationSignal(text: string): boolean {
	const normalized = normalizeCompanionSignal(text);
	return (
		normalized.length > 0 && CONTINUITY_ACKNOWLEDGMENT_SIGNALS.has(normalized)
	);
}

/**
 * Who leads an ambiguous turn in a focus mode: the mode's pole, or Solaris
 * where the mode keeps both in play ("Ambiguity without urgency: Solaris
 * leads first", SOUL.md). A turn always has a lead; it is never neither.
 */
function focusModeLead(focusMode?: FocusMode): "solaris" | "atoman" {
	if (!focusMode) return "solaris";
	return getFocusModeContext(focusMode).companionBias === "atoman"
		? "atoman"
		: "solaris";
}

function buildFocusModeBiasDecision(
	focusMode: FocusMode,
): CompanionRoutingDecision | null {
	const companionBias = getFocusModeContext(focusMode).companionBias;
	if (companionBias === "balanced") {
		return {
			orientation: focusModeLead(focusMode),
			certainty: "low",
			signal: "default",
			preservedContinuity: false,
			rationale:
				"The focus mode keeps both companions in play; in ambiguity Solaris leads first.",
		};
	}
	const displayName = companionBias === "solaris" ? "Solaris" : "Atoman";
	return {
		orientation: companionBias,
		certainty: "low",
		signal: "default",
		preservedContinuity: false,
		rationale: `The focus mode softly biases ambiguous new turns toward ${displayName}.`,
	};
}

export function routeAssistantCompanion(
	text: string,
	current?: AssistantCompanion,
	options: CompanionRoutingOptions = {},
): CompanionRoutingDecision {
	const normalized = text.trim();
	const normalizedSignal = normalizeCompanionSignal(normalized);
	// A blended turn has no lead to keep: the next turn picks one.
	const currentOrientation = current === "blended" ? undefined : current;

	if (!normalizedSignal) {
		if (currentOrientation) {
			return {
				orientation: currentOrientation,
				certainty: "low",
				signal: "weak_continuity",
				preservedContinuity: true,
				rationale:
					"The routing signal is empty, so the current companion stays active.",
			};
		}
		const focusModeBiasDecision = options.focusMode
			? buildFocusModeBiasDecision(options.focusMode)
			: null;
		if (focusModeBiasDecision) {
			return focusModeBiasDecision;
		}
		return {
			orientation: "solaris",
			certainty: "low",
			signal: "default",
			preservedContinuity: false,
			rationale:
				"No routing signal is present, so the default falls back to Solaris.",
		};
	}

	const override = hasExplicitOverride(normalized, currentOrientation);
	if (override) {
		return {
			orientation: override,
			certainty: "high",
			signal: "explicit_override",
			preservedContinuity: false,
			rationale: `An explicit ${override === "solaris" ? "Solaris" : "Atoman"} override was requested.`,
		};
	}

	if (hasSignal(normalized, DISTRESS_SIGNALS)) {
		return {
			orientation: "solaris",
			certainty: "high",
			signal: "distress",
			preservedContinuity: false,
			rationale:
				"Distress or overwhelm was detected, so Solaris takes priority.",
		};
	}

	if (hasSignal(normalized, URGENCY_SIGNALS)) {
		return {
			orientation: "atoman",
			certainty: "high",
			signal: "urgency",
			preservedContinuity: false,
			rationale:
				"Urgency or direct execution pressure was detected, so Atoman takes priority.",
		};
	}

	const solarisScore = countSignals(normalized, SOLARIS_SIGNALS);
	const atomanScore = countSignals(normalized, ATOMAN_SIGNALS);
	const hasNewArcSignal = hasSignal(normalized, NEW_ARC_SIGNALS);
	const mixedSignals =
		solarisScore > 0 &&
		atomanScore > 0 &&
		Math.abs(solarisScore - atomanScore) <= 1;
	const weakSignal =
		!hasAnyDirectionalSignal(normalized) && wordCount(normalizedSignal) <= 8;

	if (currentOrientation && isCompanionContinuationSignal(normalized)) {
		return {
			orientation: currentOrientation,
			certainty: "medium",
			signal: "continuation",
			preservedContinuity: true,
			rationale:
				"The turn is a lightweight continuation, so the active companion stays in control.",
		};
	}

	if (currentOrientation && !hasNewArcSignal && mixedSignals) {
		return {
			orientation: currentOrientation,
			certainty: "low",
			signal: "mixed_continuity",
			preservedContinuity: true,
			rationale:
				"The turn mixes both companion poles without a decisive swing, so continuity stays with the active companion.",
		};
	}

	if (
		currentOrientation &&
		options.focusMode === "curious" &&
		!hasNewArcSignal &&
		solarisScore === 0 &&
		atomanScore === 0 &&
		weakSignal
	) {
		return {
			orientation: "solaris",
			certainty: "low",
			signal: "default",
			preservedContinuity: false,
			rationale:
				"Curious focus mode opens weak ambiguous turns toward Solaris instead of preserving execution continuity.",
		};
	}

	if (
		currentOrientation &&
		!hasNewArcSignal &&
		solarisScore === 0 &&
		atomanScore === 0 &&
		weakSignal
	) {
		return {
			orientation: currentOrientation,
			certainty: "low",
			signal: "weak_continuity",
			preservedContinuity: true,
			rationale:
				"The turn is weak or ambiguous, so continuity stays with the active companion.",
		};
	}

	if (mixedSignals) {
		const lead = focusModeLead(options.focusMode);
		return {
			orientation: lead,
			certainty: "medium",
			signal: "blended",
			preservedContinuity: false,
			rationale: `The turn carries both companion poles, so ${lead === "solaris" ? "Solaris" : "Atoman"} leads, as the focus mode does.`,
		};
	}

	if (solarisScore > atomanScore) {
		return buildScoredDecision("solaris", solarisScore, atomanScore);
	}

	if (atomanScore > solarisScore) {
		return buildScoredDecision("atoman", atomanScore, solarisScore);
	}

	if (currentOrientation && !hasNewArcSignal) {
		return {
			orientation: currentOrientation,
			certainty: "low",
			signal: "weak_continuity",
			preservedContinuity: true,
			rationale:
				"The routing signal remains ambiguous inside the current arc, so the active companion is preserved.",
		};
	}

	const focusModeBiasDecision = options.focusMode
		? buildFocusModeBiasDecision(options.focusMode)
		: null;
	if (focusModeBiasDecision) {
		return focusModeBiasDecision;
	}

	return {
		orientation: "solaris",
		certainty: "low",
		signal: "default",
		preservedContinuity: false,
		rationale:
			"No clear routing signal was found, so the default falls back to Solaris.",
	};
}

export function detectAssistantCompanion(text: string): AssistantCompanion {
	return routeAssistantCompanion(text).orientation;
}

export function detectAssistantCompanionWithContinuity(
	text: string,
	current: AssistantCompanion,
): AssistantCompanion {
	return routeAssistantCompanion(text, current).orientation;
}
