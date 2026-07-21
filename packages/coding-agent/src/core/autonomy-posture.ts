/**
 * Autonomy posture ladder for Twin-Sparrow.
 *
 * Cycles: default → plan → auto → always-approve → default
 * Orthogonal to focus mode (density/companion): this governs *permission to act*.
 */

export type AutonomyPosture = "default" | "plan" | "auto" | "always-approve";

export const DEFAULT_AUTONOMY_POSTURE: AutonomyPosture = "auto";

export const AUTONOMY_POSTURE_CYCLE = [
	"default",
	"plan",
	"auto",
	"always-approve",
] as const satisfies readonly AutonomyPosture[];

const POSTURE_GLYPHS: Readonly<
	Record<Exclude<AutonomyPosture, "default">, string>
> = {
	plan: "▤", // document-with-lines — written plan brief
	auto: "▸",
	"always-approve": "◎",
};

const POSTURE_STATUS: Readonly<Record<AutonomyPosture, string>> = {
	default: "posture: default · balanced craft",
	plan: "posture: plan · design first",
	auto: "posture: auto · execute within safeguards",
	"always-approve": "posture: always-approve · admit open gates",
};

export function isAutonomyPosture(value: unknown): value is AutonomyPosture {
	return (
		typeof value === "string" &&
		(AUTONOMY_POSTURE_CYCLE as readonly string[]).includes(value)
	);
}

export function normalizeAutonomyPosture(value: unknown): AutonomyPosture {
	return isAutonomyPosture(value) ? value : DEFAULT_AUTONOMY_POSTURE;
}

export function getNextAutonomyPosture(
	current: AutonomyPosture,
): AutonomyPosture {
	const index = AUTONOMY_POSTURE_CYCLE.indexOf(current);
	const nextIndex = index < 0 ? 0 : (index + 1) % AUTONOMY_POSTURE_CYCLE.length;
	return AUTONOMY_POSTURE_CYCLE[nextIndex] ?? DEFAULT_AUTONOMY_POSTURE;
}

export function autonomyPostureGlyph(
	posture: AutonomyPosture,
): string | undefined {
	if (posture === "default") {
		return undefined;
	}
	return POSTURE_GLYPHS[posture];
}

export function formatAutonomyPostureStatus(posture: AutonomyPosture): string {
	return POSTURE_STATUS[posture];
}

export function formatAutonomyPostureSignal(
	posture: AutonomyPosture,
): string | undefined {
	const glyph = autonomyPostureGlyph(posture);
	if (!glyph) {
		return undefined;
	}
	return `${glyph} ${posture}`;
}

/**
 * Soft system-prompt section. Orthogonal to focus mode.
 * default → no section (do not inject empty chrome into the prompt).
 */
export function formatAutonomyPosturePromptSection(
	posture: AutonomyPosture = DEFAULT_AUTONOMY_POSTURE,
): string | undefined {
	switch (posture) {
		case "default":
			return undefined;
		case "plan":
			return [
				"# Autonomy Posture: plan",
				"Design-first when work needs structure — not every message is a plan document.",
				'Casual conversation, greetings, clarifications, status checks, and short Q&A are normal chat replies in the main transcript. Do not manufacture a plan for social turns (e.g. "Hey, Chief").',
				"When Chief asks for multi-step work, implementation, design, or an explicit plan, respond with a single structured plan (headings, phases, verification).",
				"The TUI may present structured plans in the Plan Aperture for Chief approval — do not assume tools should execute until approved.",
				"Avoid irreversible mutations and multi-file edits until a plan is approved (or Chief explicitly directs execution).",
				"Soft signal only — do not override explicit Chief direction or hard safety rules.",
			].join("\n");
		case "auto":
			return [
				"# Autonomy Posture: auto",
				"Execute freely within normal Twin-Sparrow safeguards. Prefer grounded action over asking when the next step is clear and safe.",
				"Still surface blockers, proof failures, and irreversible risks.",
				"Soft signal only — do not disable hard safety or source-grounding rules.",
			].join("\n");
		case "always-approve":
			return [
				"# Autonomy Posture: always-approve",
				"Execute within safeguards and treat standing admission gates as open when safe.",
				"Prefer continuing work without pausing for routine admission/artifact approvals when risk is low.",
				"Still refuse destructive or ungrounded actions. Soft signal only — never invent credentials or bypass hard safety.",
			].join("\n");
	}
}
