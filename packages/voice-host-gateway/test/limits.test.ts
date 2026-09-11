import { describe, expect, it } from "vitest";
import {
	DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
	InMemoryVoiceHostAuditLog,
	VoiceHostFixedWindowRateLimiter,
	validateVoiceHostGatewayLimits,
} from "../src/index.js";

describe("voice host gateway limits", () => {
	it("copies, validates, and freezes bounded transport limits", () => {
		const input = { ...DEFAULT_VOICE_HOST_GATEWAY_LIMITS };
		const validated = validateVoiceHostGatewayLimits(input);
		expect(validated).toEqual(DEFAULT_VOICE_HOST_GATEWAY_LIMITS);
		expect(validated).not.toBe(input);
		expect(Object.isFrozen(validated)).toBe(true);
	});

	it("rejects unsafe unbounded or nonsensical limits", () => {
		expect(() =>
			validateVoiceHostGatewayLimits({
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				enrollmentLifetimeMs: 2 * 60_000 + 1,
			}),
		).toThrow("enrollmentLifetimeMs");
		expect(() =>
			validateVoiceHostGatewayLimits({
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				outboundQueueBytes: Number.MAX_SAFE_INTEGER,
			}),
		).toThrow("outboundQueueBytes");
	});
});

describe("InMemoryVoiceHostAuditLog", () => {
	it("retires the oldest allowlisted events at its configured memory bound", () => {
		const audit = new InMemoryVoiceHostAuditLog(2);
		for (const eventId of ["audit:1", "audit:2", "audit:3"]) {
			audit.append({
				eventId,
				action: "connection.opened",
				outcome: "success",
				timestamp: "2026-09-02T00:00:00.000Z",
			});
		}
		expect(audit.list().map((event) => event.eventId)).toEqual([
			"audit:2",
			"audit:3",
		]);
	});
});

describe("VoiceHostFixedWindowRateLimiter", () => {
	it("enforces a fixed-window attempt bound", () => {
		const limiter = new VoiceHostFixedWindowRateLimiter();
		expect(
			limiter.check({
				key: "host:test",
				nowMs: 1_000,
				maximumAttempts: 1,
				windowMs: 60_000,
			}),
		).toMatchObject({ allowed: true, remaining: 0 });
		expect(
			limiter.check({
				key: "host:test",
				nowMs: 2_000,
				maximumAttempts: 1,
				windowMs: 60_000,
			}),
		).toMatchObject({ allowed: false, remaining: 0 });
		expect(
			limiter.check({
				key: "host:test",
				nowMs: 61_001,
				maximumAttempts: 1,
				windowMs: 60_000,
			}),
		).toMatchObject({ allowed: true, remaining: 0 });
	});
});
