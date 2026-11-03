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
 * whether its delivered pointers resolve — and it stays `unread` until the
 * companion is shown the whole letter.
 *
 * With a store, a watch also remembers across restarts (mailbox-store.ts),
 * per seat: what that seat read and its cursor, so a letter that lands
 * while Twin is not running lands when it starts again ("caught up"). The
 * memory is taken up once the watch knows its seat — given at start (the
 * session remembers it), set by Chief, or learned from this seat's post —
 * and never from whichever seat saved last.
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
import {
	type MailboxStore,
	RESTORE_WINDOW_MS,
	type SavedLanding,
	type SeatState,
} from "./mailbox-store.js";
import { hasUnsafeCharacters } from "./untrusted-text.js";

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

/** A seat's name in a route: what the store accepts as a seat. */
const ROUTE_SEAT = /^[a-z0-9][a-z0-9._-]*$/;
/** The recipients: one seat, or several joined by `+`, `,`, `&` or `-and-`. */
const ROUTE_RECIPIENTS = /^[a-z0-9][a-z0-9._+,&-]*$/;

/**
 * Parse `{n}--{from}-to-{to}--{slug}.md`; undefined for a non-conforming
 * name. A name another seat chose is untrusted: one holding a control, a
 * line break or a bidi control is never a coms (it cannot be addressed to
 * anyone, so it never wakes the companion), and a route is seat names only.
 */
export function parseComsName(name: string): ComsName | undefined {
	if (!name.toLowerCase().endsWith(".md")) return undefined;
	if (hasUnsafeCharacters(name)) return undefined;
	const parts = name.slice(0, -3).split("--");
	if (parts.length < 3) return undefined;
	const [numberText, route, ...slugParts] = parts;
	if (!numberText || !/^\d+$/.test(numberText)) return undefined;
	const split = route?.toLowerCase().indexOf("-to-") ?? -1;
	if (!route || split <= 0 || split + 4 >= route.length) return undefined;
	const from = route.slice(0, split).toLowerCase();
	const to = route.slice(split + 4).toLowerCase();
	if (!ROUTE_SEAT.test(from) || !ROUTE_RECIPIENTS.test(to)) return undefined;
	const slug = slugParts.join("--");
	if (!slug) return undefined;
	return { number: Number.parseInt(numberText, 10), from, to, slug };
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
	// Like check.py (`Path.resolve()`), symlinks are followed before the
	// containment test: a link inside the root that leads out of it is outside.
	const absolute = resolvedInside(root, path);
	if (!absolute) {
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

/**
 * `path` (relative to `root`, or absolute) with symlinks followed, when it
 * lies inside `root`; undefined when it leads outside.
 */
function resolvedInside(root: string, path: string): string | undefined {
	const realRoot = canonicalPath(root);
	const target = canonicalPath(resolve(realRoot, path));
	const rel = relative(realRoot, target);
	return rel.startsWith("..") || isAbsolute(rel) ? undefined : target;
}

/** Why a delivered file was not carried to the companion. */
export type NotCarried =
	| "outside-root"
	| "missing"
	| "directory"
	| "too-large"
	| "not-text";

/**
 * A delivered file's text, to carry with its letter: a regular UTF-8 file
 * inside the round's root (symlinks followed first), within `maxBytes`.
 */
export function readDeliveredText(
	root: string,
	path: string,
	maxBytes: number,
):
	| { readonly text: string; readonly bytes: number }
	| { readonly skipped: NotCarried; readonly bytes?: number } {
	const target = resolvedInside(root, path);
	if (!target) return { skipped: "outside-root" };
	let size: number;
	try {
		const stats = statSync(target);
		if (stats.isDirectory()) return { skipped: "directory" };
		if (!stats.isFile()) return { skipped: "missing" };
		size = stats.size;
	} catch {
		return { skipped: "missing" };
	}
	if (size > maxBytes) return { skipped: "too-large", bytes: size };
	let bytes: Buffer;
	try {
		bytes = readFileSync(target);
	} catch {
		return { skipped: "missing" };
	}
	if (bytes.length > maxBytes)
		return { skipped: "too-large", bytes: bytes.length };
	if (bytes.includes(0)) return { skipped: "not-text", bytes: bytes.length };
	try {
		const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
		return { text, bytes: bytes.length };
	} catch {
		return { skipped: "not-text", bytes: bytes.length };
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
 * command write? Only one it writes to: the target of a redirect (`>`,
 * `>>`), an argument of `tee`, or the destination of `cp`, `mv` or
 * `install` — named outright, or, when exactly one conforming message
 * appeared, a target that spells its route (`--from-to-to--`, e.g. built
 * from a variable number). A command that only lists, waits for or reads a
 * message claims nothing: a wait loop for another seat's reply must never
 * teach this seat that seat's name. Rough by design; it errs toward
 * claiming nothing.
 */
export function attributeShellPosts(
	command: string,
	appeared: readonly string[],
): string[] {
	const targets = writeTargets(command);
	if (targets.length === 0) return [];
	const named = appeared.filter((name) =>
		targets.some((target) => target.includes(name)),
	);
	if (named.length > 0) return named;
	const conforming = appeared.filter((name) => parseComsName(name));
	const only = conforming.length === 1 ? conforming[0] : undefined;
	const coms = only ? parseComsName(only) : undefined;
	if (!only || !coms) return [];
	const route = `-${coms.from}-to-${coms.to}--`;
	return targets.some((target) => target.toLowerCase().includes(route))
		? [only]
		: [];
}

/** Shell words, unquoted, with redirects and command separators as their own tokens. */
function shellTokens(command: string): string[] {
	const tokens: string[] = [];
	let word = "";
	let quote: "'" | '"' | undefined;
	let started = false;
	const flush = () => {
		if (started) tokens.push(word);
		word = "";
		started = false;
	};
	for (let index = 0; index < command.length; index++) {
		const char = command[index] ?? "";
		if (quote) {
			if (char === quote) quote = undefined;
			else if (char === "\\" && quote === '"' && index + 1 < command.length)
				word += command[++index];
			else word += char;
			continue;
		}
		if (char === "'" || char === '"') {
			quote = char;
			started = true;
			continue;
		}
		if (char === "\\" && index + 1 < command.length) {
			word += command[++index];
			started = true;
			continue;
		}
		if (char === " " || char === "\t") {
			flush();
			continue;
		}
		if (char === ">") {
			// `2>`, `&>`: the descriptor or `&` belongs to the redirect.
			if (/^\d+$|^&$/.test(word)) word = "";
			flush();
			if (command[index + 1] === ">" || command[index + 1] === "|") index++;
			tokens.push(">");
			continue;
		}
		if (char === "<") {
			flush();
			while (command[index + 1] === "<") index++;
			tokens.push("<");
			continue;
		}
		if (";&|()\n".includes(char)) {
			flush();
			while ("&|".includes(command[index + 1] ?? "x") && char !== "\n") index++;
			tokens.push(";");
			continue;
		}
		word += char;
		started = true;
	}
	flush();
	return tokens;
}

/** The words a shell command writes to (see attributeShellPosts). */
export function writeTargets(command: string): string[] {
	const targets: string[] = [];
	const segments: string[][] = [[]];
	for (const token of shellTokens(command)) {
		if (token === ";") segments.push([]);
		else segments.at(-1)?.push(token);
	}
	for (const segment of segments) {
		const words: string[] = [];
		for (let index = 0; index < segment.length; index++) {
			const token = segment[index];
			const next = segment[index + 1];
			if (token === ">" || token === "<") {
				// A redirect's target is written; an input's or a heredoc's is not.
				if (token === ">" && next !== undefined && next !== ">" && next !== "<")
					targets.push(next);
				index++;
				continue;
			}
			if (token !== undefined) words.push(token);
		}
		// Skip leading assignments (`N=3 cmd ...`) to find the command.
		const at = words.findIndex(
			(word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word),
		);
		const name = at >= 0 ? (words[at] ?? "").split("/").at(-1) : undefined;
		const args = at >= 0 ? words.slice(at + 1) : [];
		const operands = args.filter((word) => !word.startsWith("-"));
		if (name === "tee") targets.push(...operands);
		else if (
			(name === "cp" || name === "mv" || name === "install") &&
			operands.length >= 2
		)
			targets.push(operands.at(-1) ?? "");
	}
	return targets.filter(Boolean);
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
	/** SHA-256 of the bytes that landed. */
	readonly digest: string;
	readonly delivers: readonly DeliveredPointer[];
	/** The letter as it landed (settled over two observations). */
	readonly text: string;
	/** It landed while Twin was not running, and was found when it started. */
	readonly caughtUp: boolean;
	/** It was remembered from before this process started. */
	readonly restored: boolean;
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
	/** Delivered files (pointer paths) its arrival carried whole. */
	carriedDelivers: readonly string[];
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
	// Line endings are compared as lines: a tool that shows a CRLF letter with
	// LF endings (or the reverse) still shows all of it.
	const text = shown.replace(/\r\n?/g, "\n");
	const body = letter.replace(/\r\n?/g, "\n").trim();
	if (body.length === 0) return false;
	// Whole lines only: the letter starts and ends its lines (indentation
	// aside), so a short letter ("ok") is not read because a longer line
	// ("CI says: ok 12 passed") happens to contain it.
	for (let at = text.indexOf(body); at >= 0; at = text.indexOf(body, at + 1)) {
		const lineStart = at === 0 ? 0 : text.lastIndexOf("\n", at - 1) + 1;
		const end = at + body.length;
		const lineEnd = text.indexOf("\n", end);
		const before = text.slice(lineStart, at);
		const after = text.slice(end, lineEnd === -1 ? text.length : lineEnd);
		if (/^[ \t]*$/.test(before) && /^[ \t]*$/.test(after)) return true;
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
	/** How `seat` is known (default "set": Chief named it). */
	readonly seatSource?: SeatSource;
	/** The post a learned seat was learned from. */
	readonly seatFrom?: string;
	readonly now?: () => number;
	/** Remember across restarts; without one the watch forgets on exit. */
	readonly store?: MailboxStore;
}

/** What the watch's memory did, for the ledger. */
export type MailboxMemory =
	| { readonly kind: "none" }
	| { readonly kind: "fresh"; readonly path: string; readonly note?: string }
	| {
			readonly kind: "restored";
			readonly path: string;
			readonly landings: number;
			readonly caughtUp: number;
			readonly dropped: number;
	  };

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
	private readonly store: MailboxStore | undefined;
	/** Names changed since the saved cursor: their first landing is caught up. */
	private readonly catchUp = new Set<string>();
	private memoryState: MailboxMemory = { kind: "none" };
	private lastSaveError: string | undefined;
	/** The seat whose saved memory this watch has taken up. */
	private adopted: string | undefined;
	readonly baselineCount: number;

	constructor(options: MailboxWatchOptions) {
		this.dir = canonicalPath(options.dir);
		this.root = canonicalPath(options.root ?? dirname(this.dir));
		this.now = options.now ?? Date.now;
		this.startedAt = this.now();
		this.store = options.store;
		this.announced = observeMessages(this.dir);
		this.baselineCount = this.announced.size;
		if (this.store)
			this.memoryState = {
				kind: "fresh",
				path: this.store.locate(this.dir),
				note: "kept once this seat is known",
			};
		// Taking up the seat takes up its memory, and saves its cursor from the
		// start: a letter that lands before the next restart, while Twin is
		// down, is then caught up, not lost.
		if (options.seat)
			this.setSeat(options.seat, options.seatSource ?? "set", options.seatFrom);
	}

	/** What this watch remembered, or why it started fresh. */
	get memory(): MailboxMemory {
		return this.memoryState;
	}

	/** Why the last save failed; undefined once a save succeeds. */
	get saveError(): string | undefined {
		return this.lastSaveError;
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
		if (this.adopted !== name) this.adopt(name);
		for (const landing of this.landingList) this.classify(landing);
		this.persist();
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
		let removed = false;
		for (const name of this.announced.keys()) {
			if (!current.has(name)) {
				this.announced.delete(name);
				this.catchUp.delete(name);
				removed = true;
			}
		}
		this.settling = nextSettling;
		if (fresh.length > 0) this.lastChangeAt = this.now();
		if (fresh.length > 0 || removed) this.persist();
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
		if (changed) this.persist();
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
		if (changed) this.persist();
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
		if (changed) this.persist();
		return changed;
	}

	/** How these landings (of this mailbox) were delivered. */
	markDelivery(
		landings: readonly ComsLanding[],
		delivery: "woke" | "held",
	): boolean {
		const own = new Set(this.landingList);
		let changed = false;
		for (const landing of landings) {
			if (!own.has(landing)) continue;
			landing.delivery = delivery;
			changed = true;
		}
		return changed;
	}

	/** An arrival carried this landing's letter (and these delivered files) whole. */
	markCarried(landing: ComsLanding, delivers: readonly string[]): boolean {
		if (!this.landingList.includes(landing)) return false;
		landing.carried = true;
		landing.carriedDelivers = delivers;
		return true;
	}

	/**
	 * This seat wrote a message into the mailbox: learn the seat from its
	 * route unless Chief set it explicitly. A post seen only through a shell
	 * command (`via: "shell"`, a heuristic) teaches a seat that is still
	 * unknown and never replaces one already known. Returns true when the
	 * seat changed.
	 */
	noteOwnPost(path: string, via: "write" | "shell" = "write"): boolean {
		const target = canonicalPath(path);
		if (dirname(target) !== this.dir) return false;
		const name = basename(target);
		const coms = parseComsName(name);
		if (!coms) return false;
		if (this.seatOrigin?.source === "set") return false;
		if (via === "shell" && this.seatName) return false;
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
			digest: observation.digest,
			delivers: readDeliveredPointers(content, this.root),
			text: content,
			caughtUp: this.catchUp.delete(name),
			restored: false,
			addressed: undefined,
			own: false,
			read: false,
			readBy: undefined,
			carried: false,
			carriedDelivers: [],
			delivery: undefined,
		};
		this.classify(landing);
		this.landingList.push(landing);
		return landing;
	}

	/**
	 * Take up what `seat` saved for this mailbox: its reads (of landings this
	 * process also has, and of letters it remembers that still have the
	 * bytes that landed) and its cursor — every message whose bytes changed
	 * since that seat last saw the mailbox is caught up by the next polls.
	 * Another seat's memory is never taken up.
	 */
	private adopt(seat: string): void {
		this.adopted = seat;
		const store = this.store;
		if (!store) return;
		const path = store.locate(this.dir);
		let loaded: ReturnType<MailboxStore["load"]>;
		try {
			loaded = store.load(this.dir);
		} catch (error) {
			loaded = { problem: (error as Error).message };
		}
		if (!loaded) {
			this.memoryState = { kind: "fresh", path };
			return;
		}
		if ("problem" in loaded) {
			this.memoryState = {
				kind: "fresh",
				path,
				note: `saved state ignored: ${loaded.problem}`,
			};
			return;
		}
		const section: SeatState | undefined = loaded.state.seats[seat];
		if (!section) {
			this.memoryState = { kind: "fresh", path };
			return;
		}
		if (this.now() - section.savedAt > RESTORE_WINDOW_MS) {
			this.memoryState = {
				kind: "fresh",
				path,
				note: "saved state is over 7 days old; started from the mailbox as it is",
			};
			return;
		}
		const has = (name: string, digest: string) =>
			this.landingList.find(
				(landing) => landing.name === name && landing.digest === digest,
			);
		let restored = 0;
		for (const saved of section.landings) {
			if (this.announced.get(saved.name)?.digest !== saved.digest) continue;
			const here = has(saved.name, saved.digest);
			if (here) {
				if (saved.read && !here.read) {
					here.read = true;
					here.readBy = saved.readBy;
				}
				continue;
			}
			this.landingList.push(this.revive(saved));
			restored++;
		}
		let caughtUp = 0;
		for (const [name, observation] of [...this.announced]) {
			const before = section.cursor[name];
			if (before === observation.digest || has(name, observation.digest))
				continue;
			// Added or edited since this seat last saw the mailbox: it lands on
			// the next polls, caught up.
			if (before === undefined) this.announced.delete(name);
			else this.announced.set(name, { digest: before, size: 0 });
			this.catchUp.add(name);
			caughtUp++;
		}
		this.memoryState = {
			kind: "restored",
			path,
			landings: restored,
			caughtUp,
			dropped: loaded.dropped,
		};
		if (this.landingList.length > 0)
			this.lastChangeAt = Math.max(
				...this.landingList.map((landing) => landing.landedAt),
			);
	}

	/** A saved landing, as a landing again. Its arrival belonged to another process. */
	private revive(saved: SavedLanding): ComsLanding {
		const path = join(this.dir, saved.name);
		let content = "";
		try {
			content = readFileSync(path, "utf8");
		} catch {}
		const landing: ComsLanding = {
			name: saved.name,
			path,
			coms: parseComsName(saved.name),
			change: saved.change,
			landedAt: saved.landedAt,
			size: Buffer.byteLength(content),
			digest: saved.digest,
			delivers: readDeliveredPointers(content, this.root),
			text: content,
			caughtUp: false,
			restored: true,
			addressed: undefined,
			own: false,
			read: saved.read,
			readBy: saved.read ? saved.readBy : undefined,
			// This process cannot vouch for an earlier arrival's context; an
			// unread letter waits for Chief again.
			carried: false,
			carriedDelivers: [],
			delivery: saved.read ? undefined : "held",
		};
		this.classify(landing);
		return landing;
	}

	/**
	 * Save what this seat knows, into its own section; a failure is kept for
	 * the ledger, never thrown. Without a seat nothing is saved: memory
	 * belongs to a seat.
	 */
	private persist(): void {
		const store = this.store;
		const seat = this.seatName;
		if (!store || !seat || !this.seatOrigin) return;
		const section: SeatState = {
			savedAt: this.now(),
			source: this.seatOrigin.source,
			...(this.seatOrigin.from && { from: this.seatOrigin.from }),
			cursor: Object.fromEntries(
				[...this.announced].map(([name, observation]) => [
					name,
					observation.digest,
				]),
			),
			landings: this.landingList.map((landing) => ({
				name: landing.name,
				digest: landing.digest,
				change: landing.change,
				landedAt: landing.landedAt,
				read: landing.read,
				...(landing.read && landing.readBy ? { readBy: landing.readBy } : {}),
				forSeat: !landing.own && landing.addressed !== false,
			})),
		};
		try {
			store.save(this.dir, seat, section);
			this.lastSaveError = undefined;
		} catch (error) {
			this.lastSaveError = (error as Error).message;
		}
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
