import type { AnaId, AnaLedgerEvent } from "@twin-sparrow/agent";

export interface AnaEventListOptions {
	readonly after?: AnaId;
	readonly limit?: number;
}

export interface AnaEventStore {
	append(event: AnaLedgerEvent): AnaLedgerEvent;
	list(options?: AnaEventListOptions): readonly AnaLedgerEvent[];
}

export class InMemoryAnaEventStore implements AnaEventStore {
	readonly #events: AnaLedgerEvent[] = [];

	append(event: AnaLedgerEvent): AnaLedgerEvent {
		this.#events.push(event);
		return event;
	}

	list(options: AnaEventListOptions = {}): readonly AnaLedgerEvent[] {
		const start =
			options.after === undefined
				? 0
				: this.#events.findIndex((event) => event.id === options.after) + 1;
		const safeStart = start < 0 ? 0 : start;
		const limit = options.limit ?? 100;
		return this.#events.slice(safeStart, safeStart + limit);
	}
}
