export type ParsedCloneSiteCommand = {
	kind: "clone-site";
	prompt?: string;
	depth?: "quick" | "strict" | "max";
};

const CLONE_SITE_COMMAND_PATTERN =
	/^\/clone-site(?::([a-z-]+))?(?:\s+([\s\S]*))?$/i;
const SUPPORTED_DEPTHS = ["quick", "strict", "max"] as const;

function parseSupportedDepth(
	value: string,
): ParsedCloneSiteCommand["depth"] | undefined {
	return SUPPORTED_DEPTHS.find((depth) => depth === value);
}

export function getCloneSiteTargetValidationError(
	subject: string,
): string | undefined {
	const target = subject.trim().split(/\s+/)[0] ?? "";
	if (!target) {
		return undefined;
	}

	try {
		const url = new URL(target);
		if (url.protocol !== "http:" && url.protocol !== "https:") {
			return "Unsupported /clone-site URL. Use an http or https URL.";
		}
	} catch {
		return "Usage: /clone-site <http-or-https-url>";
	}

	return undefined;
}

export function parseCloneSiteCommand(
	text: string,
): ParsedCloneSiteCommand | { error: string } | null {
	const trimmed = text.trim();
	const match = CLONE_SITE_COMMAND_PATTERN.exec(trimmed);
	if (!match) {
		return null;
	}

	const rawDepth = match[1]?.trim().toLowerCase();
	const depth = rawDepth ? parseSupportedDepth(rawDepth) : undefined;
	if (rawDepth && !depth) {
		return {
			error:
				"Unsupported /clone-site depth. Supported forms: /clone-site <url>, /clone-site:quick <url>, /clone-site:strict <url>, /clone-site:max <url>",
		};
	}

	const prompt = match[2]?.trim();
	if (prompt) {
		const validationError = getCloneSiteTargetValidationError(prompt);
		if (validationError) {
			return { error: validationError };
		}
	}

	return {
		kind: "clone-site",
		...(prompt ? { prompt } : {}),
		...(depth ? { depth } : {}),
	};
}

export function buildCloneSiteCommandPrompt(input: {
	subject: string;
}): string {
	return [
		'<command kind="clone-site">',
		"You are handling an explicit /clone-site request.",
		"This is a thin Twin-Sparrow orchestration command for the external clone-site workspace, not a vendored Twin-Sparrow feature.",
		"Do not mutate session companion continuity.",
		"Default to Atoman if no active companion continuity is already leading the arc.",
		"External workspace: /Users/lesz/Documents/clone-site",
		"Source workflow: /Users/lesz/Documents/clone-site/.claude/skills/clone-website/SKILL.md",
		"Reference artifacts:",
		"- /Users/lesz/Documents/clone-site/docs/research/MOTION_RICH_CLONING_SPEC.md",
		"- /Users/lesz/Documents/clone-site/docs/research/CLONING_CONSTRAINTS.md",
		"- /Users/lesz/Documents/clone-site/docs/research/MOTION_INVENTORY.md",
		"Capability boundary:",
		"- Do not claim the tool can clone any site perfectly.",
		"- Correct claim: reverse-engineer browser-observable websites into auditable Next.js rebuilds, with explicit fidelity ratings and constraint records for anything that cannot be reproduced exactly.",
		"Execution contract:",
		"1. Treat the first subject token as the target URL and validate it before running external commands.",
		"2. Work from /Users/lesz/Documents/clone-site when executing the cloner workflow.",
		"3. Read the external workflow/docs before changing or running that workspace when current context is insufficient.",
		"4. Capture layout, responsive states, typography, assets, motion, animation, and scroll-trigger behavior as observable evidence.",
		"5. Produce or update motion inventory and constraints notes when fidelity is partial.",
		"6. Report what was cloned, what was approximated, what is blocked, and how to verify the result.",
		"If the target site is inaccessible, protected, legally sensitive, or technically opaque, stop and record the constraint instead of pretending fidelity.",
		"Return exactly one assistant message unless tool execution requires follow-up.",
		"</command>",
		"",
		"Subject:",
		input.subject.trim(),
	].join("\n");
}
