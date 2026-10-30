import { afterEach, describe, expect, it } from "vitest";
import type { ExtensionFactory } from "../src/core/extensions/types.js";
import { createHarness, type Harness } from "./suite/harness.js";
import { createTestExtensionsResult } from "./utilities.js";

const harnesses: Harness[] = [];
afterEach(() => {
	while (harnesses.length > 0) harnesses.pop()?.cleanup();
});

describe("inline extension test factory contract", () => {
	it("accepts readonly synchronous and asynchronous factories through the harness", async () => {
		const calls: string[] = [];
		const factories: readonly ExtensionFactory[] = [
			(pi) => {
				pi.registerCommand("first", {
					description: "First test command",
					handler: async (args) => {
						calls.push(`first:${args}`);
					},
				});
			},
			async (pi) => {
				await Promise.resolve();
				pi.registerCommand("second", {
					description: "Second test command",
					handler: async (args) => {
						calls.push(`second:${args}`);
					},
				});
			},
		];
		const harness = await createHarness({ extensionFactories: factories });
		harnesses.push(harness);
		await harness.session.prompt("/first alpha");
		await harness.session.prompt("/second beta");
		expect(calls).toEqual(["first:alpha", "second:beta"]);
		expect(harness.getPendingResponseCount()).toBe(0);
		expect(harness.eventsOfType("agent_start")).toHaveLength(0);
	});

	it("loads an empty factory list without inventing extension entries", async () => {
		const result = await createTestExtensionsResult([], process.cwd());
		expect(result.extensions).toEqual([]);
		expect(result.errors).toEqual([]);
	});

	it("propagates factory failure instead of reporting a successful load", async () => {
		const failure = new Error("factory failed");
		await expect(
			createTestExtensionsResult(
				[
					() => {
						throw failure;
					},
				],
				process.cwd(),
			),
		).rejects.toBe(failure);
	});
});
