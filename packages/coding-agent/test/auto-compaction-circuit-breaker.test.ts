import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@twin-sparrow/agent";
import {
	fauxAssistantMessage,
	fauxToolCall,
	type UserMessage,
} from "@twin-sparrow/ai";
import { afterEach, describe, expect, it } from "vitest";
import { COMPACTION_SUMMARY_OMISSION_MARKER } from "../src/core/compaction/index.js";
import {
	createHarness,
	getMessageText,
	type Harness,
} from "./suite/harness.js";

function userMessage(text: string, timestamp = Date.now()): UserMessage {
	return {
		role: "user",
		content: [{ type: "text", text }],
		timestamp,
	};
}

function createLargeResultTool(): AgentTool {
	return {
		name: "large_result",
		label: "Large result",
		description: "Returns a context-heavy result",
		parameters: Type.Object({}),
		execute: async () => ({
			content: [{ type: "text", text: "x".repeat(4_000) }],
			details: {},
		}),
	};
}

async function waitUntil(
	predicate: () => boolean,
	timeoutMs = 2_000,
): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (!predicate()) {
		if (Date.now() >= deadline) {
			throw new Error("Timed out waiting for auto-compaction continuation");
		}
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

describe("auto-compaction context-pressure circuit breaker", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
	});

	it("compacts at the red threshold between tool turns and resumes", async () => {
		const harness = await createHarness({
			models: [
				{
					id: "tiny-context",
					contextWindow: 1_000,
					maxTokens: 100,
				},
			],
			settings: {
				compaction: {
					enabled: true,
					reserveTokens: 50,
					keepRecentTokens: 50,
				},
			},
			tools: [createLargeResultTool()],
		});
		harnesses.push(harness);
		let continuationReservedAtCompactionEnd = false;
		harness.session.subscribe((event) => {
			if (event.type === "compaction_end") {
				continuationReservedAtCompactionEnd = harness.session.isStreaming;
			}
		});
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("large_result", {}), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("Compacted tool-turn context."),
			fauxAssistantMessage("finished after compaction"),
		]);

		await harness.session.prompt("start the long tool turn");
		await waitUntil(() =>
			harness.session.messages.some(
				(message) => getMessageText(message) === "finished after compaction",
			),
		);

		const starts = harness.eventsOfType("compaction_start");
		const ends = harness.eventsOfType("compaction_end");
		expect(starts).toContainEqual({
			type: "compaction_start",
			reason: "threshold",
		});
		expect(ends).toHaveLength(1);
		expect(ends[0]).toMatchObject({
			type: "compaction_end",
			reason: "threshold",
			aborted: false,
			willRetry: true,
		});
		expect(ends[0]?.result).toBeDefined();
		expect(continuationReservedAtCompactionEnd).toBe(true);
		expect(harness.getPendingResponseCount()).toBe(0);
	});

	it("bounds an oversized generated summary and resumes automatically", async () => {
		const harness = await createHarness({
			models: [
				{
					id: "tiny-context",
					contextWindow: 1_000,
					maxTokens: 100,
				},
			],
			settings: {
				compaction: {
					enabled: true,
					reserveTokens: 50,
					keepRecentTokens: 50,
				},
			},
			tools: [createLargeResultTool()],
		});
		harnesses.push(harness);
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("large_result", {}), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage(
				`## Goal\n${"oversized-summary ".repeat(300)}\n## Critical Context\nKEEP-LATEST`,
			),
			fauxAssistantMessage("finished after bounded compaction"),
		]);

		await harness.session.prompt("start the long tool turn");
		await waitUntil(() =>
			harness.session.messages.some(
				(message) =>
					getMessageText(message) === "finished after bounded compaction",
			),
		);

		const ends = harness.eventsOfType("compaction_end");
		expect(ends).toHaveLength(1);
		expect(ends[0]).toMatchObject({
			type: "compaction_end",
			reason: "threshold",
			aborted: false,
			willRetry: true,
		});
		expect(ends[0]?.errorMessage).toBeUndefined();
		expect(ends[0]?.result?.summary.length).toBeLessThanOrEqual(1_000);
		expect(ends[0]?.result?.summary).toContain(
			COMPACTION_SUMMARY_OMISSION_MARKER.trim(),
		);
		expect(ends[0]?.result?.summary).toMatch(/KEEP-LATEST$/);
		expect(harness.getPendingResponseCount()).toBe(0);
	});

	it("bounds an oversized manual extension summary before persistence", async () => {
		const oversizedSummary = `## Goal\n${"extension-history ".repeat(300)}\n## Critical Context\nKEEP-MANUAL-TAIL`;
		const harness = await createHarness({
			settings: {
				compaction: {
					enabled: true,
					reserveTokens: 50,
					keepRecentTokens: 50,
				},
			},
			extensionFactories: [
				(pi) => {
					pi.on("session_before_compact", (event) => ({
						compaction: {
							summary: oversizedSummary,
							firstKeptEntryId: event.preparation.firstKeptEntryId,
							tokensBefore: event.preparation.tokensBefore,
						},
					}));
				},
			],
		});
		harnesses.push(harness);
		harness.sessionManager.appendMessage(
			userMessage(`older ${"x".repeat(4_000)}`, 1),
		);
		harness.sessionManager.appendMessage(
			userMessage(`middle ${"y".repeat(4_000)}`, 2),
		);
		harness.sessionManager.appendMessage(userMessage("recent", 3));

		const result = await harness.session.compact();

		expect(result.summary.length).toBeLessThanOrEqual(1_000);
		expect(result.summary).toContain(
			COMPACTION_SUMMARY_OMISSION_MARKER.trim(),
		);
		expect(result.summary).toMatch(/KEEP-MANUAL-TAIL$/);
		const persisted = harness.sessionManager
			.getEntries()
			.filter((entry) => entry.type === "compaction")
			.at(-1);
		expect(persisted?.type).toBe("compaction");
		if (persisted?.type === "compaction") {
			expect(persisted.summary).toBe(result.summary);
		}
	});

	it("resumes the interrupted run once when summarization fails", async () => {
		const harness = await createHarness({
			models: [
				{
					id: "tiny-context",
					// Big enough for the run to finish after the failed compaction, small
					// enough for the tool result to cross the red threshold. The band moves
					// with the system prompt's size, the focus mode's section included: on
					// 2026-10-31, 1,900 to 2,050+ passed on the committed tree and 1,850 to
					// 2,000 on a working copy with other in-flight work; 1,950 is in both.
					contextWindow: 1_950,
					maxTokens: 10,
				},
			],
			settings: {
				compaction: {
					enabled: true,
					reserveTokens: 50,
					keepRecentTokens: 50,
				},
			},
			tools: [createLargeResultTool()],
		});
		harnesses.push(harness);
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("large_result", {}), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("", {
				stopReason: "error",
				errorMessage: "summary unavailable",
			}),
			fauxAssistantMessage("finished without compaction"),
		]);

		await harness.session.prompt("start the long tool turn");
		await waitUntil(() =>
			harness.session.messages.some(
				(message) => getMessageText(message) === "finished without compaction",
			),
		);

		const ends = harness.eventsOfType("compaction_end");
		expect(ends).toHaveLength(1);
		expect(ends[0]).toMatchObject({
			type: "compaction_end",
			reason: "threshold",
			result: undefined,
			aborted: false,
			willRetry: true,
			errorMessage:
				"Auto-compaction failed: Summarization failed: summary unavailable",
		});
		expect(harness.eventsOfType("continuation_error")).toHaveLength(0);
		expect(harness.getPendingResponseCount()).toBe(0);
	});

	it("resumes the interrupted run when an extension cancels compaction", async () => {
		const harness = await createHarness({
			models: [
				{
					id: "tiny-context",
					// Big enough for the run to finish after the failed compaction, small
					// enough for the tool result to cross the red threshold. The band moves
					// with the system prompt's size, the focus mode's section included: on
					// 2026-10-31, 1,900 to 2,050+ passed on the committed tree and 1,850 to
					// 2,000 on a working copy with other in-flight work; 1,950 is in both.
					contextWindow: 1_950,
					maxTokens: 10,
				},
			],
			settings: {
				compaction: {
					enabled: true,
					reserveTokens: 50,
					keepRecentTokens: 50,
				},
			},
			tools: [createLargeResultTool()],
			extensionFactories: [
				(pi) => {
					pi.on("session_before_compact", () => ({ cancel: true }));
				},
			],
		});
		harnesses.push(harness);
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("large_result", {}), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("finished after cancellation"),
		]);

		await harness.session.prompt("start the long tool turn");
		await waitUntil(() =>
			harness.session.messages.some(
				(message) => getMessageText(message) === "finished after cancellation",
			),
		);

		expect(harness.eventsOfType("compaction_end")).toEqual([
			expect.objectContaining({
				type: "compaction_end",
				reason: "threshold",
				result: undefined,
				aborted: true,
				willRetry: true,
			}),
		]);
		expect(harness.getPendingResponseCount()).toBe(0);
	});
});
