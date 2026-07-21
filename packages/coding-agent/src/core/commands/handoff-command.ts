export type ParsedHandoffCommand = {
	kind: "handoff";
	prompt?: string;
};

const HANDOFF_COMMAND_PATTERN = /^\/handoff(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;

export function parseHandoffCommand(
	text: string,
): ParsedHandoffCommand | { error: string } | null {
	const trimmed = text.trim();
	const match = HANDOFF_COMMAND_PATTERN.exec(trimmed);
	if (!match) {
		return null;
	}

	const rawMode = match[1]?.trim().toLowerCase();
	if (rawMode) {
		return {
			error:
				"Unsupported /handoff mode. Supported form: /handoff <what is being transferred>",
		};
	}

	const prompt = match[2]?.trim();
	return {
		kind: "handoff",
		...(prompt ? { prompt } : {}),
	};
}

export function buildHandoffCommandPrompt(input: { subject: string }): string {
	return [
		'<command kind="handoff">',
		"You are handling an explicit /handoff request.",
		"This is a transfer command, not an exploration command, not a decision command, and not a persistent companion handoff.",
		"Do not mutate session companion continuity.",
		"Default to Atoman if no active companion continuity is already leading the arc.",
		"Return exactly one assistant message.",
		"Use this visible structure:",
		"## Objective",
		"## Current state",
		"## Decisions already made",
		"## Constraints and invariants",
		"## Remaining work",
		"## Risks or open questions",
		"## Immediate next step",
		"Keep the artifact compact, transfer-oriented, and non-redundant.",
		"Preserve decisions and invariants explicitly so the receiver does not re-derive them.",
		"Focus on what the next executor must know to continue effectively.",
		"If the transfer target is too underspecified to produce a useful handoff, ask one blocking question and stop.",
		"</command>",
		"",
		"Subject:",
		input.subject.trim(),
	].join("\n");
}
