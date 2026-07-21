export type TwinCommandMode = "default" | "explore" | "act";

export type ParsedTwinCommand = {
	kind: "twin";
	mode: TwinCommandMode;
	prompt?: string;
};

const TWIN_COMMAND_PATTERN = /^\/twin(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;
const SUPPORTED_TWIN_COMMAND_MODES = new Set<TwinCommandMode | "default">([
	"default",
	"explore",
	"act",
]);

export function parseTwinCommand(
	text: string,
): ParsedTwinCommand | { error: string } | null {
	const trimmed = text.trim();
	const match = TWIN_COMMAND_PATTERN.exec(trimmed);
	if (!match) {
		return null;
	}

	const rawMode = match[1]?.trim().toLowerCase() ?? "default";
	if (
		!SUPPORTED_TWIN_COMMAND_MODES.has(rawMode as TwinCommandMode | "default")
	) {
		return {
			error:
				"Unsupported /twin mode. Supported modes: /twin, /twin:explore, /twin:act",
		};
	}

	const prompt = match[2]?.trim();
	return {
		kind: "twin",
		mode: rawMode as TwinCommandMode,
		...(prompt ? { prompt } : {}),
	};
}

export function buildTwinCommandPrompt(input: {
	mode: TwinCommandMode;
	subject: string;
}): string {
	const emphasis =
		input.mode === "explore"
			? "Weight Solaris more heavily, but still include a real Atoman section and a decisive synthesis."
			: input.mode === "act"
				? "Weight Atoman more heavily, but still include a real Solaris section and an integrative synthesis."
				: "Keep Solaris and Atoman balanced, distinct, and equally load-bearing before synthesis.";

	return [
		'<command kind="twin">',
		"You are handling an explicit /twin request.",
		"This is a scoped dual-perspective reasoning pass, not a persistent companion handoff.",
		"Do not mutate session companion continuity.",
		"Do not print companion metadata lines; the UI already knows this is a scoped twin pass.",
		"Return exactly one assistant message.",
		"Use exactly these visible markdown sections in this order:",
		"## Solaris",
		"## Atoman",
		"## Synthesis",
		"Make Solaris and Atoman materially distinct.",
		"Do not let either section collapse into vague repetition of the other.",
		"In Synthesis, provide one explicit recommendation and one immediate next step.",
		emphasis,
		"If the request is too trivial for full /twin structure, answer directly instead of faking depth.",
		"If required context is missing, ask one blocking question and stop.",
		"</command>",
		"",
		`Mode: ${input.mode}`,
		"Subject:",
		input.subject.trim(),
	].join("\n");
}
