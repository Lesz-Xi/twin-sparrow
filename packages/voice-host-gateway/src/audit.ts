import type { VoiceHostNativeKind } from "./transport-control.js";

export type VoiceHostAuditAction =
	| "enrollment.opened"
	| "enrollment.accepted"
	| "enrollment.rejected"
	| "enrollment.expired"
	| "authentication.accepted"
	| "authentication.rejected"
	| "host.revoked"
	| "connection.opened"
	| "connection.closed"
	| "binding.rejected"
	| "rate.limit"
	| "backpressure";

export type VoiceHostAuditOutcome = "success" | "failure";

export type VoiceHostAuditEvent = {
	readonly eventId: string;
	readonly action: VoiceHostAuditAction;
	readonly outcome: VoiceHostAuditOutcome;
	readonly timestamp: string;
	readonly reasonCode?: string;
	readonly gatewayId?: string;
	readonly hostId?: string;
	readonly connectionId?: string;
	readonly sessionId?: string;
	readonly hostKind?: VoiceHostNativeKind;
	readonly capabilityNames?: readonly string[];
	readonly frameByteCount?: number;
	readonly queueDepth?: number;
	readonly latencyMs?: number;
};

export type VoiceHostAuditEventInput = Omit<
	VoiceHostAuditEvent,
	"eventId" | "timestamp"
>;

export interface VoiceHostAuditLog {
	append(event: VoiceHostAuditEvent): void;
	list(): readonly VoiceHostAuditEvent[];
}

const cloneAuditEvent = (event: VoiceHostAuditEvent): VoiceHostAuditEvent => ({
	...event,
	...(event.capabilityNames === undefined
		? {}
		: { capabilityNames: [...event.capabilityNames] }),
});

export class InMemoryVoiceHostAuditLog implements VoiceHostAuditLog {
	readonly #events: VoiceHostAuditEvent[] = [];
	readonly #maximumEvents: number;

	constructor(maximumEvents = 1024) {
		if (
			!Number.isInteger(maximumEvents) ||
			maximumEvents < 1 ||
			maximumEvents > 100_000
		) {
			throw new RangeError(
				"Voice host in-memory audit bound must be from 1 through 100000 events.",
			);
		}
		this.#maximumEvents = maximumEvents;
	}

	append(event: VoiceHostAuditEvent): void {
		this.#events.push(cloneAuditEvent(event));
		while (this.#events.length > this.#maximumEvents) {
			this.#events.shift();
		}
	}

	list(): readonly VoiceHostAuditEvent[] {
		return this.#events.map(cloneAuditEvent);
	}
}
