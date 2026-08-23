/**
 * Research-search tools (Exa, MASA, Semantic Scholar, Grok-style aliases)
 * can return full page text for many results in one call. Matchers must
 * accept MCP wrappers, native names, and host aliases — an allowlist miss
 * dumps the raw body into the TUI and freezes the event loop.
 */
const RESEARCH_SEARCH_PATTERN =
	/exa|masa|semantic.?scholar|web[-_]?advanced|web[-_]?search/i;

export function looksLikeResearchSearch(...names: string[]): boolean {
	return names.some((name) => RESEARCH_SEARCH_PATTERN.test(name));
}

/** Bytes of incoming tool payload that warrant yielding so the Working tick can paint. */
export const LARGE_TOOL_RESULT_YIELD_BYTES = 32 * 1024;

export function yieldToEventLoop(): Promise<void> {
	return new Promise((resolve) => {
		setImmediate(resolve);
	});
}
