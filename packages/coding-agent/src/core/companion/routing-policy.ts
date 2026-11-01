/** Canonical, dependency-free routing policy. Adapter copies are generated, never edited. */
export const ROUTING_POLICY_VERSION = 2;
export type WorkMode = "craft" | "ship" | "review" | "reading" | "curious";
export type FocusSelection = WorkMode | "auto";
export type Lead = "solaris" | "atoman";
export type RoutingSignal =
	| "explicit_override"
	| "distress"
	| "urgency"
	| "continuation"
	| "mixed_continuity"
	| "weak_continuity"
	| "blended"
	| "scored"
	| "default";
export interface RoutingPolicyInput {
	readonly text: string;
	readonly current?: Lead | "blended" | undefined;
	readonly focus?: FocusSelection | undefined;
	readonly previousMode?: WorkMode | undefined;
	readonly focusChanged?: boolean | undefined;
	readonly implementationApproved?: boolean | undefined;
	readonly explicitCompanion?: Lead | undefined;
}
export interface RoutingPolicyResult {
	readonly orientation: Lead;
	readonly effectiveMode: WorkMode;
	readonly certainty: "high" | "medium" | "low";
	readonly signal: RoutingSignal;
	readonly preservedContinuity: boolean;
	readonly rationale: string;
	readonly source: "explicit" | "exception" | "manual" | "auto" | "continuity";
	readonly scope: "arc" | "turn" | "none";
	readonly policyVersion: typeof ROUTING_POLICY_VERSION;
}
export const MODE_LEADS: Readonly<Record<WorkMode, Lead>> = {
	craft: "solaris",
	ship: "atoman",
	review: "atoman",
	reading: "solaris",
	curious: "solaris",
};

/** Supporting material is not authored control. This is a conservative parser, not an NLP claim. */
export function authoredRoutingText(text: string): string {
	return text
		.replace(/<skill\b[^>]*>[\s\S]*?<\/skill>/gi, " ")
		.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, " ")
		.replace(/^\s*>.*$/gm, " ")
		.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|`[^`\n]*`/g, " ")
		.replace(/(?:^|\s)'[^'\n]+'(?=\s|[.,!?;:]|$)/g, " ")
		.replace(/\b(?:if i (?:say|ask|want)|suppose|imagine)\b[^.!?;\n]*/gi, " ")
		.replace(
			/\b(?:the\s+)?(?:article|source|report|author|example|log)\s+(?:says?|mentions?|reads?|contains?)\b[^?!.\n]*/gi,
			" ",
		)
		.replace(
			/\b(?:do\s+not|don't|don’t|never|not(?:\s+(?:to|feeling))?|am\s+not|is\s+not|isn't|isn’t)\b[^.!?;\n]*/gi,
			" ",
		)
		.trim();
}
const normalize = (text: string): string =>
	text
		.toLowerCase()
		.replace(/[.!?,:]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
export function isRoutingContinuation(text: string): boolean {
	return /^(?:(?:yes|yep|okay|ok|perfect|great|nice|cool|sure|got it|sounds good|thank you|thanks)(?:\s+(?:chief|for\b.*))?|(?:please\s+)?(?:continue|proceed|go ahead)(?:\s+chief)?|(?:we(?:'re| are)\s+done|done for now|wrap(?:ped)? up|wait for my next instruction))$/.test(
		normalize(authoredRoutingText(text)),
	);
}
function explicitLead(text: string, current?: Lead): Lead | undefined {
	if (/^switch(?:\s+(?:him|her|them|it|chief))?[.!?]*$/i.test(text.trim()))
		return current === "solaris"
			? "atoman"
			: current === "atoman"
				? "solaris"
				: undefined;
	// Inspect clauses in authored order, so the last affirmative correction wins.
	let result: Lead | undefined;
	const pattern =
		/(?:^|[;\n]\s*)(?:chief[, :]\s*)?(?:please\s+)?(?:(?:use|choose|select|switch\s+to)\s+)?(solaris|sola|atoman|ato)\s+mode\b|\b(?:back\s+to|switch(?:\s+me)?\s+to|(?:talk|speak)\s+(?:to|with)|give\s+me|want|need|bring)\s+(solaris|sola|atoman|ato)\b|\b(?:actually|rather|instead)\s*[, :]\s*(solaris|sola|atoman|ato)\b/g;
	for (const match of text.toLowerCase().matchAll(pattern)) {
		const name = match[1] ?? match[2] ?? match[3];
		result = name === "solaris" || name === "sola" ? "solaris" : "atoman";
	}
	const bare = normalize(text)
		.replace(
			/^(?:(?:actually|rather|instead|now|ok|okay|alright|please)\s+)*/,
			"",
		)
		.replace(/\s+please$/, "");
	if (/^(solaris|sola|atoman|ato)$/.test(bare))
		result = bare === "solaris" || bare === "sola" ? "solaris" : "atoman";
	return result;
}
function inferMode(text: string): WorkMode | undefined {
	// Ordered mixed work begins with understanding rather than silently skipping it.
	if (
		/\b(?:explain|understand|explore)\b.*\bthen\b.*\b(?:implement|fix|build)\b/.test(
			text,
		)
	)
		return "curious";
	// A request for a verdict is not permission to implement the findings.
	if (/\b(?:audit|review|critique|assess|evaluate)\b/.test(text))
		return "review";
	if (
		/\b(?:read|summari[sz]e|distill|transcrib\w*|examine the source)\b/.test(
			text,
		)
	)
		return "reading";
	if (
		/\b(?:product|representation|design|architecture|strategy)\b/.test(text) &&
		/\b(?:shape|rethink|become|should|plan|design|propose)\b/.test(text)
	)
		return "craft";
	if (
		/\b(?:implement|patch|debug|refactor|build|execute|restore|wire)\b/.test(
			text,
		) ||
		/\bfix\b.*\b(?:bug|build|test|code|regression|failure)\b/.test(text)
	)
		return "ship";
	if (
		/\b(?:why|explain|explore|understand|reflect|meaning|philosoph\w*)\b/.test(
			text,
		)
	)
		return "curious";
	return undefined;
}
export function resolveRoutingPolicy(
	input: RoutingPolicyInput,
): RoutingPolicyResult {
	const text = authoredRoutingText(input.text);
	const lower = text.toLowerCase();
	const newArc =
		/\b(?:new (?:task|topic|question|arc)|unrelated|switch(?:ing)? gears|something else)\b/.test(
			lower,
		);
	const current =
		input.focusChanged || input.current === "blended"
			? undefined
			: input.current;
	const mode =
		input.focus && input.focus !== "auto"
			? input.focus
			: (input.previousMode ?? "curious");
	const result = (
		orientation: Lead,
		source: RoutingPolicyResult["source"],
		signal: RoutingSignal,
		rationale: string,
		effectiveMode = mode,
		scope: RoutingPolicyResult["scope"] = "none",
		certainty: RoutingPolicyResult["certainty"] = "medium",
	): RoutingPolicyResult =>
		Object.freeze({
			orientation,
			effectiveMode,
			source,
			signal,
			rationale,
			scope,
			certainty,
			preservedContinuity:
				source === "continuity" ||
				((source === "manual" || source === "auto") &&
					!newArc &&
					current === orientation &&
					effectiveMode === mode),
			policyVersion: ROUTING_POLICY_VERSION,
		});
	const override = explicitLead(text, current);
	if (override)
		return result(
			override,
			"explicit",
			"explicit_override",
			`Chief explicitly requested ${override === "solaris" ? "Solaris" : "Atoman"}.`,
			mode,
			/\b(?:this (?:reply|turn|response)|for now only)\b/i.test(text)
				? "turn"
				: "arc",
			"high",
		);
	if (
		/\b(?:i(?:'m| am)|feeling|i feel)\s+(?:(?:really|so|very|completely)\s+)?(?:overwhelmed|distressed|anxious|flooded|spiraling|burn(?:ed|t) out)\b/.test(
			lower,
		) ||
		/^(?:overwhelmed|distressed|anxious|burn(?:ed|t) out)[.!]*$/.test(lower)
	)
		return result(
			"solaris",
			"exception",
			"distress",
			"Chief reports current distress or overwhelm; Solaris leads.",
			mode,
			"turn",
			"high",
		);
	const closing = isRoutingContinuation(text);
	if (
		(input.focus === "auto" || input.focus === undefined) &&
		input.implementationApproved &&
		/^(?:yes|proceed|go ahead)(?:[, ]+chief)?[.!]*$/i.test(text.trim())
	) {
		return result(
			"atoman",
			"auto",
			"scored",
			"Continue the already human-approved implementation; focus grants no additional permission.",
			"ship",
		);
	}
	if (
		!closing &&
		/\b(?:urgent|asap|i need this (?:now|immediately)|(?:implement|execute|patch|fix|ship|do)\b[^.!?\n]*\b(?:right now|now|immediately))\b/.test(
			lower,
		)
	)
		return result(
			"atoman",
			"exception",
			"urgency",
			"Chief requests urgent action; Atoman leads.",
			mode,
			"turn",
			"high",
		);

	if (current && !newArc && closing)
		return result(
			current,
			"continuity",
			"continuation",
			"The immediate continuation or closure keeps the active arc's companion.",
			mode,
			input.explicitCompanion ? "arc" : "none",
		);
	if (!input.focusChanged && input.explicitCompanion && !newArc)
		return result(
			input.explicitCompanion,
			"continuity",
			"continuation",
			"Chief's explicit companion request remains active in this arc.",
			mode,
			"arc",
		);
	if (input.focus && input.focus !== "auto")
		return result(
			MODE_LEADS[input.focus],
			"manual",
			"default",
			`Chief selected ${input.focus}; its companion leads ordinary work.`,
			input.focus,
			"none",
			"high",
		);
	// A small edit inside an existing arc is not a transition to software execution.
	if (
		current &&
		!newArc &&
		/\b(?:grammar|sentence|spelling|wording|typo)\b/.test(lower)
	)
		return result(
			current,
			"continuity",
			"weak_continuity",
			"A local wording edit keeps the active work mode.",
		);
	const inferred = inferMode(lower);
	if (inferred)
		return result(
			MODE_LEADS[inferred],
			"auto",
			"scored",
			`The authored request calls for ${inferred} work.`,
			inferred,
		);
	if (current)
		return result(
			current,
			"continuity",
			"weak_continuity",
			"Intent is weak; preserve the active work mode and companion.",
		);
	return result(
		"solaris",
		"auto",
		"default",
		"No reliable work intent or active arc; fall back to Curious/Solaris.",
		"curious",
		"none",
		"low",
	);
}
