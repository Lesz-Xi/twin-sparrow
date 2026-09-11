/**
 * JournalCorpus — scans, parses, and indexes the journal directory.
 *
 * Purpose: turn a directory of markdown journal files into a structured
 * corpus that downstream components (truth-engine, decision-delta,
 * premise-injector) can query.
 *
 * Design constraints:
 * - Read-only: never modifies journal files.
 * - Graceful degradation: unparseable files are skipped, never crash.
 * - YAML extraction from fenced or inline YAML blocks.
 * - Entries sorted by session date descending (newest first).
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { JournalCorpus, JournalCorpusEntry } from "./types.js";

// ============================================================================
// YAML extraction
// ============================================================================

/**
 * Extract all YAML blocks from journal entry content.
 * Supports multiple fenced YAML artifacts in a single journal file and falls
 * back to a single inline YAML-like block for legacy entries.
 */
export function extractYamlBlocks(content: string): string[] {
	const fencedBlocks = [...content.matchAll(/```yaml\n([\s\S]*?)```/g)].map(
		(match) => match[1],
	);
	if (fencedBlocks.length > 0) {
		return fencedBlocks;
	}

	// Try top-level YAML-like structure (key: value at start of sections)
	// Look for the start of a structured block — first top-level key pattern
	const inlineStart = content.match(/^([a-z_]+):\r?\n/m);
	if (!inlineStart) return [];

	// Collect from the first top-level key to the end of structured content
	// (stop at human-readable narrative sections that don't follow YAML indentation)
	const lines = content.split("\n");
	const yamlLines: string[] = [];
	let inStructured = false;

	for (const line of lines) {
		const trimmed = line.trim();

		if (!inStructured) {
			// Detect start of structured block (top-level key)
			if (
				/^[a-z_]+:\s*(.*)$/.test(trimmed) &&
				!trimmed.includes("|") &&
				!trimmed.startsWith("#")
			) {
				inStructured = true;
				yamlLines.push(line);
			}
			continue;
		}

		// End of structured block: a line that looks like narrative markdown
		// (starts with #, >, *, -, or is a blank line followed by narrative)
		if (
			trimmed === "" ||
			trimmed.startsWith("# ") ||
			(trimmed.startsWith(">") && !trimmed.includes(":")) ||
			(trimmed.startsWith("- ") &&
				!/^\s+-\s+/.test(line) &&
				yamlLines.length > 5)
		) {
			// Check if we're still in a list
			if (trimmed === "" || trimmed.startsWith("#")) {
				break;
			}
		}

		yamlLines.push(line);
	}

	return yamlLines.length >= 3 ? [yamlLines.join("\n")] : [];
}

/**
 * Extract a YAML block from journal entry content.
 * Supports fenced YAML blocks (```yaml ... ```) and inline key: value sections.
 * Returns the latest raw YAML string or null if no structured block found.
 */
export function extractYamlBlock(content: string): string | null {
	return extractYamlBlocks(content).at(-1) ?? null;
}

/**
 * Parse a simple YAML-like structure into a flat object.
 * This is intentionally a lightweight parser — not a full YAML engine.
 * It handles:
 *   key: value
 *   key:
 *     nested: value
 *   key:
 *     - item1
 *     - item2
 *   key:
 *     - nested: val
 */
export function parseSimpleYaml(yaml: string): Record<string, unknown> {
	const result: Record<string, unknown> = {};

	const lines = yaml.split("\n");
	let i = 0;

	function parseValue(valueStr: string): unknown {
		const trimmed = valueStr.trim();
		if (trimmed === "" || trimmed === "[]") return [];
		if (trimmed === "{}") return {};
		if (trimmed === "true") return true;
		if (trimmed === "false") return false;

		// Number
		if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);

		// Quoted string
		if (/^["'](.*)["']$/.test(trimmed)) {
			return trimmed.slice(1, -1);
		}

		// Unquoted string
		return trimmed;
	}

	function parseBlock(
		startIndent: number,
	): Record<string, unknown> | unknown[] {
		const items: unknown[] = [];
		let isArray = false;

		while (i < lines.length) {
			const line = lines[i];
			const stripped = line.replace(/\r$/, "");
			const indent = stripped.search(/\S/);

			if (indent === -1 || indent < startIndent) break;

			// Array item
			if (stripped.match(/^(\s*)- (.*)$/)) {
				const m = stripped.match(/^(\s*)- (.*)$/)!;

				if (!isArray && items.length === 0) isArray = true;

				if (isArray) {
					const rest = m[2].trim();
					if (
						rest.includes(":") &&
						!rest.startsWith('"') &&
						!rest.startsWith("'")
					) {
						// Object in array
						i++;
						const obj = parseBlock(indent + 2);
						items.push(obj);
					} else {
						i++;
						items.push(parseValue(rest));
					}
				} else {
					i++;
				}
			} else if (stripped.match(/^(\s*)([a-z_]+):\s*(.*)$/)) {
				const m = stripped.match(/^(\s*)([a-z_]+):\s*(.*)$/)!;
				const valueStr = m[3].trim();

				if (valueStr === "") {
					// Nested block
					i++;
					const nested = parseBlock(indent + 2);
					const obj: Record<string, unknown> = {};
					obj[m[2]] = nested;
					items.push(obj);
				} else {
					i++;
					const obj: Record<string, unknown> = {};
					obj[m[2]] = parseValue(valueStr);
					items.push(obj);
				}
			} else {
				i++;
			}
		}

		if (isArray) {
			return items as unknown[];
		}

		// Merge all objects
		const merged: Record<string, unknown> = {};
		for (const item of items) {
			if (typeof item === "object" && item !== null) {
				Object.assign(merged, item);
			}
		}
		return merged;
	}

	// Top level
	while (i < lines.length) {
		const line = lines[i];
		const indent = line.search(/\S/);
		if (indent === -1) {
			i++;
			continue;
		}

		if (line.match(/^([a-z_]+):\s*(.*)$/)) {
			const m = line.match(/^([a-z_]+):\s*(.*)$/)!;
			const valueStr = m[2].trim();

			if (valueStr === "") {
				i++;
				result[m[1]] = parseBlock(indent + 2);
			} else {
				i++;
				result[m[1]] = parseValue(valueStr);
			}
		} else {
			i++;
		}
	}

	return result;
}

// ============================================================================
// Session date extraction
// ============================================================================

/**
 * Extract the session date from a journal filename.
 * Supports: "2026-04-05.md", "2026-04-05_pi-agent_hardening.md"
 */
export function extractSessionDate(filename: string): string | null {
	const m = filename.match(/^(\d{4}-\d{2}-\d{2})/);
	return m ? m[1] : null;
}

// ============================================================================
// Corpus operations
// ============================================================================

/**
 * Scan a journal directory and return a structured corpus.
 *
 * @param journalDir - Path to the journal directory (e.g. ~/.twin-sparrow/agent/memory/journal)
 * @returns JournalCorpus with parsed entries and error list
 */
export function scanJournalDir(
	journalDir: string,
	options?: { maxFiles?: number },
): JournalCorpus {
	const entries: JournalCorpusEntry[] = [];
	const unparseableFiles: string[] = [];

	let files: string[];
	try {
		files = readdirSync(journalDir)
			.filter((f) => f.endsWith(".md"))
			.sort()
			.reverse();
		if (options?.maxFiles && options.maxFiles > 0) {
			files = files.slice(0, options.maxFiles);
		}
	} catch {
		return { entries: [], unparseableFiles: [], totalScanned: 0 };
	}

	for (const file of files) {
		const filePath = join(journalDir, file);
		const sessionDate = extractSessionDate(file);
		if (!sessionDate) continue;

		// Skip non-files
		try {
			if (!statSync(filePath).isFile()) continue;
		} catch {
			continue;
		}

		let content: string;
		try {
			content = readFileSync(filePath, "utf-8");
		} catch {
			unparseableFiles.push(filePath);
			continue;
		}

		const yamlBlock = extractYamlBlock(content);
		if (!yamlBlock) {
			// File has no structured YAML block — it's a legacy narrative entry
			// Still include it with null entry for scan completeness
			entries.push({
				filePath,
				sessionDate,
				entry: null,
				errors: ["No YAML block found — legacy narrative format"],
			});
			continue;
		}

		let parsed: Record<string, unknown>;
		try {
			parsed = parseSimpleYaml(yamlBlock);
		} catch {
			unparseableFiles.push(filePath);
			continue;
		}

		entries.push({
			filePath,
			sessionDate,
			entry: parsed,
			errors: [],
		});
	}

	// Sort by session date descending (newest first)
	entries.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));

	return {
		entries,
		unparseableFiles,
		totalScanned: files.length,
	};
}

/**
 * Filter corpus entries by workstream keyword (case-insensitive substring match).
 */
export function filterByWorkstream(
	corpus: JournalCorpus,
	keyword: string,
): JournalCorpusEntry[] {
	const lower = keyword.toLowerCase();
	return corpus.entries.filter((e) => {
		if (!e.entry) return false;
		const ws =
			getNestedString(e.entry, "workstream_state", "active_workstream") || "";
		const project =
			getNestedString(e.entry, "session_header", "primary_project") || "";
		return (
			ws.toLowerCase().includes(lower) || project.toLowerCase().includes(lower)
		);
	});
}

/**
 * Filter corpus entries since a given date (inclusive).
 */
export function filterByDateSince(
	corpus: JournalCorpus,
	sinceDate: string, // YYYY-MM-DD
): JournalCorpusEntry[] {
	return corpus.entries.filter((e) => e.sessionDate >= sinceDate);
}

/**
 * Get all entries from the most recent N days.
 */
export function filterRecent(
	corpus: JournalCorpus,
	days: number,
): JournalCorpusEntry[] {
	const now = new Date();
	now.setDate(now.getDate() - days);
	const cutoff = now.toISOString().slice(0, 10);
	return filterByDateSince(corpus, cutoff);
}

/**
 * Safely extract a nested string value from a parsed journal entry.
 */
function getNestedString(
	obj: Record<string, unknown>,
	...keys: string[]
): string | null {
	let current: unknown = obj;
	for (const key of keys) {
		if (!current || typeof current !== "object") return null;
		current = (current as Record<string, unknown>)[key];
	}
	return typeof current === "string" ? current : null;
}
