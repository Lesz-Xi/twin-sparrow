/**
 * The TUI's side of the session library. While a session is open here, the
 * link:
 * - marks it live (`<session>.live` holding this pid), so the library's
 *   verbs refuse to move it or append to it;
 * - announces it to 2041 (`OSC 1337 SetUserVar=twinSparrowSession=…`), so
 *   2041 knows which arcs are open in a tab;
 * - keeps its index entry current after each turn, read from memory: a live
 *   session can be hundreds of MB, and its file is never re-read here.
 *
 * It also lists sessions from the index for /resume and the start screen.
 * Every index write is best effort: the index is derived, and the next
 * `library index` (or turn) repairs what a failed write left behind.
 */

import { statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { getSessionsDir } from "../../config.js";
import type { ArcRecall } from "../../core/arc-recall.js";
import {
	type LibraryEntry,
	LibraryEntryReader,
	readLibraryIndex,
	refreshLibrary,
	writeLibraryEntry,
} from "../../core/session-library.js";
import {
	clearSessionLiveSync,
	liveSessionPid,
	markSessionLive,
} from "../../core/session-library-actions.js";
import {
	type FileEntry,
	NO_MESSAGES_LABEL,
	type SessionHeader,
	type SessionInfo,
} from "../../core/session-manager.js";

/** The 2041 user variable naming the session open in a tab (`user.twinSparrowSession`). */
export const SESSION_USER_VAR = "twinSparrowSession";
/** A listing reads at most this many changed sessions; more is a job for `library index`. */
const LISTING_MAX_BUILD = 25;
const TURN_DEBOUNCE_MS = 750;

/**
 * Sets 2041's session variable to `path`, or clears it. iTerm2's SetUserVar
 * takes a base64 value; with no `=` at all it removes the variable.
 */
export function formatSessionAnnouncement(path: string | undefined): string {
	return path
		? `\x1b]1337;SetUserVar=${SESSION_USER_VAR}=${Buffer.from(path, "utf8").toString("base64")}\x07`
		: `\x1b]1337;SetUserVar=${SESSION_USER_VAR}\x07`;
}

/** What the link reads a live session from (a SessionManager). */
export interface LiveSession {
	getSessionFile(): string | undefined;
	getHeader(): SessionHeader | null;
	getEntries(): readonly FileEntry[];
}

export interface SessionLibraryLinkOptions {
	/** Writes to the terminal. */
	write: (data: string) => void;
	/** Announce the session to 2041; only inside a 2041 tab. */
	announce: boolean;
	indexPath?: string;
	debounceMs?: number;
	pid?: number;
	/** A failed index write; the index is derived, so this is for diagnostics only. */
	onError?: (error: unknown) => void;
}

export class SessionLibraryLink {
	private source: LiveSession | undefined;
	private path: string | undefined;
	private reader: LibraryEntryReader | undefined;
	/** Entries of `source` already folded into `reader`. */
	private folded = 0;
	private announced: string | undefined;
	private timer: ReturnType<typeof setTimeout> | undefined;
	/** Writes run one at a time, in order. */
	private queue: Promise<void> = Promise.resolve();
	private readonly pid: number;

	constructor(private readonly options: SessionLibraryLinkOptions) {
		this.pid = options.pid ?? process.pid;
	}

	/**
	 * Takes up the session now open (at start, and after /resume, /new or a
	 * fork), letting go of the one before. Resolves when its marker and entry
	 * are written; callers need not wait.
	 */
	attach(source: LiveSession): Promise<void> {
		const previous = this.path;
		const path = source.getSessionFile();
		// A turn still waiting to be written belongs to the session being left.
		const unwritten =
			this.timer && previous !== path ? this.currentEntry() : undefined;
		if (source !== this.source || path !== previous) {
			this.cancelTimer();
			this.source = source;
			this.path = path;
			this.reader = undefined;
			this.folded = 0;
			this.announce(path);
		}
		return this.enqueue(async () => {
			if (previous && previous !== path) {
				if (unwritten && (await this.claim(previous))) {
					await this.store(previous, unwritten);
				}
				clearSessionLiveSync(previous, this.pid);
			}
			await this.writeEntry();
		});
	}

	/** A turn ended: write the entry shortly, after the screen has settled. */
	turnEnded(): void {
		this.cancelTimer();
		this.timer = setTimeout(() => {
			this.timer = undefined;
			void this.enqueue(() => this.writeEntry());
		}, this.options.debounceMs ?? TURN_DEBOUNCE_MS);
		this.timer.unref?.();
	}

	/**
	 * The open session's entry, read from memory: only the entries added since
	 * the last read are folded. Undefined until its file exists (a session is
	 * written once its first reply arrives).
	 */
	currentEntry(): LibraryEntry | undefined {
		const source = this.source;
		const path = this.path;
		if (!source || !path) return undefined;
		const header = source.getHeader();
		const entries = source.getEntries();
		// Stat after reading memory, both synchronously: appends happen on this
		// thread, so the stamp and the content describe the same moment.
		let stats: { size: number; mtimeMs: number };
		try {
			stats = statSync(path);
		} catch {
			return undefined;
		}
		if (!header) return undefined;
		if (!this.reader || entries.length < this.folded) {
			this.reader = new LibraryEntryReader();
			this.reader.add(header);
			this.folded = 0;
		}
		for (let i = this.folded; i < entries.length; i++) {
			this.reader.add(entries[i] as FileEntry);
		}
		this.folded = entries.length;
		return this.reader.result(path, stats) ?? undefined;
	}

	/** Writes a pending turn now; shutdown waits on this before it exits. */
	flush(): Promise<void> {
		if (this.timer) {
			this.cancelTimer();
			void this.enqueue(() => this.writeEntry());
		}
		return this.queue;
	}

	/** On exit, which cannot wait: drop the marker and the announcement. */
	releaseSync(): void {
		this.cancelTimer();
		if (this.path) clearSessionLiveSync(this.path, this.pid);
		this.announce(undefined);
		this.source = undefined;
		this.path = undefined;
	}

	private announce(path: string | undefined): void {
		if (!this.options.announce || path === this.announced) return;
		this.announced = path;
		this.options.write(formatSessionAnnouncement(path));
	}

	private cancelTimer(): void {
		if (this.timer) clearTimeout(this.timer);
		this.timer = undefined;
	}

	private enqueue(task: () => Promise<void>): Promise<void> {
		const run = this.queue.then(task).catch((error) => {
			this.options.onError?.(error);
		});
		this.queue = run;
		return run;
	}

	/**
	 * Marks the session live and stores its entry. Memory stands for the file
	 * only while this process is its one writer: when another live process
	 * holds the marker, the entry is left for a refresh to read from the file.
	 */
	private async writeEntry(): Promise<void> {
		const path = this.path;
		if (!path || !(await this.claim(path)) || path !== this.path) return;
		const entry = this.currentEntry();
		if (entry) await this.store(path, entry);
	}

	/**
	 * Marks the session live unless another live process already holds it;
	 * true when this process is its holder. The folder may not exist before
	 * the first reply, so a failed mark is retried at the next turn.
	 */
	private async claim(path: string): Promise<boolean> {
		const holder = await liveSessionPid(path);
		if (holder !== undefined) return holder === this.pid;
		await markSessionLive(path, this.pid).catch(() => {});
		return true;
	}

	private async store(path: string, entry: LibraryEntry): Promise<void> {
		await writeLibraryEntry(path, entry, {
			...(this.options.indexPath && { indexPath: this.options.indexPath }),
		});
	}
}

export interface LibraryListingOptions {
	/** One project's session folder; every session when omitted. */
	sessionDir?: string;
	/** The open session, from memory: listed as it is now, and never read from its file. */
	own?: LibraryEntry;
	sessionsDir?: string;
	indexPath?: string;
	maxBuild?: number;
}

/**
 * Sessions from the index, brought up to date first (re-reading only files
 * that changed), newest first, removed arcs left out. Undefined when the
 * index cannot serve the request: missing, newer, busy, too far behind, or
 * a folder outside the library. The caller then scans as before.
 */
export async function listLibraryEntries(
	options: LibraryListingOptions = {},
): Promise<LibraryEntry[] | undefined> {
	// Paths in the index keep the spelling its writers scan with; compare resolved.
	const sessionsDir = options.sessionsDir ?? getSessionsDir();
	const sessionDir = options.sessionDir && resolve(options.sessionDir);
	if (sessionDir && dirname(sessionDir) !== resolve(sessionsDir)) {
		return undefined;
	}
	const refreshed = await refreshLibrary({
		sessionsDir,
		...(options.indexPath && { indexPath: options.indexPath }),
		maxBuild: options.maxBuild ?? LISTING_MAX_BUILD,
		...(options.own && { skipBuild: new Set([options.own.path]) }),
	});
	if (!refreshed.written) return undefined;
	const { index } = await readLibraryIndex(options.indexPath);
	if (!index) return undefined;
	const byPath = new Map(index.entries.map((entry) => [entry.path, entry]));
	if (options.own) byPath.set(options.own.path, options.own);
	return [...byPath.values()]
		.filter(
			(entry) =>
				!entry.removedAt &&
				(!sessionDir || dirname(resolve(entry.path)) === sessionDir),
		)
		.sort((a, b) => b.modified.localeCompare(a.modified));
}

/**
 * An index entry as the session listing's record. The title is the recalled
 * goal, not the first words ("Hey"); search covers the prompts, the last
 * reply and the note, not every message.
 */
export function sessionInfoFromLibraryEntry(entry: LibraryEntry): SessionInfo {
	return {
		path: entry.path,
		id: entry.id,
		cwd: entry.cwd,
		...(entry.name && { name: entry.name }),
		...(entry.parentSessionPath && {
			parentSessionPath: entry.parentSessionPath,
		}),
		created: new Date(entry.created),
		modified: new Date(entry.modified),
		messageCount: entry.messages,
		firstMessage: entry.recall.goal ?? NO_MESSAGES_LABEL,
		allMessagesText: [entry.searchText, entry.recall.lastReply, entry.note]
			.filter(Boolean)
			.join("\n"),
	};
}

/** The start screen's recall card, from the index instead of the file. */
export function arcRecallFromLibraryEntry(entry: LibraryEntry): ArcRecall {
	const { goal, lastAsk, lastReply, files } = entry.recall;
	return {
		...(goal && { goal }),
		...(lastAsk && { lastAsk }),
		...(lastReply && { lastReply }),
		files,
		prompts: entry.prompts,
	};
}
