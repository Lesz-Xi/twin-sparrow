import {
	type Component,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type { WatchRegistry } from "../../../core/watches/watch-registry.js";
import { theme } from "../theme/theme.js";
import { bandInset, bandRow } from "./composer-card.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";
import {
	type LedgerRow,
	ledgerRowParts,
	openRows,
	registryLedgerActions,
	rowKey,
	WatchLedgerComponent,
} from "./watch-ledger.js";

/** Shut, the card never takes more than this many rows of open items. */
export const HEAD_ROWS = 3;

/** The shut card's "+N more" line: a click opens the whole ledger. */
const MORE = Symbol("more");

/**
 * The watches card: a band of its own above the prompt card, parted from it
 * by one row of the terminal's background. It never takes a key — the
 * prompt keeps the caret and every letter typed — and answers the pointer.
 *
 * Shut, it lists what is open (letters waiting for this seat, runs still
 * going, ended runs waiting for Chief) and is absent at rest. Open — a click
 * on the catchword, `/watch`, or a click on one of its rows — it shows the
 * ledger: a row opens its account, the account's words act, `close` (or the
 * catchword again) folds it.
 */
export class WatchCard implements Component {
	private ledger: WatchLedgerComponent | undefined;
	private ticker: ReturnType<typeof setInterval> | undefined;
	private disposed = false;
	/** The card as last painted, without the parting row, for a click to find. */
	private painted: readonly string[] = [];
	private inset = 0;
	/** What each line of the shut card opens. */
	private headTargets: (string | typeof MORE)[] = [];
	/** A press landed on the card: its release is the same gesture. */
	private pressed = false;
	/** Whether the card was on screen at its last render. */
	private lastShown: boolean | undefined;
	private readonly unsubscribe: () => void;
	private readonly unmount: () => void;

	constructor(
		private readonly registry: WatchRegistry,
		private readonly tui: TUI,
		/** False while something else stands in for the prompt. */
		private readonly isShown: () => boolean = () => true,
		private readonly now: () => number = Date.now,
	) {
		this.unsubscribe = registry.subscribe(() => {
			this.syncTicker();
			tui.requestRender();
		});
		const card = this;
		this.unmount = registry.mountSurface({
			get shown() {
				return isShown();
			},
			get isOpen() {
				return card.isOpen;
			},
			open: () => this.open(),
			close: () => this.close(),
			// A newer card took over (this interactive mode was never stopped).
			replaced: () => this.dispose(),
		});
		this.syncTicker();
	}

	/** True while the card shows the ledger. */
	get isOpen(): boolean {
		return this.ledger !== undefined;
	}

	/** Show the ledger, on `key`'s account when given. */
	open(key?: string): void {
		if (this.disposed) return;
		const opening = this.ledger === undefined;
		this.ledger ??= new WatchLedgerComponent(
			this.registry,
			this.tui,
			registryLedgerActions(this.registry, () => this.close()),
			this.now,
			{ pointer: true },
		);
		if (key) this.ledger.openRow(key);
		// The catchword shows whether the card is open.
		if (opening) this.registry.surfaceChanged();
		this.tui.requestRender();
	}

	/** Fold the ledger back to what is open. */
	close(): void {
		if (!this.ledger) return;
		this.ledger.dispose();
		this.ledger = undefined;
		this.registry.surfaceChanged();
		this.tui.requestRender();
	}

	invalidate(): void {}

	render(width: number): string[] {
		this.painted = [];
		const columns = Math.max(0, Math.floor(width));
		const shown = !this.disposed && this.isShown();
		if (this.lastShown !== undefined && shown !== this.lastShown)
			// Hidden behind an extension's editor, or back: the foot shows what
			// waits only while there is no card. Republished after this render.
			queueMicrotask(() => {
				if (!this.disposed) this.registry.surfaceChanged();
			});
		this.lastShown = shown;
		if (columns === 0 || !shown) return [];
		const inset = bandInset(columns);
		const inner = Math.max(0, columns - inset * 2);
		const body = this.ledger
			? this.ledger.renderBody(inner)
			: this.headLines(inner);
		if (body.length === 0) return [];
		const card = [
			bandRow("", columns),
			...body.map((line) => bandRow(line, columns)),
			bandRow("", columns),
		];
		this.painted = card;
		this.inset = inset;
		// One row of the terminal's own background parts it from the prompt card.
		return [...card, ""];
	}

	/**
	 * A left click at line `row` of the painted content `frame`, column
	 * `column` (0-based): true when it was the card's. The release after a
	 * press on the card is the same gesture and is consumed wherever it
	 * lands — the press may have reshaped the card under it. A release acts
	 * only where the host sends no presses (`releaseActs`); elsewhere a
	 * release whose press went to something else is consumed, never acted on.
	 */
	handleClick(
		frame: readonly string[],
		row: number,
		column: number,
		press: boolean,
		releaseActs = true,
	): boolean {
		if (!press && this.pressed) {
			this.pressed = false;
			return true;
		}
		const local = this.locate(frame, row);
		if (local === undefined) return false;
		if (!press && !releaseActs) return true;
		this.pressed = press;
		const line = local - 1;
		// The quiet rows above and below the body belong to the card too.
		if (line < 0 || line >= this.painted.length - 2) return true;
		const at = column - this.inset;
		if (this.ledger) {
			this.ledger.handleClick(line, at);
			return true;
		}
		const target = this.headTargets[line];
		if (target !== undefined) this.open(target === MORE ? undefined : target);
		return true;
	}

	/** Idempotent: unsubscribes, unmounts and stops the ticker once. */
	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		// No render request: the interface may already be stopping.
		this.ledger?.dispose();
		this.ledger = undefined;
		this.painted = [];
		this.unsubscribe();
		this.unmount();
		if (this.ticker) clearInterval(this.ticker);
		this.ticker = undefined;
	}

	/** What is open, one row each, folded past HEAD_ROWS. */
	private headLines(width: number): string[] {
		this.headTargets = [];
		const { shown, hidden } = headRows(openRows(this.registry));
		if (shown.length === 0) return [];
		const now = this.now();
		const lines = shown.map((row) => {
			const [left, right] = ledgerRowParts(row, this.registry, now);
			this.headTargets.push(rowKey(row));
			return spread(left, right, width);
		});
		if (hidden > 0) {
			this.headTargets.push(MORE);
			lines.push(
				truncateToWidth(
					theme.fg("dim", `+${hidden} more · /watch opens the ledger`),
					width,
					"…",
				),
			);
		}
		return lines;
	}

	/** Where the card stands in `frame`: its own line under `row`, if any. */
	private locate(frame: readonly string[], row: number): number | undefined {
		if (this.painted.length === 0) return undefined;
		const clean = (line: string) => stripAnsiForHitTest(line).trimEnd();
		const expected = this.painted.map(clean);
		// The bottom-most exact match: the card sits just above the prompt.
		for (let start = frame.length - expected.length; start >= 0; start--) {
			if (
				!expected.every(
					(line, index) => clean(frame[start + index] ?? "") === line,
				)
			)
				continue;
			const local = row - start;
			return local >= 0 && local < expected.length ? local : undefined;
		}
		return undefined;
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
 * The rows the shut card shows, in ledger order: all of them when they fit,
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
