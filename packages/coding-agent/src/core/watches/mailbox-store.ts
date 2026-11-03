/**
 * What a mailbox watch remembers across restarts, per seat: the
 * announcement cursor and each recent landing's read state — never a
 * letter's text. Without it a restart forgot what was read, and letters
 * that landed while Twin was down vanished into the new baseline.
 *
 * One JSON file per mailbox under the agent dir, one section per seat. Two
 * Twin seats may watch one mailbox, so a seat's cursor and reads are its
 * own: a letter that lands while one seat is down is caught up for it even
 * when the other seat saw it, and one seat's reads are never another's. The
 * file names no "current" seat: which seat a process is belongs to its
 * session (watch-extension.ts), never to whichever seat saved last.
 *
 * A save rewrites only the saving seat's section, merged with what is on
 * disk for that seat (another process may be the same seat): a read stays
 * read, the earlier landing time wins, and the saving process's own cursor
 * wins. Other seats' sections are kept as they are. Writes go to a temp
 * file and are renamed into place, so a crash never leaves half a file.
 * There is no lock: two saves in the same instant can drop the other's
 * latest change, which the next save of that process restores.
 *
 * The file is input from disk and is validated record by record; a record
 * that does not fit is dropped, and a file that does not parse is reported
 * and ignored, never trusted.
 */

import { createHash, randomBytes } from "node:crypto";
import {
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

export const MAILBOX_STATE_VERSION = 2;
/** Read landings kept per seat. */
export const KEPT_LANDINGS = 100;
/**
 * Unread letters for this seat kept per seat. Past it the oldest is
 * forgotten and taken out of the cursor too, so a restart catches it up
 * again rather than losing it.
 */
export const KEPT_UNREAD = 200;
/** Unread landings that were never this seat's to read (history only). */
export const KEPT_OTHERS = 50;
/** Older state is not restored: a round left that long starts fresh. */
export const RESTORE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type SavedReader = "companion" | "chief";

export interface SavedLanding {
	readonly name: string;
	readonly digest: string;
	readonly change: "added" | "modified";
	readonly landedAt: number;
	readonly read: boolean;
	readonly readBy?: SavedReader;
	/**
	 * It waited for this seat (not its own post, not another seat's mail).
	 * Absent in state saved before this was kept: then it is counted as if.
	 */
	readonly forSeat?: boolean;
}

/** One seat's memory of the mailbox. */
export interface SeatState {
	readonly savedAt: number;
	/** How the seat was known when saved: set by Chief, or learned from a post. */
	readonly source: "set" | "learned";
	readonly from?: string;
	/** Last announced SHA-256 per message name. */
	readonly cursor: Readonly<Record<string, string>>;
	readonly landings: readonly SavedLanding[];
}

export interface MailboxState {
	readonly version: typeof MAILBOX_STATE_VERSION;
	/** The mailbox's canonical path (guards against a hash collision). */
	readonly dir: string;
	readonly seats: Readonly<Record<string, SeatState>>;
}

export type MailboxStateLoad =
	| { readonly state: MailboxState; readonly dropped: number }
	| { readonly problem: string };

export interface MailboxStore {
	/** Undefined when nothing was saved for `dir`. */
	load(dir: string): MailboxStateLoad | undefined;
	/**
	 * Save `seat`'s section of `dir`'s state; other seats' sections on disk
	 * are kept. Throws when it cannot be written; the caller reports it.
	 */
	save(dir: string, seat: string, section: SeatState): void;
	/** Where `dir`'s state lives (shown in the ledger). */
	locate(dir: string): string;
}

const DIGEST = /^[0-9a-f]{64}$/;
export const SEAT_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A message name as the mailbox lists it: top-level, non-hidden `*.md`. */
function isMessageName(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length > 0 &&
		value.length <= 255 &&
		!value.startsWith(".") &&
		!value.includes("/") &&
		!value.includes("\\") &&
		!value.includes("\0") &&
		value.toLowerCase().endsWith(".md")
	);
}

function parseLanding(value: unknown): SavedLanding | undefined {
	if (!isRecord(value)) return undefined;
	const { name, digest, change, landedAt, read, readBy, forSeat } = value;
	if (!isMessageName(name)) return undefined;
	if (typeof digest !== "string" || !DIGEST.test(digest)) return undefined;
	if (change !== "added" && change !== "modified") return undefined;
	if (typeof landedAt !== "number" || !Number.isFinite(landedAt))
		return undefined;
	if (typeof read !== "boolean") return undefined;
	let reader: SavedReader | undefined;
	if (readBy === "companion" || readBy === "chief") reader = readBy;
	else if (readBy !== undefined) return undefined;
	if (forSeat !== undefined && typeof forSeat !== "boolean") return undefined;
	return {
		name,
		digest,
		change,
		landedAt,
		read,
		...(read && reader ? { readBy: reader } : {}),
		...(typeof forSeat === "boolean" ? { forSeat } : {}),
	};
}

/** A cursor; counts the entries it drops. */
function parseCursor(
	value: unknown,
): { cursor: Record<string, string>; dropped: number } | undefined {
	if (!isRecord(value)) return undefined;
	const cursor: Record<string, string> = {};
	let dropped = 0;
	for (const [name, digest] of Object.entries(value)) {
		if (
			isMessageName(name) &&
			typeof digest === "string" &&
			DIGEST.test(digest)
		)
			cursor[name] = digest;
		else dropped++;
	}
	return { cursor, dropped };
}

function parseLandings(value: unknown): {
	landings: SavedLanding[];
	dropped: number;
} {
	const landings: SavedLanding[] = [];
	let dropped = 0;
	if (Array.isArray(value)) {
		for (const entry of value) {
			const landing = parseLanding(entry);
			if (landing) landings.push(landing);
			else dropped++;
		}
	}
	return { landings, dropped };
}

function parseSection(
	value: unknown,
): { section: SeatState; dropped: number } | undefined {
	if (!isRecord(value)) return undefined;
	const { savedAt, source, from } = value;
	if (typeof savedAt !== "number" || !Number.isFinite(savedAt))
		return undefined;
	if (source !== "set" && source !== "learned") return undefined;
	if (from !== undefined && !isMessageName(from)) return undefined;
	const cursor = parseCursor(value.cursor);
	if (!cursor) return undefined;
	const { landings, dropped } = parseLandings(value.landings);
	return {
		section: {
			savedAt,
			source,
			...(typeof from === "string" ? { from } : {}),
			cursor: cursor.cursor,
			landings,
		},
		dropped: dropped + cursor.dropped,
	};
}

/**
 * Validate state read from disk for mailbox `dir`. A file for another
 * mailbox, or of an unknown version, is not this mailbox's state. A file of
 * the first version (one seat for the whole mailbox) becomes that seat's
 * section; without a seat it held nothing a seat could claim.
 */
export function parseMailboxState(raw: unknown, dir: string): MailboxStateLoad {
	if (!isRecord(raw)) return { problem: "not a JSON object" };
	if (raw.version !== 1 && raw.version !== MAILBOX_STATE_VERSION)
		return { problem: `unknown version ${String(raw.version)}` };
	if (raw.dir !== dir) return { problem: "saved for another mailbox" };
	const seats: Record<string, SeatState> = {};
	let dropped = 0;
	if (raw.version === 1) {
		if (typeof raw.savedAt !== "number" || !Number.isFinite(raw.savedAt))
			return { problem: "no save time" };
		if (!isRecord(raw.cursor)) return { problem: "no cursor" };
		const seat = isRecord(raw.seat) ? raw.seat : undefined;
		const name = seat?.name;
		if (typeof name === "string" && SEAT_NAME.test(name)) {
			const parsed = parseSection({
				savedAt: raw.savedAt,
				source: seat?.source,
				from: seat?.from,
				cursor: raw.cursor,
				landings: raw.landings,
			});
			if (parsed) {
				seats[name] = parsed.section;
				dropped += parsed.dropped;
			} else dropped++;
		} else if (raw.seat !== undefined) dropped++;
		return {
			state: { version: MAILBOX_STATE_VERSION, dir, seats },
			dropped,
		};
	}
	if (!isRecord(raw.seats)) return { problem: "no seats" };
	for (const [name, value] of Object.entries(raw.seats)) {
		const parsed = SEAT_NAME.test(name) ? parseSection(value) : undefined;
		if (!parsed) {
			dropped++;
			continue;
		}
		seats[name] = parsed.section;
		dropped += parsed.dropped;
	}
	return { state: { version: MAILBOX_STATE_VERSION, dir, seats }, dropped };
}

const landingKey = (landing: SavedLanding) =>
	`${landing.name}\0${landing.digest}`;

/**
 * The newest KEPT_UNREAD unread letters for this seat, KEPT_OTHERS unread
 * landings that were never its to read, and KEPT_LANDINGS read ones, oldest
 * first. Letters found by one poll share a landing time; they keep the
 * order they were given in, so a restart never reorders them. Also returns
 * the unread letters for this seat it let go of.
 */
function keep(landings: readonly SavedLanding[]): {
	kept: SavedLanding[];
	forgotten: SavedLanding[];
} {
	const newest = (include: (landing: SavedLanding) => boolean, count: number) =>
		landings
			.filter(include)
			.sort((a, b) => b.landedAt - a.landedAt)
			.slice(0, count);
	const waiting = (landing: SavedLanding) =>
		!landing.read && landing.forSeat !== false;
	const kept = new Set([
		...newest(waiting, KEPT_UNREAD),
		...newest(
			(landing) => !landing.read && landing.forSeat === false,
			KEPT_OTHERS,
		),
		...newest((landing) => landing.read, KEPT_LANDINGS),
	]);
	// Array.prototype.sort is stable: equal times stay in the given order.
	return {
		kept: landings
			.filter((landing) => kept.has(landing))
			.sort((a, b) => a.landedAt - b.landedAt),
		forgotten: landings.filter(
			(landing) => waiting(landing) && !kept.has(landing),
		),
	};
}

/**
 * Merge `ours` (the saving process's section for a seat) with `theirs` (the
 * same seat's section on disk). A read stays read — the companion's read
 * outranks Chief's mark — the earlier landing time wins, and our cursor and
 * seat source win. An unread letter for the seat that is let go of leaves
 * the cursor too, so it is caught up again rather than lost.
 */
export function mergeSeatStates(
	ours: SeatState,
	theirs: SeatState | undefined,
): SeatState {
	const merged = new Map<string, SavedLanding>();
	for (const landing of [...(theirs?.landings ?? []), ...ours.landings]) {
		const key = landingKey(landing);
		const other = merged.get(key);
		if (!other) {
			merged.set(key, landing);
			continue;
		}
		const read = other.read || landing.read;
		const readBy: SavedReader | undefined = !read
			? undefined
			: other.readBy === "companion" || landing.readBy === "companion"
				? "companion"
				: (other.readBy ?? landing.readBy);
		const first = other.landedAt <= landing.landedAt ? other : landing;
		const forSeat = landing.forSeat ?? other.forSeat;
		merged.set(key, {
			name: landing.name,
			digest: landing.digest,
			change: first.change,
			landedAt: first.landedAt,
			read,
			...(readBy ? { readBy } : {}),
			...(forSeat !== undefined ? { forSeat } : {}),
		});
	}
	const { kept, forgotten } = keep([...merged.values()]);
	const cursor: Record<string, string> = {
		...(theirs?.cursor ?? {}),
		...ours.cursor,
	};
	for (const landing of forgotten)
		if (cursor[landing.name] === landing.digest) delete cursor[landing.name];
	return {
		savedAt: Math.max(ours.savedAt, theirs?.savedAt ?? 0),
		source: ours.source,
		...(ours.from ? { from: ours.from } : {}),
		cursor,
		landings: kept,
	};
}

/** Mailbox state as files under `root` (the agent dir's `watches/mailboxes`). */
export class FileMailboxStore implements MailboxStore {
	constructor(readonly root: string) {}

	locate(dir: string): string {
		const id = createHash("sha256").update(dir).digest("hex").slice(0, 24);
		return join(this.root, `${id}.json`);
	}

	load(dir: string): MailboxStateLoad | undefined {
		let text: string;
		try {
			text = readFileSync(this.locate(dir), "utf8");
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
			return { problem: `unreadable (${(error as Error).message})` };
		}
		let raw: unknown;
		try {
			raw = JSON.parse(text);
		} catch {
			return { problem: "not valid JSON" };
		}
		return parseMailboxState(raw, dir);
	}

	save(dir: string, seat: string, section: SeatState): void {
		if (!SEAT_NAME.test(seat)) throw new Error(`not a seat name: ${seat}`);
		const path = this.locate(dir);
		mkdirSync(this.root, { recursive: true, mode: 0o700 });
		const disk = this.load(dir);
		const seats: Record<string, SeatState> = {
			...(disk && "state" in disk ? disk.state.seats : {}),
		};
		seats[seat] = mergeSeatStates(section, seats[seat]);
		const state: MailboxState = {
			version: MAILBOX_STATE_VERSION,
			dir,
			seats,
		};
		const temp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
		try {
			writeFileSync(temp, `${JSON.stringify(state, null, "\t")}\n`, {
				mode: 0o600,
			});
			renameSync(temp, path);
		} catch (error) {
			rmSync(temp, { force: true });
			throw error;
		}
	}
}
