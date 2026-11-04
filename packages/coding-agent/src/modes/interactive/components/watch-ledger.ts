import { homedir } from "node:os";
import { basename, dirname, relative } from "node:path";
import {
	type Component,
	matchesKey,
	type TUI,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type { BackgroundRun } from "../../../core/watches/background-run.js";
import {
	awaitsReading,
	type ComsLanding,
	type MailboxWatch,
	newestLandingFirst,
} from "../../../core/watches/coms-mailbox.js";
import { printable } from "../../../core/watches/untrusted-text.js";
import {
	type Catchword,
	describeLanding,
	describeRun,
	describeWakes,
	formatElapsed,
	type LabelledRun,
	WATCH_MARKS,
	type WatchRegistry,
} from "../../../core/watches/watch-registry.js";
import { theme } from "../theme/theme.js";
import { bandInset, bandRow } from "./composer-card.js";

/** The catchword as the footer's lower-right corner draws it. */
export function formatCatchword(catchword: Catchword): string {
	const body = theme.fg(catchword.tone, `${catchword.mark} ${catchword.label}`);
	return catchword.more > 0
		? `${body}${theme.fg("dim", ` +${catchword.more}`)}`
		: body;
}

/** A path for the terminal: under home as `~`, and printable (a seat may have named it). */
function tildePath(path: string): string {
	const home = homedir();
	return printable(
		path === home || path.startsWith(`${home}/`)
			? `~${path.slice(home.length)}`
			: path,
	);
}

function formatAgo(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	if (seconds < 60) return "just now";
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function runOutcome(run: BackgroundRun, now: number): string {
	switch (run.status) {
		case "running":
			if (run.stopping) return `stopping · ${formatElapsed(run.elapsed(now))}`;
			return `${run.outlivedShell ? "shell exited, still running" : "running"} · ${formatElapsed(run.elapsed(now))}`;
		case "stopped":
			return `stopped · ${formatElapsed(run.elapsed(now))}`;
		case "failed":
			return `could not start`;
		default:
			return run.outcome === "ended"
				? `ended · status unknown · ${formatElapsed(run.elapsed(now))}`
				: `exit ${run.exitCode ?? run.signal ?? "?"} · ${formatElapsed(run.elapsed(now))}`;
	}
}

function runMark(run: BackgroundRun): string {
	switch (run.outcome) {
		case "running":
			return theme.fg("muted", WATCH_MARKS.live);
		case "stopped":
		case "ended":
			return theme.fg("dim", WATCH_MARKS.quiet);
		case "failed":
			return theme.fg("error", WATCH_MARKS.failed);
		default:
			return theme.fg("muted", WATCH_MARKS.succeeded);
	}
}

/** The account's read line: whose message it is, and what was observed. */
function readState(landing: ComsLanding, handed: boolean): string {
	if (landing.own) return "your post — this seat wrote it";
	if (landing.addressed === false)
		return `for ${landing.coms?.to ?? "another seat"} — not this seat's to read`;
	if (landing.read)
		return landing.readBy === "chief"
			? "marked read by you — the companion was not seen to read it"
			: landing.carried
				? "read — its arrival carried it whole to the companion"
				: "read — the companion was shown it whole";
	const delivery = handed
		? " · the companion has been asked to read it"
		: landing.delivery === "held"
			? landing.carried
				? " · carried, waits for your next message"
				: " · waits for you"
			: landing.delivery === "woke"
				? " · the companion was woken with it"
				: "";
	return theme.fg("accent", `not yet — observed, not read${delivery}`);
}

function landingState(landing: ComsLanding, handed: boolean): string {
	if (landing.own) return "your post";
	if (landing.addressed === false && landing.coms)
		return `to ${landing.coms.to}`;
	if (landing.read) return "read";
	if (handed) return "unread · companion asked";
	return landing.delivery === "held" ? "unread · waits for you" : "unread";
}

/** `wakes 2/3`, warning-coloured once arrivals would wait for Chief. */
function wakeCount(registry: WatchRegistry): string {
	if (registry.wakeLimit === 0) return theme.fg("warning", "wakes off");
	const text = `wakes ${registry.wakesLeft}/${registry.wakeLimit}`;
	return theme.fg(registry.wakesLeft === 0 ? "warning" : "dim", text);
}

export type LedgerRow =
	| {
			readonly kind: "landing";
			readonly mailbox: MailboxWatch;
			readonly landing: ComsLanding;
	  }
	| { readonly kind: "mailbox"; readonly mailbox: MailboxWatch }
	| { readonly kind: "run"; readonly run: LabelledRun };

export function rowKey(row: LedgerRow): string {
	if (row.kind === "run") return `run:${row.run.id}`;
	if (row.kind === "mailbox") return `mailbox:${row.mailbox.dir}`;
	return `landing:${row.landing.path}:${row.landing.landedAt}`;
}

/** Most pressing first: unread messages for this seat, live runs, watches, then history. */
export function ledgerRows(registry: WatchRegistry): LedgerRow[] {
	const landings = registry.mailboxes.flatMap((mailbox) =>
		mailbox.landings.map((landing) => ({
			kind: "landing" as const,
			mailbox,
			landing,
		})),
	);
	const newest = <T extends { landing: ComsLanding }>(a: T, b: T) =>
		newestLandingFirst(a.landing, b.landing);
	const pressing = landings
		.filter(({ landing }) => awaitsReading(landing))
		.sort(newest);
	const rest = landings
		.filter((row) => !pressing.includes(row))
		.sort(newest)
		.slice(0, 20);
	const runs = [...registry.runs].reverse();
	return [
		...pressing,
		...runs
			.filter((run) => run.status === "running")
			.map((run) => ({ kind: "run" as const, run })),
		...registry.mailboxes.map((mailbox) => ({
			kind: "mailbox" as const,
			mailbox,
		})),
		...runs
			.filter((run) => run.status !== "running")
			.map((run) => ({ kind: "run" as const, run })),
		...rest,
	];
}

/** One ledger row: what it is on the left, its state on the right. */
export function ledgerRowParts(
	row: LedgerRow,
	registry: WatchRegistry,
	now: number,
): [string, string] {
	if (row.kind === "landing") {
		const { landing } = row;
		const pressing = awaitsReading(landing);
		const handed = registry.isHandedOver(landing);
		const mark = !pressing
			? theme.fg("dim", WATCH_MARKS.quiet)
			: landing.delivery === "held" && !handed
				? theme.fg("warning", WATCH_MARKS.held)
				: theme.fg("accent", WATCH_MARKS.awaits);
		const slug = printable(landing.coms?.slug ?? "");
		const change = landing.change === "modified" ? " · edited" : "";
		return [
			`${mark} ${theme.fg("text", describeLanding(landing))}  ${theme.fg("muted", slug)}`,
			theme.fg(
				pressing ? "accent" : "dim",
				`${landingState(landing, handed)}${change} · ${formatAgo(now - landing.landedAt)}`,
			),
		];
	}
	if (row.kind === "mailbox") {
		const { mailbox } = row;
		const seat = mailbox.seat
			? `as ${mailbox.seat}`
			: theme.fg("warning", "seat unknown");
		return [
			`${theme.fg("dim", WATCH_MARKS.watching)} ${theme.fg("text", "coms")}  ${theme.fg("muted", printable(`${basename(dirname(mailbox.dir))}/${basename(mailbox.dir)}`))}  ${seat}`,
			`${theme.fg("dim", `watching · ${mailbox.messageCount} messages · `)}${wakeCount(registry)}`,
		];
	}
	const { run } = row;
	return [
		`${runMark(run)} ${theme.fg("dim", run.id)}  ${theme.fg("text", describeRun(run))}  ${theme.fg("muted", printable(run.command.split("\n")[0] ?? ""))}`,
		theme.fg(run.status === "running" ? "muted" : "dim", runOutcome(run, now)),
	];
}

/**
 * What is open, for the shut watches card: letters waiting for this seat, runs
 * still going, and ended runs whose arrival waits for Chief. History and
 * the standing watch stay in the ledger.
 */
export function openRows(registry: WatchRegistry): LedgerRow[] {
	return ledgerRows(registry).filter((row) =>
		row.kind === "landing"
			? awaitsReading(row.landing)
			: row.kind === "run"
				? row.run.status === "running" || registry.isHeld(row.run.id)
				: false,
	);
}

export interface WatchLedgerActions {
	/** Give an unread message to the companion to read in full. */
	readonly onHand: (landing: ComsLanding) => void;
	readonly onStopRun: (run: LabelledRun) => void;
	readonly onUnwatch: (mailbox: MailboxWatch) => void;
	readonly onMarkRead: (landing: ComsLanding) => void;
	readonly onClose: () => void;
}

/** The ledger's actions, done through the registry (no session needed). */
export function registryLedgerActions(
	registry: WatchRegistry,
	onClose: () => void,
): WatchLedgerActions {
	return {
		onHand: (landing) => registry.handOver(landing),
		onStopRun: (run) => {
			run.stop();
		},
		onUnwatch: (mailbox) => registry.unwatchMailbox(mailbox.dir),
		onMarkRead: (landing) => registry.dismissLanding(landing.path),
		onClose,
	};
}

/** What a word in a header does when clicked. */
type LedgerControl = "close" | "back" | "hand" | "read" | "stop";

/** The pointer's close and back: marks in brackets, like keys to press. */
const CLOSE_LABEL = "[x]";
const BACK_LABEL = "[←]";

interface ControlSpan {
	/** Columns of the line it sits on, 0-based, end exclusive. */
	readonly start: number;
	readonly end: number;
	readonly control: LedgerControl;
}

/** What a line of the last body drawn answers to. */
type LineTarget =
	| { readonly kind: "row"; readonly key: string }
	| { readonly kind: "controls"; readonly spans: readonly ControlSpan[] };

export interface WatchLedgerOptions {
	/**
	 * Driven by the pointer, never the keyboard: a row is clicked to open
	 * its account and the account's words are clicked to act. The watches
	 * card uses it, so the prompt keeps every key.
	 */
	readonly pointer?: boolean;
}

/**
 * `/watch`: the ledger of what this session is waiting on, drawn in the
 * prompt band's own material. A list, then one item's account: a run shows
 * its command, log and last lines; a message shows its route, read state and
 * delivered pointers; a mailbox shows its seat and baseline.
 */
export class WatchLedgerComponent implements Component {
	private selectedKey: string | undefined;
	private open: LedgerRow | undefined;
	private targets: (LineTarget | undefined)[] = [];
	private readonly pointer: boolean;
	private readonly unsubscribe: () => void;
	private readonly ticker: ReturnType<typeof setInterval>;

	constructor(
		private readonly registry: WatchRegistry,
		private readonly tui: TUI,
		private readonly actions: WatchLedgerActions,
		private readonly now: () => number = Date.now,
		options: WatchLedgerOptions = {},
	) {
		this.pointer = options.pointer === true;
		this.unsubscribe = registry.subscribe(() => tui.requestRender());
		this.ticker = setInterval(() => {
			if (registry.runningRuns().length > 0) tui.requestRender();
		}, 1000);
		this.ticker.unref?.();
	}

	dispose(): void {
		this.unsubscribe();
		clearInterval(this.ticker);
	}

	invalidate(): void {}

	handleInput(data: string): void {
		const rows = ledgerRows(this.registry);
		if (this.open) {
			this.handleDetailInput(data);
			return;
		}
		if (matchesKey(data, "escape")) {
			this.actions.onClose();
			return;
		}
		if (rows.length === 0) return;
		let index = Math.max(
			0,
			rows.findIndex((row) => rowKey(row) === this.selectedKey),
		);
		if (matchesKey(data, "up")) index = (index - 1 + rows.length) % rows.length;
		else if (matchesKey(data, "down")) index = (index + 1) % rows.length;
		else if (matchesKey(data, "enter") || matchesKey(data, "right")) {
			this.open = rows[index];
		} else if (data === "x") {
			this.act(rows[index], "stop");
		}
		const current = rows[index];
		this.selectedKey = current ? rowKey(current) : undefined;
		this.tui.requestRender();
	}

	render(width: number): string[] {
		const columns = Math.max(0, Math.floor(width));
		if (columns === 0) return [];
		const inner = Math.max(0, columns - bandInset(columns) * 2);
		return ["", ...this.renderBody(inner), ""].map((line) =>
			bandRow(line, columns),
		);
	}

	/** The list or the open account, unbanded: the watches card draws it in its own band. */
	renderBody(width: number): string[] {
		this.targets = [];
		const inner = Math.max(0, Math.floor(width));
		if (inner === 0) return [];
		return this.open
			? this.renderDetail(this.open, inner)
			: this.renderList(inner);
	}

	/** Open `key`'s account (the card opens on the row clicked); the list when it is gone. */
	openRow(key: string): void {
		this.open = ledgerRows(this.registry).find((row) => rowKey(row) === key);
		this.selectedKey = key;
		this.tui.requestRender();
	}

	/**
	 * A click on `line` of the last body drawn, at `column` (0-based): a row
	 * opens its account, a header word does what it says. True when
	 * something answered.
	 */
	handleClick(line: number, column: number): boolean {
		const target = this.targets[line];
		if (!target) return false;
		if (target.kind === "row") {
			const row = ledgerRows(this.registry).find(
				(candidate) => rowKey(candidate) === target.key,
			);
			if (!row) return false;
			this.open = row;
			this.selectedKey = target.key;
			this.tui.requestRender();
			return true;
		}
		const span = target.spans.find(
			(candidate) => column >= candidate.start && column < candidate.end,
		);
		if (!span) return false;
		this.control(span.control);
		return true;
	}

	private control(control: LedgerControl): void {
		const row = this.open;
		switch (control) {
			case "close":
				this.actions.onClose();
				return;
			case "back":
				this.open = undefined;
				break;
			case "stop":
				this.act(row, "stop");
				break;
			case "hand":
				if (row?.kind === "landing" && this.canHand(row.landing)) {
					this.actions.onHand(row.landing);
					this.actions.onClose();
					return;
				}
				break;
			case "read":
				if (row?.kind === "landing" && awaitsReading(row.landing))
					this.actions.onMarkRead(row.landing);
				break;
		}
		this.tui.requestRender();
	}

	/**
	 * A header line: `left`, and on its right what can be done — the keys,
	 * or for the pointer the words to click. Where both do not fit, the
	 * words take a line of their own rather than vanish. A quiet row parts
	 * the header from what it heads.
	 */
	private header(
		lines: string[],
		left: string,
		keys: string,
		controls: readonly (readonly [string, LedgerControl])[],
		width: number,
	): void {
		this.headerLines(lines, left, keys, controls, width);
		lines.push("");
	}

	private headerLines(
		lines: string[],
		left: string,
		keys: string,
		controls: readonly (readonly [string, LedgerControl])[],
		width: number,
	): void {
		if (!this.pointer) {
			lines.push(this.spread(left, theme.fg("dim", keys), width));
			return;
		}
		const separator = " · ";
		const all = controls
			.map(([label]) => visibleWidth(label))
			.reduce(
				(sum, size, index) => sum + size + (index > 0 ? separator.length : 0),
				0,
			);
		const gap = width - visibleWidth(left) - all;
		const rows: { text: string; spans: ControlSpan[]; width: number }[] = [];
		// The words on one line when they fit after `left`; else on lines of
		// their own, wrapped, so none is cut off however narrow the card.
		const room = gap >= 2 ? all : width;
		for (const [label, control] of controls) {
			const size = Math.min(visibleWidth(label), room);
			let row = rows.at(-1);
			if (row && row.width + separator.length + size > room) row = undefined;
			if (!row) {
				row = { text: "", spans: [], width: 0 };
				rows.push(row);
			} else {
				row.text += theme.fg("dim", separator);
				row.width += separator.length;
			}
			row.spans.push({ start: row.width, end: row.width + size, control });
			row.text += theme.fg("muted", truncateToWidth(label, size, "…"));
			row.width += size;
		}
		if (gap >= 2) {
			const offset = width - all;
			const [only] = rows;
			this.targets[lines.length] = {
				kind: "controls",
				spans: (only?.spans ?? []).map((span) => ({
					...span,
					start: span.start + offset,
					end: span.end + offset,
				})),
			};
			lines.push(`${left}${" ".repeat(gap)}${only?.text ?? ""}`);
			return;
		}
		lines.push(truncateToWidth(left, width, "…"));
		for (const row of rows) {
			this.targets[lines.length] = { kind: "controls", spans: row.spans };
			lines.push(row.text);
		}
	}

	private handleDetailInput(data: string): void {
		const row = this.open;
		if (!row) return;
		if (matchesKey(data, "escape") || matchesKey(data, "left")) {
			this.open = undefined;
		} else if (data === "x") {
			this.act(row, "stop");
		} else if (row.kind === "landing" && awaitsReading(row.landing)) {
			// Only a message waiting for this seat can be handed over or marked.
			if (matchesKey(data, "enter")) {
				if (!this.canHand(row.landing)) return;
				this.actions.onHand(row.landing);
				this.actions.onClose();
				return;
			}
			if (data === "d") this.actions.onMarkRead(row.landing);
		}
		this.tui.requestRender();
	}

	/** It waits for this seat, and no hand-over of it is on its way. */
	private canHand(landing: ComsLanding): boolean {
		return awaitsReading(landing) && !this.registry.isHandedOver(landing);
	}

	private act(row: LedgerRow | undefined, action: "stop"): void {
		if (!row || action !== "stop") return;
		if (row.kind === "run" && row.run.status === "running")
			this.actions.onStopRun(row.run);
		else if (row.kind === "mailbox") {
			this.actions.onUnwatch(row.mailbox);
			this.open = undefined;
		}
	}

	private renderList(width: number): string[] {
		const rows = ledgerRows(this.registry);
		const clip = (line: string) => truncateToWidth(line, width, "…");
		const title = `${theme.bold("Watches")}${theme.fg("dim", `  ${rows.length}`)}`;
		const lines: string[] = [];
		this.header(
			lines,
			title,
			rows.length > 0 ? "↑↓ · ↵ open · x stop · esc" : "esc",
			[[CLOSE_LABEL, "close"]],
			width,
		);
		if (rows.length === 0) {
			lines.push(
				clip(
					theme.fg(
						"muted",
						"Nothing is being watched. `!& <command>` runs in the background; `/watch coms` watches a mailbox.",
					),
				),
			);
			return lines;
		}
		const firstRow = rows[0];
		if (firstRow && !rows.some((row) => rowKey(row) === this.selectedKey))
			this.selectedKey = rowKey(firstRow);
		const visible = rows.slice(0, 12);
		for (const row of visible) {
			// The pointer selects nothing: a click opens the row it lands on.
			const selected = !this.pointer && rowKey(row) === this.selectedKey;
			const [left, right] = ledgerRowParts(row, this.registry, this.now());
			const line = clip(this.spread(left, right, width));
			// The selected row is a band of its own, edge to edge.
			const fill = " ".repeat(Math.max(0, width - visibleWidth(line)));
			this.targets[lines.length] = { kind: "row", key: rowKey(row) };
			lines.push(selected ? theme.bg("selectedBg", line + fill) : line);
		}
		if (rows.length > visible.length)
			lines.push(theme.fg("dim", `+${rows.length - visible.length} more`));
		return lines;
	}

	private renderDetail(row: LedgerRow, width: number): string[] {
		const clip = (line: string) => truncateToWidth(line, width, "…");
		const field = (name: string, value: string) =>
			clip(`${theme.fg("dim", name.padEnd(9))} ${value}`);
		const now = this.now();
		const lines: string[] = [];
		if (row.kind === "landing") {
			const { landing, mailbox } = row;
			const coms = landing.coms;
			const head = coms
				? `${theme.bold(`${coms.number}`)}  ${coms.from} → ${coms.to}  ${theme.fg("muted", printable(coms.slug))}`
				: theme.bold(printable(landing.name));
			const waiting = awaitsReading(landing);
			const handable = this.canHand(landing);
			this.header(
				lines,
				head,
				handable
					? "↵ ask companion to read · d mark read · esc"
					: waiting
						? "d mark read · esc"
						: "esc back",
				handable
					? [
							["ask companion to read", "hand"],
							["mark read", "read"],
							[BACK_LABEL, "back"],
						]
					: waiting
						? [
								["mark read", "read"],
								[BACK_LABEL, "back"],
							]
						: [[BACK_LABEL, "back"]],
				width,
			);
			lines.push(
				field("path", tildePath(relativeOrFull(mailbox.root, landing.path))),
			);
			const origin = landing.caughtUp
				? " · landed while Twin was not running"
				: landing.restored
					? " · remembered from before this start"
					: "";
			lines.push(
				field(
					"landed",
					`${formatAgo(now - landing.landedAt)} · ${landing.change === "added" ? "new" : "edited after posting"} · ${formatBytes(landing.size)}${theme.fg("dim", origin)}`,
				),
			);
			lines.push(
				field("read", readState(landing, this.registry.isHandedOver(landing))),
			);
			if (landing.addressed === undefined && !landing.own) {
				lines.push(
					field(
						"for",
						theme.fg("warning", "seat unknown — `/watch as <seat>` to tell"),
					),
				);
			}
			if (landing.delivers.length > 0) {
				const pointers = landing.delivers
					.map((pointer) =>
						pointer.state === "resolves"
							? `${printable(pointer.path)} ${theme.fg("success", "resolves")}${landing.carriedDelivers.includes(pointer.path) ? theme.fg("dim", " · carried") : ""}`
							: `${printable(pointer.path)} ${theme.fg("error", `broken (${pointer.reason})`)}`,
					)
					.join(theme.fg("dim", " · "));
				lines.push(field("delivers", pointers));
			}
			return lines;
		}
		if (row.kind === "mailbox") {
			const { mailbox } = row;
			this.header(
				lines,
				`${theme.bold("coms")}  ${theme.fg("muted", tildePath(mailbox.dir))}`,
				"x stop watching · esc back",
				[
					["stop watching", "stop"],
					[BACK_LABEL, "back"],
				],
				width,
			);
			const source = mailbox.seatSource;
			lines.push(
				field(
					"seat",
					mailbox.seat
						? `${mailbox.seat}${theme.fg("dim", source?.source === "learned" ? `  learned from your post ${source.from ?? ""}` : "  set by you")}`
						: theme.fg(
								"warning",
								"unknown — learned from this seat's next post, or `/watch as <seat>`",
							),
				),
			);
			lines.push(
				field(
					"watching",
					`since ${formatAgo(now - mailbox.startedAt)} · ${mailbox.baselineCount} messages then · ${mailbox.messageCount} now`,
				),
			);
			lines.push(field("wakes", describeWakes(this.registry)));
			lines.push(field("memory", describeMemory(mailbox)));
			const last = mailbox.lastLandingAt;
			lines.push(
				field(
					"last",
					last === undefined
						? theme.fg("dim", "nothing has landed since the watch began")
						: formatAgo(now - last),
				),
			);
			lines.push(
				clip(
					theme.fg(
						"dim",
						"Observes changes only. A landing is not a read receipt or an approval.",
					),
				),
			);
			return lines;
		}
		const { run } = row;
		const live = run.status === "running";
		this.header(
			lines,
			`${theme.bold(run.id)}  ${describeRun(run)}  ${runMark(run)} ${theme.fg("muted", runOutcome(run, now))}`,
			live ? "x stop · esc back" : "esc back",
			live
				? [
						["stop", "stop"],
						[BACK_LABEL, "back"],
					]
				: [[BACK_LABEL, "back"]],
			width,
		);
		lines.push(
			field(
				"command",
				theme.fg("text", printable(run.command.replace(/\s+/g, " "))),
			),
		);
		lines.push(field("cwd", tildePath(run.cwd)));
		lines.push(
			field(
				"log",
				`${tildePath(run.logPath)}  ${theme.fg("dim", formatBytes(run.logSize()))}${run.logResets > 0 ? theme.fg("warning", `  emptied ${run.logResets}× at the size cap`) : ""}`,
			),
		);
		lines.push(
			field(
				"started",
				`by ${run.origin === "chief" ? "you" : "the companion"}${run.pid ? ` · pid ${run.pid}` : ""}`,
			),
		);
		if (run.error)
			lines.push(field("error", theme.fg("error", printable(run.error))));
		const tail = run.tail(10);
		lines.push(
			clip(theme.fg("dim", tail.length > 0 ? "last lines" : "no output yet")),
		);
		// A run's output is a process's bytes: escape sequences and controls
		// are removed before they reach the terminal.
		for (const output of tail)
			lines.push(clip(theme.fg("toolOutput", printable(output))));
		return lines;
	}

	private spread(left: string, right: string, width: number): string {
		const gap = width - visibleWidth(left) - visibleWidth(right);
		if (gap < 2) return truncateToWidth(left, width, "…");
		return `${left}${" ".repeat(gap)}${right}`;
	}
}

/** What the mailbox remembers across restarts, and whether saving works. */
function describeMemory(mailbox: MailboxWatch): string {
	const memory = mailbox.memory;
	const failed = mailbox.saveError
		? theme.fg("warning", ` · not saved: ${mailbox.saveError}`)
		: "";
	switch (memory.kind) {
		case "none":
			return theme.fg("dim", "not kept: this watch forgets on exit");
		case "fresh":
			return `${memory.note ? theme.fg("warning", memory.note) : "kept across restarts"}${theme.fg("dim", ` · ${tildePath(memory.path)}`)}${failed}`;
		case "restored": {
			const parts = [
				`restored ${memory.landings} landing${memory.landings === 1 ? "" : "s"}`,
				...(memory.caughtUp > 0
					? [`${memory.caughtUp} changed while Twin was not running`]
					: []),
				...(memory.dropped > 0
					? [
							theme.fg(
								"warning",
								`${memory.dropped} unreadable records dropped`,
							),
						]
					: []),
			];
			return `${parts.join(" · ")}${theme.fg("dim", ` · ${tildePath(memory.path)}`)}${failed}`;
		}
	}
}

function relativeOrFull(root: string, path: string): string {
	const rel = relative(root, path);
	return rel && !rel.startsWith("..") ? rel : path;
}
