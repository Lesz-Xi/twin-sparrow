import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { getKinship } from "../src/utils/kinship.js";

describe("Kinship Engine Live Validation", () => {
	const projectRoot = path.join(process.cwd(), "..", "..");
	const targetFile = "packages/tui/src/index.ts";

	it("should identify kinship for a core TUI file in the real repo", async () => {
		console.log(`Analyzing kinship for: ${targetFile}`);
		const kin = await getKinship(targetFile, projectRoot);

		console.log("Found Kinship Results:");
		for (const k of kin) {
			console.log(`- ${k.file} (Score: ${k.score})`);
		}

		// We expect index.ts to have kinship with components it exports
		expect(kin.length).toBeGreaterThan(0);

		// Verify the structure of results
		expect(kin[0]).toHaveProperty("file");
		expect(kin[0]).toHaveProperty("score");
		expect(typeof kin[0].score).toBe("number");
	});

	it("should return empty for a non-existent file", async () => {
		const kin = await getKinship("fake-file-xyz.ts", projectRoot);
		expect(kin).toHaveLength(0);
	});
});
