import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ImageContent } from "@twin-sparrow/ai";
import { getImageDimensions } from "@twin-sparrow/tui";
import { fileTypeFromBuffer } from "file-type";
import { resizeImage } from "../../utils/image-resize.js";

export const MAX_REFERENCE_IMAGES = 5;
export const MAX_REFERENCE_IMAGE_BYTES = 20 * 1024 * 1024;
const INLINE_MIMES = new Set([
	"image/png",
	"image/jpeg",
	"image/webp",
	"image/gif",
]);
const MAC_CONVERTIBLE = new Set([
	"image/heic",
	"image/heif",
	"image/tiff",
	"image/bmp",
]);
const execute = promisify(execFile);
export function isReferenceImagePath(candidate: string): boolean {
	return /\.(?:png|jpe?g|webp|gif|heic|heif|tiff?|bmp)$/i.test(candidate);
}

/** Validate bytes, bound decoding, and normalize to the existing model-image contract. */
export async function prepareReferenceImage(
	input: Uint8Array,
): Promise<ImageContent> {
	if (!input.length || input.length > MAX_REFERENCE_IMAGE_BYTES)
		throw new Error("Image exceeds the 20 MiB input limit or is empty.");
	let bytes: Buffer = Buffer.from(input);
	let mime = (await fileTypeFromBuffer(bytes))?.mime;
	if (mime && MAC_CONVERTIBLE.has(mime) && process.platform === "darwin") {
		const directory = await mkdtemp(
			path.join(os.tmpdir(), "twin-reference-image-"),
		);
		try {
			const source = path.join(directory, "source");
			const target = path.join(directory, "normalized.jpg");
			await writeFile(source, bytes, { mode: 0o600 });
			await execute(
				"/usr/bin/sips",
				["-Z", "2000", "-s", "format", "jpeg", source, "--out", target],
				{ timeout: 15_000, maxBuffer: 16 * 1024 },
			);
			if ((await stat(target)).size > MAX_REFERENCE_IMAGE_BYTES)
				throw new Error("Converted image exceeds the size limit.");
			bytes = await readFile(target);
			mime = (await fileTypeFromBuffer(bytes))?.mime;
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	}
	if (!mime || !INLINE_MIMES.has(mime))
		throw new Error(
			"Unsupported or invalid image. Use PNG, JPEG, WebP or GIF; macOS also converts HEIC/HEIF, TIFF and BMP.",
		);
	const image: ImageContent = {
		type: "image",
		mimeType: mime,
		data: bytes.toString("base64"),
	};
	const dimensions = getImageDimensions(image.data, image.mimeType);
	if (
		!dimensions ||
		dimensions.widthPx < 1 ||
		dimensions.heightPx < 1 ||
		dimensions.widthPx * dimensions.heightPx > 50_000_000
	)
		throw new Error(
			"Invalid image dimensions or image exceeds 50 megapixels. Export a smaller image.",
		);
	const resized = await resizeImage(image);
	if (!resized)
		throw new Error(
			"Image could not be decoded or prepared for the model. Export PNG/JPEG and try again.",
		);
	return { type: "image", mimeType: resized.mimeType, data: resized.data };
}
