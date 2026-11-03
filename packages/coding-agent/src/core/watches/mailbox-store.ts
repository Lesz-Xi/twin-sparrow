/**
 * What a mailbox watch remembers across restarts: the seat, the
 * announcement cursor, and each recent landing's read state — never a
 * letter's text. Without it a restart forgot what was read, and letters
 * that landed while Twin was down vanished into the new baseline.
 *
 * One JSON file per mailbox under the agent dir. A save merges with what is
 * on disk (another Twin process may watch the same mailbox): a read stays
 * read, the earlier landing time wins, and the saving process's own
 * observation of the cursor wins. Writes go to a temp file and are renamed
 * into place, so a crash never leaves half a file. There is no lock: two
 * saves in the same instant can drop the other's latest change, which the
 * next save of that process restores.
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

export const MAILBOX_STATE_VERSION = 1;
/** Read landings kept per mailbox. */
export const KEPT_LANDINGS = 100;
/**
 * Unread landings kept per mailbox. Another seat's mail is never read here,
 * so without a bound the file would grow for the life of the round.
 */
export const KEPT_UNREAD = 200;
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
}

export interface SavedSeat {
	readonly name: string;
	readonly source: "set" | "learned";
	readonly from?: string;
}

export interface MailboxState {
	readonly version: typeof MAILBOX_STATE_VERSION;
	/** The mailbox's canonical path (guards against a hash collision). */
	readonly dir: string;
	readonly savedAt: number;
	readonly seat?: SavedSeat;
	/** Last announced SHA-256 per message name. */
	readonly cursor: Readonly<Record<string, string>>;
	readonly landings: readonly SavedLanding[];
}

export type MailboxStateLoad =
	| { readonly state: MailboxState; readonly dropped: number }
	| { readonly problem: string };

export interface MailboxStore {
	/** Undefined when nothing was saved for `dir`. */
	load(dir: string): MailboxStateLoad | undefined;
	/** Throws when the state cannot be written; the caller reports it. */
	save(state: MailboxState): void;
	/** Where `dir`'s state lives (shown in the ledger). */
	locate(dir: string): string;
}

const DIGEST = /^[0-9a-f]{64}$/;
const SEAT_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;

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
	const { name, digest, change, landedAt, read, readBy } = value;
	if (!isMessageName(name)) return undefined;
	if (typeof digest !== "string" || !DIGEST.test(digest)) return undefined;
	if (change !== "added" && change !== "modified") return undefined;
	if (typeof landedAt !== "number" || !Number.isFinite(landedAt))
		return undefined;
	if (typeof read !== "boolean") return undefined;
	let reader: SavedReader | undefined;
	if (readBy === "companion" || readBy === "chief") reader = readBy;
	else if (readBy !== undefined) return undefined;
	return {
		name,
		digest,
		change,
		landedAt,
		read,
		...(read && reader ? { readBy: reader } : {}),
	};
}

function parseSeat(value: unknown): SavedSeat | undefined {
	if (!isRecord(value)) return undefined;
	const { name, source, from } = value;
	if (typeof name !== "string" || !SEAT_NAME.test(name)) return undefined;
	if (source !== "set" && source !== "learned") return undefined;
	let origin: string | undefined;
	if (isMessageName(from)) origin = from;
	else if (from !== undefined) return undefined;
	return { name, source, ...(origin ? { from: origin } : {}) };
}

/**
 * Validate state read from disk for mailbox `dir`. A file for another
 * mailbox, or of another version, is not this mailbox's state.
 */
export function parseMailboxState(raw: unknown, dir: string): MailboxStateLoad {
	if (!isRecord(raw)) return { problem: "not a JSON object" };
	if (raw.version !== MAILBOX_STATE_VERSION)
		return { problem: `unknown version ${String(raw.version)}` };
	if (raw.dir !== dir) return { problem: "saved for another mailbox" };
	if (typeof raw.savedAt !== "number" || !Number.isFinite(raw.savedAt))
		return { problem: "no save time" };
	let dropped = 0;
	const cursor: Record<string, string> = {};
	if (isRecord(raw.cursor)) {
		for (const [name, digest] of Object.entries(raw.cursor)) {
			if (
				isMessageName(name) &&
				typeof digest === "string" &&
				DIGEST.test(digest)
			)
				cursor[name] = digest;
			else dropped++;
		}
	} else return { problem: "no cursor" };
	const landings: SavedLanding[] = [];
	if (Array.isArray(raw.landings)) {
		for (const entry of raw.landings) {
			const landing = parseLanding(entry);
			if (landing) landings.push(landing);
			else dropped++;
		}
	}
	const seat = raw.seat === undefined ? undefined : parseSeat(raw.seat);
	if (raw.seat !== undefined && !seat) dropped++;
	return {
		state: {
			version: MAILBOX_STATE_VERSION,
			dir,
			savedAt: raw.savedAt,
			...(seat ? { seat } : {}),
			cursor,
			landings,
		},
		dropped,
	};
}

const landingKey = (landing: SavedLanding) =>
	`${landing.name}\0${landing.digest}`;

/**
 * The newest KEPT_UNREAD unread and KEPT_LANDINGS read landings, oldest
 * first. Letters found by one poll share a landing time; they keep the
 * order they were given in, so a restart never reorders them.
 */
function keep(landings: readonly SavedLanding[]): SavedLanding[] {
	const newest = (read: boolean, count: number) =>
		landings
			.filter((landing) => landing.read === read)
			.sort((a, b) => b.landedAt - a.landedAt)
			.slice(0, count);
	const kept = new Set([
		...newest(false, KEPT_UNREAD),
		...newest(true, KEPT_LANDINGS),
	]);
	// Array.prototype.sort is stable: equal times stay in the given order.
	return landings
		.filter((landing) => kept.has(landing))
		.sort((a, b) => a.landedAt - b.landedAt);
}

/**
 * Merge `ours` (the saving process) with `theirs` (on disk). A read stays
 * read — the companion's read outranks Chief's mark — the earlier landing
 * time wins, and our cursor and seat win where both have one. State saved
 * for another seat is not merged: a read is one seat's, never another's.
 */
export function mergeMailboxStates(
	ours: MailboxState,
	theirs: MailboxState | undefined,
): MailboxState {
	const sameSeat =
		!ours.seat || !theirs?.seat || ours.seat.name === theirs.seat.name;
	if (!theirs || theirs.dir !== ours.dir || !sameSeat)
		return { ...ours, landings: keep(ours.landings) };
	const merged = new Map<string, SavedLanding>();
	for (const landing of [...theirs.landings, ...ours.landings]) {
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
		merged.set(key, {
			name: landing.name,
			digest: landing.digest,
			change: first.change,
			landedAt: first.landedAt,
			read,
			...(readBy ? { readBy } : {}),
		});
	}
	const seat = ours.seat ?? theirs.seat;
	return {
		version: MAILBOX_STATE_VERSION,
		dir: ours.dir,
		savedAt: Math.max(ours.savedAt, theirs.savedAt),
		...(seat ? { seat } : {}),
		cursor: { ...theirs.cursor, ...ours.cursor },
		landings: keep([...merged.values()]),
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

	save(state: MailboxState): void {
		const path = this.locate(state.dir);
		mkdirSync(this.root, { recursive: true, mode: 0o700 });
		const disk = this.load(state.dir);
		const merged = mergeMailboxStates(
			state,
			disk && "state" in disk ? disk.state : undefined,
		);
		const temp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
		try {
			writeFileSync(temp, `${JSON.stringify(merged, null, "\t")}\n`, {
				mode: 0o600,
			});
			renameSync(temp, path);
		} catch (error) {
			rmSync(temp, { force: true });
			throw error;
		}
	}
}
