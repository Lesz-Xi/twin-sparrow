import type { AnaIsoTimestamp } from "@twin-sparrow/agent";

export interface AnaRateLimitPolicy {
	readonly maxRequests: number;
	readonly windowMs: number;
}

export interface AnaRateLimitInput extends AnaRateLimitPolicy {
	readonly key: string;
	readonly now: AnaIsoTimestamp;
}

export interface AnaRateLimitResult {
	readonly allowed: boolean;
	readonly remaining: number;
	readonly resetAt: AnaIsoTimestamp;
}

export interface AnaRateLimiter {
	check(input: AnaRateLimitInput): AnaRateLimitResult;
}

interface RateWindow {
	readonly resetAtMs: number;
	readonly count: number;
}

export class InMemoryAnaRateLimiter implements AnaRateLimiter {
	readonly #windows = new Map<string, RateWindow>();

	check(input: AnaRateLimitInput): AnaRateLimitResult {
		const nowMs = Date.parse(input.now);
		const safeNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
		const existing = this.#windows.get(input.key);
		const activeWindow =
			existing === undefined || existing.resetAtMs <= safeNowMs
				? { count: 0, resetAtMs: safeNowMs + input.windowMs }
				: existing;
		const nextCount = activeWindow.count + 1;
		const allowed = nextCount <= input.maxRequests;
		this.#windows.set(input.key, {
			count: nextCount,
			resetAtMs: activeWindow.resetAtMs,
		});
		return {
			allowed,
			remaining: Math.max(input.maxRequests - nextCount, 0),
			resetAt: new Date(activeWindow.resetAtMs).toISOString(),
		};
	}
}
