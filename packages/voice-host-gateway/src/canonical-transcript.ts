import type { ConversationAdapterCapability } from "@twin-sparrow/conversation-kernel";

export const VOICE_HOST_ENROLLMENT_TRANSCRIPT_DOMAIN = "TVH-ENROLL-1" as const;
export const VOICE_HOST_AUTHENTICATION_TRANSCRIPT_DOMAIN =
	"TVH-AUTH-1" as const;

export type VoiceHostEnrollmentTranscriptInput = {
	readonly gatewayId: string;
	readonly gatewayCertificateSha256: string;
	readonly enrollmentId: string;
	readonly clientNonce: string;
	readonly hostLabel: string;
	readonly hostKind: "desktop" | "mobile";
	readonly requestedCapabilities: readonly ConversationAdapterCapability[];
	readonly hostPublicKeySpki: string;
	readonly expiresAt: string;
};

export type VoiceHostAuthenticationTranscriptInput = {
	readonly gatewayId: string;
	readonly gatewayCertificateSha256: string;
	readonly hostId: string;
	readonly challengeId: string;
	readonly clientNonce: string;
	readonly serverNonce: string;
	readonly issuedAt: string;
	readonly expiresAt: string;
};

const transcriptDomainPattern = /^[A-Z0-9-]+$/;

export const encodeVoiceHostTranscript = (
	domain: string,
	fields: readonly string[],
): Uint8Array => {
	if (!transcriptDomainPattern.test(domain)) {
		throw new TypeError("Voice host transcript domain is invalid.");
	}
	const encodedFields = fields.map((field) =>
		Buffer.from(field, "utf8").toString("base64url"),
	);
	return Buffer.from([domain, ...encodedFields, ""].join("\n"), "utf8");
};

export const sortedVoiceHostCapabilities = (
	capabilities: readonly ConversationAdapterCapability[],
): readonly ConversationAdapterCapability[] =>
	[...new Set(capabilities)].sort((left, right) => left.localeCompare(right));

export const createVoiceHostEnrollmentTranscript = (
	input: VoiceHostEnrollmentTranscriptInput,
): Uint8Array =>
	encodeVoiceHostTranscript(VOICE_HOST_ENROLLMENT_TRANSCRIPT_DOMAIN, [
		input.gatewayId,
		input.gatewayCertificateSha256,
		input.enrollmentId,
		input.clientNonce,
		input.hostLabel,
		input.hostKind,
		sortedVoiceHostCapabilities(input.requestedCapabilities).join(","),
		input.hostPublicKeySpki,
		input.expiresAt,
	]);

export const createVoiceHostAuthenticationTranscript = (
	input: VoiceHostAuthenticationTranscriptInput,
): Uint8Array =>
	encodeVoiceHostTranscript(VOICE_HOST_AUTHENTICATION_TRANSCRIPT_DOMAIN, [
		input.gatewayId,
		input.gatewayCertificateSha256,
		input.hostId,
		input.challengeId,
		input.clientNonce,
		input.serverNonce,
		input.issuedAt,
		input.expiresAt,
	]);
