import { type TUI, truncateToWidth, visibleWidth } from "@twin-sparrow/tui";
import type { WatchRegistry } from "../../../core/watches/watch-registry.js";
import { theme } from "../theme/theme.js";
import type { BandHead } from "./custom-editor.js";
import {
	type LedgerRow,
	ledgerRowParts,
	openRows,
	registryLedgerActions,
	rowKey,
	WatchLedgerComponent,
} from "./watch-ledger.js";

/** The head never takes more than this many rows while the ledger is shut. */
export const HEAD_ROWS = 3;

/**
 * The prompt card's head: what is open, drawn inside the prompt band above
 * the prompt — letters waiting for this seat, runs still going, ended runs
 * waiting for Chief. Absent at rest. `/watch`, a click on the head or on the
 * catchword opens the ledger in the same place, the prompt (and its draft)
 * still in view below; Esc folds it back. While open the ledger holds the
 * keys, so a letter typed for the prompt never stops a run.
 */
export class WatchHead implements BandHead {
	private ledger: WatchLedgerComponent | undefined;
	private ticker: ReturnType<typeof setInterval> | undefined;
	private disposed = false;
	private readonly unsubscribe: () => void;
	private readonly unmount: () => void;

	constructor(
		private readonly registry: WatchRegistry,
		private readonly tui: TUI,
		/** False while an extension's editor stands in for the prompt. */
		isShown: () => boolean = () => true,
		private readonly now: () => number = Date.now,
	) {
		this.unsubscribe = registry.subscribe(() => {
			this.syncTicker();
			tui.requestRender();
		});
		this.unmount = registry.mountSurface({
			get shown() {
				return isShown();
			},
			open: () => this.open(),
			// A newer head took over (this interactive mode was never stopped).
			replaced: () => this.dispose(),
		});
		this.syncTicker();
	}

	get active(): boolean {
		return this.ledger !== undefined;
	}

	/** Open the ledger in place, on `key`'s row when given. */
	open(key?: string): void {
		if (this.disposed) return;
		this.ledger ??= new WatchLedgerComponent(
			this.registry,
			this.tui,
			registryLedgerActions(this.registry, () => this.close()),
			this.now,
		);
		if (key) this.ledger.select(key);
		this.tui.requestRender();
	}

	close(): void {
		this.ledger?.dispose();
		this.ledger = undefined;
		this.tui.requestRender();
	}

	handleInput(data: string): boolean {
		if (!this.ledger) return false;
		this.ledger.handleInput(data);
		return true;
	}

	/** A click on head row `row` opens the ledger on what that row shows. */
	handleClick(row: number): void {
		if (this.ledger) return;
		const target = headRows(openRows(this.registry)).shown[row];
		this.open(target ? rowKey(target) : undefined);
	}

	render(width: number): string[] {
		const columns = Math.max(0, Math.floor(width));
		if (columns === 0 || this.disposed) return [];
		if (this.ledger) return this.ledger.renderBody(columns);
		const { shown, hidden } = headRows(openRows(this.registry));
		if (shown.length === 0) return [];
		const now = this.now();
		const lines = shown.map((row) => {
			const [left, right] = ledgerRowParts(row, this.registry, now);
			return spread(left, right, columns);
		});
		if (hidden > 0)
			lines.push(
				truncateToWidth(
					theme.fg("dim", `+${hidden} more · /watch opens the ledger`),
					columns,
					"…",
				),
			);
		return lines;
	}

	/** Idempotent: unsubscribes, unmounts and stops the ticker once. */
	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		// No render request: the interface may already be stopping.
		this.ledger?.dispose();
		this.ledger = undefined;
		this.unsubscribe();
		this.unmount();
		if (this.ticker) clearInterval(this.ticker);
		this.ticker = undefined;
	}

	/** Elapsed times move once a second, and only while a run is live. */
	private syncTicker(): void {
		const live = !this.disposed && this.registry.runningRuns().length > 0;
		if (live && !this.ticker) {
			this.ticker = setInterval(() => this.tui.requestRender(), 1000);
			this.ticker.unref?.();
		} else if (!live && this.ticker) {
			clearInterval(this.ticker);
			this.ticker = undefined;
		}
	}
}

/**
 * The rows the head shows, in ledger order: all of them when they fit,
 * else HEAD_ROWS - 1 and a count. A kind that is open is never hidden
 * entirely — three letters cannot push a live run out of view.
 */
export function headRows(rows: readonly LedgerRow[]): {
	shown: LedgerRow[];
	hidden: number;
} {
	if (rows.length <= HEAD_ROWS) return { shown: [...rows], hidden: 0 };
	const slots = HEAD_ROWS - 1;
	const picked = new Set<LedgerRow>();
	for (const kind of ["landing", "run"] as const) {
		const first = rows.find((row) => row.kind === kind);
		if (first && picked.size < slots) picked.add(first);
	}
	for (const row of rows) if (picked.size < slots) picked.add(row);
	const shown = rows.filter((row) => picked.has(row));
	return { shown, hidden: rows.length - shown.length };
}

function spread(left: string, right: string, width: number): string {
	const gap = width - visibleWidth(left) - visibleWidth(right);
	if (gap < 2) return truncateToWidth(left, width, "…");
	return `${left}${" ".repeat(gap)}${right}`;
}
