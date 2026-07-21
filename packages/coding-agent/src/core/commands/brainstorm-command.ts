export const BRAINSTORM_COMMAND_MODES = ["wide"] as const;

export type BrainstormCommandMode = (typeof BRAINSTORM_COMMAND_MODES)[number];

export type ParsedBrainstormCommand = {
	kind: "brainstorm";
	mode?: BrainstormCommandMode;
	prompt?: string;
};

const BRAINSTORM_COMMAND_PATTERN =
	/^\/brainstorm(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;

function isBrainstormCommandMode(
	value: string,
): value is BrainstormCommandMode {
	return BRAINSTORM_COMMAND_MODES.includes(value as BrainstormCommandMode);
}

export function parseBrainstormCommand(
	text: string,
): ParsedBrainstormCommand | { error: string } | null {
	const trimmed = text.trim();
	const match = BRAINSTORM_COMMAND_PATTERN.exec(trimmed);
	if (!match) {
		return null;
	}

	const rawMode = match[1]?.trim().toLowerCase();
	let mode: BrainstormCommandMode | undefined;
	if (rawMode) {
		if (!isBrainstormCommandMode(rawMode)) {
			return {
				error:
					"Unsupported /brainstorm mode. Supported forms: /brainstorm <topic or problem>, /brainstorm:wide <topic or problem>",
			};
		}
		mode = rawMode;
	}

	const prompt = match[2]?.trim();
	return {
		kind: "brainstorm",
		...(mode ? { mode } : {}),
		...(prompt ? { prompt } : {}),
	};
}

export function buildBrainstormCommandPrompt(input: {
	subject: string;
}): string {
	return [
		'<command kind="brainstorm">',
		"You are handling an explicit /brainstorm request.",
		"This is a divergence command, not a decision command and not a persistent companion handoff.",
		"Do not mutate session companion continuity.",
		"Default to Solaris if no active companion continuity is already leading the arc.",
		"Return exactly one assistant message.",
		"Use this visible structure:",
		"## Promising directions",
		"## Tensions and tradeoffs",
		"## Questions to sharpen",
		"## Best next probes",
		"Generate several materially different directions, not shallow restatements.",
		"Do not choose a winner unless the user explicitly asks.",
		"Keep the output compact, generative, and non-redundant.",
		"If required context is missing, ask one blocking question and stop.",
		"</command>",
		"",
		"Subject:",
		input.subject.trim(),
	].join("\n");
}
