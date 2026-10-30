import type { ConversationKernelShadowSnapshot } from "@twin-sparrow/agent";
import { describe, expect, it } from "vitest";
import {
	CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
	createPersistedConversationKernelShadowLedger,
	findLatestPersistedConversationKernelShadowSnapshot,
	isConversationKernelShadowSnapshot,
} from "../src/core/conversation-kernel-shadow-persistence.js";
import type { SessionEntry } from "../src/core/session-manager.js";

type ShadowSessionId =
	ConversationKernelShadowSnapshot["created"]["session"]["id"];

const createSnapshot = (
	sessionId: ShadowSessionId,
): ConversationKernelShadowSnapshot => ({
	created: {
		session: {
			id: sessionId,
			companionId: "solaris",
			surface: "tui",
			status: "active",
			createdAt: "2026-08-31T00:00:00.000Z",
			sessionContext: "coding-agent:test-session",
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
			id: "solaris",
			displayName: "Solaris",
			activation: "solaris",
			baseDoctrineRefs: [],
			defaultTurnPolicy: {
				turnTakingPatience: "high",
				interruptibility: "medium",
				idleEngagement: "patient",
			},
			defaultMemoryScopes: [],
			defaultSourceScopes: [],
			defaultTools: [],
			defaultObjectives: [],
			defaultGuardrails: [],
		},
		events: [],
	},
	events: [
		{
			sessionId,
			seq: 1,
			timestamp: "2026-08-31T00:00:01.000Z",
			messageType: "interaction",
			eventType: "user.input.text",
			turnIdx: 1,
			properties: { text: "persist me", length: 10 },
		},
	],
	ghostStateValid: true,
	ghostStateIssues: [],
});

const createCustomEntry = (id: string, data: unknown): SessionEntry => ({
	type: "custom",
	customType: CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
	data,
	id,
	parentId: null,
	timestamp: "2026-08-31T00:00:02.000Z",
});

describe("conversation-kernel shadow persistence", () => {
	it("accepts a structurally valid persisted shadow snapshot", () => {
		const snapshot = createSnapshot("snapshot-valid" as ShadowSessionId);

		expect(isConversationKernelShadowSnapshot(snapshot)).toBe(true);
	});

	it("finds the latest valid persisted shadow ledger", () => {
		const older = createSnapshot("snapshot-older" as ShadowSessionId);
		const newer = createSnapshot("snapshot-newer" as ShadowSessionId);
		const entries: readonly SessionEntry[] = [
			createCustomEntry(
				"older",
				createPersistedConversationKernelShadowLedger(older),
			),
			createCustomEntry("invalid", { version: 1, snapshot: { bad: true } }),
			createCustomEntry(
				"newer",
				createPersistedConversationKernelShadowLedger(newer),
			),
		];

		expect(findLatestPersistedConversationKernelShadowSnapshot(entries)).toBe(
			newer,
		);
	});

	it("skips missing and malformed newer payloads without losing an older valid snapshot", () => {
		const snapshot = createSnapshot("snapshot-retained" as ShadowSessionId);
		const entries: readonly SessionEntry[] = [
			createCustomEntry(
				"valid",
				createPersistedConversationKernelShadowLedger(snapshot),
			),
			{
				type: "custom",
				customType: CONVERSATION_KERNEL_SHADOW_LEDGER_CUSTOM_TYPE,
				id: "missing-data",
				parentId: null,
				timestamp: "2026-08-31T00:00:03.000Z",
			},
			...(
				[
					undefined,
					null,
					[],
					"invalid",
					{ version: 1, snapshot: null },
				] as const
			).map((data, index) => createCustomEntry(`malformed-${index}`, data)),
		];
		expect(findLatestPersistedConversationKernelShadowSnapshot(entries)).toBe(
			snapshot,
		);
		expect(
			findLatestPersistedConversationKernelShadowSnapshot(entries.slice(1)),
		).toBeUndefined();
		expect(
			findLatestPersistedConversationKernelShadowSnapshot([]),
		).toBeUndefined();
	});

	it("ignores invalid or unrelated custom entries", () => {
		const entries: readonly SessionEntry[] = [
			{
				type: "custom",
				customType: "other",
				data: createPersistedConversationKernelShadowLedger(
					createSnapshot("snapshot-ignored" as ShadowSessionId),
				),
				id: "other",
				parentId: null,
				timestamp: "2026-08-31T00:00:02.000Z",
			},
			createCustomEntry("invalid", { version: 2 }),
		];

		expect(
			findLatestPersistedConversationKernelShadowSnapshot(entries),
		).toBeUndefined();
	});
});
