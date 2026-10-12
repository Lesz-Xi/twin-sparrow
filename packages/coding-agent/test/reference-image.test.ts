import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";
import {
	type ApertureFile,
	admitApertureFiles,
	previewAperturePath,
} from "../src/modes/interactive/context-aperture-files.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	MAX_REFERENCE_IMAGE_BYTES,
	prepareReferenceImage,
} from "../src/modes/interactive/reference-image.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const PNG =
	"iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGNcVWHDwMDAxAAGABEAAWK8IYpTAAAAAElFTkSuQmCC";
const JPEG =
	"/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwAooor509s//9k=";
const WEBP =
	"UklGRjYAAABXRUJQVlA4ICoAAADwAQCdASoCAAIAAUAmJaACdLoB+AAFQIAA8Y/8wSvyDc6/9uwWcsYAAAA=";
const GIF = "R0lGODdhAgACAIEAAKp4PAAAAAAAAAAAACwAAAAAAgACAAAIBgABCAQQEAA7";
const TIFF =
	"SUkqAAgAAAAKAAABBAABAAAAAgAAAAEBBAABAAAAAgAAAAIBAwADAAAAhgAAAAMBAwABAAAAAQAAAAYBAwABAAAAAgAAABEBBAABAAAAjAAAABUBAwABAAAAAwAAABYBBAABAAAAAgAAABcBBAABAAAADAAAABwBAwABAAAAAQAAAAAAAAAIAAgACACqeDyqeDyqeDyqeDw=";
let root: string;
beforeEach(async () => {
	root = await mkdtemp(path.join(os.tmpdir(), "reference-images-"));
	initTheme("dark", true);
});
afterEach(async () => {
	await rm(root, { recursive: true, force: true });
});
async function file(
	name: string,
	bytes = Buffer.from(PNG, "base64"),
): Promise<ApertureFile> {
	await writeFile(path.join(root, name), bytes);
	const preview = await previewAperturePath(root, name);
	if (preview.kind !== "file") throw new Error(JSON.stringify(preview));
	return preview.file;
}
function aperture(external = () => 0, supportsImages = () => true) {
	return new ContextAperture({
		cwd: () => root,
		invalidate: vi.fn(),
		shortcut: () => "F6",
		working: () => false,
		compacting: () => false,
		model: vi.fn(),
		reasoning: vi.fn(),
		send: vi.fn(),
		externalImageCount: external,
		supportsImages,
	});
}
describe("reference image ingestion", () => {
	it.each([
		["png", PNG],
		["jpeg", JPEG],
		["webp", WEBP],
		["gif", GIF],
	])("decodes real %s bytes into model image content", async (mime, base64) => {
		const image = await prepareReferenceImage(Buffer.from(base64, "base64"));
		expect(image.type).toBe("image");
		expect(image.mimeType).toBe(`image/${mime}`);
		expect(image.data.length).toBeGreaterThan(0);
	});
	it("reads only the supplied view of shared-backed image bytes without mutating them", async () => {
		const png = Buffer.from(PNG, "base64");
		const storage = new SharedArrayBuffer(png.length + 16);
		const allBytes = new Uint8Array(storage);
		allBytes.fill(0xa5);
		const view = new Uint8Array(storage, 8, png.length);
		view.set(png);
		const before = Uint8Array.from(allBytes);
		const image = await prepareReferenceImage(view);
		expect(image.mimeType).toBe("image/png");
		expect(image.data).toBe(PNG);
		expect(allBytes).toEqual(before);
	});

	it.skipIf(process.platform !== "darwin")(
		"converts a Photos-compatible TIFF using bounded macOS conversion",
		async () => {
			const image = await prepareReferenceImage(Buffer.from(TIFF, "base64"));
			expect(image.mimeType).toBe("image/jpeg");
		},
	);
	it("admits a PNG larger than the text cap, without treating binary bytes as prose", async () => {
		const metadata = await file(
			"large.png",
			Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(150000)]),
		);
		expect(metadata.mediaType).toBe("image");
		const sources = await admitApertureFiles([metadata], []);
		expect(sources[0].kind).toBe("image");
		expect(sources[0]).not.toHaveProperty("text");
	});
	it("refuses corrupt or excessively large image content", async () => {
		await expect(
			prepareReferenceImage(Buffer.from("not an image")),
		).rejects.toThrow("Unsupported");
		await expect(
			prepareReferenceImage(Buffer.alloc(MAX_REFERENCE_IMAGE_BYTES + 1)),
		).rejects.toThrow("20 MiB");
		const renamed = await file("fake.jpg", Buffer.from("ordinary text"));
		await expect(admitApertureFiles([renamed], [])).rejects.toThrow(
			"Unsupported",
		);
	});
	it("supports five images alongside a text file; the sixth and mixed clipboard overflow fail atomically", async () => {
		const files = await Promise.all(
			Array.from({ length: 6 }, (_, i) => file(`${i}.png`)),
		);
		const text = await file("notes.txt", Buffer.from("Notes"));
		expect(
			await admitApertureFiles([...files.slice(0, 5), text], []),
		).toHaveLength(6);
		await expect(admitApertureFiles(files, [])).rejects.toThrow("5 images");
		await expect(admitApertureFiles(files.slice(0, 2), [], 4)).rejects.toThrow(
			"clipboard",
		);
	});
	it("previews native multi-selection and rechecks clipboard occupancy after async decoding", async () => {
		await file("one.png");
		await file("two.png");
		const external = vi.fn().mockReturnValueOnce(0).mockReturnValue(5);
		const component = aperture(external);
		await component.previewPaths([
			path.join(root, "one.png"),
			path.join(root, "two.png"),
		]);
		expect(component.sourceCount).toBe(0);
		component.handleInput("\r");
		await component.confirmAdmission();
		expect(component.sourceCount).toBe(0);
		expect(component.render(100, true).join("")).toContain("Five-image");
	});
	it("rejects vision-incompatible models and mixed folder selection without hidden ingestion", async () => {
		await file("one.png");
		const component = aperture(
			() => 0,
			() => false,
		);
		await component.previewPath("one.png");
		component.handleInput("\r");
		await component.confirmAdmission();
		expect(component.sourceCount).toBe(0);
		expect(component.render(100, true).join("")).toContain(
			"does not support images",
		);
		await component.previewPaths([root, path.join(root, "one.png")]);
		expect(component.render(100, true).join("")).toContain("folder on its own");
	});
	it("submits image parts once, with provenance but no base64-as-text", async () => {
		await file("one.png");
		const component = aperture();
		await component.previewPath("one.png");
		component.handleInput("\r");
		await component.confirmAdmission();
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			contextAperture: component,
			prepareSubmittedInput: async (text: string) => ({ text }),
		}) as {
			prepareComposerSubmittedInput(text: string): Promise<{
				images?: readonly { data: string }[];
				contextMessages?: readonly { content: readonly { text: string }[] }[];
			}>;
		};
		const submitted =
			await mode.prepareComposerSubmittedInput("Explain this image");
		expect(submitted.images).toHaveLength(1);
		expect(submitted.contextMessages?.[0].content[0].text).toContain(
			'"imageIndex":1',
		);
		expect(submitted.contextMessages?.[0].content[0].text).not.toContain(PNG);
		expect(
			(await mode.prepareComposerSubmittedInput("Next turn")).images,
		).toBeUndefined();
	});
});
