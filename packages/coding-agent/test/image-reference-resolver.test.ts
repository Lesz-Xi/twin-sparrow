import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { persistSubmittedComposerImages } from "../src/modes/interactive/composer-image-attachments.js";
import { resolveInteractiveImageReferences } from "../src/modes/interactive/image-reference-resolver.js";

const AGENT_DIR_ENV = "TWIN-SPARROW_CODING_AGENT_DIR";
const PNG_1X1_BASE64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

let previousAgentDir: string | undefined;

afterEach(() => {
	if (previousAgentDir === undefined) {
		delete process.env[AGENT_DIR_ENV];
	} else {
		process.env[AGENT_DIR_ENV] = previousAgentDir;
	}
	previousAgentDir = undefined;
});

describe("interactive image reference resolver", () => {
	test("resolves bare image chips from images persisted by composer submission", async () => {
		const tempRoot = mkdtempSync(join(tmpdir(), "twin-image-reference-"));
		previousAgentDir = process.env[AGENT_DIR_ENV];
		process.env[AGENT_DIR_ENV] = join(tempRoot, "agent");

		try {
			await persistSubmittedComposerImages(
				[
					{
						type: "image",
						mimeType: "image/png",
						data: PNG_1X1_BASE64,
					},
				],
				{
					agentDir: process.env[AGENT_DIR_ENV] ?? "",
					sessionId: "session-1",
					chipIndexes: [1],
				},
			);

			const resolution = await resolveInteractiveImageReferences(
				"inspect [Image #1]",
				{
					autoResizeImages: false,
					cwd: tempRoot,
					sessionId: "session-1",
				},
			);

			expect(resolution.unresolved).toEqual([]);
			expect(resolution.resolved).toHaveLength(1);
			expect(resolution.resolved[0]?.displayName).toBe("[Image #1]");
			expect(resolution.resolved[0]?.readablePath).toContain("image-1.png");
			expect(resolution.images).toHaveLength(1);
		} finally {
			rmSync(tempRoot, { force: true, recursive: true });
		}
	});

	test("resolves bare image chips from nested agent attachments by chip filename", async () => {
		const tempRoot = mkdtempSync(join(tmpdir(), "twin-image-reference-"));
		previousAgentDir = process.env[AGENT_DIR_ENV];
		process.env[AGENT_DIR_ENV] = join(tempRoot, "agent");

		try {
			const attachmentDir = join(
				process.env[AGENT_DIR_ENV] ?? "",
				"attachments",
				"session-1",
				"submission-1",
			);
			mkdirSync(attachmentDir, { recursive: true });
			const imagePath = join(attachmentDir, "image-1.png");
			const newerImagePath = join(attachmentDir, "image-2.png");
			writeFileSync(imagePath, Buffer.from(PNG_1X1_BASE64, "base64"));
			writeFileSync(newerImagePath, Buffer.from(PNG_1X1_BASE64, "base64"));
			utimesSync(imagePath, new Date(1000), new Date(1000));
			utimesSync(newerImagePath, new Date(2000), new Date(2000));

			const resolution = await resolveInteractiveImageReferences(
				"inspect [Image #1]",
				{
					autoResizeImages: false,
					cwd: tempRoot,
					sessionId: "session-1",
					syntheticReferenceMaxAgeMs: Number.POSITIVE_INFINITY,
				},
			);

			expect(resolution.unresolved).toEqual([]);
			expect(resolution.resolved).toHaveLength(1);
			expect(resolution.resolved[0]?.displayName).toBe("[Image #1]");
			expect(resolution.resolved[0]?.readablePath).toBe(imagePath);
			expect(resolution.images).toHaveLength(1);
			expect(resolution.text).toContain("readable_path:");
			expect(resolution.text).toContain(imagePath);
		} finally {
			rmSync(tempRoot, { force: true, recursive: true });
		}
	});

	test("resolves chips from Aurelian attachment roots without a session subfolder", async () => {
		const tempRoot = mkdtempSync(join(tmpdir(), "twin-image-reference-"));
		previousAgentDir = process.env[AGENT_DIR_ENV];
		process.env[AGENT_DIR_ENV] = join(tempRoot, "agent");

		try {
			const aurelianDir = join(tempRoot, "project", ".aurelian", "attachments");
			mkdirSync(aurelianDir, { recursive: true });
			const imagePath = join(aurelianDir, "image-2.png");
			writeFileSync(imagePath, Buffer.from(PNG_1X1_BASE64, "base64"));

			const resolution = await resolveInteractiveImageReferences(
				"see [Image #1] and [Image #2] and [Image #3]",
				{
					autoResizeImages: false,
					cwd: join(tempRoot, "project"),
					sessionId: "session-aurelian",
					syntheticReferenceMaxAgeMs: Number.POSITIVE_INFINITY,
				},
			);

			expect(resolution.unresolved).toEqual(["[Image #1]", "[Image #3]"]);
			expect(resolution.resolved).toHaveLength(1);
			expect(resolution.resolved[0]?.displayName).toBe("[Image #2]");
			expect(resolution.resolved[0]?.readablePath).toBe(imagePath);
		} finally {
			rmSync(tempRoot, { force: true, recursive: true });
		}
	});

	test("resolves chips from the session pending attachment dir", async () => {
		const tempRoot = mkdtempSync(join(tmpdir(), "twin-image-reference-"));
		previousAgentDir = process.env[AGENT_DIR_ENV];
		process.env[AGENT_DIR_ENV] = join(tempRoot, "agent");

		try {
			const pendingDir = join(
				process.env[AGENT_DIR_ENV] ?? "",
				"attachments",
				"session-1",
				"pending",
			);
			mkdirSync(pendingDir, { recursive: true });
			const imagePath = join(pendingDir, "image-3.png");
			writeFileSync(imagePath, Buffer.from(PNG_1X1_BASE64, "base64"));

			const resolution = await resolveInteractiveImageReferences(
				"inspect [Image #1] [Image #2] [Image #3]",
				{
					autoResizeImages: false,
					cwd: tempRoot,
					sessionId: "session-1",
				},
			);

			expect(resolution.unresolved).toEqual(["[Image #1]", "[Image #2]"]);
			expect(resolution.resolved).toHaveLength(1);
			expect(resolution.resolved[0]?.displayName).toBe("[Image #3]");
			expect(resolution.resolved[0]?.readablePath).toBe(imagePath);
		} finally {
			rmSync(tempRoot, { force: true, recursive: true });
		}
	});

	test("still resolves pasted filesystem image paths that are not chips", async () => {
		const tempRoot = mkdtempSync(join(tmpdir(), "twin-image-reference-"));
		previousAgentDir = process.env[AGENT_DIR_ENV];
		process.env[AGENT_DIR_ENV] = join(tempRoot, "agent");

		try {
			const imagePath = join(tempRoot, "screenshot.png");
			writeFileSync(imagePath, Buffer.from(PNG_1X1_BASE64, "base64"));

			const resolution = await resolveInteractiveImageReferences(
				`inspect ${imagePath}`,
				{
					autoResizeImages: false,
					cwd: tempRoot,
					sessionId: "session-1",
				},
			);

			expect(resolution.unresolved).toEqual([]);
			expect(resolution.resolved).toHaveLength(1);
			expect(resolution.images).toHaveLength(1);
			expect(resolution.resolved[0]?.readablePath).toBe(imagePath);
		} finally {
			rmSync(tempRoot, { force: true, recursive: true });
		}
	});

	test("does not resolve stale historical image chips as current uploads", async () => {
		const tempRoot = mkdtempSync(join(tmpdir(), "twin-image-reference-"));
		previousAgentDir = process.env[AGENT_DIR_ENV];
		process.env[AGENT_DIR_ENV] = join(tempRoot, "agent");

		try {
			const attachmentDir = join(
				process.env[AGENT_DIR_ENV] ?? "",
				"attachments",
				"session-1",
				"old-submission",
			);
			mkdirSync(attachmentDir, { recursive: true });
			const staleImagePath = join(attachmentDir, "image-1.png");
			writeFileSync(staleImagePath, Buffer.from(PNG_1X1_BASE64, "base64"));
			utimesSync(staleImagePath, new Date(1000), new Date(1000));

			const resolution = await resolveInteractiveImageReferences(
				"inspect [Image #1]",
				{
					autoResizeImages: false,
					cwd: tempRoot,
					nowMs: Date.now(),
					sessionId: "session-1",
				},
			);

			expect(resolution.resolved).toEqual([]);
			expect(resolution.unresolved).toEqual(["[Image #1]"]);
			expect(resolution.images).toEqual([]);
			expect(resolution.text).not.toContain("readable_path:");
		} finally {
			rmSync(tempRoot, { force: true, recursive: true });
		}
	});
});
