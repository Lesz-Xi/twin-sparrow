import * as fs from "node:fs";
import * as path from "node:path";
import type { ImageContent } from "@twin-sparrow/ai";
import { resolveReadPath } from "../../core/tools/path-utils.js";
import { formatDimensionNote, resizeImage } from "../../utils/image-resize.js";
import { detectSupportedImageMimeTypeFromFile } from "../../utils/mime.js";
import { formatImageAttachmentMetadataSuffix } from "./image-attachment-metadata.js";

const MAX_RESOLVED_IMAGE_REFERENCES = 5;
const IMAGE_REFERENCE_PATTERN =
	/(^|[\s([{>'"`])(@?(?:~\/|\.\.?\/|\/)?[^\s'"`<>()[\]{}]+?\.(?:png|jpe?g|webp|gif)|\[Image #(\d+)\])(?=$|[\s.,;:!?)}\]'"`])/gi;
const SYNTHETIC_IMAGE_NAME_PATTERN = /^image-(\d+)\.(?:png|jpe?g|webp|gif)$/i;
const CODEX_IMAGE_CHIP_PATTERN = /^\[Image #(\d+)\]$/i;
const READABLE_PATH_PATTERN = /^\s*readable_path:\s*(.+?)\s*$/gim;

export interface ResolvedInteractiveImageReference {
	input: string;
	displayName: string;
	readablePath: string;
	mimeType: string;
	size: number;
	dimensionNote?: string;
}

export interface InteractiveImageReferenceResolution {
	text: string;
	images: ImageContent[];
	resolved: ResolvedInteractiveImageReference[];
	unresolved: string[];
	warnings: string[];
}

export interface ResolveInteractiveImageReferenceOptions {
	cwd: string;
	autoResizeImages?: boolean;
	maxImages?: number;
}

function uniqueNormalizedReferences(values: Iterable<string>): string[] {
	const seen = new Set<string>();
	const references: string[] = [];
	for (const value of values) {
		const reference = value.trim();
		if (!reference) continue;
		const normalized = reference.replace(/^@/, "");
		const key = normalized.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		references.push(reference);
	}
	return references;
}

function uniqueImageReferences(text: string): string[] {
	const matches: string[] = [];
	for (const match of text.matchAll(IMAGE_REFERENCE_PATTERN)) {
		const reference = match[2]?.trim();
		if (reference) matches.push(reference);
	}
	return uniqueNormalizedReferences(matches);
}

function uniqueReadablePathReferences(text: string): string[] {
	const matches: string[] = [];
	for (const match of text.matchAll(READABLE_PATH_PATTERN)) {
		const reference = match[1]?.trim().replace(/^["'`]|["'`]$/g, "");
		if (reference) matches.push(reference);
	}
	return uniqueNormalizedReferences(matches);
}

function fileExists(filePath: string): boolean {
	try {
		return fs.statSync(filePath).isFile();
	} catch {
		return false;
	}
}

function findAurelianAttachmentDir(startDir: string): string | null {
	let current = path.resolve(startDir);
	while (true) {
		const candidate = path.join(current, ".aurelian", "attachments");
		try {
			if (fs.statSync(candidate).isDirectory()) return candidate;
		} catch {
			// Keep walking upward.
		}

		const parent = path.dirname(current);
		if (parent === current) return null;
		current = parent;
	}
}

function listAttachmentImages(attachmentDir: string): string[] {
	try {
		return fs
			.readdirSync(attachmentDir)
			.filter((name) => /\.(?:png|jpe?g|webp|gif)$/i.test(name))
			.map((name) => path.join(attachmentDir, name))
			.filter(fileExists)
			.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
	} catch {
		return [];
	}
}

function getAurelianAttachmentDirs(cwd: string): string[] {
	const candidates = [
		findAurelianAttachmentDir(cwd) ?? undefined,
		process.env.AURELIAN_ATTACHMENT_DIR,
		process.env.AURELIAN_WORKSPACE
			? path.join(process.env.AURELIAN_WORKSPACE, ".aurelian", "attachments")
			: undefined,
	];
	const seen = new Set<string>();
	const dirs: string[] = [];
	for (const candidate of candidates) {
		if (!candidate) continue;
		const resolved = path.resolve(candidate);
		if (seen.has(resolved)) continue;
		seen.add(resolved);
		dirs.push(resolved);
	}
	return dirs;
}

function resolveSyntheticAurelianImageName(reference: string, cwd: string): string | null {
	if (process.env.AURELIAN_ENABLE_LEGACY_IMAGE_INDEX_FALLBACK !== "1") {
		return null;
	}

	const chipMatch = reference.match(CODEX_IMAGE_CHIP_PATTERN);
	const normalizedReference = chipMatch ? `image-${chipMatch[1]}.png` : reference;
	const match = normalizedReference.match(SYNTHETIC_IMAGE_NAME_PATTERN);
	if (!match) return null;

	const oneBasedIndex = Number.parseInt(match[1] ?? "", 10);
	if (!Number.isInteger(oneBasedIndex) || oneBasedIndex < 1) return null;

	for (const attachmentDir of getAurelianAttachmentDirs(cwd)) {
		const candidate = listAttachmentImages(attachmentDir)[oneBasedIndex - 1] ?? null;
		if (candidate) return candidate;
	}

	return null;
}

function resolveImageReferencePath(reference: string, cwd: string): string | null {
	const resolved = resolveReadPath(reference, cwd);
	if (fileExists(resolved)) return resolved;

	const withoutAt = reference.startsWith("@") ? reference.slice(1) : reference;
	const synthetic = resolveSyntheticAurelianImageName(path.basename(withoutAt), cwd);
	if (synthetic && fileExists(synthetic)) return synthetic;

	return null;
}

function formatAttachmentSuffix(resolved: ResolvedInteractiveImageReference[]): string {
	return formatImageAttachmentMetadataSuffix(
		resolved.map((attachment) => ({
			label: attachment.displayName,
			readablePath: attachment.readablePath,
			size: attachment.size,
			dimensionNote: attachment.dimensionNote,
		})),
	);
}

export async function resolveInteractiveImageReferences(
	text: string,
	options: ResolveInteractiveImageReferenceOptions,
): Promise<InteractiveImageReferenceResolution> {
	const maxImages = options.maxImages ?? MAX_RESOLVED_IMAGE_REFERENCES;
	const readablePathReferences = uniqueReadablePathReferences(text);
	const hasReadablePathMetadata = readablePathReferences.length > 0;
	const references = (hasReadablePathMetadata ? readablePathReferences : uniqueImageReferences(text)).slice(
		0,
		maxImages,
	);
	const images: ImageContent[] = [];
	const resolved: ResolvedInteractiveImageReference[] = [];
	const unresolved: string[] = [];
	const warnings: string[] = [];

	for (const reference of references) {
		const readablePath = resolveImageReferencePath(reference, options.cwd);
		if (!readablePath) {
			unresolved.push(reference);
			continue;
		}

		let mimeType: string | null = null;
		try {
			mimeType = await detectSupportedImageMimeTypeFromFile(readablePath);
		} catch {
			mimeType = null;
		}
		if (!mimeType) {
			unresolved.push(reference);
			continue;
		}

		const stat = fs.statSync(readablePath);
		const original: ImageContent = {
			type: "image",
			mimeType,
			data: fs.readFileSync(readablePath).toString("base64"),
		};

		let attachment = original;
		let dimensionNote: string | undefined;
		if (options.autoResizeImages ?? true) {
			const resized = await resizeImage(original);
			if (!resized) {
				warnings.push(`Image omitted: ${reference} could not be resized below the inline image size limit.`);
				continue;
			}
			attachment = { type: "image", mimeType: resized.mimeType, data: resized.data };
			dimensionNote = formatDimensionNote(resized);
		}

		images.push(attachment);
		resolved.push({
			input: reference,
			displayName: CODEX_IMAGE_CHIP_PATTERN.test(reference)
				? reference
				: path.basename(reference.startsWith("@") ? reference.slice(1) : reference),
			readablePath,
			mimeType,
			size: stat.size,
			dimensionNote,
		});
	}

	return {
		text: resolved.length > 0 && !hasReadablePathMetadata ? `${text}${formatAttachmentSuffix(resolved)}` : text,
		images,
		resolved,
		unresolved,
		warnings,
	};
}
