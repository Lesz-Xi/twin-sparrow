import { fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHarness, type Harness } from "./suite/harness.js";

describe("AgentSession.getContextUsage caching", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
		vi.useRealTimers();
	});

	it("returns the cached object within the window and recomputes after it", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		const { session } = harness;

		vi.useFakeTimers();
		try {
			vi.setSystemTime(1_000_000);
			const first = session.getContextUsage();
			expect(first).toBeDefined();
			expect(first!.tokens).not.toBeNull();

			// Within the 500ms window the identical cached object is returned
			vi.setSystemTime(1_000_000 + 499);
			const second = session.getContextUsage();
			expect(second).toBe(first);

			// Past the window it recomputes (new object, same estimate)
			vi.setSystemTime(1_000_000 + 501);
			const third = session.getContextUsage();
			expect(third).not.toBe(first);
			expect(third).toEqual(first);
		} finally {
			vi.useRealTimers();
		}
	});

	it("invalidates the cache when a turn adds messages", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		const { session } = harness;

		const before = session.getContextUsage();
		expect(before).toBeDefined();
		expect(before!.tokens).not.toBeNull();

		harness.setResponses([fauxAssistantMessage("hello there")]);
		await session.prompt("hi");

		// Even inside the throttle window, the completed turn (new messages +
		// agent_end) forced a recomputation reflecting the larger context
		const after = session.getContextUsage();
		expect(after).toBeDefined();
		expect(after).not.toBe(before);
		expect(after!.tokens!).toBeGreaterThan(before!.tokens!);
		expect(after!.contextWindow).toBe(before!.contextWindow);
	});
});
