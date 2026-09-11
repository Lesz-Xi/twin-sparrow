import type { ConversationKernelShadowSnapshot } from "@twin-sparrow/agent";
import { describe, expect, it } from "vitest";
import { formatConversationKernelShadowDebug } from "../src/core/conversation-kernel-shadow-debug.js";

type ShadowSessionId =
	ConversationKernelShadowSnapshot["created"]["session"]["id"];
type ShadowInferenceId = NonNullable<
	ConversationKernelShadowSnapshot["events"][number]["inferenceId"]
>;

const shadowSessionId = "debug-shadow-session" as ShadowSessionId;
const shadowInferenceId = "shadow-inference-1" as ShadowInferenceId;

const createSnapshot = (): ConversationKernelShadowSnapshot => ({
	created: {
		session: {
			id: shadowSessionId,
			companionId: "atoman",
			surface: "tui",
			status: "active",
			createdAt: "2026-08-31T00:00:00.000Z",
			sessionContext: "coding-agent live-loop shadow",
			memoryScopes: [],
			sourceScopes: [],
			retrievalPolicy: "balanced",
			policy: {
				aiDisclosure: "always",
				observation: {
					allowAudioProsody: false,
					allowVisualScene: false,
					allowBiometricEmotion: false,
					allowScreenContext: false,
				},
				toolExecution: "allow-safe-only",
			},
			nextSeq: 3,
			nextTurnIdx: 2,
		},
		profile: {
			id: "atoman",
			displayName: "Atoman",
			activation: "atoman",
			baseDoctrineRefs: [],
			defaultTurnPolicy: {
				turnTakingPatience: "low",
				interruptibility: "high",
				idleEngagement: "off",
			},
			defaultMemoryScopes: [],
			defaultSourceScopes: [],
			defaultTools: [],
			defaultObjectives: [],
			defaultGuardrails: [],
		},
		events: [],
	},
	ended: {
		session: {
			id: shadowSessionId,
			companionId: "atoman",
			surface: "tui",
			status: "ended",
			createdAt: "2026-08-31T00:00:00.000Z",
			endedAt: "2026-08-31T00:00:02.000Z",
			sessionContext: "coding-agent live-loop shadow",
			memoryScopes: [],
			sourceScopes: [],
			retrievalPolicy: "balanced",
			policy: {
				aiDisclosure: "always",
				observation: {
					allowAudioProsody: false,
					allowVisualScene: false,
					allowBiometricEmotion: false,
					allowScreenContext: false,
				},
				toolExecution: "allow-safe-only",
			},
			nextSeq: 5,
			nextTurnIdx: 2,
		},
		events: [],
	},
	events: [
		{
			sessionId: shadowSessionId,
			seq: 1,
			timestamp: "2026-08-31T00:00:00.000Z",
			messageType: "interaction",
			eventType: "user.input.text",
			turnIdx: 1,
			properties: { text: "hello kernel", length: 12 },
		},
		{
			sessionId: shadowSessionId,
			seq: 2,
			timestamp: "2026-08-31T00:00:01.000Z",
			messageType: "interaction",
			eventType: "assistant.utterance",
			turnIdx: 1,
			inferenceId: shadowInferenceId,
			properties: {
				text: "hello operator",
				length: 14,
				generatorId: "agent-shadow-recorder",
			},
		},
	],
	ghostStateValid: true,
	ghostStateIssues: [],
});

describe("formatConversationKernelShadowDebug", () => {
	it("explains when no shadow ledger is available yet", () => {
		const output = formatConversationKernelShadowDebug({
			status: "unavailable",
			reason: "no completed agent run has been shadow-recorded yet",
		});

		expect(output).toContain("status: unavailable");
		expect(output).toContain("Run a normal prompt first");
	});

	it("formats a compact valid shadow ledger", () => {
		const output = formatConversationKernelShadowDebug({
			status: "available",
			snapshot: createSnapshot(),
		});

		expect(output).toContain("session: debug-shadow-session");
		expect(output).toContain("companion: atoman");
		expect(output).toContain("surface: tui");
		expect(output).toContain("ghost-state: valid");
		expect(output).toContain("user.input.text");
		expect(output).toContain('"hello kernel"');
		expect(output).toContain("assistant.utterance");
		expect(output).toContain("shadow-inference-1");
	});

	it("renders ghost-state issues when the ledger is invalid", () => {
		const snapshot = {
			...createSnapshot(),
			ghostStateValid: false,
			ghostStateIssues: [
				{
					code: "MISSING_OBLIGATION",
					message: "Tool call was not consumed.",
				},
			],
		} satisfies ConversationKernelShadowSnapshot;

		const output = formatConversationKernelShadowDebug({
			status: "available",
			snapshot,
		});

		expect(output).toContain("ghost-state: invalid");
		expect(output).toContain("MISSING_OBLIGATION");
		expect(output).toContain("Tool call was not consumed.");
	});
});
