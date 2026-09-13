import type { AssistantMessage } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";

interface DeferredViewportHarness {
	deferredViewportFlushTimer: ReturnType<typeof setTimeout> | undefined;
	deferredStreamingMessage: AssistantMessage | undefined;
	deferredToolResults: Map<
		string,
		{ readonly result: unknown; readonly isPartial: boolean }
	>;
	streamingMessage: AssistantMessage | undefined;
	streamingComponent: { updateContent(message: AssistantMessage): void };
	ui: {
		isViewportScrollActive(): boolean;
		isViewportFrozen(): boolean;
		getViewportMetrics(): { readonly atBottom: boolean };
		requestRender(options?: unknown): void;
	};
	scheduleDeferredViewportFlush(): void;
	maybeFlushDeferredViewportUpdatesAtBottom(): void;
}

const MESSAGE: AssistantMessage = {
	role: "assistant",
	content: [{ type: "text", text: "new live output" }],
	api: "openai-completions",
	provider: "test",
	model: "test",
	usage: {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 0,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
	},
	stopReason: "stop",
	timestamp: 0,
};

afterEach(() => {
	vi.useRealTimers();
});

describe("reader-held live-update ownership", () => {
	it("does not treat idle time as consent to flush while reading", () => {
		vi.useFakeTimers();
		let reading = true;
		const updates: AssistantMessage[] = [];
		const renders: unknown[] = [];
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			deferredViewportFlushTimer: undefined,
			deferredStreamingMessage: MESSAGE,
			deferredToolResults: new Map(),
			streamingMessage: undefined,
			streamingComponent: {
				updateContent: (message: AssistantMessage) => updates.push(message),
			},
			ui: {
				isViewportScrollActive: () => false,
				isViewportFrozen: () => reading,
				getViewportMetrics: () => ({ atBottom: !reading }),
				requestRender: (options?: unknown) => renders.push(options),
			},
			hideThinkingBlock: true,
			activeToolTraceTail: undefined,
			thinkingLedger: undefined,
			pendingTools: new Map(),
		}) as DeferredViewportHarness;

		mode.scheduleDeferredViewportFlush();
		vi.advanceTimersByTime(1_000);
		expect(updates).toEqual([]);
		expect(mode.deferredStreamingMessage).toBe(MESSAGE);
		expect(renders).toEqual([]);

		reading = false;
		mode.maybeFlushDeferredViewportUpdatesAtBottom();
		expect(updates).toEqual([MESSAGE]);
		expect(mode.deferredStreamingMessage).toBeUndefined();
		expect(renders).toHaveLength(1);
	});
});
