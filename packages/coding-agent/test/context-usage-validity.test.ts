import type { AgentMessage } from "@twin-sparrow/agent";
import { type AssistantMessage, fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it } from "vitest";
import {
	estimateContextTokens,
	getLastAssistantUsage,
	shouldCompact,
} from "../src/core/compaction/compaction.js";
import { createCompactionSummaryMessage } from "../src/core/messages.js";
import { SessionManager } from "../src/core/session-manager.js";
import { createHarness, type Harness } from "./suite/harness.js";

function measured(tokens: number, timestamp = 10): AssistantMessage {
	const message = fauxAssistantMessage("", { timestamp });
	return {
		...message,
		usage: {
			...message.usage,
			input: tokens,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: tokens,
		},
	};
}
const continuation: AgentMessage = {
	role: "user",
	content: "continue",
	timestamp: 30,
};
const boundary = () =>
	createCompactionSummaryMessage(
		"bounded summary",
		249733,
		new Date(15).toISOString(),
	);

describe("usable context usage", () => {
	it("entry-based selection rejects zero usage and stops at compaction", () => {
		const manager = SessionManager.inMemory();
		const kept = manager.appendMessage(measured(200000));
		manager.appendMessage(measured(0, 20));
		expect(getLastAssistantUsage(manager.getBranch())?.totalTokens).toBe(
			200000,
		);
		manager.appendCompaction("bounded", kept, 200000);
		manager.appendMessage(measured(0, Date.now() + 1));
		expect(getLastAssistantUsage(manager.getBranch())).toBeUndefined();
	});

	it("does not replace a valid measurement with a zero-usage completion", () => {
		const messages = [measured(221309), measured(0, 20), continuation];
		expect(estimateContextTokens(messages)).toMatchObject({
			tokens: 221311,
			usageTokens: 221309,
			trailingTokens: 2,
			lastUsageIndex: 0,
		});
	});

	it.each(["missing", "nan", "infinity", "negative"] as const)(
		"ignores %s usage instead of poisoning the baseline",
		(kind) => {
			const message = measured(0, 20);
			const malformed =
				kind === "missing"
					? { ...message, usage: undefined }
					: {
							...message,
							usage: {
								...message.usage,
								totalTokens:
									kind === "nan"
										? Number.NaN
										: kind === "infinity"
											? Number.POSITIVE_INFINITY
											: -1,
							},
						};
			expect(
				estimateContextTokens([
					measured(1234),
					malformed as unknown as AssistantMessage,
					continuation,
				]),
			).toMatchObject({ tokens: 1236, lastUsageIndex: 0 });
		},
	);

	it("accepts positive component usage when totalTokens is zero", () => {
		const message = measured(0);
		message.usage.input = 100;
		message.usage.cacheRead = 200;
		message.usage.output = 5;
		expect(estimateContextTokens([message]).tokens).toBe(305);
	});

	it.each(["aborted", "error"] as const)(
		"does not trust %s usage",
		(stopReason) => {
			expect(
				estimateContextTokens([
					measured(1234),
					{ ...measured(99999), stopReason },
					continuation,
				]),
			).toMatchObject({ tokens: 1236, lastUsageIndex: 0 });
		},
	);

	it("does not resurrect pre-compaction usage from retained recent messages", () => {
		const messages = [
			boundary(),
			measured(249733, 10),
			measured(0, 20),
			continuation,
		];
		expect(estimateContextTokens(messages)).toMatchObject({
			lastUsageIndex: null,
			usageTokens: 0,
		});
		expect(estimateContextTokens(messages).tokens).toBeLessThan(100);
	});

	it("uses valid post-compaction usage even when a later completion has no usage", () => {
		expect(
			estimateContextTokens([
				boundary(),
				measured(249733, 10),
				measured(157035, 16),
				measured(0, 20),
				continuation,
			]),
		).toMatchObject({ tokens: 157037, lastUsageIndex: 2 });
	});

	it("ignores non-finite usage timestamps after a compaction boundary", () => {
		expect(
			estimateContextTokens([boundary(), measured(200000, Number.NaN)]),
		).toMatchObject({ lastUsageIndex: null });
	});

	it("does not cross the latest of multiple compaction boundaries", () => {
		const later = createCompactionSummaryMessage(
			"later",
			500,
			new Date(25).toISOString(),
		);
		expect(
			estimateContextTokens([
				boundary(),
				measured(400, 20),
				later,
				measured(0, 30),
			]),
		).toMatchObject({ lastUsageIndex: null });
	});

	it("counts content after rejected usage instead of simply freezing the old total", () => {
		const unmeasured = {
			...measured(0, 20),
			content: [{ type: "text" as const, text: "x".repeat(400) }],
		};
		expect(
			estimateContextTokens([measured(1000), unmeasured, continuation]),
		).toMatchObject({ tokens: 1102, trailingTokens: 102 });
	});

	it("keeps the pressure guard active after zero-usage completion", () => {
		const estimate = estimateContextTokens([
			measured(244801),
			measured(0, 20),
			continuation,
		]);
		expect(
			shouldCompact(estimate.tokens, 272000, {
				enabled: true,
				reserveTokens: 4096,
				keepRecentTokens: 12000,
			}),
		).toBe(true);
	});
});

describe("session context usage boundaries", () => {
	const harnesses: Harness[] = [];
	afterEach(() => {
		while (harnesses.length) harnesses.pop()?.cleanup();
	});
	async function fixture() {
		const h = await createHarness();
		harnesses.push(h);
		const kept = h.sessionManager.appendMessage(measured(249733, 1));
		h.sessionManager.appendCompaction("bounded summary", kept, 249733);
		return h;
	}
	it("retains unknown after compaction until positive usage arrives", async () => {
		const h = await fixture();
		h.sessionManager.appendMessage(measured(0, Date.now() + 1));
		h.session.agent.state.messages =
			h.sessionManager.buildSessionContext().messages;
		expect(h.session.getContextUsage()).toMatchObject({
			tokens: null,
			percent: null,
			source: "unknown",
		});
	});
	it("preserves the last positive post-compaction measurement", async () => {
		const h = await fixture();
		h.sessionManager.appendMessage(measured(157035, Date.now() + 1));
		h.sessionManager.appendMessage(measured(0, Date.now() + 2));
		h.sessionManager.appendMessage(continuation);
		h.session.agent.state.messages =
			h.sessionManager.buildSessionContext().messages;
		expect(h.session.getContextUsage()).toMatchObject({
			tokens: 157037,
			source: "usage-plus-estimate",
		});
	});
	it("invalidates a cached denominator on model selection", async () => {
		const h = await createHarness({
			models: [
				{ id: "small", contextWindow: 272000 },
				{ id: "large", contextWindow: 500000 },
			],
		});
		harnesses.push(h);
		h.session.agent.state.messages = [measured(200000)];
		expect(h.session.getContextUsage()?.contextWindow).toBe(272000);
		await h.session.setModel(h.models[1]);
		expect(h.session.getContextUsage()?.contextWindow).toBe(500000);
	});
	it("scoped selections expose current registry metadata without mutating old references", async () => {
		const h = await createHarness({
			models: [
				{ id: "selected", contextWindow: 272000 },
				{ id: "other", contextWindow: 100000 },
			],
		});
		harnesses.push(h);
		const old = h.models[0];
		h.session.modelRegistry.registerProvider(old.provider, {
			api: old.api,
			baseUrl: old.baseUrl,
			apiKey: "faux-key",
			models: [{ ...old, contextWindow: 500000 }, h.models[1]],
		});
		h.session.setScopedModels([{ model: old }]);
		const selected = h.session.scopedModels[0];
		if (!selected) throw new Error("Missing scoped model fixture");
		await h.session.setModel(selected.model);
		expect(h.session.model?.contextWindow).toBe(500000);
		expect(old.contextWindow).toBe(272000);
	});
	it("scoped cycling resolves refreshed models rather than frozen scope metadata", async () => {
		const h = await createHarness({
			models: [
				{ id: "selected", contextWindow: 272000 },
				{ id: "other", contextWindow: 100000 },
			],
		});
		harnesses.push(h);
		const old = h.models[0];
		const other = h.models[1];
		h.session.setScopedModels([{ model: old }, { model: other }]);
		h.session.modelRegistry.registerProvider(old.provider, {
			api: old.api,
			baseUrl: old.baseUrl,
			apiKey: "faux-key",
			models: [{ ...old, contextWindow: 500000 }, other],
		});
		await h.session.setModel(other);
		expect((await h.session.cycleModel())?.model.contextWindow).toBe(500000);
	});
});
