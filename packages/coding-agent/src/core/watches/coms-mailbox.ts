/**
 * A Coms mailbox, observed — never read on anyone's behalf.
 *
 * Semantics follow the canonical observer,
 * `companion-observatory/harness/mailbox.py`: only top-level, non-hidden
 * `*.md` regular files are messages (non-conforming names included); a change
 * is an added or modified SHA-256. An observation is not a read receipt and
 * not an approval. The filename grammar `{n}--{from}-to-{to}--{slug}.md` and
 * the `**Delivers:**` header come from `agent-collab-architecture/03_our_architecture.md` §4.
 *
 * What this adds over the shell wait loop: a landing is held until its bytes
 * are stable across two observations (a seat mid-write is not a landing), it
 * carries who wrote it to whom, whether it is addressed to this seat, and
 * whether its delivered pointers resolve — and it stays `unread` until a read
 * of that exact file is observed.
 */

import { createHash } from "node:crypto";
import {
	lstatSync,
	readdirSync,
	readFileSync,
	realpathSync,
	statSync,
} from "node:fs";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
} from "node:path";

/**
 * One spelling per file: the on-disk case and no symlinked prefixes, so
 * `coms` and `Coms`, `/tmp` and `/private/tmp` compare equal. A path that
 * does not exist keeps its resolved spelling under a canonical parent.
 */
export function canonicalPath(path: string): string {
	const absolute = resolve(path);
	try {
		return realpathSync.native(absolute);
	} catch {
		const parent = dirname(absolute);
		if (parent === absolute) return absolute;
		return join(canonicalPath(parent), basename(absolute));
	}
}

/** Recipients that address every seat in a round. */
const BROADCAST_RECIPIENTS = new Set([
	"companions",
	"both",
	"all",
	"team",
	"everyone",
	"seats",
]);

export interface ComsName {
	readonly number: number;
	readonly from: string;
	readonly to: string;
	readonly slug: string;
}

/** Parse `{n}--{from}-to-{to}--{slug}.md`; undefined for a non-conforming name. */
export function parseComsName(name: string): ComsName | undefined {
	if (!name.toLowerCase().endsWith(".md")) return undefined;
	const parts = name.slice(0, -3).split("--");
	if (parts.length < 3) return undefined;
	const [numberText, route, ...slugParts] = parts;
	if (!numberText || !/^\d+$/.test(numberText)) return undefined;
	const split = route?.toLowerCase().indexOf("-to-") ?? -1;
	if (!route || split <= 0 || split + 4 >= route.length) return undefined;
	const slug = slugParts.join("--");
	if (!slug) return undefined;
	return {
		number: Number.parseInt(numberText, 10),
		from: route.slice(0, split).toLowerCase(),
		to: route.slice(split + 4).toLowerCase(),
		slug,
	};
}

/** True when `to` names this seat, alone, in a list, or as a broadcast. */
export function isAddressedTo(to: string, seat: string): boolean {
	const target = seat.trim().toLowerCase();
	if (!target) return false;
	const recipients = to
		.toLowerCase()
		.split(/\+|,|&|-and-/)
		.map((part) => part.trim())
		.filter(Boolean);
	return recipients.some(
		(recipient) => recipient === target || BROADCAST_RECIPIENTS.has(recipient),
	);
}

export type PointerState = "resolves" | "broken";

export interface DeliveredPointer {
	readonly path: string;
	readonly state: PointerState;
	/** Why a pointer is broken: missing, empty, or outside the round's root. */
	readonly reason?: "missing" | "empty" | "outside-root";
}

/** The checker's own header rule (`companion-observatory/harness/check.py`). */
const DELIVERS = /^\*\*Delivers:\*\*\s*`([^`\s]+)`/m;

/**
 * The `**Delivers:**` pointer and its state, by the checker's rule: exactly
 * the first backticked token after the header (later backticks — a SHA, a
 * note — are not pointers); it resolves when it is a non-empty file or a
 * non-empty directory inside the root. Staleness needs the seat's previous
 * coms and is not judged here; the checker remains the authority.
 */
export function readDeliveredPointers(
	content: string,
	root: string,
): DeliveredPointer[] {
	const path = content.match(DELIVERS)?.[1];
	if (!path) return [];
	const absolute = resolve(root, path);
	const rel = relative(root, absolute);
	if (rel.startsWith("..") || isAbsolute(rel)) {
		return [{ path, state: "broken", reason: "outside-root" }];
	}
	try {
		const stats = statSync(absolute);
		const empty = stats.isDirectory()
			? readdirSync(absolute).length === 0
			: stats.size === 0;
		return empty
			? [{ path, state: "broken", reason: "empty" }]
			: [{ path, state: "resolves" }];
	} catch {
		return [{ path, state: "broken", reason: "missing" }];
	}
}

/** Newest first; landings from one observation fall back to the higher coms number. */
export function newestLandingFirst(a: ComsLanding, b: ComsLanding): number {
	return (
		b.landedAt - a.landedAt ||
		(b.coms?.number ?? -1) - (a.coms?.number ?? -1) ||
		b.name.localeCompare(a.name)
	);
}

interface MessageObservation {
	readonly digest: string;
	readonly size: number;
}

/** Hash every top-level, non-hidden `*.md` regular file (symlinks are not messages). */
export function observeMessages(dir: string): Map<string, MessageObservation> {
	const observed = new Map<string, MessageObservation>();
	const names = readdirSync(dir, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isFile() &&
				!entry.name.startsWith(".") &&
				entry.name.toLowerCase().endsWith(".md"),
		)
		.map((entry) => entry.name)
		.sort();
	for (const name of names) {
		try {
			const bytes = readFileSync(join(dir, name));
			observed.set(name, {
				digest: createHash("sha256").update(bytes).digest("hex"),
				size: bytes.length,
			});
		} catch {
			// Vanished or unreadable between listing and reading: observe it next pass.
		}
	}
	return observed;
}

/** Names of the top-level, non-hidden `*.md` messages, unread (cheap). */
export function listMessageNames(dir: string): string[] {
	try {
		return readdirSync(dir, { withFileTypes: true })
			.filter(
				(entry) =>
					entry.isFile() &&
					!entry.name.startsWith(".") &&
					entry.name.toLowerCase().endsWith(".md"),
			)
			.map((entry) => entry.name);
	} catch {
		return [];
	}
}

/**
 * Which of the messages that `appeared` while one shell command ran did that
 * command write? Those whose name it spells out; failing that, when exactly
 * one conforming message appeared and the command spells its route
 * (`--from-to-to--`, e.g. built from a variable number), that one. A message
 * that merely appeared during the command — another seat posting at the same
 * moment — is never claimed, so a seat is never learned from someone else.
 */
export function attributeShellPosts(
	command: string,
	appeared: readonly string[],
): string[] {
	const named = appeared.filter((name) => command.includes(name));
	if (named.length > 0) return named;
	const conforming = appeared.filter((name) => parseComsName(name));
	const only = conforming.length === 1 ? conforming[0] : undefined;
	const coms = only ? parseComsName(only) : undefined;
	if (!only || !coms) return [];
	const route = `-${coms.from}-to-${coms.to}--`;
	return command.toLowerCase().includes(route) ? [only] : [];
}

/**
 * The mailbox a round keeps in this project: a real `Coms`/`coms` directory
 * directly under `cwd` holding at least one conforming coms filename.
 * Anything else named `coms` is not assumed to be a mailbox.
 */
export function findMailbox(cwd: string): string | undefined {
	let entries: string[];
	try {
		entries = readdirSync(cwd);
	} catch {
		return undefined;
	}
	for (const name of entries) {
		if (name.toLowerCase() !== "coms") continue;
		const dir = join(cwd, name);
		try {
			if (!lstatSync(dir).isDirectory()) continue;
			if (readdirSync(dir).some((file) => parseComsName(file))) return dir;
		} catch {}
	}
	return undefined;
}

export interface ComsLanding {
	readonly name: string;
	readonly path: string;
	readonly coms: ComsName | undefined;
	/** `added` is a new message; `modified` is a posted message whose bytes changed. */
	readonly change: "added" | "modified";
	readonly landedAt: number;
	readonly size: number;
	readonly delivers: readonly DeliveredPointer[];
	/** The letter as it landed (settled over two observations). */
	readonly text: string;
	/** Undefined while this seat is unknown: nothing is claimed either way. */
	addressed: boolean | undefined;
	/** This seat wrote it. */
	own: boolean;
	/** The companion was shown it whole, or Chief marked it read. */
	read: boolean;
	/** Who made it read: the companion saw it whole, or Chief marked it. */
	readBy: "companion" | "chief" | undefined;
	/** Its arrival carried the whole letter to the companion. */
	carried: boolean;
	/** It woke the companion, or waits for Chief (posture or wake limit). */
	delivery: "woke" | "held" | undefined;
}

/**
 * What the companion was shown, and when: the text of one message in the
 * context it was given (a tool result, an arrival, Chief's own words).
 */
export interface SeenText {
	readonly text: string;
	readonly at: number;
}

/**
 * A letter shown before it landed still counts: it settles over two polls,
 * and a seat may print a mailbox in that window.
 */
export const SEEN_BEFORE_LANDING_MS = 60_000;

/**
 * A message waits to be read by this seat: unread, not its own post, and not
 * addressed to another seat (an unknown seat claims nothing either way).
 */
export function awaitsReading(landing: ComsLanding): boolean {
	return !landing.read && !landing.own && landing.addressed !== false;
}

/**
 * Did `shown` contain the whole letter? This is the one read rule: a letter
 * is read once something the companion was shown held all of it — an
 * arrival that carried it, a `read`, a `cat`, a script's output — whatever
 * the tool or its arguments. A partial or truncated print does not count.
 */
export function containsLetter(shown: string, letter: string): boolean {
	const body = letter.trim();
	if (body.length === 0) return false;
	// Whole lines only: a short letter ("ack") is not read because a longer
	// line ("back") happens to contain it.
	for (
		let at = shown.indexOf(body);
		at >= 0;
		at = shown.indexOf(body, at + 1)
	) {
		const before = at === 0 ? "\n" : shown[at - 1];
		const after = shown[at + body.length] ?? "\n";
		if (/\s/.test(before ?? "") && /\s/.test(after)) return true;
	}
	return false;
}

/** Did `output` show the whole message now at `path`? */
export function shownInFull(output: string, path: string): boolean {
	try {
		return containsLetter(output, readFileSync(path, "utf8"));
	} catch {
		return false;
	}
}

export type SeatSource = "set" | "learned";

export interface MailboxWatchOptions {
	readonly dir: string;
	/** The round's root, against which `Delivers:` pointers resolve. Default: the mailbox's parent. */
	readonly root?: string;
	readonly seat?: string;
	readonly now?: () => number;
}

export class MailboxWatch {
	readonly dir: string;
	readonly root: string;
	readonly startedAt: number;
	private seatName: string | undefined;
	private seatOrigin: { source: SeatSource; from?: string } | undefined;
	/** Last announced digest per name: an announcement cursor, never a read baseline. */
	private announced: Map<string, MessageObservation>;
	/** A change seen once, waiting for a second identical observation. */
	private settling = new Map<string, string>();
	private readonly landingList: ComsLanding[] = [];
	private readonly now: () => number;
	private lastChangeAt: number | undefined;
	readonly baselineCount: number;

	constructor(options: MailboxWatchOptions) {
		this.dir = canonicalPath(options.dir);
		this.root = canonicalPath(options.root ?? dirname(this.dir));
		this.now = options.now ?? Date.now;
		this.startedAt = this.now();
		this.announced = observeMessages(this.dir);
		this.baselineCount = this.announced.size;
		if (options.seat) this.setSeat(options.seat);
	}

	get seat(): string | undefined {
		return this.seatName;
	}

	get seatSource(): { source: SeatSource; from?: string } | undefined {
		return this.seatOrigin;
	}

	get landings(): readonly ComsLanding[] {
		return this.landingList;
	}

	get lastLandingAt(): number | undefined {
		return this.lastChangeAt;
	}

	/** Messages present now (or at the last observation). */
	get messageCount(): number {
		return this.announced.size;
	}

	/** Some landing still waits to be read by this seat. */
	get hasUnread(): boolean {
		return this.landingList.some(awaitsReading);
	}

	/** Unread landings that may be for this seat (addressed, or seat unknown). */
	unreadForSeat(): ComsLanding[] {
		return this.landingList.filter(awaitsReading);
	}

	setSeat(seat: string, source: SeatSource = "set", from?: string): void {
		const name = seat.trim().toLowerCase();
		if (!name) return;
		this.seatName = name;
		this.seatOrigin = { source, ...(from && { from }) };
		for (const landing of this.landingList) this.classify(landing);
	}

	/**
	 * Observe once. Returns the landings announced by this observation: a
	 * change becomes a landing only when two consecutive observations agree.
	 */
	poll(): ComsLanding[] {
		const current = observeMessages(this.dir);
		const fresh: ComsLanding[] = [];
		const nextSettling = new Map<string, string>();
		for (const [name, observation] of current) {
			const previous = this.announced.get(name);
			if (previous?.digest === observation.digest) continue;
			if (this.settling.get(name) !== observation.digest) {
				nextSettling.set(name, observation.digest);
				continue;
			}
			this.announced.set(name, observation);
			const landing = this.land(
				name,
				observation,
				previous ? "modified" : "added",
			);
			if (landing) fresh.push(landing);
		}
		for (const name of this.announced.keys()) {
			if (!current.has(name)) this.announced.delete(name);
		}
		this.settling = nextSettling;
		if (fresh.length > 0) this.lastChangeAt = this.now();
		return fresh;
	}

	/** Mark a landing read once a full read of its exact path is observed. */
	markRead(path: string): boolean {
		const target = canonicalPath(path);
		let changed = false;
		for (const landing of this.landingList) {
			if (landing.path === target && !landing.read) {
				landing.read = true;
				landing.readBy = "companion";
				changed = true;
			}
		}
		return changed;
	}

	/**
	 * The companion is being shown `seen`: every unread landing whose whole
	 * letter is in a text shown around or after it landed becomes read.
	 */
	markSeen(seen: readonly SeenText[]): boolean {
		let changed = false;
		// Only letters waiting for this seat are tracked: another seat's
		// message is never delivered here, and scanning for it would cost
		// every model call for the rest of the process.
		for (const landing of this.landingList) {
			if (!awaitsReading(landing)) continue;
			const since = landing.landedAt - SEEN_BEFORE_LANDING_MS;
			if (
				seen.some(
					(entry) =>
						entry.at >= since && containsLetter(entry.text, landing.text),
				)
			) {
				landing.read = true;
				landing.readBy = "companion";
				changed = true;
			}
		}
		return changed;
	}

	/** Mark every landing read (Chief's own acknowledgement in the ledger). */
	dismiss(path?: string): boolean {
		let changed = false;
		for (const landing of this.landingList) {
			if (
				(path === undefined || landing.path === canonicalPath(path)) &&
				!landing.read
			) {
				landing.read = true;
				landing.readBy = "chief";
				changed = true;
			}
		}
		return changed;
	}

	/**
	 * This seat wrote a message into the mailbox: learn the seat from its
	 * route unless Chief set it explicitly. Returns true when the seat changed.
	 */
	noteOwnPost(path: string): boolean {
		const target = canonicalPath(path);
		if (dirname(target) !== this.dir) return false;
		const name = basename(target);
		const coms = parseComsName(name);
		if (!coms) return false;
		if (this.seatOrigin?.source === "set") return false;
		if (this.seatName === coms.from) return false;
		this.setSeat(coms.from, "learned", name);
		return true;
	}

	/** Does `path` name a message in this mailbox? */
	contains(path: string): boolean {
		return dirname(canonicalPath(path)) === this.dir;
	}

	private land(
		name: string,
		observation: MessageObservation,
		change: "added" | "modified",
	): ComsLanding | undefined {
		const path = join(this.dir, name);
		let content = "";
		try {
			content = readFileSync(path, "utf8");
		} catch {}
		const landing: ComsLanding = {
			name,
			path,
			coms: parseComsName(name),
			change,
			landedAt: this.now(),
			size: observation.size,
			delivers: readDeliveredPointers(content, this.root),
			text: content,
			addressed: undefined,
			own: false,
			read: false,
			readBy: undefined,
			carried: false,
			delivery: undefined,
		};
		this.classify(landing);
		this.landingList.push(landing);
		return landing;
	}

	private classify(landing: ComsLanding): void {
		const seat = this.seatName;
		const coms = landing.coms;
		if (!seat || !coms) {
			landing.own = false;
			landing.addressed = undefined;
			return;
		}
		landing.own = coms.from === seat;
		landing.addressed = !landing.own && isAddressedTo(coms.to, seat);
	}
}
