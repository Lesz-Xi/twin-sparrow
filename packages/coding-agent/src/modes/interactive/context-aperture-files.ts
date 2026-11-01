import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { access, lstat, open, opendir, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ImageContent } from "@twin-sparrow/ai";
import type { NativeArtifactReference } from "../../core/native-artifacts/types.js";
import {
	isReferenceImagePath,
	MAX_REFERENCE_IMAGE_BYTES,
	MAX_REFERENCE_IMAGES,
	prepareReferenceImage,
} from "./reference-image.js";

export const APERTURE_LIMITS = {
	fileBytes: 128 * 1024,
	totalBytes: 256 * 1024,
	files: 8,
	images: MAX_REFERENCE_IMAGES,
	imageBytes: MAX_REFERENCE_IMAGE_BYTES,
	totalImageBytes: 50 * 1024 * 1024,
	directoryEntries: 64,
} as const;

export interface ApertureFile {
	readonly path: string;
	readonly bytes: number;
	readonly modified: number;
	readonly inode: number;
	readonly device: number;
	readonly locality: "workspace" | "outside workspace";
	readonly mediaType: "text" | "image";
}
export type ApertureSource = ApertureFile & {
	readonly digest: string;
	readonly scope: "current-turn";
	readonly nativeArtifact?: NativeArtifactReference & {
		readonly title: string;
		readonly project: string;
		readonly revision: number;
		readonly newerAvailable: boolean;
	};
} & (
		| { readonly kind: "text"; readonly text: string }
		| { readonly kind: "image"; readonly image: ImageContent }
	);
export type AperturePreview =
	| { readonly kind: "file"; readonly file: ApertureFile }
	| { readonly kind: "selection"; readonly files: readonly ApertureFile[] }
	| {
			readonly kind: "folder";
			readonly path: string;
			readonly entries: readonly ApertureEntry[];
			readonly limited: boolean;
	  }
	| { readonly kind: "blocked"; readonly reason: string };
export interface ApertureEntry {
	readonly path: string;
	readonly name: string;
	readonly file?: ApertureFile;
	readonly reason?: string;
}

function sensitive(candidate: string): boolean {
	return candidate
		.split(/[\\/]/)
		.some((part) =>
			/^(?:\.env(?:\..*)?|\.ssh|\.aws|\.gnupg|\.git|\.aurelian|\.twin-sparrow|personal|node_modules|credentials(?:\..*)?|secrets?(?:\..*)?|id_(?:rsa|ed25519|ecdsa)|.*\.(?:pem|key|p12|pfx|keystore))$/i.test(
				part,
			),
		);
}
function hasControlCharacters(
	text: string,
	allowTextWhitespace = false,
): boolean {
	for (const character of text) {
		const code = character.charCodeAt(0);
		if (allowTextWhitespace && (code === 9 || code === 10 || code === 13))
			continue;
		if (
			code < 32 ||
			(code >= 127 && code <= 159) ||
			(code >= 0x202a && code <= 0x202e) ||
			(code >= 0x2066 && code <= 0x2069)
		)
			return true;
	}
	return false;
}
function resolveInput(cwd: string, input: string): string {
	if (!input.trim() || hasControlCharacters(input))
		throw new Error(
			"Enter a local file or folder path without control characters.",
		);
	const value = input.trim();
	return path.resolve(
		cwd,
		value === "~"
			? os.homedir()
			: value.startsWith("~/")
				? path.join(os.homedir(), value.slice(2))
				: value,
	);
}
async function inspectPath(
	candidate: string,
	cwd: string,
): Promise<{ file: ApertureFile; directory: boolean }> {
	if (sensitive(candidate) || hasControlCharacters(candidate))
		throw new Error("Sensitive or excluded path. Not admitted.");
	const stat = await lstat(candidate);
	if (stat.isSymbolicLink())
		throw new Error(
			"Symbolic links are not admitted. Select the original path explicitly.",
		);
	if (!stat.isFile() && !stat.isDirectory())
		throw new Error("Only regular files and folders can be previewed.");
	const resolved = await realpath(candidate);
	if (sensitive(resolved) || hasControlCharacters(resolved))
		throw new Error("Resolved path is sensitive or excluded. Not admitted.");
	if ((stat.mode & 0o444) === 0) throw new Error("Path is not readable.");
	await access(resolved, constants.R_OK);
	const mediaType = isReferenceImagePath(resolved) ? "image" : "text";
	const limit =
		mediaType === "image"
			? APERTURE_LIMITS.imageBytes
			: APERTURE_LIMITS.fileBytes;
	if (stat.isFile() && stat.size > limit)
		throw new Error(
			`${mediaType === "image" ? "Image" : "Text file"} exceeds ${limit} bytes. Select a smaller source; no silent truncation.`,
		);
	const root = await realpath(cwd);
	const relative = path.relative(root, resolved);
	return {
		directory: stat.isDirectory(),
		file: {
			mediaType,
			path: resolved,
			bytes: stat.size,
			modified: stat.mtimeMs,
			inode: stat.ino,
			device: stat.dev,
			locality:
				relative === "" ||
				(!relative.startsWith(`..${path.sep}`) &&
					relative !== ".." &&
					!path.isAbsolute(relative))
					? "workspace"
					: "outside workspace",
		},
	};
}
function failure(error: unknown): string {
	if (error instanceof Error && "code" in error) {
		if (error.code === "ENOENT") return "Path does not exist.";
		if (error.code === "EACCES" || error.code === "EPERM")
			return "Path is not readable.";
		return "Local path could not be inspected. Check access and try again.";
	}
	return error instanceof Error
		? error.message
		: "Local path could not be inspected.";
}

/** Metadata only. Folder enumeration is one level, bounded, and never selects content. */
export async function previewAperturePath(
	cwd: string,
	input: string,
): Promise<AperturePreview> {
	try {
		const candidate = resolveInput(cwd, input);
		const inspected = await inspectPath(candidate, cwd);
		if (!inspected.directory) return { kind: "file", file: inspected.file };
		const entries: ApertureEntry[] = [];
		let limited = false;
		const directory = await opendir(inspected.file.path);
		for await (const entry of directory) {
			if (entries.length >= APERTURE_LIMITS.directoryEntries) {
				limited = true;
				break;
			}
			const child = path.join(inspected.file.path, entry.name);
			if (hasControlCharacters(entry.name)) {
				entries.push({
					path: child,
					name: "[unsupported filename]",
					reason: "Control characters in name",
				});
				continue;
			}
			try {
				const result = await inspectPath(child, cwd);
				entries.push(
					result.directory
						? {
								path: result.file.path,
								name: entry.name,
								reason: "Folder — not traversed; enter its path separately",
							}
						: { path: result.file.path, name: entry.name, file: result.file },
				);
			} catch (error) {
				entries.push({ path: child, name: entry.name, reason: failure(error) });
			}
		}
		entries.sort((a, b) => a.name.localeCompare(b.name));
		return { kind: "folder", path: inspected.file.path, entries, limited };
	} catch (error) {
		return { kind: "blocked", reason: failure(error) };
	}
}

/** Explicit admission snapshots the reviewed version. No indexing or disk writes. */
export async function admitApertureFiles(
	files: readonly ApertureFile[],
	existing: readonly ApertureSource[],
	externalImages = 0,
): Promise<readonly ApertureSource[]> {
	if (files.length === 0) throw new Error("Select at least one readable file.");
	const distinct = files.filter(
		(file, index) =>
			files.findIndex((other) => other.path === file.path) === index,
	);
	const kept = existing.filter(
		(source) => !distinct.some((file) => file.path === source.path),
	);
	const all = [...kept, ...distinct];
	const images = all.filter((file) => file.mediaType === "image");
	const textFiles = all.filter((file) => file.mediaType === "text");
	if (textFiles.length > APERTURE_LIMITS.files)
		throw new Error(`At most ${APERTURE_LIMITS.files} text sources per turn.`);
	if (images.length + externalImages > APERTURE_LIMITS.images)
		throw new Error(
			`At most ${APERTURE_LIMITS.images} images per turn, including clipboard images.`,
		);
	if (
		textFiles.reduce((sum, file) => sum + file.bytes, 0) >
		APERTURE_LIMITS.totalBytes
	)
		throw new Error(
			`Combined text sources exceed ${APERTURE_LIMITS.totalBytes} bytes.`,
		);
	if (
		images.reduce((sum, file) => sum + file.bytes, 0) >
		APERTURE_LIMITS.totalImageBytes
	)
		throw new Error("Combined original image sources exceed 50 MiB.");
	const admitted: ApertureSource[] = [];
	for (const file of distinct) {
		if (sensitive(file.path)) throw new Error("Sensitive path. Not admitted.");
		const limit =
			file.mediaType === "image"
				? APERTURE_LIMITS.imageBytes
				: APERTURE_LIMITS.fileBytes;
		const handle = await open(
			file.path,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			const stat = await handle.stat();
			if (
				!stat.isFile() ||
				stat.ino !== file.inode ||
				stat.dev !== file.device ||
				stat.size !== file.bytes ||
				stat.mtimeMs !== file.modified ||
				stat.size > limit
			)
				throw new Error(
					"Source changed since preview. Preview it again before admission.",
				);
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
			const after = await handle.stat();
			if (
				length !== file.bytes ||
				after.mtimeMs !== file.modified ||
				after.size !== file.bytes
			)
				throw new Error("Source changed while reading. Preview it again.");
			const bytes = buffer.subarray(0, length);
			if (file.mediaType === "image") {
				const image = await prepareReferenceImage(bytes);
				admitted.push({
					...file,
					kind: "image",
					image,
					scope: "current-turn",
					digest: createHash("sha256").update(bytes).digest("hex"),
				});
				continue;
			}
			let text: string;
			try {
				text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
			} catch {
				throw new Error(
					"Only UTF-8 text files are supported by this admission control.",
				);
			}
			if (hasControlCharacters(text, true))
				throw new Error("Binary or terminal-control content is not admitted.");
			if (
				/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\b(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*["']?[^\s"']{8,}/i.test(
					text,
				)
			)
				throw new Error(
					"Possible credential content detected. Not admitted. Select a redacted source.",
				);
			admitted.push({
				...file,
				kind: "text",
				text,
				scope: "current-turn",
				digest: createHash("sha256").update(bytes).digest("hex"),
			});
		} finally {
			await handle.close();
		}
	}
	return [...kept, ...admitted];
}
