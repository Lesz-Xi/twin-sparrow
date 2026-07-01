/**
 * Journal Corpus — tests for scanning, parsing, and filtering journal entries.
 */

import { describe, expect, it } from "vitest";
import { extractSessionDate, extractYamlBlock, parseSimpleYaml } from "../../src/core/hardening/journal-corpus.js";

// ============================================================================
// extractYamlBlock
// ============================================================================

describe("extractYamlBlock", () => {
	it("extracts fenced YAML block", () => {
		const content = [
			"# Some header",
			"```yaml",
			"session_header:",
			'  journal_version: "1.0"',
			'  session_id: "test-001"',
			"```",
			"## Human summary",
			"Narrative text here.",
		].join("\n");

		const yaml = extractYamlBlock(content);
		expect(yaml).not.toBeNull();
		expect(yaml).toContain("session_header:");
		expect(yaml).toContain("journal_version");
	});

	it("returns null when no YAML block exists", () => {
		const content = [
			"# Pure narrative journal",
			"## Summary",
			"Today we did something.",
			"> No structured data here.",
		].join("\n");

		expect(extractYamlBlock(content)).toBeNull();
	});

	it("handles empty content", () => {
		expect(extractYamlBlock("")).toBeNull();
	});

	it("prefers fenced YAML over inline structure", () => {
		const content = [
			"```yaml",
			"session_header:",
			'  journal_version: "1.0"',
			"```",
			"workstream_state:",
			"  current_phase: testing",
		].join("\n");

		const yaml = extractYamlBlock(content);
		expect(yaml).toContain("session_header");
		expect(yaml).not.toContain("workstream_state");
	});
});

// ============================================================================
// parseSimpleYaml
// ============================================================================

describe("parseSimpleYaml", () => {
	it("parses simple key-value pairs", () => {
		const yaml = ['journal_version: "1.0"', "duration_minutes: 130", "timezone: Asia/Manila"].join("\n");

		const result = parseSimpleYaml(yaml);
		expect(result).toEqual({
			journal_version: "1.0",
			duration_minutes: 130,
			timezone: "Asia/Manila",
		});
	});

	it("parses nested blocks", () => {
		const yaml = [
			"session_header:",
			'  journal_version: "1.0"',
			'  session_id: "test-001"',
			"workstream_state:",
			"  current_phase: testing",
		].join("\n");

		const result = parseSimpleYaml(yaml);
		expect(result).toHaveProperty("session_header");
		expect((result as any).session_header).toHaveProperty("journal_version", "1.0");
	});

	it("parses arrays", () => {
		const yaml = [
			"models_or_agents_used:",
			'  - "Claude Sonnet 4.6"',
			'  - "Qwen-3-6B"',
			"non_negotiable_current_truths:",
			"  - Truth one",
			"  - Truth two",
		].join("\n");

		const result = parseSimpleYaml(yaml);
		expect(Array.isArray((result as any).models_or_agents_used)).toBe(true);
		expect((result as any).models_or_agents_used).toContain("Claude Sonnet 4.6");
		expect((result as any).non_negotiable_current_truths).toHaveLength(2);
	});

	it("parses empty arrays", () => {
		const yaml = "empty_list: []";
		const result = parseSimpleYaml(yaml);
		expect((result as any).empty_list).toEqual([]);
	});

	it("parses boolean values", () => {
		const yaml = ["enabled: true", "disabled: false"].join("\n");

		const result = parseSimpleYaml(yaml);
		expect(result).toHaveProperty("enabled", true);
		expect(result).toHaveProperty("disabled", false);
	});
});

// ============================================================================
// extractSessionDate
// ============================================================================

describe("extractSessionDate", () => {
	it("extracts date from simple filename", () => {
		expect(extractSessionDate("2026-04-05.md")).toBe("2026-04-05");
	});

	it("extracts date from compound filename", () => {
		expect(extractSessionDate("2026-04-05_pi-agent_hardening.md")).toBe("2026-04-05");
	});

	it("returns null for non-date filename", () => {
		expect(extractSessionDate("some-other-file.md")).toBeNull();
	});

	it("does not validate extension (caller should filter)", () => {
		// extractSessionDate only extracts the date portion from filename
		// Extension filtering happens in scanJournalDir
		expect(extractSessionDate("2026-04-05.json")).toBe("2026-04-05");
	});
});
