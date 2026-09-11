import { createPrivateKey, sign } from "node:crypto";
import type { ConversationAdapterCapability } from "@twin-sparrow/conversation-kernel";
import { describe, expect, it } from "vitest";
import {
	createVoiceHostAuthenticationTranscript,
	createVoiceHostEnrollmentProof,
	createVoiceHostEnrollmentTranscript,
	createVoiceHostPublicKeyId,
	decodeVoiceHostBase64Url,
	verifyVoiceHostAuthenticationSignature,
	verifyVoiceHostEnrollmentProof,
} from "../src/index.js";
import fixture from "./fixtures/cross-runtime.json" with { type: "json" };

const fixtureCapabilities = [
	"audio-output",
	"interruptions",
	"session-replay",
	"text-output",
] as const satisfies readonly ConversationAdapterCapability[];

const enrollmentTranscript = (): Uint8Array =>
	createVoiceHostEnrollmentTranscript({
		gatewayId: fixture.enrollment.gatewayId,
		gatewayCertificateSha256: fixture.enrollment.gatewayCertificateSha256,
		enrollmentId: fixture.enrollment.enrollmentId,
		clientNonce: fixture.enrollment.clientNonce,
		hostLabel: fixture.enrollment.hostLabel,
		hostKind: "mobile",
		requestedCapabilities: fixtureCapabilities,
		hostPublicKeySpki: fixture.enrollment.hostPublicKeySpki,
		expiresAt: fixture.enrollment.expiresAt,
	});

const authenticationTranscript = (): Uint8Array =>
	createVoiceHostAuthenticationTranscript({
		gatewayId: fixture.authentication.gatewayId,
		gatewayCertificateSha256: fixture.authentication.gatewayCertificateSha256,
		hostId: fixture.authentication.hostId,
		challengeId: fixture.authentication.challengeId,
		clientNonce: fixture.authentication.clientNonce,
		serverNonce: fixture.authentication.serverNonce,
		issuedAt: fixture.authentication.issuedAt,
		expiresAt: fixture.authentication.expiresAt,
	});

describe("M3.8 canonical cryptographic fixtures", () => {
	it("reproduces the byte-stable enrollment transcript and HMAC", () => {
		const transcript = enrollmentTranscript();
		expect(Buffer.from(transcript).toString("utf8")).toBe(
			fixture.enrollmentTranscriptUtf8,
		);
		expect(Buffer.from(transcript).toString("base64url")).toBe(
			fixture.enrollmentTranscriptBase64Url,
		);
		const enrollmentSecret = decodeVoiceHostBase64Url(
			fixture.enrollmentSecret,
			{ minimumBytes: 32, maximumBytes: 32 },
		);
		expect(enrollmentSecret).toBeDefined();
		if (enrollmentSecret === undefined) return;
		expect(
			createVoiceHostEnrollmentProof({ enrollmentSecret, transcript }),
		).toBe(fixture.enrollmentProofHmacSha256);
		expect(
			verifyVoiceHostEnrollmentProof({
				enrollmentSecret,
				transcript,
				proofHmacSha256: fixture.enrollmentProofHmacSha256,
			}),
		).toBe(true);
		expect(
			verifyVoiceHostEnrollmentProof({
				enrollmentSecret,
				transcript: Buffer.from(`${Buffer.from(transcript).toString("utf8")}x`),
				proofHmacSha256: fixture.enrollmentProofHmacSha256,
			}),
		).toBe(false);
	});

	it("reproduces authentication bytes and verifies the fixed DER signature", () => {
		const transcript = authenticationTranscript();
		expect(Buffer.from(transcript).toString("utf8")).toBe(
			fixture.authenticationTranscriptUtf8,
		);
		expect(Buffer.from(transcript).toString("base64url")).toBe(
			fixture.authenticationTranscriptBase64Url,
		);
		expect(
			verifyVoiceHostAuthenticationSignature({
				hostPublicKeySpki: fixture.publicKeySpki,
				transcript,
				signatureDer: fixture.signatureDer,
			}),
		).toBe(true);
		expect(
			verifyVoiceHostAuthenticationSignature({
				hostPublicKeySpki: fixture.publicKeySpki,
				transcript,
				signatureDer: fixture.swiftSignatureDer,
			}),
		).toBe(true);
		expect(
			verifyVoiceHostAuthenticationSignature({
				hostPublicKeySpki: fixture.publicKeySpki,
				transcript: Buffer.from(`${Buffer.from(transcript).toString("utf8")}x`),
				signatureDer: fixture.signatureDer,
			}),
		).toBe(false);
	});

	it("accepts a newly generated DER signature without requiring byte identity", () => {
		const privateKey = createPrivateKey({
			key: Buffer.from(fixture.privateKeyPkcs8, "base64url"),
			format: "der",
			type: "pkcs8",
		});
		const transcript = authenticationTranscript();
		const generatedSignature = sign("sha256", transcript, {
			key: privateKey,
			dsaEncoding: "der",
		}).toString("base64url");
		expect(
			verifyVoiceHostAuthenticationSignature({
				hostPublicKeySpki: fixture.publicKeySpki,
				transcript,
				signatureDer: generatedSignature,
			}),
		).toBe(true);
	});

	it("derives a stable public-key identity and rejects non-P-256 SPKI", () => {
		expect(createVoiceHostPublicKeyId(fixture.publicKeySpki)).toMatch(
			/^[A-Za-z0-9_-]{43}$/,
		);
		expect(
			createVoiceHostPublicKeyId(
				Buffer.from("not-a-public-key").toString("base64url"),
			),
		).toBeUndefined();
	});
});
