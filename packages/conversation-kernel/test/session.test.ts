import { describe, expect, it } from "vitest";
import type { AnyConversationEvent } from "../src/index.js";
import {
	ConversationKernel,
	ConversationKernelError,
	InMemoryCompanionProfileRegistry,
	InMemoryConversationSessionStore,
	toInferenceId,
	toSessionId,
	validateGhostState,
} from "../src/index.js";

const eventAt = (
	events: readonly AnyConversationEvent[],
	index: number,
): AnyConversationEvent => {
	const event = events[index];
	if (event === undefined) {
		throw new Error(`Missing event at index ${index}`);
	}
	return event;
};

const clockFrom = (timestamps: readonly string[]): (() => string) => {
	let index = 0;
	return () => {
		const timestamp = timestamps[index];
		if (timestamp === undefined) {
			throw new Error(`Missing deterministic timestamp at index ${index}`);
		}
		index += 1;
		return timestamp;
	};
};

describe("ConversationKernel session lifecycle", () => {
	it("creates an active session and records created/started lifecycle events", async () => {
		const sessionId = toSessionId("session-phase-4-create");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T01:00:00.000Z",
				"2026-08-31T01:00:01.000Z",
			]),
			sessionIdGenerator: () => sessionId,
		});

		const result = await kernel.createSession({
			companionId: "atoman",
			surface: "test",
			sessionContext: "phase 4 lifecycle test",
		});

		expect(result.session).toMatchObject({
			id: sessionId,
			companionId: "atoman",
			surface: "test",
			status: "active",
			createdAt: "2026-08-31T01:00:00.000Z",
			sessionContext: "phase 4 lifecycle test",
			nextSeq: 3,
			nextTurnIdx: 1,
		});
		expect(result.profile.displayName).toBe("Atoman");
		expect(result.events.map((event) => event.eventType)).toEqual([
			"session.created",
			"session.started",
		]);
		expect(result.events.map((event) => event.seq)).toEqual([1, 2]);

		const snapshot = await kernel.getSession(sessionId);
		expect(snapshot?.events.map((event) => event.eventType)).toEqual([
			"session.created",
			"session.started",
		]);
		expect(snapshot?.session.status).toBe("active");
	});

	it("defaults to the mixed base companion profile", async () => {
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T01:10:00.000Z",
				"2026-08-31T01:10:01.000Z",
			]),
			sessionIdGenerator: () => toSessionId("session-base-profile"),
		});

		const result = await kernel.createSession({ surface: "test" });

		expect(result.session.companionId).toBe("twin-sparrow-base");
		expect(result.profile.activation).toBe("mixed");
	});

	it("rejects unknown companion profiles before recording events", async () => {
		const registry = new InMemoryCompanionProfileRegistry([]);
		const kernel = new ConversationKernel({
			profileRegistry: registry,
			clock: clockFrom(["2026-08-31T01:20:00.000Z"]),
			sessionIdGenerator: () => toSessionId("session-missing-profile"),
		});

		await expect(
			kernel.createSession({ companionId: "solaris", surface: "test" }),
		).rejects.toMatchObject({
			code: "PROFILE_NOT_FOUND",
		});
		expect(
			await kernel.listEvents(toSessionId("session-missing-profile")),
		).toEqual([]);
	});

	it("processes a deterministic text turn with stable turn and inference witnesses", async () => {
		const sessionId = toSessionId("session-phase-5-turn");
		const inferenceId = toInferenceId("inference-phase-5-turn");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T02:00:00.000Z",
				"2026-08-31T02:00:01.000Z",
				"2026-08-31T02:00:02.000Z",
				"2026-08-31T02:00:03.000Z",
			]),
			sessionIdGenerator: () => sessionId,
			inferenceIdGenerator: () => inferenceId,
		});

		await kernel.createSession({ companionId: "atoman", surface: "test" });
		const turn = await kernel.processTextTurn({
			sessionId,
			text: "Ship phase 5",
		});

		expect(turn.turnIdx).toBe(1);
		expect(turn.inferenceId).toBe(inferenceId);
		expect(turn.session.nextSeq).toBe(5);
		expect(turn.session.nextTurnIdx).toBe(2);
		expect(turn.events.map((event) => event.eventType)).toEqual([
			"user.input.text",
			"assistant.utterance",
		]);
		expect(turn.events.map((event) => event.seq)).toEqual([3, 4]);
		const userInput = eventAt(turn.events, 0);
		const assistantUtterance = eventAt(turn.events, 1);
		expect(userInput.turnIdx).toBe(1);
		expect(assistantUtterance.turnIdx).toBe(1);
		expect(assistantUtterance.inferenceId).toBe(inferenceId);
		expect(assistantUtterance.properties).toMatchObject({
			text: "Atoman recorded turn 1: Ship phase 5",
			generatorId: "deterministic-m1",
		});
		expect(validateGhostState(await kernel.listEvents(sessionId))).toEqual([]);
	});

	it("increments turn witnesses across multiple text turns", async () => {
		const sessionId = toSessionId("session-phase-5-two-turns");
		const inferenceIds = [
			toInferenceId("inference-phase-5-1"),
			toInferenceId("inference-phase-5-2"),
		] as const;
		let inferenceIndex = 0;
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T02:10:00.000Z",
				"2026-08-31T02:10:01.000Z",
				"2026-08-31T02:10:02.000Z",
				"2026-08-31T02:10:03.000Z",
				"2026-08-31T02:10:04.000Z",
				"2026-08-31T02:10:05.000Z",
			]),
			sessionIdGenerator: () => sessionId,
			inferenceIdGenerator: () => {
				const inferenceId = inferenceIds[inferenceIndex];
				if (inferenceId === undefined) {
					throw new Error(`Missing inference id at index ${inferenceIndex}`);
				}
				inferenceIndex += 1;
				return inferenceId;
			},
		});

		await kernel.createSession({ companionId: "solaris", surface: "test" });
		const firstTurn = await kernel.processTextTurn({
			sessionId,
			text: "First",
		});
		const secondTurn = await kernel.processTextTurn({
			sessionId,
			text: "Second",
		});

		expect(firstTurn.turnIdx).toBe(1);
		expect(firstTurn.inferenceId).toBe(inferenceIds[0]);
		expect(secondTurn.turnIdx).toBe(2);
		expect(secondTurn.inferenceId).toBe(inferenceIds[1]);
		expect(secondTurn.session.nextSeq).toBe(7);
		expect(secondTurn.session.nextTurnIdx).toBe(3);
		expect(
			(await kernel.listEvents(sessionId)).map((event) => event.seq),
		).toEqual([1, 2, 3, 4, 5, 6]);
	});

	it("rejects text turns after a session has ended without appending events", async () => {
		const sessionId = toSessionId("session-phase-5-ended-reject");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T02:20:00.000Z",
				"2026-08-31T02:20:01.000Z",
				"2026-08-31T02:20:02.000Z",
				"2026-08-31T02:20:03.000Z",
				"2026-08-31T02:20:04.000Z",
				"2026-08-31T02:20:05.000Z",
			]),
			sessionIdGenerator: () => sessionId,
			inferenceIdGenerator: () => toInferenceId("unused-after-ended"),
		});

		await kernel.createSession({ surface: "test" });
		await kernel.endSession(sessionId);

		await expect(
			kernel.processTextTurn({ sessionId, text: "too late" }),
		).rejects.toMatchObject({ code: "SESSION_NOT_ACTIVE" });
		expect(await kernel.listEvents(sessionId)).toHaveLength(6);
	});

	it("ends a session by recording finalization and ended events", async () => {
		const sessionId = toSessionId("session-phase-4-end");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T01:30:00.000Z",
				"2026-08-31T01:30:01.000Z",
				"2026-08-31T01:30:02.000Z",
				"2026-08-31T01:30:03.000Z",
				"2026-08-31T01:30:04.000Z",
				"2026-08-31T01:30:05.000Z",
			]),
			sessionIdGenerator: () => sessionId,
		});

		await kernel.createSession({ companionId: "solaris", surface: "test" });
		const ended = await kernel.endSession(sessionId);

		expect(ended.alreadyEnded).toBe(false);
		expect(ended.session.status).toBe("ended");
		expect(ended.session.endedAt).toBe("2026-08-31T01:30:05.000Z");
		expect(ended.session.nextSeq).toBe(7);
		expect(ended.events.map((event) => event.eventType)).toEqual([
			"session.ending",
			"transcript.ready",
			"summary.ready",
			"session.ended",
		]);
		expect(ended.events.map((event) => event.seq)).toEqual([3, 4, 5, 6]);

		const events = await kernel.listEvents(sessionId);
		expect(events.map((event) => event.eventType)).toEqual([
			"session.created",
			"session.started",
			"session.ending",
			"transcript.ready",
			"summary.ready",
			"session.ended",
		]);
	});

	it("keeps endSession idempotent once a session is ended", async () => {
		const sessionId = toSessionId("session-phase-4-idempotent-end");
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T01:40:00.000Z",
				"2026-08-31T01:40:01.000Z",
				"2026-08-31T01:40:02.000Z",
				"2026-08-31T01:40:03.000Z",
				"2026-08-31T01:40:04.000Z",
				"2026-08-31T01:40:05.000Z",
			]),
			sessionIdGenerator: () => sessionId,
		});

		await kernel.createSession({ surface: "test" });
		await kernel.endSession(sessionId);
		const secondEnd = await kernel.endSession(sessionId);

		expect(secondEnd.alreadyEnded).toBe(true);
		expect(secondEnd.events).toEqual([]);
		expect(await kernel.listEvents(sessionId)).toHaveLength(6);
	});

	it("rejects ending a missing session", async () => {
		const kernel = new ConversationKernel();

		await expect(kernel.endSession("missing-session")).rejects.toBeInstanceOf(
			ConversationKernelError,
		);
		await expect(kernel.endSession("missing-session")).rejects.toMatchObject({
			code: "SESSION_NOT_FOUND",
		});
	});
});

describe("session/profile copy boundaries", () => {
	it("returns cloned profile snapshots from the registry", async () => {
		const registry = new InMemoryCompanionProfileRegistry();

		const first = await registry.get("solaris");
		const second = await registry.get("solaris");

		expect(first).toBeDefined();
		expect(second).toBeDefined();
		expect(first).not.toBe(second);
		expect(first?.baseDoctrineRefs).not.toBe(second?.baseDoctrineRefs);
		expect(first?.defaultMemoryScopes).not.toBe(second?.defaultMemoryScopes);
	});

	it("returns cloned session snapshots from the session store", async () => {
		const kernel = new ConversationKernel({
			clock: clockFrom([
				"2026-08-31T01:50:00.000Z",
				"2026-08-31T01:50:01.000Z",
			]),
			sessionIdGenerator: () => toSessionId("session-copy-boundary"),
			sessionStore: new InMemoryConversationSessionStore(),
		});

		const created = await kernel.createSession({ surface: "test" });
		const fetched = await kernel.getSession(created.session.id);

		expect(fetched?.session).toEqual(created.session);
		expect(fetched?.session).not.toBe(created.session);
		expect(fetched?.session.memoryScopes).not.toBe(
			created.session.memoryScopes,
		);
	});
});
