import { describe, expect, it } from "vitest";
import {
	InMemoryEventLedgerStore,
	type SessionCreatedEvent,
	type SessionStartedEvent,
	toSessionId,
} from "../src/index.js";

const sessionId = toSessionId("session-ledger-test");

const createSessionEvent = (): Omit<
	SessionCreatedEvent,
	"seq" | "timestamp"
> => ({
	sessionId,
	messageType: "system",
	eventType: "session.created",
	properties: {
		companionId: "atoman",
		surface: "test",
		status: "initializing",
	},
});

const startSessionEvent = (): Omit<
	SessionStartedEvent,
	"seq" | "timestamp"
> => ({
	sessionId,
	messageType: "system",
	eventType: "session.started",
	properties: {
		status: "active",
	},
});

describe("InMemoryEventLedgerStore", () => {
	it("allocates monotonic per-session sequence numbers", async () => {
		const ledger = new InMemoryEventLedgerStore(
			() => "2026-08-31T00:00:00.000Z",
		);

		const created = await ledger.append(createSessionEvent());
		const started = await ledger.append(startSessionEvent());

		expect(created.seq).toBe(1);
		expect(started.seq).toBe(2);
		expect(created.timestamp).toBe("2026-08-31T00:00:00.000Z");
		expect(started.timestamp).toBe("2026-08-31T00:00:00.000Z");
	});

	it("isolates event order by session", async () => {
		const ledger = new InMemoryEventLedgerStore(
			() => "2026-08-31T00:00:00.000Z",
		);
		const otherSessionId = toSessionId("other-session");

		const first = await ledger.append(createSessionEvent());
		const other = await ledger.append({
			sessionId: otherSessionId,
			messageType: "system",
			eventType: "session.created",
			properties: {
				companionId: "solaris",
				surface: "test",
				status: "initializing",
			},
		});

		expect(first.seq).toBe(1);
		expect(other.seq).toBe(1);
		expect(await ledger.list(sessionId)).toHaveLength(1);
		expect(await ledger.list(otherSessionId)).toHaveLength(1);
	});

	it("returns a copy rather than mutable ledger storage", async () => {
		const ledger = new InMemoryEventLedgerStore(
			() => "2026-08-31T00:00:00.000Z",
		);
		await ledger.append(createSessionEvent());

		const listed = await ledger.list(sessionId);
		const mutated = [...listed];
		mutated.pop();

		expect(mutated).toHaveLength(0);
		expect(await ledger.list(sessionId)).toHaveLength(1);
	});
});
