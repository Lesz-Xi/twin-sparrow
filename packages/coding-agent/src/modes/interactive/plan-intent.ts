/**
 * Plan-aperture intent helpers — pure, no TUI/session deps.
 *
 * Plan posture means design-first when work needs structure, not
 * "every message is a Plan Aperture card." Greetings and casual chat stay
 * in the main transcript; structured multi-step work may open the card.
 */

export type PlanApertureRouteContext = {
	/** Autonomy posture is currently "plan". */
	planPostureActive: boolean;
	/** Turn launched via /plan (or plan-fused skill). */
	planSkillTurnActive: boolean;
	/** Chief is revising an existing plan (type changes after revise). */
	awaitingRevision: boolean;
};

const GREETING_RE =
	/^(hey|hi|hello|howdy|yo|sup|hiya|good\s*(morning|afternoon|evening|night)|greetings)([,!.\s]+.*)?$/i;

const SOCIAL_RE =
	/^(how are you( doing)?|how's it going|what'?s up|thanks( a lot)?|thank you|ty|thx|ok(ay)?|k|cool|nice|great|cheers|gm|gn)([!.\s]*)$/i;

const AFFIRMATION_RE =
	/^(yes|yep|yeah|yup|no|nope|sure|got it|sounds good|lgtm|ship it|continue|go on|proceed)([!.\s]*)$/i;

/** Explicit "make me a plan" language. */
const EXPLICIT_PLAN_RE =
	/\b(make (me )?a plan|draft a plan|write a plan|plan (this|it|out)|planning mode|design first|break (this|it) down|step[ -]?by[ -]?step|phased (approach|plan)|implementation plan|rollout plan)\b/i;

/** Work / multi-step task verbs that benefit from design-first under plan posture. */
const WORK_REQUEST_RE =
	/\b(implement|build|add|create|fix|refactor|redesign|migrate|ship|deploy|wire|integrate|rewrite|introduce|scaffold|prototype|architect|design|audit|debug|investigate|optimize|improve|replace|remove|delete|rename|extract|split|merge|port)\b/i;

const MULTI_STEP_RE =
	/\b(then|after that|and also|followed by|phase\s*\d|step\s*\d|first .+ then)\b/i;

/** Assistant body: markdown headings. */
const HEADING_RE = /^#{1,3}\s+\S+/m;

/** Numbered phases/steps or "Phase 1" labels. */
const PHASE_STEP_RE =
	/(^|\n)\s*(?:#{1,3}\s*)?(?:phase|step|stage)\s*\d+|(^|\n)\s*\d{1,2}[.)]\s+\S+/i;

/** Named plan sections commonly used in agent plans. */
const PLAN_SECTION_RE =
	/(^|\n)\s*#{0,3}\s*(goals?|approach|overview|context|phases?|steps?|plan|implementation|verification|verify|risks?|trade-?offs?|pr plan|files? to (change|touch)|critical files|out of scope|success criteria)\b/i;

/** Bullet list density. */
const BULLET_LINE_RE = /(^|\n)\s*[-*•]\s+\S+/g;

const WORK_VERB_IN_BODY_RE =
	/\b(implement|build|add|create|fix|refactor|migrate|edit|update|wire|test|verify|deploy|open|close|route|capture)\b/i;

/**
 * True when the user message is social / conversational and should not open
 * Plan Aperture solely because posture is "plan".
 */
export function isConversationalUserTurn(text: string): boolean {
	const t = text.trim();
	if (!t) return true;
	if (t.length > 120) return false;
	// Strip trailing honorifics like ", Chief" for greeting match
	const withoutAddress = t
		.replace(/[,!]?\s*(chief|team|folks)\s*[!.]*$/i, "")
		.trim();
	const candidate = withoutAddress || t;
	if (GREETING_RE.test(candidate) || GREETING_RE.test(t)) return true;
	if (SOCIAL_RE.test(t) || SOCIAL_RE.test(candidate)) return true;
	if (AFFIRMATION_RE.test(t)) return true;
	// Very short, no work verbs, no plan language
	if (t.length <= 24 && !WORK_REQUEST_RE.test(t) && !EXPLICIT_PLAN_RE.test(t)) {
		return true;
	}
	return false;
}

/**
 * True when the user message looks like it needs design-first structure
 * under plan posture (or would soft-route for capture to decide).
 */
export function userTurnLooksPlanWorthy(text: string): boolean {
	const t = text.trim();
	if (!t) return false;
	if (isConversationalUserTurn(t)) return false;
	if (EXPLICIT_PLAN_RE.test(t)) return true;
	if (WORK_REQUEST_RE.test(t)) return true;
	if (MULTI_STEP_RE.test(t) && t.length >= 40) return true;
	// Substantial non-social message under plan posture: soft-route
	if (t.length >= 80) return true;
	return false;
}

/**
 * Whether this turn should divert assistant output into Plan Aperture.
 *
 * Hard force: /plan skill, awaiting revision.
 * Soft: plan posture + plan-worthy user turn.
 */
export function shouldRouteTurnToPlanAperture(
	ctx: PlanApertureRouteContext,
	userText: string,
): boolean {
	if (ctx.planSkillTurnActive) return true;
	if (ctx.awaitingRevision) return true;
	if (!ctx.planPostureActive) return false;
	return userTurnLooksPlanWorthy(userText);
}

/**
 * Structure-aware plan capture. Length alone is never sufficient.
 *
 * Strong signals (any one + min length): heading + plan section, or phase/step structure.
 * Otherwise need at least two weaker signals among: heading, bullets+work, plan section labels.
 */
export function shouldCaptureAsPlan(text: string): boolean {
	const trimmed = text.trim();
	if (trimmed.length < 40) {
		return false;
	}

	// Pure conversational assistant replies (even if longish) stay in chat
	if (isConversationalUserTurn(trimmed) && trimmed.length < 160) {
		return false;
	}

	const hasHeading = HEADING_RE.test(trimmed);
	const hasPhaseStep = PHASE_STEP_RE.test(trimmed);
	const hasPlanSection = PLAN_SECTION_RE.test(trimmed);
	const bulletMatches = trimmed.match(BULLET_LINE_RE);
	const bulletCount = bulletMatches?.length ?? 0;
	const hasBulletWork = bulletCount >= 3 && WORK_VERB_IN_BODY_RE.test(trimmed);
	const hasDenseBullets = bulletCount >= 5;

	// Strong: clear plan skeleton
	if (hasHeading && (hasPlanSection || hasPhaseStep)) {
		return true;
	}
	if (hasPhaseStep && trimmed.length >= 80) {
		return true;
	}
	if (hasPlanSection && (hasHeading || hasPhaseStep || hasBulletWork)) {
		return true;
	}

	// Weaker: need two independent structure signals
	let score = 0;
	if (hasHeading) score += 1;
	if (hasPhaseStep) score += 1;
	if (hasPlanSection) score += 1;
	if (hasBulletWork || hasDenseBullets) score += 1;
	if (score >= 2 && trimmed.length >= 80) {
		return true;
	}

	return false;
}

/**
 * Whether an open (or in-progress) plan card should stay exclusive through the
 * rest of the agent turn instead of closing back to Working TUI mid-stream.
 *
 * Heavy multi-step turns often do: plan prose → tools → more prose. Closing the
 * card on each non-final message_end causes card → Working → card flicker.
 */
export type PlanApertureStickinessContext = {
	/** Exclusive overlay currently visible. */
	handleOpen: boolean;
	/** This assistant message is still routed into the aperture. */
	streamingActive: boolean;
	/** Agent turn still running (tools / follow-up messages expected). */
	agentTurnLive: boolean;
	/** Final body qualifies as a plan (structure-aware). */
	bodyQualifiesAsPlan: boolean;
	/** Chief dismissed this turn — never stick. */
	dismissedThisTurn: boolean;
	/** Substantive body already captured on the card. */
	hasSubstantiveBody: boolean;
};

/**
 * True when message_end must keep the plan card (or streaming latch) alive.
 * False only when it is safe to tear down exclusive and return to main TUI.
 */
export function shouldKeepPlanApertureSticky(
	ctx: PlanApertureStickinessContext,
): boolean {
	if (ctx.dismissedThisTurn) return false;
	if (ctx.bodyQualifiesAsPlan) return true;
	if (ctx.handleOpen) return true;
	if (ctx.hasSubstantiveBody && ctx.agentTurnLive) return true;
	// Mid-turn tool phases before first open: keep streaming latch so the next
	// assistant message re-enters the card without a Working flash gap.
	if (ctx.streamingActive && ctx.agentTurnLive) return true;
	return false;
}

/** Minimum plain-text length treated as a substantive plan body for stickiness. */
export const PLAN_APERTURE_SUBSTANTIVE_MIN = 40;
