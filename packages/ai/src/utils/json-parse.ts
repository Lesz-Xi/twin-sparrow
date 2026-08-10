import { parse as partialParse } from "partial-json";

/**
 * Attempts to parse potentially incomplete JSON during streaming.
 * Always returns a valid object, even if the JSON is incomplete.
 *
 * @param partialJson The partial JSON string from streaming
 * @returns Parsed object or empty object if parsing fails
 */
export function parseStreamingJson<T = any>(
	partialJson: string | undefined,
): T {
	if (!partialJson || partialJson.trim() === "") {
		return {} as T;
	}

	// Try standard parsing first (fastest for complete JSON)
	try {
		return JSON.parse(partialJson) as T;
	} catch {
		// Try partial-json for incomplete JSON
		try {
			const result = partialParse(partialJson);
			return (result ?? {}) as T;
		} catch {
			// If all parsing fails, return empty object
			return {} as T;
		}
	}
}

export interface StreamingJsonParserOptions {
	/** Minimum milliseconds between re-parses while streaming. Defaults to 80. */
	intervalMs?: number;
	/** Parse function, injectable for tests. Defaults to parseStreamingJson. */
	parse?: (text: string) => any;
	/** Clock, injectable for tests. Defaults to Date.now. */
	now?: () => number;
}

/**
 * Accumulates streamed JSON fragments (e.g. tool-call arguments) and re-parses
 * them at most once per throttle interval. Re-parsing the full accumulated
 * string on every delta is O(n²) over a stream and saturates the event loop
 * for large tool calls, so mid-stream consumers read the cached `current`
 * value (stale by at most `intervalMs`) instead. `finalize()` always parses
 * the complete accumulated string exactly once.
 */
export class StreamingJsonParser {
	private buffer = "";
	private cached: any = {};
	private lastParseAt: number | undefined;
	private readonly intervalMs: number;
	private readonly parse: (text: string) => any;
	private readonly now: () => number;

	constructor(options: StreamingJsonParserOptions = {}) {
		this.intervalMs = options.intervalMs ?? 80;
		this.parse = options.parse ?? parseStreamingJson;
		this.now = options.now ?? Date.now;
	}

	/** Last parsed value; may lag the accumulated buffer by up to `intervalMs`. */
	get current(): any {
		return this.cached;
	}

	append(chunk: string): void {
		this.buffer += chunk;
		const now = this.now();
		// The first append parses immediately so initial partial arguments are
		// available without waiting for the throttle window.
		if (
			this.lastParseAt === undefined ||
			now - this.lastParseAt >= this.intervalMs
		) {
			this.cached = this.parse(this.buffer);
			this.lastParseAt = now;
		}
	}

	/**
	 * Parse the complete accumulated string exactly once and return the
	 * definitive value. If `fullText` is given (some providers deliver the
	 * complete arguments in a final event), it replaces the accumulated buffer.
	 */
	finalize<T = any>(fullText?: string): T {
		if (fullText !== undefined) {
			this.buffer = fullText;
		}
		this.cached = this.parse(this.buffer);
		this.lastParseAt = this.now();
		return this.cached as T;
	}
}
