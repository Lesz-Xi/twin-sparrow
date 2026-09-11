import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { ImageContent } from "@twin-sparrow/ai";
import { formatImageAttachmentMetadataSuffix } from "./image-attachment-metadata.js";

const SUPPORTED_IMAGE_SUFFIXES = new Map<string, string>([
	["image/png", "png"],
	["image/jpeg", "jpg"],
	["image/webp", "webp"],
	["image/gif", "gif"],
]);

export interface PersistedComposerImageAttachment {
	chipLabel: string;
	displayName: string;
	readablePath: string;
	size: number;
	mimeType: string;
}

function extensionForMimeType(mimeType: string): string {
	return SUPPORTED_IMAGE_SUFFIXES.get(mimeType) ?? "png";
}

function formatAttachmentSuffix(
	attachments: readonly PersistedComposerImageAttachment[],
): string {
	return formatImageAttachmentMetadataSuffix(
		attachments.map((attachment) => ({
			label: attachment.chipLabel,
			readablePath: attachment.readablePath,
			size: attachment.size,
		})),
	);
}

export function appendSubmittedComposerImageSuffix(
	text: string,
	attachments: readonly PersistedComposerImageAttachment[],
): string {
	return attachments.length > 0
		? `${text}${formatAttachmentSuffix(attachments)}`
		: text;
}

export function pendingComposerAttachmentDir(
	agentDir: string,
	sessionId: string,
): string {
	return path.join(agentDir, "attachments", sessionId, "pending");
}

export async function persistPendingComposerImage(
	image: ImageContent,
	options: {
		agentDir: string;
		sessionId: string;
		chipIndex: number;
	},
): Promise<PersistedComposerImageAttachment> {
	const pendingDir = pendingComposerAttachmentDir(
		options.agentDir,
		options.sessionId,
	);
	await fs.mkdir(pendingDir, { recursive: true });
	const extension = extensionForMimeType(image.mimeType);
	const readablePath = path.join(
		pendingDir,
		`image-${options.chipIndex}.${extension}`,
	);
	const bytes = Buffer.from(image.data, "base64");
	await fs.writeFile(readablePath, bytes);
	return {
		chipLabel: `[Image #${options.chipIndex}]`,
		displayName: `clipboard-image-${options.chipIndex}.${extension}`,
		readablePath,
		size: bytes.length,
		mimeType: image.mimeType,
	};
}

export async function persistSubmittedComposerImages(
	images: readonly ImageContent[],
	options: {
		agentDir: string;
		sessionId: string;
		chipIndexes?: readonly number[];
	},
): Promise<PersistedComposerImageAttachment[]> {
	const submissionDir = path.join(
		options.agentDir,
		"attachments",
		options.sessionId,
		`${Date.now()}-${randomUUID().slice(0, 8)}`,
	);
	await fs.mkdir(submissionDir, { recursive: true });

	const persisted: PersistedComposerImageAttachment[] = [];
	for (const [index, image] of images.entries()) {
		const requestedIndex = options.chipIndexes?.[index];
		const oneBasedIndex =
			requestedIndex !== undefined &&
			Number.isInteger(requestedIndex) &&
			requestedIndex > 0
				? requestedIndex
				: index + 1;
		const extension = extensionForMimeType(image.mimeType);
		const displayName = `clipboard-image-${oneBasedIndex}.${extension}`;
		const readablePath = path.join(
			submissionDir,
			`image-${oneBasedIndex}.${extension}`,
		);
		const bytes = Buffer.from(image.data, "base64");
		await fs.writeFile(readablePath, bytes);
		persisted.push({
			chipLabel: `[Image #${oneBasedIndex}]`,
			displayName,
			readablePath,
			size: bytes.length,
			mimeType: image.mimeType,
		});
	}

	return persisted;
}
