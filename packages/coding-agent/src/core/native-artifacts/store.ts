import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
	lstat,
	mkdir,
	open,
	readdir,
	realpath,
	rename,
	rm,
} from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { getAgentDir } from "../../config.js";
import {
	type ArtifactOrigin,
	type ArtifactRevision,
	artifactId,
	artifactTitle,
	NATIVE_ARTIFACT_LIMITS,
	type NativeArtifact,
	type SavedArtifact,
	sourceDigest,
	validateArtifactSource,
} from "./types.js";

const id = Type.String({ pattern: "^[a-f0-9-]{36}$" });
const origin = Type.Object(
	{
		sessionId: Type.Union([Type.String({ maxLength: 256 }), Type.Null()]),
		entryId: Type.Union([Type.String({ maxLength: 256 }), Type.Null()]),
	},
	{ additionalProperties: false },
);
const manifestSchema = Type.Object(
	{
		version: Type.Literal(1),
		id,
		title: Type.String({ minLength: 1, maxLength: 160 }),
		format: Type.Literal("html"),
		project: Type.String({ minLength: 1 }),
		origin,
		createdAt: Type.String(),
		updatedAt: Type.String(),
		head: id,
		revisions: Type.Array(id, {
			minItems: 1,
			maxItems: NATIVE_ARTIFACT_LIMITS.revisions,
		}),
		totalBytes: Type.Integer({
			minimum: 1,
			maximum: NATIVE_ARTIFACT_LIMITS.storeBytes,
		}),
	},
	{ additionalProperties: false },
);
const revisionSchema = Type.Object(
	{
		version: Type.Literal(1),
		artifactId: id,
		id,
		parent: Type.Union([id, Type.Null()]),
		createdAt: Type.String(),
		origin,
		bytes: Type.Integer({
			minimum: 1,
			maximum: NATIVE_ARTIFACT_LIMITS.sourceBytes,
		}),
		digest: Type.String({ pattern: "^[a-f0-9]{64}$" }),
	},
	{ additionalProperties: false },
);
const leaseSchema = Type.Object(
	{
		pid: Type.Integer({ minimum: 1 }),
		nonce: id,
	},
	{ additionalProperties: false },
);
const isMissing = (error: unknown): boolean =>
	error instanceof Error && "code" in error && error.code === "ENOENT";
const abort = (signal?: AbortSignal): void => signal?.throwIfAborted();

/** Atomic source + revision commits. The manifest rename is the sole commit boundary. */
export class NativeArtifactStore {
	readonly root: string;
	constructor(agentDir = getAgentDir()) {
		this.root = path.resolve(agentDir, "artifacts", "native");
	}
	private async ensureRoot(): Promise<void> {
		await mkdir(path.dirname(this.root), { recursive: true, mode: 0o700 });
		if ((await lstat(path.dirname(this.root))).isSymbolicLink())
			throw new Error("Artifact store symbolic links are not admitted.");
		await mkdir(this.root, { recursive: true, mode: 0o700 });
		await this.checked(this.root);
	}
	/** Parent directories must stay real directories; the final open is O_NOFOLLOW. */
	private async checked(candidate: string): Promise<void> {
		const relative = path.relative(this.root, candidate);
		if (relative.startsWith("..") || path.isAbsolute(relative))
			throw new Error("Artifact path escapes its store.");
		if ((await lstat(path.dirname(this.root))).isSymbolicLink())
			throw new Error("Artifact store symbolic links are not admitted.");
		let current = this.root;
		for (const segment of ["", ...relative.split(path.sep).filter(Boolean)]) {
			if (segment) current = path.join(current, segment);
			const info = await lstat(current);
			if (info.isSymbolicLink())
				throw new Error("Artifact store symbolic links are not admitted.");
		}
	}
	private async bytes(file: string, limit: number): Promise<Buffer> {
		await this.checked(file);
		const handle = await open(
			file,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			const stat = await handle.stat();
			if (!stat.isFile() || stat.size > limit)
				throw new Error("Invalid or oversized artifact record.");
			const buffer = Buffer.alloc(limit + 1);
			let length = 0;
			while (length < buffer.length) {
				const { bytesRead } = await handle.read(
					buffer,
					length,
					buffer.length - length,
					length,
				);
				if (!bytesRead) break;
				length += bytesRead;
			}
			if (length > limit || length !== stat.size)
				throw new Error("Artifact record changed while reading.");
			return buffer.subarray(0, length);
		} finally {
			await handle.close();
		}
	}
	private async json(file: string): Promise<unknown> {
		return JSON.parse(
			new TextDecoder("utf-8", { fatal: true }).decode(
				await this.bytes(file, 64 * 1024),
			),
		);
	}
	private async durable(file: string, content: string): Promise<void> {
		await this.checked(path.dirname(file));
		const handle = await open(file, "wx", 0o600);
		try {
			await handle.writeFile(content, "utf8");
			await handle.sync();
		} finally {
			await handle.close();
		}
	}
	private async syncDirectory(dir: string): Promise<void> {
		const handle = await open(dir, constants.O_RDONLY);
		try {
			await handle.sync();
		} finally {
			await handle.close();
		}
	}
	async manifest(idValue: string): Promise<NativeArtifact> {
		artifactId(idValue);
		const value = await this.json(
			path.join(this.root, idValue, "manifest.json"),
		);
		if (
			!Value.Check(manifestSchema, value) ||
			value.id !== idValue ||
			value.head !== value.revisions.at(-1) ||
			new Set(value.revisions).size !== value.revisions.length
		)
			throw new Error(
				"Invalid artifact manifest; source has not been deleted.",
			);
		artifactTitle(value.title);
		if (
			!Number.isFinite(Date.parse(value.createdAt)) ||
			!Number.isFinite(Date.parse(value.updatedAt)) ||
			!path.isAbsolute(value.project)
		)
			throw new Error("Invalid artifact date or project provenance.");
		value.revisions.forEach(artifactId);
		return value;
	}
	async list(): Promise<{
		readonly entries: readonly NativeArtifact[];
		readonly issues: readonly string[];
	}> {
		let names: string[];
		try {
			names = await readdir(this.root);
		} catch (error) {
			if (isMissing(error)) return { entries: [], issues: [] };
			throw error;
		}
		const entries: NativeArtifact[] = [];
		const issues: string[] = [];
		for (const name of names
			.filter((n) => /^[a-f0-9-]{36}$/.test(n))
			.slice(0, NATIVE_ARTIFACT_LIMITS.artifacts + 1)) {
			try {
				entries.push(await this.manifest(name));
			} catch {
				issues.push(
					`Artifact ${name}: incomplete or unreadable record; retained for recovery.`,
				);
			}
		}
		return {
			entries: entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
			issues,
		};
	}
	async read(idValue: string, revisionId?: string): Promise<SavedArtifact> {
		const artifact = await this.manifest(idValue);
		const selected = artifactId(revisionId ?? artifact.head);
		if (!artifact.revisions.includes(selected))
			throw new Error("Revision does not belong to this saved artifact.");
		const dir = path.join(this.root, artifact.id, "revisions", selected);
		const revision = await this.json(path.join(dir, "metadata.json"));
		if (
			!Value.Check(revisionSchema, revision) ||
			revision.id !== selected ||
			revision.artifactId !== artifact.id ||
			revision.parent !==
				(artifact.revisions[artifact.revisions.indexOf(selected) - 1] ?? null)
		)
			throw new Error("Invalid artifact revision metadata.");
		const source = new TextDecoder("utf-8", {
			fatal: true,
			ignoreBOM: true,
		}).decode(
			await this.bytes(
				path.join(dir, "source.html"),
				NATIVE_ARTIFACT_LIMITS.sourceBytes,
			),
		);
		validateArtifactSource(source);
		if (
			sourceDigest(source) !== revision.digest ||
			Buffer.byteLength(source) !== revision.bytes
		)
			throw new Error("Artifact source digest mismatch. Nothing attached.");
		return { artifact, revision, source };
	}
	private async locked<T>(
		action: () => Promise<T>,
		signal?: AbortSignal,
	): Promise<T> {
		await this.ensureRoot();
		const nonce = randomUUID();
		const lease = path.join(this.root, `.lease-${nonce}`);
		const lock = path.join(this.root, ".writer");
		await mkdir(lease, { mode: 0o700 });
		let acquired = false;
		try {
			await this.durable(
				path.join(lease, "owner.json"),
				JSON.stringify({ pid: process.pid, nonce }),
			);
			for (let attempt = 0; attempt < 100; attempt++) {
				abort(signal);
				try {
					await rename(lease, lock);
					acquired = true;
					break;
				} catch (error) {
					if (
						!(error instanceof Error) ||
						!("code" in error) ||
						!["EEXIST", "ENOTEMPTY", "EPERM"].includes(String(error.code))
					)
						throw error;
				}
				const owner = await this.json(path.join(lock, "owner.json")).catch(
					() => undefined,
				);
				if (Value.Check(leaseSchema, owner)) {
					let dead = false;
					try {
						process.kill(owner.pid, 0);
					} catch (error) {
						dead =
							error instanceof Error &&
							"code" in error &&
							error.code === "ESRCH";
					}
					if (dead) {
						// Keep a nonempty tombstone. A competing reclaimer cannot move a newer lock over it.
						await rename(
							lock,
							path.join(this.root, `.interrupted-${owner.nonce}`),
						).catch(() => {});
					}
				}
				await delay(10, undefined, { signal });
			}
			if (!acquired)
				throw new Error(
					"Artifact store writer is busy. Source is unchanged; retry after the other writer finishes.",
				);
			return await action();
		} finally {
			// Never recursively remove the shared path: another writer could acquire it
			// between unlinking owner.json and rmdir. Release the nonempty lease atomically.
			if (acquired) await rename(lock, lease);
			await rm(lease, { recursive: true, force: true });
		}
	}
	async save(
		input: {
			readonly cwd: string;
			readonly title?: string;
			readonly source: string;
			readonly artifactId?: string;
			readonly expectedRevision?: string;
			readonly origin: ArtifactOrigin;
		},
		signal?: AbortSignal,
	): Promise<SavedArtifact> {
		validateArtifactSource(input.source);
		if (!Value.Check(origin, input.origin))
			throw new Error("Invalid runtime artifact provenance.");
		if (input.artifactId) artifactId(input.artifactId);
		if (input.expectedRevision) artifactId(input.expectedRevision);
		const project = await realpath(input.cwd);
		return this.locked(async () => {
			const previous = input.artifactId
				? await this.manifest(input.artifactId)
				: undefined;
			if (previous && previous.project !== project)
				throw new Error(
					"Revision belongs to another project. Open that project to revise it.",
				);
			if (previous && previous.head !== input.expectedRevision)
				throw new Error(
					"Artifact revision conflict. Read the latest revision before revising.",
				);
			if (previous) await this.read(previous.id, previous.head);
			if (!previous && input.expectedRevision)
				throw new Error("A new artifact cannot have an expected revision.");
			const title = artifactTitle(input.title ?? previous?.title ?? "");
			const listing = await this.list();
			if (listing.issues.length)
				throw new Error(
					"Store has incomplete records. Inspect recovery notices before writing; existing sources retained.",
				);
			const bytes = Buffer.byteLength(input.source);
			if (
				(!previous &&
					listing.entries.length >= NATIVE_ARTIFACT_LIMITS.artifacts) ||
				(previous?.revisions.length ?? 0) >= NATIVE_ARTIFACT_LIMITS.revisions ||
				listing.entries.reduce((n, a) => n + a.totalBytes, 0) + bytes >
					NATIVE_ARTIFACT_LIMITS.storeBytes
			)
				throw new Error(
					"Artifact storage quota reached. Export source; no automatic eviction.",
				);
			const idValue = previous?.id ?? randomUUID();
			const revisionId = randomUUID();
			const dir = path.join(this.root, idValue);
			const revisions = path.join(dir, "revisions");
			const revisionDir = path.join(revisions, revisionId);
			const at = new Date().toISOString();
			const revision: ArtifactRevision = {
				version: 1,
				artifactId: idValue,
				id: revisionId,
				parent: previous?.head ?? null,
				createdAt: at,
				origin: input.origin,
				bytes,
				digest: sourceDigest(input.source),
			};
			const artifact: NativeArtifact = {
				version: 1,
				id: idValue,
				title,
				format: "html",
				project,
				origin: previous?.origin ?? input.origin,
				createdAt: previous?.createdAt ?? at,
				updatedAt: at,
				head: revisionId,
				revisions: [...(previous?.revisions ?? []), revisionId],
				totalBytes: (previous?.totalBytes ?? 0) + bytes,
			};
			const temporary = path.join(dir, `.manifest-${revisionId}`);
			let committed = false;
			let createdArtifact = false;
			let createdRevision = false;
			try {
				if (!previous) {
					await mkdir(dir, { mode: 0o700 });
					createdArtifact = true;
				}
				await this.checked(dir);
				await mkdir(revisions, { recursive: true, mode: 0o700 });
				await this.checked(revisions);
				await mkdir(revisionDir, { mode: 0o700 });
				createdRevision = true;
				await this.durable(path.join(revisionDir, "source.html"), input.source);
				await this.durable(
					path.join(revisionDir, "metadata.json"),
					JSON.stringify(revision),
				);
				await this.syncDirectory(revisionDir);
				await this.syncDirectory(revisions);
				await this.durable(temporary, JSON.stringify(artifact));
				abort(signal);
				await rename(temporary, path.join(dir, "manifest.json"));
				committed = true;
				// Cancellation after this boundary must not report an uncommitted save.
				await this.syncDirectory(dir);
				await this.syncDirectory(this.root);
				return { artifact, revision, source: input.source };
			} catch (error) {
				if (committed)
					throw new Error(
						`Artifact ${idValue} revision ${revisionId} committed; durability confirmation failed. Read it before retrying.`,
					);
				throw error;
			} finally {
				if (!committed) {
					await rm(temporary, { force: true });
					if (createdArtifact || createdRevision)
						await rm(createdArtifact ? dir : revisionDir, {
							recursive: true,
							force: true,
						});
				}
			}
		}, signal);
	}
}

/** Component-aware scope: an ancestor or similarly-prefixed sibling never becomes an own item. */
export function artifactShelf(
	cwd: string,
	entries: readonly NativeArtifact[],
): {
	readonly own: readonly NativeArtifact[];
	readonly groups: readonly {
		readonly project: string;
		readonly label: string;
		readonly count: number;
	}[];
} {
	const descendants = new Map<string, number>();
	for (const entry of entries) {
		const relative = path.relative(cwd, entry.project);
		if (
			relative &&
			relative !== ".." &&
			!relative.startsWith(`..${path.sep}`) &&
			!path.isAbsolute(relative)
		)
			descendants.set(entry.project, (descendants.get(entry.project) ?? 0) + 1);
	}
	return {
		own: entries.filter((entry) => entry.project === cwd),
		groups: [...descendants].map(([project, count]) => ({
			project,
			label: path.relative(cwd, project),
			count,
		})),
	};
}
