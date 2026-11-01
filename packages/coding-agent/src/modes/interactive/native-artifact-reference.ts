import type { NativeArtifactStore } from "../../core/native-artifacts/store.js";
import type { NativeArtifactReference } from "../../core/native-artifacts/types.js";
import {
	APERTURE_LIMITS,
	type ApertureSource,
} from "./context-aperture-files.js";

/** ID-bound admission only: never opens an arbitrary .twin-sparrow path. */
export async function admitNativeArtifact(
	store: NativeArtifactStore,
	reference: NativeArtifactReference,
	kept: readonly ApertureSource[],
): Promise<readonly ApertureSource[]> {
	const saved = await store.read(reference.artifactId, reference.revisionId);
	if (saved.revision.digest !== reference.digest)
		throw new Error("Artifact revision digest changed. Nothing attached.");
	const key = `native-artifact:${saved.artifact.id}@${saved.revision.id}`;
	if (kept.some((source) => source.path === key)) return kept;
	const text = kept.filter((source) => source.kind === "text");
	if (
		text.length >= APERTURE_LIMITS.files ||
		text.reduce((n, source) => n + source.bytes, 0) + saved.revision.bytes >
			APERTURE_LIMITS.totalBytes
	)
		throw new Error(
			"Combined reference count or byte budget exceeded. No silent truncation.",
		);
	return [
		...kept,
		{
			kind: "text",
			mediaType: "text",
			path: key,
			locality: "outside workspace",
			bytes: saved.revision.bytes,
			modified: Date.parse(saved.revision.createdAt),
			inode: 0,
			device: 0,
			digest: saved.revision.digest,
			scope: "current-turn",
			text: saved.source,
			nativeArtifact: {
				...reference,
				title: saved.artifact.title,
				project: saved.artifact.project,
				revision: saved.artifact.revisions.indexOf(saved.revision.id) + 1,
				newerAvailable: saved.artifact.head !== saved.revision.id,
			},
		},
	];
}
export async function verifyNativeArtifactSources(
	store: NativeArtifactStore,
	sources: readonly ApertureSource[],
): Promise<void> {
	for (const source of sources) {
		if (!source.nativeArtifact) continue;
		const saved = await store.read(
			source.nativeArtifact.artifactId,
			source.nativeArtifact.revisionId,
		);
		if (
			saved.revision.digest !== source.digest ||
			source.kind !== "text" ||
			saved.source !== source.text
		)
			throw new Error(
				"Saved artifact revision no longer matches the staged snapshot. Draft retained.",
			);
	}
}
