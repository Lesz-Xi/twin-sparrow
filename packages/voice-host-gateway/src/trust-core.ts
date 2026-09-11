import { randomBytes } from "node:crypto";
import type { ConversationAdapterCapability } from "@twin-sparrow/conversation-kernel";
import {
	InMemoryVoiceHostAuditLog,
	type VoiceHostAuditEventInput,
	type VoiceHostAuditLog,
} from "./audit.js";
import {
	createVoiceHostAuthenticationTranscript,
	createVoiceHostEnrollmentTranscript,
	sortedVoiceHostCapabilities,
} from "./canonical-transcript.js";
import {
	createVoiceHostPublicKeyId,
	decodeVoiceHostBase64Url,
	encodeVoiceHostBase64Url,
	verifyVoiceHostAuthenticationSignature,
	verifyVoiceHostEnrollmentProof,
} from "./crypto.js";
import {
	DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
	VoiceHostFixedWindowRateLimiter,
	type VoiceHostGatewayLimits,
	validateVoiceHostGatewayLimits,
} from "./limits.js";
import {
	M3_8_VOICE_HOST_CAPABILITY_CEILING,
	type VoiceHostAuthenticationAcceptedBody,
	type VoiceHostAuthenticationBeginBody,
	type VoiceHostAuthenticationChallengeBody,
	type VoiceHostAuthenticationResponseBody,
	type VoiceHostEnrollmentAcceptedBody,
	type VoiceHostEnrollmentRequestBody,
	type VoiceHostNativeKind,
	type VoiceHostTransportPublicErrorCode,
} from "./transport-control.js";

export type VoiceHostTrustError = {
	readonly code: VoiceHostTransportPublicErrorCode;
	readonly message: string;
	readonly retryable: boolean;
};

export type VoiceHostTrustResult<T> =
	| { readonly ok: true; readonly value: T }
	| { readonly ok: false; readonly error: VoiceHostTrustError };

export type VoiceHostPairingPayload = {
	readonly transportVersion: 1;
	readonly gatewayId: string;
	readonly endpoint: string;
	readonly gatewayCertificateSha256: string;
	readonly enrollmentId: string;
	readonly enrollmentSecret: string;
	readonly expiresAt: string;
};

export type VoiceHostEnrollmentRecord = {
	readonly hostId: string;
	readonly gatewayId: string;
	readonly hostPublicKeySpki: string;
	readonly hostPublicKeyId: string;
	readonly hostLabel: string;
	readonly hostKind: VoiceHostNativeKind;
	readonly allowedCapabilities: readonly ConversationAdapterCapability[];
	readonly enrolledAt: string;
	readonly revokedAt?: string;
	readonly revocationReason?: string;
};

export type VoiceHostConnectionBinding = {
	readonly hostId: string;
	readonly connectionId: string;
	readonly sessionId: string;
	readonly allowedCapabilities: readonly ConversationAdapterCapability[];
	readonly authenticatedAt: string;
};

export type VoiceHostTrustSnapshot = {
	readonly gatewayId: string;
	readonly enrollmentOpen: boolean;
	readonly enrolledHosts: readonly VoiceHostEnrollmentRecord[];
	readonly activeBindings: readonly VoiceHostConnectionBinding[];
	readonly pendingChallengeCount: number;
};

export type VoiceHostTrustClock = {
	now(): Date;
};

export type VoiceHostSessionResolver = (
	host: VoiceHostEnrollmentRecord,
) => string | undefined;

export type VoiceHostTrustCoreOptions = {
	readonly gatewayId: string;
	readonly endpoint: string;
	readonly gatewayCertificateSha256: string;
	readonly sessionResolver: VoiceHostSessionResolver;
	readonly gatewayCapabilities?: readonly ConversationAdapterCapability[];
	readonly clock?: VoiceHostTrustClock;
	readonly auditLog?: VoiceHostAuditLog;
	readonly rateLimiter?: VoiceHostFixedWindowRateLimiter;
	readonly limits?: VoiceHostGatewayLimits;
	readonly random?: (byteLength: number) => Uint8Array;
};

type EnrollmentWindow = {
	readonly enrollmentId: string;
	readonly enrollmentSecret: Uint8Array;
	readonly hostKind: VoiceHostNativeKind;
	readonly allowedCapabilities: readonly ConversationAdapterCapability[];
	readonly expiresAt: string;
	remainingAttempts: number;
};

type AuthenticationChallenge = {
	readonly challengeId: string;
	readonly hostId: string;
	readonly clientNonce: string;
	readonly serverNonce: string;
	readonly issuedAt: string;
	readonly expiresAt: string;
};

class SystemVoiceHostTrustClock implements VoiceHostTrustClock {
	now(): Date {
		return new Date();
	}
}

const identifierPattern = /^[A-Za-z0-9._:-]+$/;
const revocationReasonPattern = /^[A-Za-z0-9._:-]+$/;

const cloneEnrollmentRecord = (
	record: VoiceHostEnrollmentRecord,
): VoiceHostEnrollmentRecord => ({
	...record,
	allowedCapabilities: [...record.allowedCapabilities],
});

const cloneConnectionBinding = (
	binding: VoiceHostConnectionBinding,
): VoiceHostConnectionBinding => ({
	...binding,
	allowedCapabilities: [...binding.allowedCapabilities],
});

const trustFailure = (
	code: VoiceHostTransportPublicErrorCode,
	message: string,
	retryable = false,
): VoiceHostTrustResult<never> => ({
	ok: false,
	error: { code, message, retryable },
});

const isCapabilitySubset = (
	requested: readonly ConversationAdapterCapability[],
	allowed: readonly ConversationAdapterCapability[],
): boolean => {
	const allowedSet = new Set(allowed);
	return requested.every((capability) => allowedSet.has(capability));
};

const intersectCapabilities = (
	left: readonly ConversationAdapterCapability[],
	right: readonly ConversationAdapterCapability[],
): readonly ConversationAdapterCapability[] => {
	const rightSet = new Set(right);
	return sortedVoiceHostCapabilities(
		left.filter((capability) => rightSet.has(capability)),
	);
};

const validateIdentifier = (value: string, name: string): void => {
	if (
		value.length === 0 ||
		value.length > 128 ||
		!identifierPattern.test(value)
	) {
		throw new TypeError(`${name} is not a valid voice host identifier.`);
	}
};

const validateEndpoint = (endpoint: string): void => {
	let parsed: URL;
	try {
		parsed = new URL(endpoint);
	} catch {
		throw new TypeError("Voice host gateway endpoint is invalid.");
	}
	if (
		parsed.protocol !== "wss:" ||
		parsed.username !== "" ||
		parsed.password !== ""
	) {
		throw new TypeError(
			"Voice host gateway endpoint must be a credential-free wss URL.",
		);
	}
};

const timestamp = (date: Date): string => {
	if (!Number.isFinite(date.getTime())) {
		throw new RangeError("Voice host trust clock returned an invalid date.");
	}
	return date.toISOString();
};

export class VoiceHostTrustCore {
	readonly gatewayId: string;
	readonly endpoint: string;
	readonly gatewayCertificateSha256: string;
	readonly limits: VoiceHostGatewayLimits;
	readonly auditLog: VoiceHostAuditLog;

	readonly #sessionResolver: VoiceHostSessionResolver;
	readonly #gatewayCapabilities: readonly ConversationAdapterCapability[];
	readonly #clock: VoiceHostTrustClock;
	readonly #rateLimiter: VoiceHostFixedWindowRateLimiter;
	readonly #random: (byteLength: number) => Uint8Array;
	readonly #hosts = new Map<string, VoiceHostEnrollmentRecord>();
	readonly #challenges = new Map<string, AuthenticationChallenge>();
	readonly #bindings = new Map<string, VoiceHostConnectionBinding>();
	#activeEnrollment: EnrollmentWindow | undefined;

	constructor(options: VoiceHostTrustCoreOptions) {
		validateIdentifier(options.gatewayId, "Gateway ID");
		validateEndpoint(options.endpoint);
		if (
			decodeVoiceHostBase64Url(options.gatewayCertificateSha256, {
				minimumBytes: 32,
				maximumBytes: 32,
			}) === undefined
		) {
			throw new TypeError(
				"Gateway certificate fingerprint must be a canonical 32-byte base64url value.",
			);
		}
		this.gatewayId = options.gatewayId;
		this.endpoint = options.endpoint;
		this.gatewayCertificateSha256 = options.gatewayCertificateSha256;
		this.#sessionResolver = options.sessionResolver;
		this.#gatewayCapabilities = sortedVoiceHostCapabilities(
			options.gatewayCapabilities ?? M3_8_VOICE_HOST_CAPABILITY_CEILING,
		);
		if (this.#gatewayCapabilities.length === 0) {
			throw new RangeError(
				"Voice host gateway capability ceiling cannot be empty.",
			);
		}
		this.#clock = options.clock ?? new SystemVoiceHostTrustClock();
		this.auditLog = options.auditLog ?? new InMemoryVoiceHostAuditLog();
		this.#rateLimiter =
			options.rateLimiter ?? new VoiceHostFixedWindowRateLimiter();
		this.limits = validateVoiceHostGatewayLimits(
			options.limits ?? DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
		);
		this.#random = options.random ?? randomBytes;
	}

	openEnrollment(input: {
		readonly hostKind: VoiceHostNativeKind;
		readonly allowedCapabilities?: readonly ConversationAdapterCapability[];
	}): VoiceHostPairingPayload {
		this.#expireTransientState();
		if (this.#activeEnrollment !== undefined) {
			throw new Error("A voice host enrollment window is already open.");
		}
		const requestedCeiling = sortedVoiceHostCapabilities(
			input.allowedCapabilities ?? this.#gatewayCapabilities,
		);
		if (
			requestedCeiling.length === 0 ||
			!isCapabilitySubset(requestedCeiling, this.#gatewayCapabilities)
		) {
			throw new RangeError(
				"Enrollment capability ceiling must be a non-empty gateway subset.",
			);
		}
		const now = this.#now();
		const enrollmentId = this.#identifier("enrollment");
		const enrollmentSecret = this.#randomExact(32);
		const expiresAt = timestamp(
			new Date(now.getTime() + this.limits.enrollmentLifetimeMs),
		);
		this.#activeEnrollment = {
			enrollmentId,
			enrollmentSecret,
			hostKind: input.hostKind,
			allowedCapabilities: requestedCeiling,
			expiresAt,
			remainingAttempts: this.limits.enrollmentAttempts,
		};
		this.#audit({
			action: "enrollment.opened",
			outcome: "success",
			gatewayId: this.gatewayId,
			hostKind: input.hostKind,
			capabilityNames: requestedCeiling,
		});
		return {
			transportVersion: 1,
			gatewayId: this.gatewayId,
			endpoint: this.endpoint,
			gatewayCertificateSha256: this.gatewayCertificateSha256,
			enrollmentId,
			enrollmentSecret: encodeVoiceHostBase64Url(enrollmentSecret),
			expiresAt,
		};
	}

	cancelEnrollment(): boolean {
		if (this.#activeEnrollment === undefined) {
			return false;
		}
		this.#closeEnrollment();
		return true;
	}

	completeEnrollment(
		request: VoiceHostEnrollmentRequestBody,
	): VoiceHostTrustResult<VoiceHostEnrollmentAcceptedBody> {
		if (this.#expireTransientState()) {
			return trustFailure(
				"ENROLLMENT_EXPIRED",
				"Voice host enrollment window expired.",
			);
		}
		const window = this.#activeEnrollment;
		if (window === undefined) {
			return trustFailure(
				"ENROLLMENT_CLOSED",
				"Voice host enrollment is not open.",
			);
		}
		window.remainingAttempts -= 1;
		const reject = (reasonCode: string): VoiceHostTrustResult<never> => {
			this.#audit({
				action: "enrollment.rejected",
				outcome: "failure",
				reasonCode,
				gatewayId: this.gatewayId,
				hostKind: window.hostKind,
			});
			if (window.remainingAttempts <= 0) {
				this.#closeEnrollment();
			}
			return trustFailure(
				"ENROLLMENT_REJECTED",
				"Voice host enrollment request was rejected.",
			);
		};

		if (
			request.enrollmentId !== window.enrollmentId ||
			request.gatewayId !== this.gatewayId ||
			request.gatewayCertificateSha256 !== this.gatewayCertificateSha256 ||
			request.expiresAt !== window.expiresAt ||
			request.hostKind !== window.hostKind
		) {
			return reject("ENROLLMENT_BINDING_MISMATCH");
		}
		if (
			!isCapabilitySubset(
				request.requestedCapabilities,
				window.allowedCapabilities,
			) ||
			!isCapabilitySubset(
				request.requestedCapabilities,
				this.#gatewayCapabilities,
			)
		) {
			return reject("CAPABILITY_ESCALATION");
		}
		const transcript = createVoiceHostEnrollmentTranscript({
			gatewayId: request.gatewayId,
			gatewayCertificateSha256: request.gatewayCertificateSha256,
			enrollmentId: request.enrollmentId,
			clientNonce: request.clientNonce,
			hostLabel: request.hostLabel,
			hostKind: request.hostKind,
			requestedCapabilities: request.requestedCapabilities,
			hostPublicKeySpki: request.hostPublicKeySpki,
			expiresAt: request.expiresAt,
		});
		if (
			!verifyVoiceHostEnrollmentProof({
				enrollmentSecret: window.enrollmentSecret,
				transcript,
				proofHmacSha256: request.proofHmacSha256,
			})
		) {
			return reject("ENROLLMENT_PROOF_INVALID");
		}
		const hostPublicKeyId = createVoiceHostPublicKeyId(
			request.hostPublicKeySpki,
		);
		if (hostPublicKeyId === undefined) {
			return reject("HOST_PUBLIC_KEY_INVALID");
		}

		const enrolledAt = timestamp(this.#now());
		const hostId = this.#identifier("host");
		const allowedCapabilities = intersectCapabilities(
			request.requestedCapabilities,
			window.allowedCapabilities,
		);
		const record: VoiceHostEnrollmentRecord = {
			hostId,
			gatewayId: this.gatewayId,
			hostPublicKeySpki: request.hostPublicKeySpki,
			hostPublicKeyId,
			hostLabel: request.hostLabel,
			hostKind: request.hostKind,
			allowedCapabilities,
			enrolledAt,
		};
		this.#hosts.set(hostId, record);
		this.#closeEnrollment();
		this.#audit({
			action: "enrollment.accepted",
			outcome: "success",
			gatewayId: this.gatewayId,
			hostId,
			hostKind: record.hostKind,
			capabilityNames: allowedCapabilities,
		});
		return {
			ok: true,
			value: {
				hostId,
				gatewayId: this.gatewayId,
				hostPublicKeyId,
				allowedCapabilities,
				enrolledAt,
			},
		};
	}

	beginAuthentication(
		request: VoiceHostAuthenticationBeginBody,
		remoteAddress = "local",
	): VoiceHostTrustResult<VoiceHostAuthenticationChallengeBody> {
		this.#expireTransientState();
		const now = this.#now();
		const rate = this.#rateLimiter.check({
			key: `authentication:${request.hostId}:${remoteAddress}`,
			nowMs: now.getTime(),
			maximumAttempts: this.limits.authenticationAttemptsPerMinute,
			windowMs: 60_000,
		});
		if (!rate.allowed) {
			this.#audit({
				action: "rate.limit",
				outcome: "failure",
				reasonCode: "AUTHENTICATION_RATE_LIMIT",
				gatewayId: this.gatewayId,
				hostId: request.hostId,
			});
			return trustFailure(
				"RATE_LIMITED",
				"Voice host authentication rate limit was exceeded.",
				true,
			);
		}
		const host = this.#hosts.get(request.hostId);
		if (host === undefined) {
			return this.#authenticationRejected(request.hostId, "HOST_UNKNOWN");
		}
		if (host.revokedAt !== undefined) {
			return this.#authenticationRejected(
				request.hostId,
				"HOST_REVOKED",
				"HOST_REVOKED",
			);
		}
		if (
			decodeVoiceHostBase64Url(request.clientNonce, {
				minimumBytes: 16,
				maximumBytes: 64,
			}) === undefined
		) {
			return this.#authenticationRejected(
				request.hostId,
				"CLIENT_NONCE_INVALID",
			);
		}
		if (this.#challenges.size >= this.limits.pendingAuthenticationChallenges) {
			this.#audit({
				action: "rate.limit",
				outcome: "failure",
				reasonCode: "AUTHENTICATION_CHALLENGE_LIMIT",
				gatewayId: this.gatewayId,
				hostId: request.hostId,
			});
			return trustFailure(
				"RATE_LIMITED",
				"Voice host authentication challenge capacity was reached.",
				true,
			);
		}
		const issuedAt = timestamp(now);
		const expiresAt = timestamp(
			new Date(now.getTime() + this.limits.authenticationDeadlineMs),
		);
		const challenge: AuthenticationChallenge = {
			challengeId: this.#identifier("challenge"),
			hostId: request.hostId,
			clientNonce: request.clientNonce,
			serverNonce: encodeVoiceHostBase64Url(this.#randomExact(32)),
			issuedAt,
			expiresAt,
		};
		this.#challenges.set(challenge.challengeId, challenge);
		return {
			ok: true,
			value: {
				challengeId: challenge.challengeId,
				gatewayId: this.gatewayId,
				gatewayCertificateSha256: this.gatewayCertificateSha256,
				serverNonce: challenge.serverNonce,
				issuedAt,
				expiresAt,
			},
		};
	}

	completeAuthentication(
		response: VoiceHostAuthenticationResponseBody,
	): VoiceHostTrustResult<VoiceHostAuthenticationAcceptedBody> {
		const challenge = this.#challenges.get(response.challengeId);
		this.#challenges.delete(response.challengeId);
		if (challenge === undefined) {
			return this.#authenticationRejected(
				response.hostId,
				"CHALLENGE_UNKNOWN_OR_CONSUMED",
			);
		}
		const now = this.#now();
		if (Date.parse(challenge.expiresAt) <= now.getTime()) {
			return this.#authenticationRejected(
				response.hostId,
				"CHALLENGE_EXPIRED",
				"AUTHENTICATION_EXPIRED",
			);
		}
		if (
			response.hostId !== challenge.hostId ||
			response.clientNonce !== challenge.clientNonce
		) {
			return this.#authenticationRejected(
				response.hostId,
				"CHALLENGE_BINDING_MISMATCH",
			);
		}
		const host = this.#hosts.get(response.hostId);
		if (host === undefined) {
			return this.#authenticationRejected(response.hostId, "HOST_UNKNOWN");
		}
		if (host.revokedAt !== undefined) {
			return this.#authenticationRejected(
				response.hostId,
				"HOST_REVOKED",
				"HOST_REVOKED",
			);
		}
		const transcript = createVoiceHostAuthenticationTranscript({
			gatewayId: this.gatewayId,
			gatewayCertificateSha256: this.gatewayCertificateSha256,
			hostId: response.hostId,
			challengeId: challenge.challengeId,
			clientNonce: challenge.clientNonce,
			serverNonce: challenge.serverNonce,
			issuedAt: challenge.issuedAt,
			expiresAt: challenge.expiresAt,
		});
		if (
			!verifyVoiceHostAuthenticationSignature({
				hostPublicKeySpki: host.hostPublicKeySpki,
				transcript,
				signatureDer: response.signatureDer,
			})
		) {
			return this.#authenticationRejected(response.hostId, "SIGNATURE_INVALID");
		}
		const sessionId = this.#sessionResolver(cloneEnrollmentRecord(host));
		if (sessionId === undefined) {
			return this.#authenticationRejected(
				response.hostId,
				"NO_AUTHORIZED_SESSION",
				"NO_AUTHORIZED_SESSION",
				true,
			);
		}
		try {
			validateIdentifier(sessionId, "Session ID");
		} catch {
			return this.#authenticationRejected(
				response.hostId,
				"SESSION_RESOLVER_INVALID",
			);
		}
		for (const [connectionId, binding] of this.#bindings) {
			if (binding.hostId === response.hostId) {
				this.#bindings.delete(connectionId);
			}
		}
		if (this.#bindings.size >= this.limits.totalConnections) {
			return this.#authenticationRejected(
				response.hostId,
				"CONNECTION_LIMIT",
				"RATE_LIMITED",
				true,
			);
		}
		const connectionId = this.#identifier("connection");
		const authenticatedAt = timestamp(now);
		const allowedCapabilities = intersectCapabilities(
			host.allowedCapabilities,
			this.#gatewayCapabilities,
		);
		const binding: VoiceHostConnectionBinding = {
			hostId: host.hostId,
			connectionId,
			sessionId,
			allowedCapabilities,
			authenticatedAt,
		};
		this.#bindings.set(connectionId, binding);
		this.#audit({
			action: "authentication.accepted",
			outcome: "success",
			gatewayId: this.gatewayId,
			hostId: host.hostId,
			connectionId,
			sessionId,
			hostKind: host.hostKind,
			capabilityNames: allowedCapabilities,
		});
		return {
			ok: true,
			value: {
				hostId: host.hostId,
				connectionId,
				sessionId,
				allowedCapabilities,
				protocol: "twin-voice-host",
				protocolVersion: 1,
			},
		};
	}

	abandonAuthentication(input: {
		readonly hostId: string;
		readonly challengeId: string;
		readonly reasonCode: string;
	}): boolean {
		const challenge = this.#challenges.get(input.challengeId);
		if (challenge === undefined || challenge.hostId !== input.hostId) {
			return false;
		}
		if (
			input.reasonCode.length === 0 ||
			input.reasonCode.length > 64 ||
			!revocationReasonPattern.test(input.reasonCode)
		) {
			throw new TypeError(
				"Voice host authentication abandonment reason code is invalid.",
			);
		}
		this.#challenges.delete(input.challengeId);
		this.#audit({
			action: "authentication.rejected",
			outcome: "failure",
			reasonCode: input.reasonCode,
			gatewayId: this.gatewayId,
			hostId: input.hostId,
		});
		return true;
	}

	recordTransportAudit(input: VoiceHostAuditEventInput): void {
		this.#audit(input);
	}

	validateBinding(input: {
		readonly hostId: string;
		readonly connectionId: string;
		readonly sessionId: string;
		readonly requiredCapability?: ConversationAdapterCapability;
	}): VoiceHostTrustResult<VoiceHostConnectionBinding> {
		const binding = this.#bindings.get(input.connectionId);
		const capabilityAccepted =
			input.requiredCapability === undefined ||
			binding?.allowedCapabilities.includes(input.requiredCapability) === true;
		if (
			binding === undefined ||
			binding.hostId !== input.hostId ||
			binding.sessionId !== input.sessionId ||
			!capabilityAccepted
		) {
			this.#audit({
				action: "binding.rejected",
				outcome: "failure",
				reasonCode: "CHANNEL_BINDING_MISMATCH",
				gatewayId: this.gatewayId,
				hostId: input.hostId,
				connectionId: input.connectionId,
				sessionId: input.sessionId,
			});
			return trustFailure(
				"AUTHENTICATION_REJECTED",
				"Voice host channel binding was rejected.",
			);
		}
		const host = this.#hosts.get(binding.hostId);
		if (host === undefined || host.revokedAt !== undefined) {
			return trustFailure(
				"HOST_REVOKED",
				"Voice host is revoked or unavailable.",
			);
		}
		return { ok: true, value: cloneConnectionBinding(binding) };
	}

	releaseConnection(connectionId: string): boolean {
		return this.#bindings.delete(connectionId);
	}

	revokeHost(input: {
		readonly hostId: string;
		readonly reason: string;
	}): VoiceHostTrustResult<VoiceHostEnrollmentRecord> {
		if (
			input.reason.length === 0 ||
			input.reason.length > 64 ||
			!revocationReasonPattern.test(input.reason)
		) {
			throw new TypeError("Voice host revocation reason code is invalid.");
		}
		const host = this.#hosts.get(input.hostId);
		if (host === undefined) {
			return trustFailure(
				"AUTHENTICATION_REJECTED",
				"Voice host is not enrolled.",
			);
		}
		if (host.revokedAt !== undefined) {
			return { ok: true, value: cloneEnrollmentRecord(host) };
		}
		const revoked: VoiceHostEnrollmentRecord = {
			...host,
			revokedAt: timestamp(this.#now()),
			revocationReason: input.reason,
		};
		this.#hosts.set(input.hostId, revoked);
		for (const [challengeId, challenge] of this.#challenges) {
			if (challenge.hostId === input.hostId) {
				this.#challenges.delete(challengeId);
			}
		}
		for (const [connectionId, binding] of this.#bindings) {
			if (binding.hostId === input.hostId) {
				this.#bindings.delete(connectionId);
			}
		}
		this.#audit({
			action: "host.revoked",
			outcome: "success",
			reasonCode: input.reason,
			gatewayId: this.gatewayId,
			hostId: input.hostId,
			hostKind: host.hostKind,
		});
		return { ok: true, value: cloneEnrollmentRecord(revoked) };
	}

	getHost(hostId: string): VoiceHostEnrollmentRecord | undefined {
		const host = this.#hosts.get(hostId);
		return host === undefined ? undefined : cloneEnrollmentRecord(host);
	}

	snapshot(): VoiceHostTrustSnapshot {
		this.#expireTransientState();
		return {
			gatewayId: this.gatewayId,
			enrollmentOpen: this.#activeEnrollment !== undefined,
			enrolledHosts: [...this.#hosts.values()].map(cloneEnrollmentRecord),
			activeBindings: [...this.#bindings.values()].map(cloneConnectionBinding),
			pendingChallengeCount: this.#challenges.size,
		};
	}

	#authenticationRejected(
		hostId: string,
		reasonCode: string,
		publicCode: VoiceHostTransportPublicErrorCode = "AUTHENTICATION_REJECTED",
		retryable = false,
	): VoiceHostTrustResult<never> {
		this.#audit({
			action: "authentication.rejected",
			outcome: "failure",
			reasonCode,
			gatewayId: this.gatewayId,
			hostId,
		});
		return trustFailure(
			publicCode,
			publicCode === "HOST_REVOKED"
				? "Voice host has been revoked."
				: publicCode === "AUTHENTICATION_EXPIRED"
					? "Voice host authentication challenge expired."
					: publicCode === "NO_AUTHORIZED_SESSION"
						? "No kernel session is authorized for this host."
						: publicCode === "RATE_LIMITED"
							? "Voice host authentication is rate-limited or at resource capacity."
							: "Voice host authentication was rejected.",
			retryable,
		);
	}

	#expireTransientState(): boolean {
		const nowMs = this.#now().getTime();
		let enrollmentExpired = false;
		if (
			this.#activeEnrollment !== undefined &&
			Date.parse(this.#activeEnrollment.expiresAt) <= nowMs
		) {
			this.#audit({
				action: "enrollment.expired",
				outcome: "failure",
				reasonCode: "ENROLLMENT_EXPIRED",
				gatewayId: this.gatewayId,
				hostKind: this.#activeEnrollment.hostKind,
			});
			this.#closeEnrollment();
			enrollmentExpired = true;
		}
		for (const [challengeId, challenge] of this.#challenges) {
			if (Date.parse(challenge.expiresAt) <= nowMs) {
				this.#challenges.delete(challengeId);
			}
		}
		return enrollmentExpired;
	}

	#closeEnrollment(): void {
		this.#activeEnrollment?.enrollmentSecret.fill(0);
		this.#activeEnrollment = undefined;
	}

	#now(): Date {
		const now = this.#clock.now();
		timestamp(now);
		return now;
	}

	#identifier(prefix: string): string {
		return `${prefix}:${encodeVoiceHostBase64Url(this.#randomExact(18))}`;
	}

	#randomExact(byteLength: number): Uint8Array {
		const value = this.#random(byteLength);
		if (value.byteLength !== byteLength) {
			throw new RangeError(
				`Voice host random source returned ${value.byteLength} bytes; expected ${byteLength}.`,
			);
		}
		return Uint8Array.from(value);
	}

	#audit(input: VoiceHostAuditEventInput): void {
		this.auditLog.append({
			...input,
			eventId: this.#identifier("audit"),
			timestamp: timestamp(this.#now()),
		});
	}
}
