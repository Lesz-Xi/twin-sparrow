import type { AssistantMessage } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import { deriveRunTraceAperture } from "../src/core/agent-session.js";

const ZERO_USAGE = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

function asst(content: AssistantMessage["content"]): AssistantMessage {
	return {
		role: "assistant",
		content,
		api: "anthropic-messages" as AssistantMessage["api"],
		provider: "anthropic" as AssistantMessage["provider"],
		model: "claude",
		usage: ZERO_USAGE,
		stopReason: "stop" as AssistantMessage["stopReason"],
		timestamp: 0,
	};
}
const thinking = (t: string) => ({ type: "thinking" as const, thinking: t });
const text = (t: string) => ({ type: "text" as const, text: t });
const call = (id: string) => ({
	type: "toolCall" as const,
	id,
	name: "read",
	arguments: {},
});

describe("deriveRunTraceAperture (trace-aperture continuity)", () => {
	it("a thinking-bearing message becomes the run's latest, stamps nothing", () => {
		const r = deriveRunTraceAperture(
			asst([thinking("reason A"), call("t1")]),
			undefined,
		);
		expect(r.runThinking).toBe("reason A");
		expect(r.stamp).toBeUndefined();
	});

	it("a tool-only message inherits and is stamped with the run's latest reasoning", () => {
		const r = deriveRunTraceAperture(asst([call("t2")]), "reason A");
		expect(r.runThinking).toBe("reason A");
		expect(r.stamp).toBe("reason A");
	});

	it("a tool-only message with no prior reasoning is not stamped", () => {
		const r = deriveRunTraceAperture(asst([call("t2")]), undefined);
		expect(r.stamp).toBeUndefined();
		expect(r.runThinking).toBeUndefined();
	});

	it("a text-only message stamps nothing and leaves the run reasoning unchanged", () => {
		const r = deriveRunTraceAperture(asst([text("done")]), "reason A");
		expect(r.stamp).toBeUndefined();
		expect(r.runThinking).toBe("reason A");
	});

	it("a later thinking message updates the run's latest reasoning", () => {
		const r = deriveRunTraceAperture(
			asst([thinking("reason B"), call("t3")]),
			"reason A",
		);
		expect(r.runThinking).toBe("reason B");
		expect(r.stamp).toBeUndefined();
	});
});
