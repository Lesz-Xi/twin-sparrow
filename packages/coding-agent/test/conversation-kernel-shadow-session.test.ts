import { fauxAssistantMessage } from "@twin-sparrow/ai";
import { describe, expect, it } from "vitest";
import {
	CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
	findLatestPersistedConversationKernelShadowSnapshot,
} from "../src/core/conversation-kernel-shadow-persistence.js";
import { createHarness } from "./suite/harness.js";

describe("AgentSession conversation-kernel shadow recording", () => {
	it("retains the latest passive shadow ledger after a normal prompt", async () => {
		const harness = await createHarness();
		try {
			harness.setResponses([fauxAssistantMessage("shadow visible")]);

			await harness.session.prompt("show the shadow ledger");
			const snapshot =
				await harness.session.getConversationKernelShadowSnapshot();

			expect(snapshot).toBeDefined();
			expect(snapshot?.created.session.surface).toBe("tui");
			expect(snapshot?.created.session.sessionContext).toContain(
				"coding-agent:",
			);
			expect(snapshot?.events.map((event) => event.eventType)).toEqual([
				"session.created",
				"session.started",
				"user.input.text",
				"assistant.utterance",
				"session.ending",
				"transcript.ready",
				"summary.ready",
				"session.ended",
			]);
			expect(snapshot?.ghostStateValid).toBe(true);
			const sessionEntries = harness.sessionManager.getBranch();
			expect(
				sessionEntries.some(
					(entry) =>
						entry.type === "custom" &&
						entry.customType === CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
				),
			).toBe(true);
			expect(
				findLatestPersistedConversationKernelShadowSnapshot(sessionEntries)
					?.ghostStateValid,
			).toBe(true);
			expect(harness.session.conversationKernelShadowError).toBeUndefined();
		} finally {
			harness.cleanup();
		}
	});

	it("reports no shadow snapshot before the first normal prompt", async () => {
		const harness = await createHarness();
		try {
			await expect(
				harness.session.getConversationKernelShadowSnapshot(),
			).resolves.toBeUndefined();
			expect(harness.session.conversationKernelShadowError).toBeUndefined();
		} finally {
			harness.cleanup();
		}
	});
});
