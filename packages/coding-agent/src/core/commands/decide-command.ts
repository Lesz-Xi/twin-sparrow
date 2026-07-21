export type ParsedDecideCommand = {
	kind: "decide";
	prompt?: string;
};

const DECIDE_COMMAND_PATTERN = /^\/decide(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;

export function parseDecideCommand(
	text: string,
): ParsedDecideCommand | { error: string } | null {
	const trimmed = text.trim();
	const match = DECIDE_COMMAND_PATTERN.exec(trimmed);
	if (!match) {
		return null;
	}

	const rawMode = match[1]?.trim().toLowerCase();
	if (rawMode) {
		return {
			error:
				"Unsupported /decide mode. Supported form: /decide <question or options>",
		};
	}

	const prompt = match[2]?.trim();
	return {
		kind: "decide",
		...(prompt ? { prompt } : {}),
	};
}

export function buildDecideCommandPrompt(input: { subject: string }): string {
	return [
		'<command kind="decide">',
		"You are handling an explicit /decide request.",
		"This is a convergence command, not an exploration command and not a persistent companion handoff.",
		"Do not mutate session companion continuity.",
		"Default to Atoman if no active companion continuity is already leading the arc.",
		"Return exactly one assistant message.",
		"Use this visible structure when a full decide response is warranted:",
		"## Decision",
		"## Why",
		"## Rejected paths",
		"## Next move",
		"Choose one path explicitly.",
		"Keep the reasoning compact, convergent, and load-bearing.",
		"In Why, give 3-6 compact bullets with the strongest reasons.",
		"In Rejected paths, explain briefly why the losing options lost.",
		"In Next move, give one concrete action that should happen now.",
		"If the decision is trivial, answer directly instead of inflating the structure.",
		"If required criteria are missing, ask one blocking question and stop.",
		"</command>",
		"",
		"Subject:",
		input.subject.trim(),
	].join("\n");
}
