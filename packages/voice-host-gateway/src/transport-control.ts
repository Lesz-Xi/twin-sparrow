import type { ConversationAdapterCapability } from "@twin-sparrow/conversation-kernel";
import { decodeVoiceHostBase64Url } from "./crypto.js";

export const TWIN_VOICE_HOST_TRANSPORT_FAMILY =
	"twin-voice-host-transport" as const;
export const TWIN_VOICE_HOST_TRANSPORT_VERSION = 1 as const;

export const VOICE_HOST_TRANSPORT_CAPABILITIES = [
	"text-input",
	"text-output",
	"tool-delivery",
	"event-subscription",
	"session-replay",
	"audio-input",
	"audio-output",
	"video-output",
	"visual-observation",
	"interruptions",
	"canvas-ui",
] as const satisfies readonly ConversationAdapterCapability[];

export const M3_8_VOICE_HOST_CAPABILITY_CEILING = [
	"text-output",
	"audio-output",
	"interruptions",
	"event-subscription",
	"session-replay",
] as const satisfies readonly ConversationAdapterCapability[];

export type VoiceHostNativeKind = "desktop" | "mobile";

export type VoiceHostTransportControlType =
	| "transport.enrollment.request"
	| "transport.enrollment.accepted"
	| "transport.authentication.begin"
	| "transport.authentication.challenge"
	| "transport.authentication.response"
	| "transport.authentication.accepted"
	| "transport.error";

export type VoiceHostEnrollmentRequestBody = {
	readonly enrollmentId: string;
	readonly gatewayId: string;
	readonly gatewayCertificateSha256: string;
	readonly clientNonce: string;
	readonly hostLabel: string;
	readonly hostKind: VoiceHostNativeKind;
	readonly requestedCapabilities: readonly ConversationAdapterCapability[];
	readonly hostPublicKeySpki: string;
	readonly expiresAt: string;
	readonly proofHmacSha256: string;
};

export type VoiceHostEnrollmentAcceptedBody = {
	readonly hostId: string;
	readonly gatewayId: string;
	readonly hostPublicKeyId: string;
	readonly allowedCapabilities: readonly ConversationAdapterCapability[];
	readonly enrolledAt: string;
};

export type VoiceHostAuthenticationBeginBody = {
	readonly hostId: string;
	readonly clientNonce: string;
};

export type VoiceHostAuthenticationChallengeBody = {
	readonly challengeId: string;
	readonly gatewayId: string;
	readonly gatewayCertificateSha256: string;
	readonly serverNonce: string;
	readonly issuedAt: string;
	readonly expiresAt: string;
};

export type VoiceHostAuthenticationResponseBody = {
	readonly hostId: string;
	readonly challengeId: string;
	readonly clientNonce: string;
	readonly signatureDer: string;
};

export type VoiceHostAuthenticationAcceptedBody = {
	readonly hostId: string;
	readonly connectionId: string;
	readonly sessionId: string;
	readonly allowedCapabilities: readonly ConversationAdapterCapability[];
	readonly protocol: "twin-voice-host";
	readonly protocolVersion: 1;
};

export type VoiceHostTransportPublicErrorCode =
	| "ENROLLMENT_CLOSED"
	| "ENROLLMENT_EXPIRED"
	| "ENROLLMENT_REJECTED"
	| "AUTHENTICATION_REQUIRED"
	| "AUTHENTICATION_EXPIRED"
	| "AUTHENTICATION_REJECTED"
	| "HOST_REVOKED"
	| "NO_AUTHORIZED_SESSION"
	| "UNSUPPORTED_TRANSPORT_VERSION"
	| "FRAME_TOO_LARGE"
	| "RATE_LIMITED";

export type VoiceHostTransportErrorBody = {
	readonly code: VoiceHostTransportPublicErrorCode;
	readonly message: string;
	readonly retryable: boolean;
};

export type VoiceHostTransportControlBodyByType = {
	readonly "transport.enrollment.request": VoiceHostEnrollmentRequestBody;
	readonly "transport.enrollment.accepted": VoiceHostEnrollmentAcceptedBody;
	readonly "transport.authentication.begin": VoiceHostAuthenticationBeginBody;
	readonly "transport.authentication.challenge": VoiceHostAuthenticationChallengeBody;
	readonly "transport.authentication.response": VoiceHostAuthenticationResponseBody;
	readonly "transport.authentication.accepted": VoiceHostAuthenticationAcceptedBody;
	readonly "transport.error": VoiceHostTransportErrorBody;
};

export type VoiceHostTransportControlEnvelope = {
	readonly [K in VoiceHostTransportControlType]: {
		readonly family: typeof TWIN_VOICE_HOST_TRANSPORT_FAMILY;
		readonly version: typeof TWIN_VOICE_HOST_TRANSPORT_VERSION;
		readonly type: K;
		readonly requestId: string;
		readonly body: VoiceHostTransportControlBodyByType[K];
	};
}[VoiceHostTransportControlType];

export type VoiceHostTransportValidationIssueCode =
	| "MALFORMED_CONTROL_ENVELOPE"
	| "UNSUPPORTED_TRANSPORT"
	| "INVALID_CONTROL_BODY";

export type VoiceHostTransportValidationResult =
	| { readonly ok: true; readonly envelope: VoiceHostTransportControlEnvelope }
	| {
			readonly ok: false;
			readonly issue: {
				readonly code: VoiceHostTransportValidationIssueCode;
				readonly path: string;
				readonly message: string;
			};
	  };

const capabilitySet: ReadonlySet<string> = new Set(
	VOICE_HOST_TRANSPORT_CAPABILITIES,
);
const publicErrorCodeSet: ReadonlySet<string> = new Set([
	"ENROLLMENT_CLOSED",
	"ENROLLMENT_EXPIRED",
	"ENROLLMENT_REJECTED",
	"AUTHENTICATION_REQUIRED",
	"AUTHENTICATION_EXPIRED",
	"AUTHENTICATION_REJECTED",
	"HOST_REVOKED",
	"NO_AUTHORIZED_SESSION",
	"UNSUPPORTED_TRANSPORT_VERSION",
	"FRAME_TOO_LARGE",
	"RATE_LIMITED",
] satisfies readonly VoiceHostTransportPublicErrorCode[]);

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const hasExactKeys = (
	value: Readonly<Record<string, unknown>>,
	keys: readonly string[],
): boolean => {
	const actual = Object.keys(value).sort();
	const expected = [...keys].sort();
	return (
		actual.length === expected.length &&
		actual.every((key, index) => key === expected[index])
	);
};

const isIdentifier = (value: unknown): value is string =>
	typeof value === "string" &&
	value.length >= 1 &&
	value.length <= 128 &&
	/^[A-Za-z0-9._:-]+$/.test(value);

const containsControlCharacter = (value: string): boolean =>
	[...value].some((character) => {
		const codePoint = character.codePointAt(0);
		return codePoint !== undefined && (codePoint <= 31 || codePoint === 127);
	});

const isDisplayLabel = (value: unknown): value is string =>
	typeof value === "string" &&
	value.trim().length >= 1 &&
	value.length <= 80 &&
	!containsControlCharacter(value);

const isIsoTimestamp = (value: unknown): value is string =>
	typeof value === "string" &&
	value.length <= 40 &&
	Number.isFinite(Date.parse(value));

const isVoiceHostCapability = (
	value: unknown,
): value is ConversationAdapterCapability =>
	typeof value === "string" && capabilitySet.has(value);

const parseCapabilities = (
	value: unknown,
): readonly ConversationAdapterCapability[] | undefined => {
	if (
		!Array.isArray(value) ||
		value.length === 0 ||
		value.length > VOICE_HOST_TRANSPORT_CAPABILITIES.length ||
		!value.every(isVoiceHostCapability)
	) {
		return undefined;
	}
	const unique = new Set(value);
	if (unique.size !== value.length) {
		return undefined;
	}
	return [...value];
};

const isBase64Url = (
	value: unknown,
	minimumBytes: number,
	maximumBytes: number,
): value is string =>
	typeof value === "string" &&
	decodeVoiceHostBase64Url(value, { minimumBytes, maximumBytes }) !== undefined;

const invalid = (
	code: VoiceHostTransportValidationIssueCode,
	path: string,
	message: string,
): VoiceHostTransportValidationResult => ({
	ok: false,
	issue: { code, path, message },
});

const validateEnrollmentRequest = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostEnrollmentRequestBody | undefined => {
	if (
		!hasExactKeys(body, [
			"enrollmentId",
			"gatewayId",
			"gatewayCertificateSha256",
			"clientNonce",
			"hostLabel",
			"hostKind",
			"requestedCapabilities",
			"hostPublicKeySpki",
			"expiresAt",
			"proofHmacSha256",
		]) ||
		!isIdentifier(body.enrollmentId) ||
		!isIdentifier(body.gatewayId) ||
		!isBase64Url(body.gatewayCertificateSha256, 32, 32) ||
		!isBase64Url(body.clientNonce, 16, 64) ||
		!isDisplayLabel(body.hostLabel) ||
		(body.hostKind !== "desktop" && body.hostKind !== "mobile") ||
		!isBase64Url(body.hostPublicKeySpki, 80, 256) ||
		!isIsoTimestamp(body.expiresAt) ||
		!isBase64Url(body.proofHmacSha256, 32, 32)
	) {
		return undefined;
	}
	const requestedCapabilities = parseCapabilities(body.requestedCapabilities);
	if (requestedCapabilities === undefined) {
		return undefined;
	}
	return {
		enrollmentId: body.enrollmentId,
		gatewayId: body.gatewayId,
		gatewayCertificateSha256: body.gatewayCertificateSha256,
		clientNonce: body.clientNonce,
		hostLabel: body.hostLabel,
		hostKind: body.hostKind,
		requestedCapabilities,
		hostPublicKeySpki: body.hostPublicKeySpki,
		expiresAt: body.expiresAt,
		proofHmacSha256: body.proofHmacSha256,
	};
};

const validateEnrollmentAccepted = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostEnrollmentAcceptedBody | undefined => {
	if (
		!hasExactKeys(body, [
			"hostId",
			"gatewayId",
			"hostPublicKeyId",
			"allowedCapabilities",
			"enrolledAt",
		]) ||
		!isIdentifier(body.hostId) ||
		!isIdentifier(body.gatewayId) ||
		!isBase64Url(body.hostPublicKeyId, 32, 32) ||
		!isIsoTimestamp(body.enrolledAt)
	) {
		return undefined;
	}
	const allowedCapabilities = parseCapabilities(body.allowedCapabilities);
	if (allowedCapabilities === undefined) {
		return undefined;
	}
	return {
		hostId: body.hostId,
		gatewayId: body.gatewayId,
		hostPublicKeyId: body.hostPublicKeyId,
		allowedCapabilities,
		enrolledAt: body.enrolledAt,
	};
};

const validateAuthenticationBegin = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostAuthenticationBeginBody | undefined => {
	if (
		!hasExactKeys(body, ["hostId", "clientNonce"]) ||
		!isIdentifier(body.hostId) ||
		!isBase64Url(body.clientNonce, 16, 64)
	) {
		return undefined;
	}
	return { hostId: body.hostId, clientNonce: body.clientNonce };
};

const validateAuthenticationChallenge = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostAuthenticationChallengeBody | undefined => {
	if (
		!hasExactKeys(body, [
			"challengeId",
			"gatewayId",
			"gatewayCertificateSha256",
			"serverNonce",
			"issuedAt",
			"expiresAt",
		]) ||
		!isIdentifier(body.challengeId) ||
		!isIdentifier(body.gatewayId) ||
		!isBase64Url(body.gatewayCertificateSha256, 32, 32) ||
		!isBase64Url(body.serverNonce, 16, 64) ||
		!isIsoTimestamp(body.issuedAt) ||
		!isIsoTimestamp(body.expiresAt)
	) {
		return undefined;
	}
	return {
		challengeId: body.challengeId,
		gatewayId: body.gatewayId,
		gatewayCertificateSha256: body.gatewayCertificateSha256,
		serverNonce: body.serverNonce,
		issuedAt: body.issuedAt,
		expiresAt: body.expiresAt,
	};
};

const validateAuthenticationResponse = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostAuthenticationResponseBody | undefined => {
	if (
		!hasExactKeys(body, [
			"hostId",
			"challengeId",
			"clientNonce",
			"signatureDer",
		]) ||
		!isIdentifier(body.hostId) ||
		!isIdentifier(body.challengeId) ||
		!isBase64Url(body.clientNonce, 16, 64) ||
		!isBase64Url(body.signatureDer, 64, 80)
	) {
		return undefined;
	}
	return {
		hostId: body.hostId,
		challengeId: body.challengeId,
		clientNonce: body.clientNonce,
		signatureDer: body.signatureDer,
	};
};

const validateAuthenticationAccepted = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostAuthenticationAcceptedBody | undefined => {
	if (
		!hasExactKeys(body, [
			"hostId",
			"connectionId",
			"sessionId",
			"allowedCapabilities",
			"protocol",
			"protocolVersion",
		]) ||
		!isIdentifier(body.hostId) ||
		!isIdentifier(body.connectionId) ||
		!isIdentifier(body.sessionId) ||
		body.protocol !== "twin-voice-host" ||
		body.protocolVersion !== 1
	) {
		return undefined;
	}
	const allowedCapabilities = parseCapabilities(body.allowedCapabilities);
	if (allowedCapabilities === undefined) {
		return undefined;
	}
	return {
		hostId: body.hostId,
		connectionId: body.connectionId,
		sessionId: body.sessionId,
		allowedCapabilities,
		protocol: "twin-voice-host",
		protocolVersion: 1,
	};
};

const validateTransportError = (
	body: Readonly<Record<string, unknown>>,
): VoiceHostTransportErrorBody | undefined => {
	if (
		!hasExactKeys(body, ["code", "message", "retryable"]) ||
		typeof body.code !== "string" ||
		!publicErrorCodeSet.has(body.code) ||
		typeof body.message !== "string" ||
		body.message.length === 0 ||
		body.message.length > 256 ||
		typeof body.retryable !== "boolean"
	) {
		return undefined;
	}
	const code = body.code;
	if (!isVoiceHostTransportPublicErrorCode(code)) {
		return undefined;
	}
	return { code, message: body.message, retryable: body.retryable };
};

const isVoiceHostTransportPublicErrorCode = (
	value: string,
): value is VoiceHostTransportPublicErrorCode => publicErrorCodeSet.has(value);

export const validateVoiceHostTransportControlEnvelope = (
	value: unknown,
): VoiceHostTransportValidationResult => {
	if (
		!isRecord(value) ||
		!hasExactKeys(value, ["family", "version", "type", "requestId", "body"])
	) {
		return invalid(
			"MALFORMED_CONTROL_ENVELOPE",
			"$",
			"Transport control frame must be an exact JSON object.",
		);
	}
	if (
		value.family !== TWIN_VOICE_HOST_TRANSPORT_FAMILY ||
		value.version !== TWIN_VOICE_HOST_TRANSPORT_VERSION
	) {
		return invalid(
			"UNSUPPORTED_TRANSPORT",
			"$.version",
			"Unsupported Twin Voice Host transport family or version.",
		);
	}
	if (!isIdentifier(value.requestId) || !isRecord(value.body)) {
		return invalid(
			"MALFORMED_CONTROL_ENVELOPE",
			"$",
			"Transport control request identity or body is invalid.",
		);
	}

	const requestId = value.requestId;
	const body = value.body;
	switch (value.type) {
		case "transport.enrollment.request": {
			const parsed = validateEnrollmentRequest(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Enrollment request is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		case "transport.enrollment.accepted": {
			const parsed = validateEnrollmentAccepted(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Enrollment acceptance is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		case "transport.authentication.begin": {
			const parsed = validateAuthenticationBegin(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Authentication start is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		case "transport.authentication.challenge": {
			const parsed = validateAuthenticationChallenge(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Authentication challenge is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		case "transport.authentication.response": {
			const parsed = validateAuthenticationResponse(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Authentication response is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		case "transport.authentication.accepted": {
			const parsed = validateAuthenticationAccepted(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Authentication acceptance is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		case "transport.error": {
			const parsed = validateTransportError(body);
			return parsed === undefined
				? invalid(
						"INVALID_CONTROL_BODY",
						"$.body",
						"Transport error body is invalid.",
					)
				: {
						ok: true,
						envelope: {
							family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
							version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
							type: value.type,
							requestId,
							body: parsed,
						},
					};
		}
		default:
			return invalid(
				"UNSUPPORTED_TRANSPORT",
				"$.type",
				"Unknown Twin Voice Host transport control type.",
			);
	}
};

export const parseVoiceHostTransportControlEnvelope = (
	serialized: string,
): VoiceHostTransportValidationResult => {
	try {
		return validateVoiceHostTransportControlEnvelope(JSON.parse(serialized));
	} catch (cause) {
		return invalid(
			"MALFORMED_CONTROL_ENVELOPE",
			"$",
			cause instanceof Error
				? cause.message
				: "Transport control JSON could not be decoded.",
		);
	}
};
