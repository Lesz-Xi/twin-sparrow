import { createHash } from "node:crypto";

/**
 * Shared type for code-change metadata attached to tool-result details.
 *
 * Both edit and write tools attach this payload so the session tree can
 * resolve cumulative file state at any node without a separate store.
 */
export interface CodeChangeDetails {
	/** The primary file that was changed (resolved absolute path) */
	path: string;
	/** All files touched by the operation (resolved absolute paths) */
	touchedFiles?: readonly string[];
	/** SHA-256 hash of the file content before the operation */
	beforeHash?: string;
	/** SHA-256 hash of the file content after the operation */
	afterHash?: string;
	/** Unified diff of the change (edit tool only; omitted for write) */
	diff?: string;
	/** Line number of the first change in the new file (edit tool only) */
	firstChangedLine?: number;
}

/** Compute SHA-256 hex digest of a UTF-8 string. */
export function sha256(content: string): string {
	return createHash("sha256").update(content).digest("hex");
}

/**
 * Type guard: checks whether an unknown details payload conforms to
 * CodeChangeDetails well enough to be used by the code-state resolver.
 *
 * Requires at minimum a `path` string.
 */
export function isCodeChangeDetails(
	details: unknown,
): details is CodeChangeDetails {
	if (!details || typeof details !== "object") return false;
	const d = details as Record<string, unknown>;
	return typeof d.path === "string";
}
