/** Shared UI-free tool classification and short purpose labels. */
import { isDeterministicVerificationCommand } from "./reviewable-artifacts/code-change-artifact.js";
import { looksLikeResearchSearch } from "./tools/research-search.js";

export type ToolEffectSection = "inspect" | "modify" | "verify" | "execute";

export function getTraceSection(
	toolName: string,
	args: unknown,
): ToolEffectSection {
	if (toolName === "edit" || toolName === "write") return "modify";
	if (toolName === "bash") {
		const command = getToolStringArg(args, "command") ?? "";
		return isDeterministicVerificationCommand(command) ? "verify" : "execute";
	}
	if (
		[
			"read",
			"grep",
			"find",
			"ls",
			"mcp__firecrawl__firecrawl_scrape",
			"mcp__firecrawl__firecrawl_find_tools",
			"mcp__tinyfish__fetch_content",
			"mcp__exa__web_fetch_exa",
		].includes(toolName) ||
		looksLikeResearchSearch(toolName)
	)
		return "inspect";
	return "execute";
}

export function getToolStringArg(
	args: unknown,
	name: string,
): string | undefined {
	if (!args || typeof args !== "object" || !(name in args)) return undefined;
	const value: unknown = Reflect.get(args, name);
	return typeof value === "string" ? value : undefined;
}

/** Purpose only; unknown commands are not echoed into step summaries. */
export function bashPurpose(command: string): string | undefined {
	const normalized = command.trim().replace(/\s+/g, " ");
	if (!normalized) return undefined;
	if (/\bvitest\b/.test(normalized)) {
		const run = normalized.match(/\s(?:--run|run)\s+(.+)/)?.[1];
		const targets =
			run
				?.split(/\s+/)
				.filter((part) => /\.test\.tsx?$/.test(part))
				.map((part) => part.split("/").at(-1)) ?? [];
		if (!targets.length) return "test run";
		return `focused tests: ${targets.slice(0, 2).join(", ")}${targets.length > 2 ? ` +${targets.length - 2}` : ""}`;
	}
	if (/\bnpm run check\b/.test(normalized)) return "full repo check";
	if (/\bgit diff --stat\b/.test(normalized)) return "diff stat";
	if (/\bgit diff\b/.test(normalized)) return "diff snapshot";
	if (/\bgit status\b/.test(normalized)) return "worktree status";
	if (/\bgit add\b/.test(normalized)) return "stage selected files";
	if (/\bgit commit\b/.test(normalized)) return "commit changes";
	if (/\bgit log\b/.test(normalized)) return "latest commit";
	if (/\brg\b/.test(normalized)) return "search code";
	if (/(?:^|[\s/])(?:tsc|tsgo)\b/.test(normalized)) return "typecheck";
	if (/\b(?:test|jest|pytest)\b/.test(normalized)) return "tests";
	if (/\blint\b/.test(normalized)) return "lint";
	return undefined;
}

/** Existing trace reading views retain a raw fallback behind their disclosure. */
export function formatBashCommandContext(command: string): string | undefined {
	const normalized = command.trim().replace(/\s+/g, " ");
	return (
		bashPurpose(command) ??
		(normalized
			? normalized.length <= 76
				? normalized
				: `${normalized.slice(0, 75)}…`
			: undefined)
	);
}

/** Collapse only unquoted whitespace; quoted arguments remain distinct checks. */
export function normalizeEffectCommand(command: string): string {
	let quote = "";
	let escaped = false;
	let result = "";
	for (const character of command.trim()) {
		if (escaped) {
			result += character;
			escaped = false;
			continue;
		}
		if (character === "\\" && quote !== "'") {
			result += character;
			escaped = true;
			continue;
		}
		if (quote) {
			result += character;
			if (character === quote) quote = "";
			continue;
		}
		if (character === "'" || character === '"') {
			quote = character;
			result += character;
			continue;
		}
		if (/\s/.test(character)) {
			if (!result.endsWith(" ")) result += " ";
		} else result += character;
	}
	return result;
}
