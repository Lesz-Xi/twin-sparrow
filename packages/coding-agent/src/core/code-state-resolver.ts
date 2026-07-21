import type {
	ReadonlySessionManager,
	SessionEntry,
} from "./session-manager.js";
import {
	type CodeChangeDetails,
	isCodeChangeDetails,
} from "./tools/code-change-details.js";

// ============================================================================
// Types
// ============================================================================

/** A single code-change event recorded at a session tree node. */
export interface CodeChangeEvent {
	/** Session entry ID of the tool-result message. */
	nodeId: string;
	/** Tool that produced the change: "edit" | "write". */
	toolName: string;
	/** ISO timestamp of the tool-result entry. */
	timestamp: string;
	/** The primary file that was changed. */
	path: string;
	/** All files touched by the operation. */
	touchedFiles: readonly string[];
	/** SHA-256 before the operation (undefined if new file). */
	beforeHash?: string;
	/** SHA-256 after the operation. */
	afterHash?: string;
	/** Unified diff (edit tool only). */
	diff?: string;
	/** Line number of the first change (edit tool only). */
	firstChangedLine?: number;
}

/** Accumulated code state for a single file along a session path. */
export interface FileCodeState {
	/** The file path (from the first change event). */
	path: string;
	/** First known hash on the path (beforeHash of the first change). */
	firstHash?: string;
	/** Last known hash on the path (afterHash of the most recent change). */
	lastHash?: string;
	/** All change events for this file in chronological order. */
	events: CodeChangeEvent[];
	/** Whether the hash chain is consistent (each event's beforeHash matches the prior afterHash). */
	hashChainIntact: boolean;
}

/** Resolved code state at a specific session tree node. */
export interface CodeStateAtNode {
	/** Per-file state, grouped by path, in first-touch chronological order. */
	files: FileCodeState[];
	/** Whether every file's hash chain is intact. */
	allChainsIntact: boolean;
}

// ============================================================================
// Resolver
// ============================================================================

/**
 * Walk the session tree from root to the target node, collect every
 * tool-result entry that carries CodeChangeDetails, and produce a
 * cumulative per-file code-state view.
 *
 * The resolver does NOT mutate the worktree — it is a pure read of the
 * session JSONL.
 *
 * @param session — read-only session manager
 * @param targetNodeId — entry ID to resolve code state for
 * @returns cumulative file state at that node
 * @throws if targetNodeId is not found in the session
 */
export function resolveCodeStateAtNode(
	session: ReadonlySessionManager,
	targetNodeId: string,
): CodeStateAtNode {
	const branch = session.getBranch(targetNodeId);
	if (branch.length === 0) {
		throw new Error(`Entry ${targetNodeId} not found in session`);
	}

	// Collect all code-change events in chronological branch order.
	const events: CodeChangeEvent[] = [];
	for (const entry of branch) {
		const event = extractCodeChangeEvent(entry);
		if (event) {
			events.push(event);
		}
	}

	// Group by file path, preserving first-touch order.
	const fileMap = new Map<string, CodeChangeEvent[]>();
	for (const event of events) {
		const existing = fileMap.get(event.path);
		if (existing) {
			existing.push(event);
		} else {
			fileMap.set(event.path, [event]);
		}
	}

	const files: FileCodeState[] = [];
	let allChainsIntact = true;

	for (const [path, fileEvents] of fileMap) {
		const firstEvent = fileEvents[0];
		const lastEvent = fileEvents[fileEvents.length - 1];
		const hashChainIntact = validateHashChain(fileEvents);

		files.push({
			path,
			firstHash: firstEvent.beforeHash,
			lastHash: lastEvent.afterHash,
			events: fileEvents,
			hashChainIntact,
		});

		if (!hashChainIntact) {
			allChainsIntact = false;
		}
	}

	return { files, allChainsIntact };
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Extract a CodeChangeEvent from a session entry if it is a tool-result
 * message whose details payload conforms to CodeChangeDetails.
 */
function extractCodeChangeEvent(entry: SessionEntry): CodeChangeEvent | null {
	if (entry.type !== "message") return null;
	const msg = entry.message;
	if (msg.role !== "toolResult") return null;
	if (!isCodeChangeDetails(msg.details)) return null;

	const details = msg.details as CodeChangeDetails;

	return {
		nodeId: entry.id,
		toolName: msg.toolName,
		timestamp: entry.timestamp,
		path: details.path,
		touchedFiles: details.touchedFiles ?? [details.path],
		beforeHash: details.beforeHash,
		afterHash: details.afterHash,
		diff: details.diff,
		firstChangedLine: details.firstChangedLine,
	};
}

/**
 * Verify that the hash chain across a sequence of events for a single file
 * is consistent: each event's beforeHash must match the prior event's
 * afterHash (or be undefined if the first event is a write creating a new
 * file).
 *
 * A single event is always consistent. Two or more events require
 * pairwise matching.
 */
function validateHashChain(events: CodeChangeEvent[]): boolean {
	for (let i = 1; i < events.length; i++) {
		const prev = events[i - 1];
		const curr = events[i];

		// If either hash is missing we cannot verify — treat as intact.
		if (!prev.afterHash || !curr.beforeHash) continue;

		// If the hashes differ, the chain is broken.
		// This can happen when an external tool modifies the file between
		// session operations.
		if (prev.afterHash !== curr.beforeHash) {
			return false;
		}
	}
	return true;
}
