/**
 * Watches: what this session is waiting on. A watch is an awaited arrival
 * with a defined landing — a background run lands when it exits; a Coms
 * mailbox lands when a message appears. The registry is process-owned: runs
 * outlive a session switch or reload and are killed when the process exits.
 *
 * The watches card, its own band above the prompt card, lists what is open —
 * letters waiting for this seat, runs still going or waiting for Chief — and
 * opens into the ledger (`/watch`, or a click on the catchword). It never
 * takes a key: the prompt keeps every letter typed. The foot of the prompt
 * (the catchword) names the standing watch, or the nearest arrival where
 * there is no card. Neither is a process manager: a run is shown by what it
 * is for, a mailbox by who it is waiting to hear from.
 */

import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "../../config.js";
import { normalizeAutonomyPosture } from "../autonomy-posture.js";
import { bashPurpose } from "../tool-effects.js";
import {
	BackgroundRun,
	type BackgroundRunOptions,
	type RunOrigin,
	runLogRoot,
} from "./background-run.js";
import {
	type ComsLanding,
	canonicalPath,
	MailboxWatch,
	newestLandingFirst,
	type SeatSource,
	type SeenText,
} from "./coms-mailbox.js";
import { FileMailboxStore, type MailboxStore } from "./mailbox-store.js";
import { RunWatchdog } from "./run-watchdog.js";
import { printable } from "./untrusted-text.js";

/** The footer draws this extension status in its lower-right corner. */
export const CATCHWORD_STATUS_KEY = "catchword";

/**
 * The watch surface's marks. One table, so the card, the corner, the ledger
 * and the transcript agree. Coms are four-pointed cusps (Chief's choice,
 * U+2BCC–2BCE): filled when a letter awaits, rotated when it is held, open
 * while the mailbox is only watched. Runs keep the diamond, so a letter and
 * a run never share a shape. All are one cell wide (East Asian width N);
 * on macOS the cusps come from a fallback font when the terminal's lacks them.
 */
export const WATCH_MARKS = {
	/** A message waiting to be read by this seat. */
	awaits: "⯌",
	/** A message held for Chief: posture or the wake limit kept it from waking. */
	held: "⯍",
	/** A mailbox watched, nothing waiting. */
	watching: "⯎",
	/** A run running. */
	live: "◇",
	succeeded: "✓",
	failed: "✗",
	/** Quiet history: read, this seat's own post, another seat's, a stopped run. */
	quiet: "·",
} as const;

/**
 * A live run's log is emptied past this size, checked every
 * LOG_CAP_CHECK_MS (so a fast writer can pass it by about a second of its
 * output); a finished run's log past it keeps only its end. The disk is not
 * the run's.
 */
export const MAX_RUN_LOG_BYTES = 64 * 1024 * 1024;
const LOG_CAP_CHECK_MS = 1000;

/** Another process's run logs are kept this long after it is gone. */
export const RUN_LOG_RETENTION_MS = 24 * 60 * 60 * 1000;

function pidAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
}

/**
 * Remove run-log folders under `root` that belong to processes no longer
 * running and are older than `maxAgeMs`. Only all-digit folder names (one per
 * process id) are considered, never this process's own; a folder whose pid is
 * alive — even if reused by another program — is kept. Returns what was removed.
 */
export function pruneRunLogs(
	root: string,
	options: {
		readonly now?: number;
		readonly maxAgeMs?: number;
		readonly isAlive?: (pid: number) => boolean;
	} = {},
): string[] {
	const now = options.now ?? Date.now();
	const maxAge = options.maxAgeMs ?? RUN_LOG_RETENTION_MS;
	const isAlive = options.isAlive ?? pidAlive;
	const removed: string[] = [];
	let names: string[];
	try {
		names = readdirSync(root);
	} catch {
		return removed;
	}
	for (const name of names) {
		if (!/^\d+$/.test(name)) continue;
		const pid = Number(name);
		if (pid === process.pid || isAlive(pid)) continue;
		const dir = join(root, name);
		try {
			const stats = statSync(dir);
			if (!stats.isDirectory() || now - stats.mtimeMs < maxAge) continue;
			rmSync(dir, { recursive: true, force: true });
			removed.push(dir);
		} catch {
			// Gone already, or not ours to remove: leave it.
		}
	}
	return removed;
}

/** Same cadence as the canonical observer's default `--interval 2`. */
export const MAILBOX_POLL_MS = 2000;

/**
 * Arrivals may wake the companion at most this many times in a row without
 * Chief's own input in between, so two seats cannot keep waking each other
 * indefinitely. Chief sets it with `/watch wakes <n>`;
 * 0 turns waking off. There is no unlimited: a loop always ends at Chief.
 */
export const DEFAULT_WAKE_LIMIT = 3;
export const MAX_WAKE_LIMIT = 99;

export type WatchEvent =
	| { readonly type: "run-started"; readonly run: BackgroundRun }
	| { readonly type: "run-ended"; readonly run: BackgroundRun }
	| {
			readonly type: "landed";
			readonly mailbox: MailboxWatch;
			readonly landings: readonly ComsLanding[];
	  }
	/** Chief hands a waiting letter to the companion now. */
	| { readonly type: "hand"; readonly landing: ComsLanding }
	| { readonly type: "changed" };

/** A place on screen that shows the ledger (the watches card). */
export interface WatchSurface {
	/** False while it is off screen (an extension's editor replaced the prompt). */
	readonly shown: boolean;
	/** True while it shows the ledger. */
	readonly isOpen: boolean;
	open(): void;
	close(): void;
	/** Another surface took its place: let go of the registry. */
	replaced?(): void;
}

export type ArrivalDelivery = "wake" | "hold";

/**
 * An arrival sent while the companion was busy lives in the session's
 * memory until its model is given it: to follow the current turn, or with
 * Chief's next message. Kept here, process-wide, so neither a cleared queue
 * nor a session switch can drop it unseen.
 */
export interface InFlightArrival {
	readonly content: string;
	readonly details: unknown;
	readonly kind: "follow" | "next";
}

/**
 * Postures that hold every arrival for Chief. A letter for this seat means
 * it is this seat's move: the posture shapes how far the companion acts in
 * that move, and only `plan` — "nothing runs until I approve" — says the
 * move waits for Chief. `default` is ordinary work, not a restraint.
 */
const HOLDING_POSTURES: ReadonlySet<string> = new Set(["plan"]);

/**
 * True when `posture` lets an arrival start a turn (the wake count
 * allowing). Judged on the posture the app applies — the setting
 * normalised as everywhere else — never on its raw spelling.
 */
export function postureWakes(posture: string | undefined): boolean {
	return (
		posture !== undefined &&
		!HOLDING_POSTURES.has(normalizeAutonomyPosture(posture))
	);
}

/**
 * Whether an arrival for this seat may start a companion turn: in any
 * posture but `plan`, while wakes are left. Without a posture (headless
 * modes, where no one is watching) nothing wakes.
 */
export function decideDelivery(input: {
	readonly posture: string | undefined;
	readonly wakesLeft: number;
}): ArrivalDelivery {
	return postureWakes(input.posture) && input.wakesLeft > 0 ? "wake" : "hold";
}

/** `48s`, `1:42`, `1:02:03`. */
export function formatElapsed(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	if (total < 60) return `${total}s`;
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = String(total % 60).padStart(2, "0");
	return hours > 0
		? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
		: `${minutes}:${seconds}`;
}

/**
 * What a run is for: its given label, a recognised purpose, else its
 * command — printable, since it reaches the footer and the ledger.
 */
export function describeRun(run: {
	readonly command: string;
	readonly label?: string;
}): string {
	const label = run.label?.trim();
	if (label) return printable(label.replace(/\s+/g, " "));
	const purpose = bashPurpose(run.command);
	if (purpose) return printable(purpose);
	const firstLine = printable(
		run.command.trim().split("\n")[0]?.replace(/\s+/g, " ") ?? "",
	);
	return firstLine.length > 28 ? `${firstLine.slice(0, 27)}…` : firstLine;
}

/**
 * `55 claude→pi`, or the name of a non-conforming message — printable, since
 * another seat chose it (a conforming route is seat names only).
 */
export function describeLanding(landing: ComsLanding): string {
	const coms = landing.coms;
	if (!coms) return printable(landing.name.replace(/\.md$/i, ""));
	return `${coms.number} ${coms.from}→${coms.to}`;
}

export type CatchwordTone = "accent" | "muted" | "error" | "dim" | "text";

export interface Catchword {
	readonly mark: string;
	readonly label: string;
	readonly tone: CatchwordTone;
	/** Other arrivals not shown. */
	readonly more: number;
}

export interface LabelledRun extends BackgroundRun {
	label?: string;
}

export class WatchRegistry {
	private readonly runList: LabelledRun[] = [];
	private readonly mailboxList: MailboxWatch[] = [];
	private readonly listeners = new Set<(event: WatchEvent) => void>();
	/** Ended runs whose arrival waits for Chief's next prompt. */
	private readonly held = new Set<string>();
	/**
	 * Letters handed to the companion whose hand-over is still on its way:
	 * queued, or in the run it started. Never saved.
	 */
	private readonly handed = new Set<string>();
	private deliverer: ((event: WatchEvent) => void) | undefined;
	private readonly undelivered: WatchEvent[] = [];
	private readonly inFlight = new Map<string, InFlightArrival>();
	private surface: WatchSurface | undefined;
	private poller: ReturnType<typeof setInterval> | undefined;
	private nextRunNumber = 1;
	private limit = DEFAULT_WAKE_LIMIT;
	private wakes = DEFAULT_WAKE_LIMIT;
	private exitHookInstalled = false;
	private logsPruned = false;
	private logCapTicker: ReturnType<typeof setInterval> | undefined;
	private readonly now: () => number;
	private readonly watchdog: RunWatchdog | undefined;
	private readonly maxLogBytes: number;
	private readonly store: MailboxStore | undefined;

	constructor(
		options: {
			now?: () => number;
			/** False disables the watchdog (tests that must not leave one behind). */
			watchdog?: RunWatchdog | false;
			maxLogBytes?: number;
			/** Mailboxes remember across restarts here; none = forget on exit. */
			store?: MailboxStore;
		} = {},
	) {
		this.store = options.store;
		this.now = options.now ?? Date.now;
		this.watchdog =
			options.watchdog === false
				? undefined
				: (options.watchdog ?? new RunWatchdog());
		this.maxLogBytes = options.maxLogBytes ?? MAX_RUN_LOG_BYTES;
	}

	get runs(): readonly LabelledRun[] {
		return this.runList;
	}

	get mailboxes(): readonly MailboxWatch[] {
		return this.mailboxList;
	}

	subscribe(listener: (event: WatchEvent) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/**
	 * Bind the one session that delivers arrivals to the companion. An
	 * arrival with no session bound — a run ending during a reload or a
	 * session switch — is kept and handed to the next binding, not lost.
	 */
	bindDeliverer(deliver: (event: WatchEvent) => void): () => void {
		this.deliverer = deliver;
		for (const event of this.undelivered.splice(0)) this.deliver(event);
		return () => {
			if (this.deliverer === deliver) this.deliverer = undefined;
		};
	}

	/** Arrivals waiting for a session to bind. */
	get undeliveredCount(): number {
		return this.undelivered.length;
	}

	/**
	 * The watches card mounts here; `/watch` and the catchword then open and
	 * close the ledger in it. One card per process: a new one retires the
	 * last (whose interactive mode may never have been stopped), so cards
	 * cannot pile up listeners.
	 */
	mountSurface(surface: WatchSurface): () => void {
		const previous = this.surface;
		this.surface = surface;
		if (previous && previous !== surface) {
			try {
				previous.replaced?.();
			} catch {
				// A head that fails to let go must not stop the new one mounting.
			}
		}
		this.emit({ type: "changed" });
		return () => {
			if (this.surface !== surface) return;
			this.surface = undefined;
			this.emit({ type: "changed" });
		};
	}

	/** A card is mounted and on screen. */
	get hasSurface(): boolean {
		return this.surface?.shown === true;
	}

	/** The card on screen shows the ledger. */
	get surfaceOpen(): boolean {
		return this.surface?.shown === true && this.surface.isOpen;
	}

	/** Open the ledger in the card; false when no card on screen can show it. */
	openSurface(): boolean {
		if (!this.surface?.shown) return false;
		this.surface.open();
		return true;
	}

	/** Open the ledger, or fold it if open; false when no card is on screen. */
	toggleSurface(): boolean {
		if (!this.surface?.shown) return false;
		if (this.surface.isOpen) this.surface.close();
		else this.surface.open();
		return true;
	}

	/** The card opened or folded: the foot redraws its mark. */
	surfaceChanged(): void {
		this.emit({ type: "changed" });
	}

	// ── Runs ────────────────────────────────────────────────────────────

	startRun(
		options: Omit<BackgroundRunOptions, "id" | "now"> & {
			readonly label?: string;
			readonly origin: RunOrigin;
		},
	): LabelledRun {
		this.installExitHook();
		if (!this.logsPruned && options.logDir === undefined) {
			this.logsPruned = true;
			pruneRunLogs(runLogRoot());
		}
		const id = `r${this.nextRunNumber++}`;
		const run: LabelledRun = new BackgroundRun({
			...options,
			id,
			now: this.now,
		});
		if (options.label?.trim()) run.label = options.label.trim();
		const pgid = run.pid;
		if (pgid !== undefined && run.status === "running")
			this.watchdog?.register(pgid);
		this.runList.push(run);
		this.ensureLogCap();
		this.emit({ type: "run-started", run });
		run.onExit((ended) => {
			// Unregister before the group id could be reused by anything else.
			if (pgid !== undefined) this.watchdog?.unregister(pgid);
			// Whatever it wrote since the last check is bounded now too.
			ended.trimEndedLog(this.maxLogBytes);
			this.emit({ type: "run-ended", run: ended });
		});
		return run;
	}

	getRun(id: string): LabelledRun | undefined {
		return this.runList.find((run) => run.id === id.trim().toLowerCase());
	}

	stopRun(id: string): boolean {
		return this.getRun(id)?.stop() ?? false;
	}

	runningRuns(): LabelledRun[] {
		return this.runList.filter((run) => run.status === "running");
	}

	hold(runId: string): void {
		this.held.add(runId);
		this.emit({ type: "changed" });
	}

	isHeld(runId: string): boolean {
		return this.held.has(runId);
	}

	/** Chief spoke: held arrivals go out with that prompt, and wakes are restored. */
	noteChiefInput(): void {
		const changed = this.held.size > 0 || this.wakes !== this.limit;
		this.held.clear();
		this.wakes = this.limit;
		if (changed) this.emit({ type: "changed" });
	}

	get wakesLeft(): number {
		return this.wakes;
	}

	get wakeLimit(): number {
		return this.limit;
	}

	/**
	 * Chief sets how many arrivals in a row may wake the companion before one
	 * waits for him; setting it refills the count. Returns false (and changes
	 * nothing) unless `limit` is a whole number from 0 to MAX_WAKE_LIMIT.
	 */
	setWakeLimit(limit: number): boolean {
		if (!Number.isInteger(limit) || limit < 0 || limit > MAX_WAKE_LIMIT)
			return false;
		this.limit = limit;
		this.wakes = limit;
		this.emit({ type: "changed" });
		return true;
	}

	/** Record how landings were delivered: they woke the companion, or wait for Chief. */
	markDelivery(
		landings: readonly ComsLanding[],
		delivery: "woke" | "held",
	): void {
		let changed = false;
		for (const mailbox of this.mailboxList)
			changed = mailbox.markDelivery(landings, delivery) || changed;
		if (changed) this.emit({ type: "changed" });
	}

	/** An arrival carried `landing` whole, with these delivered files. */
	markCarried(landing: ComsLanding, delivers: readonly string[]): void {
		for (const mailbox of this.mailboxList)
			if (mailbox.markCarried(landing, delivers)) {
				this.emit({ type: "changed" });
				return;
			}
	}

	consumeWake(): void {
		this.wakes = Math.max(0, this.wakes - 1);
	}

	/** An arrival was sent to follow the current turn, or with Chief's next message. */
	noteInFlight(arrival: InFlightArrival): void {
		this.inFlight.set(arrival.content, arrival);
	}

	/** The model is being given these texts: arrivals among them have landed. */
	settleInFlight(contents: Iterable<string>): void {
		if (this.inFlight.size === 0) return;
		for (const content of contents) this.inFlight.delete(content);
	}

	/** Arrivals still in flight (of one kind), taken out to be sent again. */
	takeInFlight(kind?: InFlightArrival["kind"]): InFlightArrival[] {
		const taken = [...this.inFlight.values()].filter(
			(arrival) => kind === undefined || arrival.kind === kind,
		);
		for (const arrival of taken) this.inFlight.delete(arrival.content);
		return taken;
	}

	// ── Mailboxes ───────────────────────────────────────────────────────

	/**
	 * Watch `dir`, as `seat` when it is known. `source` says how: Chief set
	 * it (the default), or it was learned from this seat's post — a learned
	 * seat still follows this seat's next post.
	 */
	watchMailbox(
		dir: string,
		seat?: string,
		options: { readonly source?: SeatSource; readonly from?: string } = {},
	): MailboxWatch {
		const existing = this.findMailbox(dir);
		if (existing) {
			if (seat) {
				existing.setSeat(seat, options.source ?? "set", options.from);
				this.emit({ type: "changed" });
			}
			return existing;
		}
		const mailbox = new MailboxWatch({
			dir,
			seat,
			seatSource: options.source,
			seatFrom: options.from,
			now: this.now,
			store: this.store,
		});
		this.mailboxList.push(mailbox);
		this.ensurePoller();
		this.emit({ type: "changed" });
		return mailbox;
	}

	findMailbox(dir: string): MailboxWatch | undefined {
		const target = canonicalPath(dir);
		return this.mailboxList.find((mailbox) => mailbox.dir === target);
	}

	unwatchMailbox(dir?: string): boolean {
		const before = this.mailboxList.length;
		const target = dir === undefined ? undefined : canonicalPath(dir);
		for (let index = this.mailboxList.length - 1; index >= 0; index--) {
			const mailbox = this.mailboxList[index];
			if (mailbox && (target === undefined || mailbox.dir === target))
				this.mailboxList.splice(index, 1);
		}
		if (this.mailboxList.length === 0) this.stopPoller();
		const changed = this.mailboxList.length !== before;
		if (changed) this.emit({ type: "changed" });
		return changed;
	}

	/** Observe every mailbox once (the poller's tick; tests call it directly). */
	pollNow(): void {
		for (const mailbox of [...this.mailboxList]) {
			let landings: ComsLanding[];
			try {
				landings = mailbox.poll();
			} catch {
				// The directory vanished or became unreadable: keep watching;
				// the ledger still shows the last observation.
				continue;
			}
			if (landings.length > 0) this.emit({ type: "landed", mailbox, landings });
		}
	}

	/**
	 * The companion is about to be shown `seen`. A letter it holds whole is
	 * read; returns true when a landing became read.
	 */
	noteSeen(seen: readonly SeenText[]): boolean {
		if (!this.awaitingRead) return false;
		let changed = false;
		for (const mailbox of this.mailboxList)
			changed = mailbox.markSeen(seen) || changed;
		if (changed) this.emit({ type: "changed" });
		return changed;
	}

	/** Some letter still waits to be read by this seat. */
	get awaitingRead(): boolean {
		return this.mailboxList.some((mailbox) => mailbox.hasUnread);
	}

	/** A hand-over of `landing` is still on its way to the companion. */
	isHandedOver(landing: ComsLanding): boolean {
		return this.handed.has(landing.path);
	}

	/**
	 * Hand a letter that waits for this seat to the companion. One letter,
	 * one hand-over: while the last is on its way another press sends nothing,
	 * so copies cannot pile up in the queue.
	 */
	handOver(landing: ComsLanding): void {
		if (!this.deliverer || this.handed.has(landing.path)) return;
		this.handed.add(landing.path);
		this.emit({ type: "hand", landing });
		this.emit({ type: "changed" });
	}

	/**
	 * Nothing is on its way any more, for `landing` or for every letter: the
	 * run ended, or its queue was taken back. A letter still unread may be
	 * handed over again.
	 */
	settleHandOvers(landing?: ComsLanding): void {
		const changed = landing
			? this.handed.delete(landing.path)
			: this.handed.size > 0;
		if (!landing) this.handed.clear();
		if (changed) this.emit({ type: "changed" });
	}

	/**
	 * This seat wrote `path` (with the write tool, or — a heuristic — through
	 * a shell command); returns the mailbox whose seat it taught, if any.
	 */
	noteWrite(
		path: string,
		via: "write" | "shell" = "write",
	): MailboxWatch | undefined {
		for (const mailbox of this.mailboxList) {
			if (mailbox.noteOwnPost(path, via)) {
				this.emit({ type: "changed" });
				return mailbox;
			}
		}
		return undefined;
	}

	dismissLanding(path: string): void {
		let changed = false;
		for (const mailbox of this.mailboxList)
			changed = mailbox.dismiss(path) || changed;
		if (changed) this.emit({ type: "changed" });
	}

	// ── The foot of the page ───────────────────────────────────────────

	/**
	 * The nearest arrival, by what it means for Chief: an unread message that
	 * may be for this seat; then an ended run still waiting to be delivered;
	 * then the latest live run; then a quiet mark that a mailbox is watched.
	 * With `standing`, only that quiet mark: the watches card already lists
	 * what is open, and the foot must not say it twice.
	 */
	catchword(
		options: { readonly standing?: boolean } = {},
	): Catchword | undefined {
		if (options.standing) return this.standingMark();
		const unread = this.mailboxList
			.flatMap((mailbox) => mailbox.unreadForSeat())
			.sort(newestLandingFirst);
		const held = this.runList.filter((run) => this.held.has(run.id)).reverse();
		const running = this.runningRuns().reverse();
		const notable = unread.length + held.length + running.length;
		const first = unread[0];
		if (first) {
			const waitsForChief =
				first.delivery === "held" && !this.isHandedOver(first);
			return {
				mark: waitsForChief ? WATCH_MARKS.held : WATCH_MARKS.awaits,
				label: waitsForChief
					? `${describeLanding(first)} · waits for you`
					: describeLanding(first),
				tone: "accent",
				more: notable - 1,
			};
		}
		const ended = held[0];
		if (ended) {
			const failed = ended.outcome === "failed";
			const unknown = ended.outcome === "ended";
			const outcome =
				ended.status === "stopped"
					? "stopped"
					: ended.status === "failed"
						? "failed"
						: unknown
							? "ended"
							: `exit ${ended.exitCode ?? "?"}`;
			return {
				mark: failed
					? WATCH_MARKS.failed
					: unknown
						? WATCH_MARKS.quiet
						: WATCH_MARKS.succeeded,
				label: `${describeRun(ended)} · ${outcome}`,
				tone: failed ? "error" : "muted",
				more: notable - 1,
			};
		}
		const live = running[0];
		if (live) {
			return {
				mark: WATCH_MARKS.live,
				label: `${describeRun(live)} ${formatElapsed(live.elapsed(this.now()))}`,
				tone: "muted",
				more: notable - 1,
			};
		}
		return this.standingMark();
	}

	private standingMark(): Catchword | undefined {
		const mailbox = this.mailboxList[0];
		if (!mailbox) return undefined;
		return {
			mark: WATCH_MARKS.watching,
			label: mailbox.seat ? `coms as ${mailbox.seat}` : "coms",
			tone: "dim",
			more: this.mailboxList.length - 1,
		};
	}

	/** Empty any live run's log that has passed the cap. */
	enforceLogCaps(): void {
		for (const run of this.runningRuns()) {
			if (run.enforceLogCap(this.maxLogBytes)) this.emit({ type: "changed" });
		}
	}

	/**
	 * Stop every live run (gracefully: SIGTERM, then SIGKILL after the grace
	 * period — by the run's own timer, or by the watchdog once this process
	 * has exited) and every mailbox poll.
	 */
	dispose(): void {
		for (const run of this.runList) run.stop();
		this.stopPoller();
		if (this.logCapTicker) clearInterval(this.logCapTicker);
		this.logCapTicker = undefined;
	}

	private ensureLogCap(): void {
		if (this.logCapTicker) return;
		this.logCapTicker = setInterval(() => {
			this.enforceLogCaps();
			if (this.runningRuns().length === 0 && this.logCapTicker) {
				clearInterval(this.logCapTicker);
				this.logCapTicker = undefined;
			}
		}, LOG_CAP_CHECK_MS);
		this.logCapTicker.unref?.();
	}

	private ensurePoller(): void {
		if (this.poller) return;
		this.poller = setInterval(() => this.pollNow(), MAILBOX_POLL_MS);
		this.poller.unref?.();
	}

	private stopPoller(): void {
		if (!this.poller) return;
		clearInterval(this.poller);
		this.poller = undefined;
	}

	private installExitHook(): void {
		if (this.exitHookInstalled) return;
		this.exitHookInstalled = true;
		// Runs belong to this process; none outlives it. A closed terminal
		// (SIGHUP) or a plain kill (SIGTERM) ends node without "exit", and a
		// detached run would survive as an orphan, so stop runs there too.
		// Then always re-raise, this listener already removed: the signal keeps
		// its meaning. signal-exit (loaded by proper-lockfile) acts only when it
		// is the sole listener, so on the re-raise it releases its locks and
		// ends the process as before; with no listener the default action does.
		process.once("exit", () => this.dispose());
		for (const signal of ["SIGHUP", "SIGTERM"] as const) {
			process.once(signal, () => {
				this.dispose();
				process.kill(process.pid, signal);
			});
		}
	}

	private emit(event: WatchEvent): void {
		for (const listener of [...this.listeners]) {
			try {
				listener(event);
			} catch {
				// A listener's failure must not stop the others from hearing.
			}
		}
		if (this.deliverer) this.deliver(event);
		else if (event.type === "run-ended" || event.type === "landed")
			this.undelivered.push(event);
	}

	private deliver(event: WatchEvent): void {
		try {
			this.deliverer?.(event);
		} catch {
			// Delivery failure is the session's to report; the registry goes on.
		}
	}
}

let shared: WatchRegistry | undefined;

/** The process's registry: one set of watches across sessions. */
export function getWatchRegistry(): WatchRegistry {
	shared ??= new WatchRegistry({
		store: new FileMailboxStore(join(getAgentDir(), "watches", "mailboxes")),
	});
	return shared;
}

let postureProvider: (() => string) | undefined;

/**
 * The interactive mode lends the autonomy posture so arrivals can decide
 * whether to wake the companion. No provider (print/RPC) means never wake.
 */
export function setWatchPostureProvider(
	provider: (() => string) | undefined,
): void {
	postureProvider = provider;
}

export function currentWatchPosture(): string | undefined {
	try {
		return postureProvider?.();
	} catch {
		return undefined;
	}
}

/** The wake limit as Chief reads it: what is left, and what refills it. */
export function describeWakes(registry: WatchRegistry): string {
	const limit = registry.wakeLimit;
	if (limit === 0)
		return "Wakes are off: arrivals wait for you. `/watch wakes <n>` turns them on.";
	const posture = currentWatchPosture();
	const held =
		posture === undefined
			? " Outside the interactive mode every arrival waits for you anyway."
			: ` Posture ${normalizeAutonomyPosture(posture)} holds every arrival for you anyway.`;
	return `${registry.wakesLeft} of ${limit} wakes left; your next message refills them.${postureWakes(posture) ? "" : held}`;
}
