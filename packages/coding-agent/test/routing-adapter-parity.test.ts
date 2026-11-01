import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { routeAssistantCompanion } from "../src/core/companion/companion-routing.js";
import { FOCUS_SELECTIONS } from "../src/core/focus-mode-context.js";
import fixture from "./fixtures/companion-routing-v2-adapter.json" with {
	type: "json",
};

// This repo does not own the adapter repository. Capture its actual source output
// explicitly; ordinary clones/CI compare the retained evidence without a gitlink.
describe("recorded cross-surface policy", () => {
	it("binds recorded adapter output to the canonical source bytes and matrix", () => {
		const source = readFileSync(
			new URL("../src/core/companion/routing-policy.ts", import.meta.url),
		);
		expect(fixture.schemaVersion).toBe(1);
		expect(fixture.canonicalSha256).toBe(
			createHash("sha256").update(source).digest("hex"),
		);
		expect(fixture.adapterBaseCommit).toMatch(/^[a-f0-9]{40}$/);
		expect(fixture.adapterRouterSha256).toMatch(/^[a-f0-9]{64}$/);
		expect(fixture.matrix.focusSelections).toEqual(FOCUS_SELECTIONS);
		expect(fixture.matrix.currents).toEqual([
			null,
			"solaris",
			"atoman",
			"blended",
		]);
		expect(fixture.matrix.revisions).toEqual([false, true]);
		expect(fixture.matrix.previousMode).toBe("craft");
		expect(fixture.outcomes).toHaveLength(1440);
	});
	it("compares entire decisions across the recorded adapter scenario matrix", () => {
		let index = 0;
		for (const focusMode of FOCUS_SELECTIONS)
			for (const current of [
				undefined,
				"solaris",
				"atoman",
				"blended",
			] as const)
				for (const prompt of fixture.matrix.prompts)
					for (const focusChanged of [false, true]) {
						const expected = fixture.decisions[fixture.outcomes[index++]];
						expect(expected).toBeDefined();
						expect(
							routeAssistantCompanion(prompt, current, {
								focusMode,
								focusChanged,
								previousMode: "craft",
							}),
							`${prompt} / ${focusMode} / ${current}`,
						).toEqual(expected);
					}
		expect(index).toBe(fixture.outcomes.length);
	});
});
