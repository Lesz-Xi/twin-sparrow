/**
 * Tests for hardening-extension.ts — Phase 4
 * 32 tests covering the pure helpers:
 *   parseSkillsFromSystemPrompt, detectActiveSkillFromMessages,
 *   resolveConfig, DEFAULT_HARDENING_CONFIG.
 *
 * The extension factory itself is not tested here — it requires a live
 * ExtensionAPI, which is a runtime concern. The pure helpers are the
 * correctness-critical surface that can and must be tested in isolation.
 */

import { describe, expect, it } from "vitest";
import {
	DEFAULT_HARDENING_CONFIG,
	detectActiveSkillFromMessages,
	parseSkillsFromSystemPrompt,
	resolveConfig,
} from "../../src/core/hardening/hardening-extension.js";

// ============================================================================
// parseSkillsFromSystemPrompt
// ============================================================================

describe("parseSkillsFromSystemPrompt — basic parsing", () => {
	const singleSkillPrompt = `
You are an agent.

<available_skills>
  <skill>
    <name>expert-engineer</name>
    <description>Comprehensive engineering skill.</description>
    <location>/Users/lesz/Skills/expert-engineer/SKILL.md</location>
  </skill>
</available_skills>
`.trim();

	it("parses a single skill", () => {
		const skills = parseSkillsFromSystemPrompt(singleSkillPrompt);
		expect(skills).toHaveLength(1);
	});

	it("extracts the skill name", () => {
		const skills = parseSkillsFromSystemPrompt(singleSkillPrompt);
		expect(skills[0].name).toBe("expert-engineer");
	});

	it("extracts the skill location", () => {
		const skills = parseSkillsFromSystemPrompt(singleSkillPrompt);
		expect(skills[0].location).toBe("/Users/lesz/Skills/expert-engineer/SKILL.md");
	});
});

describe("parseSkillsFromSystemPrompt — multiple skills", () => {
	const multiSkillPrompt = `
<available_skills>
  <skill>
    <name>expert-engineer</name>
    <description>Engineering.</description>
    <location>/skills/expert-engineer/SKILL.md</location>
  </skill>
  <skill>
    <name>oppus-reasoning-contract</name>
    <description>Reasoning.</description>
    <location>/skills/oppus-reasoning-contract/SKILL.md</location>
  </skill>
  <skill>
    <name>deep-audit</name>
    <description>Audit.</description>
    <location>/skills/deep-audit/SKILL.md</location>
  </skill>
</available_skills>
`;

	it("parses all three skills", () => {
		const skills = parseSkillsFromSystemPrompt(multiSkillPrompt);
		expect(skills).toHaveLength(3);
	});

	it("preserves order", () => {
		const skills = parseSkillsFromSystemPrompt(multiSkillPrompt);
		expect(skills[0].name).toBe("expert-engineer");
		expect(skills[1].name).toBe("oppus-reasoning-contract");
		expect(skills[2].name).toBe("deep-audit");
	});

	it("extracts correct locations for each skill", () => {
		const skills = parseSkillsFromSystemPrompt(multiSkillPrompt);
		expect(skills[0].location).toBe("/skills/expert-engineer/SKILL.md");
		expect(skills[2].location).toBe("/skills/deep-audit/SKILL.md");
	});
});

describe("parseSkillsFromSystemPrompt — edge cases", () => {
	it("returns empty array for prompt with no skills", () => {
		const skills = parseSkillsFromSystemPrompt("You are an agent. No skills here.");
		expect(skills).toEqual([]);
	});

	it("returns empty array for empty string", () => {
		expect(parseSkillsFromSystemPrompt("")).toEqual([]);
	});

	it("handles skill block with extra whitespace", () => {
		const prompt = `
<available_skills>
  <skill>
    <name>  expert-engineer  </name>
    <location>  /path/SKILL.md  </location>
  </skill>
</available_skills>`;
		const skills = parseSkillsFromSystemPrompt(prompt);
		expect(skills[0].name).toBe("expert-engineer");
		expect(skills[0].location).toBe("/path/SKILL.md");
	});

	it("ignores skill block missing location", () => {
		const prompt = `
<available_skills>
  <skill>
    <name>missing-location</name>
    <description>No location tag.</description>
  </skill>
</available_skills>`;
		const skills = parseSkillsFromSystemPrompt(prompt);
		expect(skills).toHaveLength(0);
	});

	it("ignores skill block missing name", () => {
		const prompt = `
<available_skills>
  <skill>
    <description>No name tag.</description>
    <location>/path/SKILL.md</location>
  </skill>
</available_skills>`;
		const skills = parseSkillsFromSystemPrompt(prompt);
		expect(skills).toHaveLength(0);
	});
});

// ============================================================================
// detectActiveSkillFromMessages
// ============================================================================

describe("detectActiveSkillFromMessages — basic detection", () => {
	function makeMsg(role: string, content: string) {
		return { role, content };
	}

	it("returns null for empty messages", () => {
		expect(detectActiveSkillFromMessages([])).toBeNull();
	});

	it("returns null when no skill block present", () => {
		const msgs = [makeMsg("user", "debug this code"), makeMsg("assistant", "Let me look at it")];
		expect(detectActiveSkillFromMessages(msgs)).toBeNull();
	});

	it("detects skill name from a skill block in messages", () => {
		const msgs = [
			makeMsg("user", "debug this"),
			makeMsg("user", '<skill name="expert-engineer" location="/path/SKILL.md">\ncontents\n</skill>'),
			makeMsg("assistant", "Using expert engineer role"),
		];
		expect(detectActiveSkillFromMessages(msgs)).toBe("expert-engineer");
	});

	it("returns the most recent skill when multiple skills loaded", () => {
		const msgs = [
			makeMsg("user", '<skill name="expert-engineer" location="/p/SKILL.md">...</skill>'),
			makeMsg("assistant", "Working as engineer"),
			makeMsg("user", '<skill name="deep-audit" location="/p/SKILL.md">...</skill>'),
			makeMsg("assistant", "Now auditing"),
		];
		expect(detectActiveSkillFromMessages(msgs)).toBe("deep-audit");
	});

	it("detects skill in assistant messages too", () => {
		const msgs = [
			makeMsg("user", "help me"),
			makeMsg("assistant", 'I loaded <skill name="code-quality-skill" location="/p/s.md"> </skill>'),
		];
		expect(detectActiveSkillFromMessages(msgs)).toBe("code-quality-skill");
	});

	it("handles messages with array content (JSON stringified)", () => {
		const msgs = [
			{
				role: "user",
				content: [{ type: "text", text: '<skill name="architect-review" location="/p/s.md">x</skill>' }],
			},
		];
		expect(detectActiveSkillFromMessages(msgs as { role: string; content: unknown }[])).toBe("architect-review");
	});
});

// ============================================================================
// resolveConfig
// ============================================================================

describe("resolveConfig", () => {
	it("returns defaults when called with no arguments", () => {
		const cfg = resolveConfig();
		expect(cfg).toStrictEqual(DEFAULT_HARDENING_CONFIG);
	});

	it("overrides a single field", () => {
		const cfg = resolveConfig({ logLevel: "debug" });
		expect(cfg.logLevel).toBe("debug");
		expect(cfg.enabled).toBe(DEFAULT_HARDENING_CONFIG.enabled);
	});

	it("overrides multiple fields", () => {
		const cfg = resolveConfig({ maxSliceTokens: 400, hierarchyHeader: false });
		expect(cfg.maxSliceTokens).toBe(400);
		expect(cfg.hierarchyHeader).toBe(false);
		expect(cfg.skillSlice).toBe(DEFAULT_HARDENING_CONFIG.skillSlice);
	});

	it("does not mutate DEFAULT_HARDENING_CONFIG", () => {
		const before = { ...DEFAULT_HARDENING_CONFIG };
		resolveConfig({ logLevel: "debug", maxSliceTokens: 100 });
		expect(DEFAULT_HARDENING_CONFIG).toStrictEqual(before);
	});

	it("preserves modelOverrides when provided", () => {
		const overrides = { "qwen3-6b": { maxSliceTokens: 600 } };
		const cfg = resolveConfig({ modelOverrides: overrides });
		expect(cfg.modelOverrides).toStrictEqual(overrides);
	});
});

// ============================================================================
// DEFAULT_HARDENING_CONFIG shape
// ============================================================================

describe("DEFAULT_HARDENING_CONFIG", () => {
	it("is enabled by default", () => {
		expect(DEFAULT_HARDENING_CONFIG.enabled).toBe(true);
	});

	it("has hierarchyHeader enabled", () => {
		expect(DEFAULT_HARDENING_CONFIG.hierarchyHeader).toBe(true);
	});

	it("has skillSlice enabled", () => {
		expect(DEFAULT_HARDENING_CONFIG.skillSlice).toBe(true);
	});

	it("has memoryInjection enabled", () => {
		expect(DEFAULT_HARDENING_CONFIG.memoryInjection).toBe(true);
	});

	it("has maxSliceTokens = 800", () => {
		expect(DEFAULT_HARDENING_CONFIG.maxSliceTokens).toBe(800);
	});

	it("has maxMemoryTokens = 500", () => {
		expect(DEFAULT_HARDENING_CONFIG.maxMemoryTokens).toBe(500);
	});

	it("has memoryUpdateMode = 'heuristic'", () => {
		expect(DEFAULT_HARDENING_CONFIG.memoryUpdateMode).toBe("heuristic");
	});

	it("has logLevel = 'info'", () => {
		expect(DEFAULT_HARDENING_CONFIG.logLevel).toBe("info");
	});
});
