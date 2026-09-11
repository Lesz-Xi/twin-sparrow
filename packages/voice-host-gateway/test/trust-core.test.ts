import { createPrivateKey, sign } from "node:crypto";
import type { ConversationAdapterCapability } from "@twin-sparrow/conversation-kernel";
import { describe, expect, it } from "vitest";
import {
	createVoiceHostAuthenticationTranscript,
	createVoiceHostEnrollmentProof,
	createVoiceHostEnrollmentTranscript,
	DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
	decodeVoiceHostBase64Url,
	InMemoryVoiceHostAuditLog,
	type VoiceHostEnrollmentRequestBody,
	type VoiceHostGatewayLimits,
	type VoiceHostPairingPayload,
	type VoiceHostTrustClock,
	VoiceHostTrustCore,
} from "../src/index.js";
import fixture from "./fixtures/cross-runtime.json" with { type: "json" };

class MutableClock implements VoiceHostTrustClock {
	#now: Date;

	constructor(initial: string) {
		this.#now = new Date(initial);
	}

	now(): Date {
		return new Date(this.#now);
	}

	advance(milliseconds: number): void {
		this.#now = new Date(this.#now.getTime() + milliseconds);
	}
}

const deterministicRandom = (): ((byteLength: number) => Uint8Array) => {
	let generation = 1;
	return (byteLength) => {
		const value = Buffer.alloc(byteLength, generation);
		generation = generation === 255 ? 1 : generation + 1;
		return value;
	};
};

const requestedCapabilities = [
	"text-output",
	"audio-output",
	"interruptions",
	"session-replay",
] as const satisfies readonly ConversationAdapterCapability[];

const createCore = (input: {
	readonly clock: MutableClock;
	readonly auditLog?: InMemoryVoiceHostAuditLog;
	readonly sessionId?: string;
	readonly limits?: VoiceHostGatewayLimits;
}): VoiceHostTrustCore =>
	new VoiceHostTrustCore({
		gatewayId: "gateway:test",
		endpoint: "wss://chief-mac.local:7443/voice-host",
		gatewayCertificateSha256: fixture.gatewayCertificateSha256,
		clock: input.clock,
		...(input.auditLog === undefined ? {} : { auditLog: input.auditLog }),
		random: deterministicRandom(),
		sessionResolver: () => input.sessionId ?? "session:voice-1",
		...(input.limits === undefined ? {} : { limits: input.limits }),
	});

const createEnrollmentRequest = (
	pairing: VoiceHostPairingPayload,
	capabilities: readonly ConversationAdapterCapability[] = requestedCapabilities,
): VoiceHostEnrollmentRequestBody => {
	const enrollmentSecret = decodeVoiceHostBase64Url(pairing.enrollmentSecret, {
		minimumBytes: 32,
		maximumBytes: 32,
	});
	if (enrollmentSecret === undefined) {
		throw new Error("Test pairing secret is invalid.");
	}
	const base = {
		enrollmentId: pairing.enrollmentId,
		gatewayId: pairing.gatewayId,
		gatewayCertificateSha256: pairing.gatewayCertificateSha256,
		clientNonce: fixture.clientNonce,
		hostLabel: "Chief iPhone",
		hostKind: "mobile" as const,
		requestedCapabilities: capabilities,
		hostPublicKeySpki: fixture.publicKeySpki,
		expiresAt: pairing.expiresAt,
	};
	const transcript = createVoiceHostEnrollmentTranscript(base);
	return {
		...base,
		proofHmacSha256: createVoiceHostEnrollmentProof({
			enrollmentSecret,
			transcript,
		}),
	};
};

const authenticate = (
	core: VoiceHostTrustCore,
	hostId: string,
): {
	readonly response: {
		readonly hostId: string;
		readonly challengeId: string;
		readonly clientNonce: string;
		readonly signatureDer: string;
	};
	readonly accepted: ReturnType<VoiceHostTrustCore["completeAuthentication"]>;
} => {
	const begun = core.beginAuthentication({
		hostId,
		clientNonce: fixture.clientNonce,
	});
	if (begun.ok === false) {
		throw new Error(`Authentication start failed: ${begun.error.code}`);
	}
	const transcript = createVoiceHostAuthenticationTranscript({
		gatewayId: begun.value.gatewayId,
		gatewayCertificateSha256: begun.value.gatewayCertificateSha256,
		hostId,
		challengeId: begun.value.challengeId,
		clientNonce: fixture.clientNonce,
		serverNonce: begun.value.serverNonce,
		issuedAt: begun.value.issuedAt,
		expiresAt: begun.value.expiresAt,
	});
	const privateKey = createPrivateKey({
		key: Buffer.from(fixture.privateKeyPkcs8, "base64url"),
		format: "der",
		type: "pkcs8",
	});
	const response = {
		hostId,
		challengeId: begun.value.challengeId,
		clientNonce: fixture.clientNonce,
		signatureDer: sign("sha256", transcript, {
			key: privateKey,
			dsaEncoding: "der",
		}).toString("base64url"),
	};
	return { response, accepted: core.completeAuthentication(response) };
};

describe("VoiceHostTrustCore", () => {
	it("enrolls once, authenticates a fresh connection, binds one session, and revokes", () => {
		const clock = new MutableClock("2026-09-01T00:00:00.000Z");
		const auditLog = new InMemoryVoiceHostAuditLog();
		const core = createCore({ clock, auditLog });
		const pairing = core.openEnrollment({ hostKind: "mobile" });
		const enrollmentRequest = createEnrollmentRequest(pairing);
		const enrolled = core.completeEnrollment(enrollmentRequest);
		expect(enrolled.ok).toBe(true);
		if (!enrolled.ok) return;
		expect(core.completeEnrollment(enrollmentRequest)).toMatchObject({
			ok: false,
			error: { code: "ENROLLMENT_CLOSED" },
		});

		const { response, accepted } = authenticate(core, enrolled.value.hostId);
		expect(accepted).toMatchObject({
			ok: true,
			value: {
				hostId: enrolled.value.hostId,
				sessionId: "session:voice-1",
				protocol: "twin-voice-host",
				protocolVersion: 1,
			},
		});
		if (!accepted.ok) return;
		expect(core.completeAuthentication(response)).toMatchObject({
			ok: false,
			error: { code: "AUTHENTICATION_REJECTED" },
		});
		expect(
			core.validateBinding({
				hostId: enrolled.value.hostId,
				connectionId: accepted.value.connectionId,
				sessionId: accepted.value.sessionId,
				requiredCapability: "audio-output",
			}),
		).toMatchObject({ ok: true });
		expect(
			core.validateBinding({
				hostId: enrolled.value.hostId,
				connectionId: accepted.value.connectionId,
				sessionId: "session:other",
			}),
		).toMatchObject({
			ok: false,
			error: { code: "AUTHENTICATION_REJECTED" },
		});

		expect(
			core.revokeHost({
				hostId: enrolled.value.hostId,
				reason: "operator-requested",
			}),
		).toMatchObject({ ok: true, value: { revokedAt: expect.any(String) } });
		expect(
			core.validateBinding({
				hostId: enrolled.value.hostId,
				connectionId: accepted.value.connectionId,
				sessionId: accepted.value.sessionId,
			}),
		).toMatchObject({
			ok: false,
			error: { code: "AUTHENTICATION_REJECTED" },
		});
		expect(
			core.beginAuthentication({
				hostId: enrolled.value.hostId,
				clientNonce: fixture.clientNonce,
			}),
		).toMatchObject({ ok: false, error: { code: "HOST_REVOKED" } });

		const auditJson = JSON.stringify(auditLog.list());
		expect(auditJson).not.toContain(pairing.enrollmentSecret);
		expect(auditJson).not.toContain(response.signatureDer);
		expect(auditJson).not.toContain(fixture.publicKeySpki);
		expect(auditJson).not.toContain(fixture.privateKeyRaw);
	});

	it("rejects capability escalation without consuming a valid second attempt", () => {
		const clock = new MutableClock("2026-09-01T00:00:00.000Z");
		const core = createCore({ clock });
		const pairing = core.openEnrollment({
			hostKind: "mobile",
			allowedCapabilities: ["audio-output", "interruptions"],
		});
		const escalated = createEnrollmentRequest(pairing, [
			"audio-output",
			"audio-input",
		]);
		expect(core.completeEnrollment(escalated)).toMatchObject({
			ok: false,
			error: { code: "ENROLLMENT_REJECTED" },
		});
		const valid = createEnrollmentRequest(pairing, [
			"audio-output",
			"interruptions",
		]);
		expect(core.completeEnrollment(valid)).toMatchObject({ ok: true });
	});

	it("expires enrollment and consumes an authentication challenge after one failed attempt", () => {
		const clock = new MutableClock("2026-09-01T00:00:00.000Z");
		const core = createCore({ clock });
		const expiredPairing = core.openEnrollment({ hostKind: "mobile" });
		const expiredRequest = createEnrollmentRequest(expiredPairing);
		clock.advance(2 * 60_000);
		expect(core.completeEnrollment(expiredRequest)).toMatchObject({
			ok: false,
			error: { code: "ENROLLMENT_EXPIRED" },
		});

		const pairing = core.openEnrollment({ hostKind: "mobile" });
		const enrolled = core.completeEnrollment(createEnrollmentRequest(pairing));
		if (!enrolled.ok) throw new Error("Test enrollment failed.");
		const begun = core.beginAuthentication({
			hostId: enrolled.value.hostId,
			clientNonce: fixture.clientNonce,
		});
		if (!begun.ok) throw new Error("Test authentication start failed.");
		const invalidResponse = {
			hostId: enrolled.value.hostId,
			challengeId: begun.value.challengeId,
			clientNonce: fixture.clientNonce,
			signatureDer: fixture.signatureDer,
		};
		expect(core.completeAuthentication(invalidResponse)).toMatchObject({
			ok: false,
			error: { code: "AUTHENTICATION_REJECTED" },
		});
		expect(core.completeAuthentication(invalidResponse)).toMatchObject({
			ok: false,
			error: { code: "AUTHENTICATION_REJECTED" },
		});
	});

	it("rate limits repeated authentication starts and exposes no secret state in snapshots", () => {
		const clock = new MutableClock("2026-09-01T00:00:00.000Z");
		const core = createCore({ clock });
		const pairing = core.openEnrollment({ hostKind: "mobile" });
		const enrolled = core.completeEnrollment(createEnrollmentRequest(pairing));
		if (!enrolled.ok) throw new Error("Test enrollment failed.");
		for (let attempt = 0; attempt < 5; attempt += 1) {
			expect(
				core.beginAuthentication({
					hostId: enrolled.value.hostId,
					clientNonce: fixture.clientNonce,
				}),
			).toMatchObject({ ok: true });
		}
		expect(
			core.beginAuthentication({
				hostId: enrolled.value.hostId,
				clientNonce: fixture.clientNonce,
			}),
		).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
		const snapshotJson = JSON.stringify(core.snapshot());
		expect(snapshotJson).not.toContain(pairing.enrollmentSecret);
		expect(snapshotJson).not.toContain(fixture.privateKeyRaw);
	});

	it("bounds concurrent unconsumed authentication challenges", () => {
		const clock = new MutableClock("2026-09-01T00:00:00.000Z");
		const core = createCore({
			clock,
			limits: {
				...DEFAULT_VOICE_HOST_GATEWAY_LIMITS,
				pendingAuthenticationChallenges: 1,
			},
		});
		const pairing = core.openEnrollment({ hostKind: "mobile" });
		const enrolled = core.completeEnrollment(createEnrollmentRequest(pairing));
		if (!enrolled.ok) throw new Error("Test enrollment failed.");
		expect(
			core.beginAuthentication(
				{
					hostId: enrolled.value.hostId,
					clientNonce: fixture.clientNonce,
				},
				"192.168.1.2",
			),
		).toMatchObject({ ok: true });
		expect(
			core.beginAuthentication(
				{
					hostId: enrolled.value.hostId,
					clientNonce: fixture.clientNonce,
				},
				"192.168.1.3",
			),
		).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
		expect(core.snapshot().pendingChallengeCount).toBe(1);
	});
});
