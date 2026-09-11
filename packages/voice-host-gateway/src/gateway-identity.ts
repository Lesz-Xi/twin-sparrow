import {
	createHash,
	createPrivateKey,
	createPublicKey,
	type KeyObject,
	timingSafeEqual,
	X509Certificate,
} from "node:crypto";
import { isIP } from "node:net";

export type VoiceHostGatewayIdentityMaterial = {
	readonly gatewayId: string;
	readonly endpoint: string;
	readonly certificatePem: string;
	readonly privateKeyPem: string;
};

export interface VoiceHostGatewayIdentityProvider {
	load():
		| VoiceHostGatewayIdentityMaterial
		| Promise<VoiceHostGatewayIdentityMaterial>;
}

export type VoiceHostGatewayPublicIdentity = {
	readonly gatewayId: string;
	readonly endpoint: string;
	readonly certificateSha256: string;
	readonly certificateValidFrom: string;
	readonly certificateValidTo: string;
};

export type ResolvedVoiceHostGatewayIdentity = {
	readonly publicIdentity: VoiceHostGatewayPublicIdentity;
	readonly certificatePem: string;
	readonly privateKeyPem: string;
};

const gatewayIdentifierPattern = /^[A-Za-z0-9._:-]+$/;
const maximumPemBytes = 64 * 1024;

const parseEndpoint = (endpoint: string): URL => {
	let parsed: URL;
	try {
		parsed = new URL(endpoint);
	} catch {
		throw new TypeError("Voice host gateway identity endpoint is invalid.");
	}
	if (
		parsed.protocol !== "wss:" ||
		parsed.username !== "" ||
		parsed.password !== "" ||
		parsed.hash !== "" ||
		parsed.search !== ""
	) {
		throw new TypeError(
			"Voice host gateway identity endpoint must be a credential-free wss URL without query or fragment data.",
		);
	}
	return parsed;
};

const publicKeyDer = (key: KeyObject): Buffer =>
	key.export({ format: "der", type: "spki" });

export const resolveVoiceHostGatewayIdentity = async (input: {
	readonly provider: VoiceHostGatewayIdentityProvider;
	readonly now?: Date;
}): Promise<ResolvedVoiceHostGatewayIdentity> => {
	const material = await input.provider.load();
	if (
		material.gatewayId.length === 0 ||
		material.gatewayId.length > 128 ||
		!gatewayIdentifierPattern.test(material.gatewayId)
	) {
		throw new TypeError(
			"Voice host gateway identity has an invalid gateway ID.",
		);
	}
	const endpoint = parseEndpoint(material.endpoint);
	if (
		Buffer.byteLength(material.certificatePem, "utf8") > maximumPemBytes ||
		Buffer.byteLength(material.privateKeyPem, "utf8") > maximumPemBytes
	) {
		throw new RangeError(
			"Voice host gateway identity PEM material is oversized.",
		);
	}

	let certificate: X509Certificate;
	let privateKey: KeyObject;
	try {
		certificate = new X509Certificate(material.certificatePem);
		privateKey = createPrivateKey(material.privateKeyPem);
	} catch {
		throw new TypeError(
			"Voice host gateway certificate or private key is invalid.",
		);
	}
	const certificateHostMatch =
		isIP(endpoint.hostname) === 0
			? certificate.checkHost(endpoint.hostname)
			: certificate.checkIP(endpoint.hostname);
	if (certificateHostMatch === undefined) {
		throw new TypeError(
			"Voice host gateway certificate does not cover its advertised endpoint host.",
		);
	}

	const certificatePublicKey = publicKeyDer(certificate.publicKey);
	const privatePublicKey = publicKeyDer(createPublicKey(privateKey));
	if (
		certificatePublicKey.byteLength !== privatePublicKey.byteLength ||
		!timingSafeEqual(certificatePublicKey, privatePublicKey)
	) {
		throw new TypeError(
			"Voice host gateway certificate does not match its private key.",
		);
	}

	const now = input.now ?? new Date();
	const nowMs = now.getTime();
	const validFromMs = Date.parse(certificate.validFrom);
	const validToMs = Date.parse(certificate.validTo);
	if (
		!Number.isFinite(nowMs) ||
		!Number.isFinite(validFromMs) ||
		!Number.isFinite(validToMs) ||
		nowMs < validFromMs ||
		nowMs > validToMs
	) {
		throw new RangeError(
			"Voice host gateway certificate is not valid at the configured server time.",
		);
	}

	return {
		publicIdentity: {
			gatewayId: material.gatewayId,
			endpoint: material.endpoint,
			certificateSha256: createHash("sha256")
				.update(certificate.raw)
				.digest("base64url"),
			certificateValidFrom: new Date(validFromMs).toISOString(),
			certificateValidTo: new Date(validToMs).toISOString(),
		},
		certificatePem: material.certificatePem,
		privateKeyPem: material.privateKeyPem,
	};
};
