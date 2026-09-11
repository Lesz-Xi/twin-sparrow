export type VoiceHostGatewayLimits = {
	readonly preAuthFrameBytes: number;
	readonly protocolFrameBytes: number;
	readonly authenticationDeadlineMs: number;
	readonly enrollmentLifetimeMs: number;
	readonly enrollmentAttempts: number;
	readonly authenticationAttemptsPerMinute: number;
	readonly pendingAuthenticationChallenges: number;
	readonly totalConnections: number;
	readonly protocolMessagesPerSecond: number;
	readonly protocolMessageBurst: number;
	readonly inboundQueueMessages: number;
	readonly inboundQueueBytes: number;
	readonly outboundQueueMessages: number;
	readonly outboundQueueBytes: number;
	readonly idempotencyMessageIds: number;
	readonly pendingHostEvidence: number;
};

export const DEFAULT_VOICE_HOST_GATEWAY_LIMITS: VoiceHostGatewayLimits = {
	preAuthFrameBytes: 16 * 1024,
	protocolFrameBytes: 64 * 1024,
	authenticationDeadlineMs: 10_000,
	enrollmentLifetimeMs: 2 * 60_000,
	enrollmentAttempts: 3,
	authenticationAttemptsPerMinute: 5,
	pendingAuthenticationChallenges: 16,
	totalConnections: 4,
	protocolMessagesPerSecond: 30,
	protocolMessageBurst: 60,
	inboundQueueMessages: 64,
	inboundQueueBytes: 512 * 1024,
	outboundQueueMessages: 128,
	outboundQueueBytes: 1024 * 1024,
	idempotencyMessageIds: 256,
	pendingHostEvidence: 32,
};

const requireBoundedInteger = (
	name: string,
	value: number,
	minimum: number,
	maximum: number,
): number => {
	if (!Number.isInteger(value) || value < minimum || value > maximum) {
		throw new RangeError(
			`Voice host gateway limit ${name} must be an integer from ${minimum} through ${maximum}.`,
		);
	}
	return value;
};

export const validateVoiceHostGatewayLimits = (
	limits: VoiceHostGatewayLimits,
): VoiceHostGatewayLimits =>
	Object.freeze({
		preAuthFrameBytes: requireBoundedInteger(
			"preAuthFrameBytes",
			limits.preAuthFrameBytes,
			1024,
			64 * 1024,
		),
		protocolFrameBytes: requireBoundedInteger(
			"protocolFrameBytes",
			limits.protocolFrameBytes,
			1024,
			1024 * 1024,
		),
		authenticationDeadlineMs: requireBoundedInteger(
			"authenticationDeadlineMs",
			limits.authenticationDeadlineMs,
			1,
			5 * 60_000,
		),
		enrollmentLifetimeMs: requireBoundedInteger(
			"enrollmentLifetimeMs",
			limits.enrollmentLifetimeMs,
			1,
			2 * 60_000,
		),
		enrollmentAttempts: requireBoundedInteger(
			"enrollmentAttempts",
			limits.enrollmentAttempts,
			1,
			10,
		),
		authenticationAttemptsPerMinute: requireBoundedInteger(
			"authenticationAttemptsPerMinute",
			limits.authenticationAttemptsPerMinute,
			1,
			100,
		),
		pendingAuthenticationChallenges: requireBoundedInteger(
			"pendingAuthenticationChallenges",
			limits.pendingAuthenticationChallenges,
			1,
			1024,
		),
		totalConnections: requireBoundedInteger(
			"totalConnections",
			limits.totalConnections,
			1,
			128,
		),
		protocolMessagesPerSecond: requireBoundedInteger(
			"protocolMessagesPerSecond",
			limits.protocolMessagesPerSecond,
			1,
			1000,
		),
		protocolMessageBurst: requireBoundedInteger(
			"protocolMessageBurst",
			limits.protocolMessageBurst,
			1,
			2000,
		),
		inboundQueueMessages: requireBoundedInteger(
			"inboundQueueMessages",
			limits.inboundQueueMessages,
			1,
			1024,
		),
		inboundQueueBytes: requireBoundedInteger(
			"inboundQueueBytes",
			limits.inboundQueueBytes,
			1024,
			16 * 1024 * 1024,
		),
		outboundQueueMessages: requireBoundedInteger(
			"outboundQueueMessages",
			limits.outboundQueueMessages,
			1,
			1024,
		),
		outboundQueueBytes: requireBoundedInteger(
			"outboundQueueBytes",
			limits.outboundQueueBytes,
			1024,
			16 * 1024 * 1024,
		),
		idempotencyMessageIds: requireBoundedInteger(
			"idempotencyMessageIds",
			limits.idempotencyMessageIds,
			1,
			8192,
		),
		pendingHostEvidence: requireBoundedInteger(
			"pendingHostEvidence",
			limits.pendingHostEvidence,
			1,
			1024,
		),
	});

export type VoiceHostRateLimitDecision = {
	readonly allowed: boolean;
	readonly remaining: number;
	readonly resetAt: string;
};

type RateWindow = {
	readonly count: number;
	readonly resetAtMs: number;
};

export class VoiceHostFixedWindowRateLimiter {
	readonly #windows = new Map<string, RateWindow>();
	readonly #maximumKeys: number;

	constructor(maximumKeys = 512) {
		if (!Number.isInteger(maximumKeys) || maximumKeys <= 0) {
			throw new RangeError("Voice host rate-limit key bound must be positive.");
		}
		this.#maximumKeys = maximumKeys;
	}

	check(input: {
		readonly key: string;
		readonly nowMs: number;
		readonly maximumAttempts: number;
		readonly windowMs: number;
	}): VoiceHostRateLimitDecision {
		if (
			input.key.length === 0 ||
			!Number.isFinite(input.nowMs) ||
			!Number.isInteger(input.maximumAttempts) ||
			input.maximumAttempts <= 0 ||
			!Number.isInteger(input.windowMs) ||
			input.windowMs <= 0
		) {
			throw new RangeError("Voice host rate-limit input is invalid.");
		}
		this.#prune(input.nowMs);
		const existing = this.#windows.get(input.key);
		const active =
			existing === undefined || existing.resetAtMs <= input.nowMs
				? { count: 0, resetAtMs: input.nowMs + input.windowMs }
				: existing;
		const count = active.count + 1;
		this.#windows.set(input.key, { count, resetAtMs: active.resetAtMs });
		this.#enforceKeyBound();
		return {
			allowed: count <= input.maximumAttempts,
			remaining: Math.max(input.maximumAttempts - count, 0),
			resetAt: new Date(active.resetAtMs).toISOString(),
		};
	}

	#prune(nowMs: number): void {
		for (const [key, window] of this.#windows) {
			if (window.resetAtMs <= nowMs) {
				this.#windows.delete(key);
			}
		}
	}

	#enforceKeyBound(): void {
		while (this.#windows.size > this.#maximumKeys) {
			const firstKey = this.#windows.keys().next().value;
			if (typeof firstKey !== "string") {
				return;
			}
			this.#windows.delete(firstKey);
		}
	}
}
