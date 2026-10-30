/**
 * Research-search tools (Exa, Firecrawl Search, MASA, Semantic Scholar,
 * Grok-style aliases) can return full page text for many results in one call.
 * Match Firecrawl by operation, not server: Scrape must retain its separate
 * content budget. An allowlist miss can freeze the TUI with an oversized body.
 */
const RESEARCH_SEARCH_PATTERN =
	/exa|masa|semantic.?scholar|web[-_]?advanced|web[-_]?search/i;
const FIRECRAWL_SEARCH_PATTERN = /(?:^|__)firecrawl_search$/i;

export function isFirecrawlSearchTool(name: string): boolean {
	return FIRECRAWL_SEARCH_PATTERN.test(name);
}

export function looksLikeResearchSearch(...names: string[]): boolean {
	return names.some(
		(name) => RESEARCH_SEARCH_PATTERN.test(name) || isFirecrawlSearchTool(name),
	);
}

/** Bytes of incoming tool payload that warrant yielding so the Working tick can paint. */
export const LARGE_TOOL_RESULT_YIELD_BYTES = 32 * 1024;

export function yieldToEventLoop(): Promise<void> {
	return new Promise((resolve) => {
		setImmediate(resolve);
	});
}
