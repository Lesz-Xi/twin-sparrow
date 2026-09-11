import type {
	AnyConversationEvent,
	AppendConversationEventInput,
	SessionId,
} from "./types.js";

export type EventLedgerErrorCode =
	| "EVENT_SESSION_MISMATCH"
	| "EVENT_ORDER_VIOLATION";

export class EventLedgerError extends Error {
	readonly code: EventLedgerErrorCode;
	readonly details?: unknown;

	constructor(code: EventLedgerErrorCode, message: string, details?: unknown) {
		super(message);
		this.name = "EventLedgerError";
		this.code = code;
		this.details = details;
	}
}

export interface EventLedgerStore {
	append<TEvent extends AnyConversationEvent>(
		event: AppendConversationEventInput<TEvent>,
	): Promise<TEvent>;
	list(sessionId: SessionId): Promise<readonly AnyConversationEvent[]>;
}

export type Clock = () => string;

const defaultClock: Clock = () => new Date().toISOString();

export class InMemoryEventLedgerStore implements EventLedgerStore {
	readonly #eventsBySession = new Map<SessionId, AnyConversationEvent[]>();
	readonly #clock: Clock;

	constructor(clock: Clock = defaultClock) {
		this.#clock = clock;
	}

	async append<TEvent extends AnyConversationEvent>(
		event: AppendConversationEventInput<TEvent>,
	): Promise<TEvent> {
		const existing = this.#eventsBySession.get(event.sessionId) ?? [];
		const seq = existing.length + 1;
		const timestamp = event.timestamp ?? this.#clock();
		const nextEvent = { ...event, seq, timestamp } as TEvent;

		if (nextEvent.sessionId !== event.sessionId) {
			throw new EventLedgerError(
				"EVENT_SESSION_MISMATCH",
				"Appended event changed session identity during ledger write.",
				{ expected: event.sessionId, actual: nextEvent.sessionId },
			);
		}

		const lastEvent = existing.at(-1);
		if (lastEvent !== undefined && seq !== lastEvent.seq + 1) {
			throw new EventLedgerError(
				"EVENT_ORDER_VIOLATION",
				"Ledger sequence allocation produced a non-monotonic event.",
				{ previousSeq: lastEvent.seq, nextSeq: seq },
			);
		}

		this.#eventsBySession.set(event.sessionId, [...existing, nextEvent]);
		return nextEvent;
	}

	async list(sessionId: SessionId): Promise<readonly AnyConversationEvent[]> {
		return [...(this.#eventsBySession.get(sessionId) ?? [])];
	}
}
