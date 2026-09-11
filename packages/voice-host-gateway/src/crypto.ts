import {
	createHash,
	createHmac,
	createPublicKey,
	type KeyObject,
	timingSafeEqual,
	verify,
} from "node:crypto";

const P256_NAMED_CURVES = new Set(["prime256v1", "P-256"]);

const decodeCanonicalBase64Url = (value: string): Buffer | undefined => {
	if (value.length === 0 || !/^[A-Za-z0-9_-]+$/.test(value)) {
		return undefined;
	}
	const decoded = Buffer.from(value, "base64url");
	if (decoded.toString("base64url") !== value) {
		return undefined;
	}
	return decoded;
};

export const decodeVoiceHostBase64Url = (
	value: string,
	bounds: { readonly minimumBytes: number; readonly maximumBytes: number },
): Uint8Array | undefined => {
	const decoded = decodeCanonicalBase64Url(value);
	if (
		decoded === undefined ||
		decoded.byteLength < bounds.minimumBytes ||
		decoded.byteLength > bounds.maximumBytes
	) {
		return undefined;
	}
	return decoded;
};

export const encodeVoiceHostBase64Url = (value: Uint8Array): string =>
	Buffer.from(value).toString("base64url");

export const createVoiceHostEnrollmentProof = (input: {
	readonly enrollmentSecret: Uint8Array;
	readonly transcript: Uint8Array;
}): string => {
	if (input.enrollmentSecret.byteLength !== 32) {
		throw new RangeError("Voice host enrollment secret must contain 32 bytes.");
	}
	return createHmac("sha256", input.enrollmentSecret)
		.update(input.transcript)
		.digest("base64url");
};

export const verifyVoiceHostEnrollmentProof = (input: {
	readonly enrollmentSecret: Uint8Array;
	readonly transcript: Uint8Array;
	readonly proofHmacSha256: string;
}): boolean => {
	const supplied = decodeVoiceHostBase64Url(input.proofHmacSha256, {
		minimumBytes: 32,
		maximumBytes: 32,
	});
	if (supplied === undefined) {
		return false;
	}
	const expected = Buffer.from(
		createVoiceHostEnrollmentProof({
			enrollmentSecret: input.enrollmentSecret,
			transcript: input.transcript,
		}),
		"base64url",
	);
	return timingSafeEqual(expected, supplied);
};

export const importVoiceHostP256PublicKey = (
	hostPublicKeySpki: string,
): KeyObject | undefined => {
	const der = decodeVoiceHostBase64Url(hostPublicKeySpki, {
		minimumBytes: 80,
		maximumBytes: 256,
	});
	if (der === undefined) {
		return undefined;
	}
	try {
		const key = createPublicKey({
			key: Buffer.from(der),
			format: "der",
			type: "spki",
		});
		if (
			key.asymmetricKeyType !== "ec" ||
			!P256_NAMED_CURVES.has(key.asymmetricKeyDetails?.namedCurve ?? "")
		) {
			return undefined;
		}
		return key;
	} catch {
		return undefined;
	}
};

export const createVoiceHostPublicKeyId = (
	hostPublicKeySpki: string,
): string | undefined => {
	const key = importVoiceHostP256PublicKey(hostPublicKeySpki);
	if (key === undefined) {
		return undefined;
	}
	const der = key.export({ format: "der", type: "spki" });
	return createHash("sha256").update(der).digest("base64url");
};

export const verifyVoiceHostAuthenticationSignature = (input: {
	readonly hostPublicKeySpki: string;
	readonly transcript: Uint8Array;
	readonly signatureDer: string;
}): boolean => {
	const key = importVoiceHostP256PublicKey(input.hostPublicKeySpki);
	const signature = decodeVoiceHostBase64Url(input.signatureDer, {
		minimumBytes: 64,
		maximumBytes: 80,
	});
	if (key === undefined || signature === undefined) {
		return false;
	}
	try {
		return verify(
			"sha256",
			input.transcript,
			{ key, dsaEncoding: "der" },
			signature,
		);
	} catch {
		return false;
	}
};
