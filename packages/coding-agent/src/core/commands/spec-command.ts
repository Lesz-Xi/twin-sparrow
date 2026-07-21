export type ParsedSpecCommand = {
	kind: "spec";
	prompt?: string;
};

const SPEC_COMMAND_PATTERN = /^\/spec(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;

export function parseSpecCommand(
	text: string,
): ParsedSpecCommand | { error: string } | null {
	const trimmed = text.trim();
	const match = SPEC_COMMAND_PATTERN.exec(trimmed);
	if (!match) {
		return null;
	}

	const rawMode = match[1]?.trim().toLowerCase();
	if (rawMode) {
		return {
			error:
				"Unsupported /spec mode. Supported form: /spec <chosen direction or feature>",
		};
	}

	const prompt = match[2]?.trim();
	return {
		kind: "spec",
		...(prompt ? { prompt } : {}),
	};
}

export function buildSpecCommandPrompt(input: { subject: string }): string {
	return [
		'<command kind="spec">',
		"You are handling an explicit /spec request.",
		"This is a formalization command, not an exploration command, not a decision command, and not a persistent companion handoff.",
		"Do not mutate session companion continuity.",
		"Default to Atoman if no active companion continuity is already leading the arc.",
		"Return exactly one assistant message.",
		"Use this visible structure:",
		"## Goal",
		"## Scope",
		"## Constraints",
		"## Design",
		"## Implementation plan",
		"## Verification",
		"## Open questions",
		"Keep the artifact compact, concrete, and implementation-oriented.",
		"Name files, modules, interfaces, and tests when they are inferable from context.",
		"Do not reopen broad option exploration unless a blocking ambiguity makes the spec impossible.",
		"If a required decision is missing, ask one blocking question and stop.",
		"</command>",
		"",
		"Subject:",
		input.subject.trim(),
	].join("\n");
}
