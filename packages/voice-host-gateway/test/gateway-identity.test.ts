import { createHash, createPrivateKey, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	resolveVoiceHostGatewayIdentity,
	type VoiceHostGatewayIdentityMaterial,
	type VoiceHostGatewayIdentityProvider,
	validateVoiceHostGatewayBind,
} from "../src/index.js";
import fixture from "./fixtures/cross-runtime.json" with { type: "json" };

const certificatePem = readFileSync(
	new URL("./fixtures/gateway-test-cert.pem", import.meta.url),
	"utf8",
);
const privateKeyPem = readFileSync(
	new URL("./fixtures/gateway-test-key.pem", import.meta.url),
	"utf8",
);

class StaticIdentityProvider implements VoiceHostGatewayIdentityProvider {
	readonly #material: VoiceHostGatewayIdentityMaterial;

	constructor(material: VoiceHostGatewayIdentityMaterial) {
		this.#material = material;
	}

	load(): VoiceHostGatewayIdentityMaterial {
		return this.#material;
	}
}

const material = (
	overrides: Partial<VoiceHostGatewayIdentityMaterial> = {},
): VoiceHostGatewayIdentityMaterial => ({
	gatewayId: "gateway:test",
	endpoint: "wss://localhost/voice-host",
	certificatePem,
	privateKeyPem,
	...overrides,
});

describe("gateway identity", () => {
	it("derives the exact leaf pin and exposes only public identity metadata", async () => {
		const resolved = await resolveVoiceHostGatewayIdentity({
			provider: new StaticIdentityProvider(material()),
			now: new Date("2026-09-02T00:00:00.000Z"),
		});
		const expectedPin = createHash("sha256")
			.update(new X509Certificate(certificatePem).raw)
			.digest("base64url");
		expect(resolved.publicIdentity).toMatchObject({
			gatewayId: "gateway:test",
			endpoint: "wss://localhost/voice-host",
			certificateSha256: expectedPin,
		});
		const publicJson = JSON.stringify(resolved.publicIdentity);
		expect(publicJson).not.toContain(privateKeyPem);
		expect(publicJson).not.toContain("PRIVATE KEY");
	});

	it("rejects mismatched, invalid-time, or credential-bearing identity material", async () => {
		const mismatchedKey = createPrivateKey({
			key: Buffer.from(fixture.privateKeyPkcs8, "base64url"),
			format: "der",
			type: "pkcs8",
		})
			.export({ format: "pem", type: "pkcs8" })
			.toString();
		await expect(
			resolveVoiceHostGatewayIdentity({
				provider: new StaticIdentityProvider(
					material({ privateKeyPem: mismatchedKey }),
				),
				now: new Date("2026-09-02T00:00:00.000Z"),
			}),
		).rejects.toThrow("does not match");
		await expect(
			resolveVoiceHostGatewayIdentity({
				provider: new StaticIdentityProvider(material()),
				now: new Date("2020-01-01T00:00:00.000Z"),
			}),
		).rejects.toThrow("not valid");
		await expect(
			resolveVoiceHostGatewayIdentity({
				provider: new StaticIdentityProvider(
					material({ endpoint: "wss://user:secret@localhost/voice-host" }),
				),
				now: new Date("2026-09-02T00:00:00.000Z"),
			}),
		).rejects.toThrow("credential-free");
		await expect(
			resolveVoiceHostGatewayIdentity({
				provider: new StaticIdentityProvider(
					material({ endpoint: "wss://192.168.1.50/voice-host" }),
				),
				now: new Date("2026-09-02T00:00:00.000Z"),
			}),
		).rejects.toThrow("does not cover");
	});

	it("accepts only explicit private, loopback, or link-local bind addresses", () => {
		expect(() =>
			validateVoiceHostGatewayBind({ host: "127.0.0.1", port: 7443 }),
		).not.toThrow();
		expect(() =>
			validateVoiceHostGatewayBind({ host: "192.168.1.20", port: 7443 }),
		).not.toThrow();
		expect(() =>
			validateVoiceHostGatewayBind({ host: "::1", port: 7443 }),
		).not.toThrow();
		expect(() =>
			validateVoiceHostGatewayBind({ host: "0.0.0.0", port: 7443 }),
		).toThrow("explicit private");
		expect(() =>
			validateVoiceHostGatewayBind({ host: "8.8.8.8", port: 7443 }),
		).toThrow("explicit private");
		expect(() =>
			validateVoiceHostGatewayBind({ host: "localhost", port: 7443 }),
		).toThrow("explicit private");
		expect(() =>
			validateVoiceHostGatewayBind({ host: "127.0.0.1", port: 0 }),
		).toThrow("non-zero");
	});
});
