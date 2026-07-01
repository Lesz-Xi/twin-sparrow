import type { AnaErrorCode, AnaId, AnaIsoTimestamp } from "@twin-sparrow/agent";

export type AnaAuditAction =
	| "device.register"
	| "device.authorize"
	| "device.revoke"
	| "rate.limit";

export type AnaAuditOutcome = "success" | "failure";

export interface AnaAuditEvent {
	readonly id: AnaId;
	readonly action: AnaAuditAction;
	readonly outcome: AnaAuditOutcome;
	readonly createdAt: AnaIsoTimestamp;
	readonly actorDeviceId?: AnaId;
	readonly targetDeviceId?: AnaId;
	readonly errorCode?: AnaErrorCode;
	readonly message?: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AnaAuditLog {
	append(event: AnaAuditEvent): AnaAuditEvent;
	list(): readonly AnaAuditEvent[];
}

export class InMemoryAnaAuditLog implements AnaAuditLog {
	readonly #events: AnaAuditEvent[] = [];

	append(event: AnaAuditEvent): AnaAuditEvent {
		this.#events.push(event);
		return event;
	}

	list(): readonly AnaAuditEvent[] {
		return [...this.#events];
	}
}

export function redactAnaAuditMetadata(
	metadata: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
	const redacted: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(metadata)) {
		redacted[key] = shouldRedactAuditKey(key) ? "[redacted]" : value;
	}
	return redacted;
}

function shouldRedactAuditKey(key: string): boolean {
	const normalized = key.toLowerCase();
	return (
		normalized.includes("token") ||
		normalized.includes("authorization") ||
		normalized.includes("secret")
	);
}
