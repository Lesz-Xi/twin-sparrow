import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
	appendSubmittedComposerImageSuffix,
	persistSubmittedComposerImages,
} from "../src/modes/interactive/composer-image-attachments.js";

describe("composer image attachments", () => {
	test("preserves visible image chip indexes in durable readable-path metadata", async () => {
		const agentDir = mkdtempSync(join(tmpdir(), "twin-composer-images-"));
		try {
			const imageBytes = Buffer.from("clipboard image bytes");
			const persisted = await persistSubmittedComposerImages(
				[
					{
						type: "image",
						mimeType: "image/png",
						data: imageBytes.toString("base64"),
					},
				],
				{
					agentDir,
					sessionId: "session-1",
					chipIndexes: [3],
				},
			);

			expect(persisted).toHaveLength(1);
			expect(persisted[0]?.chipLabel).toBe("[Image #3]");
			expect(persisted[0]?.displayName).toBe("clipboard-image-3.png");
			expect(persisted[0]?.readablePath.endsWith("/image-3.png")).toBe(true);
			expect(readFileSync(persisted[0]?.readablePath ?? "")).toEqual(
				imageBytes,
			);

			const text = appendSubmittedComposerImageSuffix(
				"inspect this [Image #3]",
				persisted,
			);
			expect(text).toContain("◫ [Image #3] · image");
			expect(text).toContain("readable_path:");
			expect(text).toContain("image-3.png");
		} finally {
			rmSync(agentDir, { force: true, recursive: true });
		}
	});
});
