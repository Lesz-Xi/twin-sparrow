import { createHash } from "node:crypto";

export const NATIVE_ARTIFACT_LIMITS = {
	sourceBytes: 128 * 1024,
	storeBytes: 128 * 1024 * 1024,
	artifacts: 512,
	revisions: 128,
} as const;

export interface ArtifactOrigin {
	readonly sessionId: string | null;
	readonly entryId: string | null;
}
export interface NativeArtifact {
	readonly version: 1;
	readonly id: string;
	readonly title: string;
	readonly format: "html";
	readonly project: string;
	readonly origin: ArtifactOrigin;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly head: string;
	readonly revisions: readonly string[];
	readonly totalBytes: number;
}
export interface ArtifactRevision {
	readonly version: 1;
	readonly artifactId: string;
	readonly id: string;
	readonly parent: string | null;
	readonly createdAt: string;
	readonly origin: ArtifactOrigin;
	readonly bytes: number;
	readonly digest: string;
}
export interface SavedArtifact {
	readonly artifact: NativeArtifact;
	readonly revision: ArtifactRevision;
	readonly source: string;
}
export interface NativeArtifactReference {
	readonly artifactId: string;
	readonly revisionId: string;
	readonly digest: string;
}
export const sourceDigest = (source: string): string =>
	createHash("sha256").update(source, "utf8").digest("hex");
export function artifactId(value: string): string {
	if (
		!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
			value,
		)
	)
		throw new Error("Invalid native artifact or revision ID.");
	return value;
}
export function isArtifactControl(character: string): boolean {
	const code = character.charCodeAt(0);
	return (
		code < 32 ||
		(code >= 127 && code <= 159) ||
		(code >= 0x202a && code <= 0x202e) ||
		(code >= 0x2066 && code <= 0x2069)
	);
}

/** Shared by creation and context admission; no terminal controls or credential-like payloads. */
export function validateArtifactSource(source: string): void {
	if (
		!source.trim() ||
		Buffer.byteLength(source, "utf8") > NATIVE_ARTIFACT_LIMITS.sourceBytes
	)
		throw new Error(
			"Artifact source must be nonempty UTF-8 text, at most 128 KiB. No truncation.",
		);
	if (
		new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
			Buffer.from(source),
		) !== source
	)
		throw new Error("Artifact source must be valid UTF-8.");
	if (
		Array.from(source).some(
			(character) =>
				character !== "\t" &&
				character !== "\n" &&
				character !== "\r" &&
				isArtifactControl(character),
		)
	)
		throw new Error("Terminal controls are not admitted in artifact source.");
	if (
		/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\b(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*["']?[^\s"']{8,}/i.test(
			source,
		)
	)
		throw new Error(
			"Possible credential content. Save a redacted artifact instead.",
		);
}
export function artifactTitle(title: string): string {
	if (
		!title.trim() ||
		title.length > 160 ||
		Array.from(title).some(isArtifactControl)
	)
		throw new Error(
			"Artifact title must be 1–160 characters without controls.",
		);
	return title.trim();
}
