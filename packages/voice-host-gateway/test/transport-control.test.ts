import { describe, expect, it } from "vitest";
import {
	parseVoiceHostTransportControlEnvelope,
	TWIN_VOICE_HOST_TRANSPORT_FAMILY,
	TWIN_VOICE_HOST_TRANSPORT_VERSION,
	validateVoiceHostTransportControlEnvelope,
} from "../src/index.js";
import fixture from "./fixtures/cross-runtime.json" with { type: "json" };

const validEnrollmentEnvelope = () => ({
	family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
	version: TWIN_VOICE_HOST_TRANSPORT_VERSION,
	type: "transport.enrollment.request",
	requestId: "request:enrollment-1",
	body: {
		...fixture.enrollment,
		proofHmacSha256: fixture.enrollmentProofHmacSha256,
	},
});

describe("voice host transport-control validation", () => {
	it("validates an exact enrollment request from unknown input", () => {
		const result = validateVoiceHostTransportControlEnvelope(
			validEnrollmentEnvelope(),
		);
		expect(result).toMatchObject({
			ok: true,
			envelope: {
				type: "transport.enrollment.request",
				requestId: "request:enrollment-1",
			},
		});
	});

	it("rejects unknown outer and body fields", () => {
		expect(
			validateVoiceHostTransportControlEnvelope({
				...validEnrollmentEnvelope(),
				credential: fixture.enrollmentSecret,
			}),
		).toMatchObject({
			ok: false,
			issue: { code: "MALFORMED_CONTROL_ENVELOPE" },
		});
		expect(
			validateVoiceHostTransportControlEnvelope({
				...validEnrollmentEnvelope(),
				body: {
					...validEnrollmentEnvelope().body,
					unexpected: true,
				},
			}),
		).toMatchObject({
			ok: false,
			issue: { code: "INVALID_CONTROL_BODY" },
		});
	});

	it("rejects malformed binary witnesses and duplicate capabilities", () => {
		expect(
			validateVoiceHostTransportControlEnvelope({
				...validEnrollmentEnvelope(),
				body: {
					...validEnrollmentEnvelope().body,
					gatewayCertificateSha256: "not-base64url!",
				},
			}),
		).toMatchObject({ ok: false });
		expect(
			validateVoiceHostTransportControlEnvelope({
				...validEnrollmentEnvelope(),
				body: {
					...validEnrollmentEnvelope().body,
					requestedCapabilities: ["audio-output", "audio-output"],
				},
			}),
		).toMatchObject({ ok: false });
	});

	it("validates authentication challenge, response, acceptance, and public error", () => {
		const envelopes = [
			{
				family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
				version: 1,
				type: "transport.authentication.challenge",
				requestId: "request:challenge",
				body: {
					challengeId: fixture.authentication.challengeId,
					gatewayId: fixture.authentication.gatewayId,
					gatewayCertificateSha256:
						fixture.authentication.gatewayCertificateSha256,
					serverNonce: fixture.authentication.serverNonce,
					issuedAt: fixture.authentication.issuedAt,
					expiresAt: fixture.authentication.expiresAt,
				},
			},
			{
				family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
				version: 1,
				type: "transport.authentication.response",
				requestId: "request:response",
				body: {
					hostId: fixture.authentication.hostId,
					challengeId: fixture.authentication.challengeId,
					clientNonce: fixture.authentication.clientNonce,
					signatureDer: fixture.signatureDer,
				},
			},
			{
				family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
				version: 1,
				type: "transport.authentication.accepted",
				requestId: "request:accepted",
				body: {
					hostId: fixture.authentication.hostId,
					connectionId: "connection:fixture",
					sessionId: "session:fixture",
					allowedCapabilities: ["audio-output"],
					protocol: "twin-voice-host",
					protocolVersion: 1,
				},
			},
			{
				family: TWIN_VOICE_HOST_TRANSPORT_FAMILY,
				version: 1,
				type: "transport.error",
				requestId: "request:error",
				body: {
					code: "HOST_REVOKED",
					message: "Voice host has been revoked.",
					retryable: false,
				},
			},
		];
		for (const envelope of envelopes) {
			expect(validateVoiceHostTransportControlEnvelope(envelope).ok).toBe(true);
		}
	});

	it("parses JSON without treating malformed JSON as a protocol event", () => {
		expect(
			parseVoiceHostTransportControlEnvelope(
				JSON.stringify(validEnrollmentEnvelope()),
			).ok,
		).toBe(true);
		expect(parseVoiceHostTransportControlEnvelope("{broken")).toMatchObject({
			ok: false,
			issue: { code: "MALFORMED_CONTROL_ENVELOPE" },
		});
	});
});
