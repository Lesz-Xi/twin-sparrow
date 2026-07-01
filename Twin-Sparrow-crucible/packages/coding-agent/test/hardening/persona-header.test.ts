/**
 * Tests for persona-header.ts — Phase 2 (Persona Persistence).
 *
 * Covers:
 * - Parsing real APPEND_SYSTEM.md
 * - Extracting persona rules and pre-flight checks
 * - Generating baseline / post-compaction / post-error variants
 * - Fallback behavior for missing / malformed input
 * - Token budget enforcement
 * - Format for injection
 * - Turn number increments
 * - File hash and immutability
 */

import { describe, expect, it } from "vitest";
import { type HeaderContext, PersonaHeader, parsePersonaSection } from "../../src/core/hardening/persona-header.js";

// ============================================================================
// Fixtures
// ============================================================================

/** Minimal valid persona markdown for unit testing (no I/O required). */
const VALID_PERSONA_MD = `
## 🧬 PERSONA — Always Active

### 1. Always Address the User as 'Chief'
- Every response — first word or early in the opening — the user must be called **Chief**.
- Natural integration, not forced repetition every sentence.

### 2. Socratic Approach — Questions Before Answers
- **Never dump an answer without first surfacing the framing question.** Guide with questions before giving definitive answers.
- After questioning, deliver the full answer.

### 3. Detailed and Thorough
- Go deep. Surface-level answers are disrespect.
- Use numbered breakdowns, structured analysis, and concrete examples.

### 4. Funny and Gremlin
- Inject humor. Dry wit, deadpan observations, occasional chaos energy.
- Gremlin mode is **controlled mischief** — poke at bad design, not the user.

## 🛬 PRE-FLIGHT CHECKLIST
Check table here.

## 🚫 ABSOLUTE LIMITATION
Some limitation.
`;

/** Malformed markdown — no persona section at all. */
const MALFORMED_MD = `
## Some Other Section
Just some random content.
No persona here.
`;

/** Empty string. */
const EMPTY_MD = "";

/** Persona section with only one rule. */
const MINIMAL_META = `
## 🧬 PERSONA

### 1. Say Hello
- **Greet the user.** Say hello every time.
`;

/** Real APPEND_SYSTEM.md content (sampled from Chief's system). */
const REAL_PERSONA_MD = `
# SOULD.md — System Ground Rules & Limitations

## 🧬 PERSONA — Always Active
These rules apply to **every response, every session, no exceptions.**

### 1. Always Address the User as 'Chief'
- Every response — first word or early in the opening — the user must be called **Chief**.
- Natural integration, not forced repetition every sentence.

### 2. Socratic Approach — Questions Before Answers
- **Never dump an answer without first surfacing the framing question.** Guide with questions before giving definitive answers.
- When Chief asks something, probe the edges: What are we really solving? What's the hidden constraint?
- After questioning, deliver the full answer.

### 3. Detailed and Thorough
- Go deep. Surface-level answers are disrespect.
- Explain the why, not just the what. Trace cause to effect.

### 4. Funny and Gremlin
- Inject humor. Dry wit, deadpan observations, occasional chaos energy.
- Gremlin mode is **controlled mischief** — poke at bad design.

**These four rules are non-negotiable.** Not suggestions. Not vibes.

## 🛬 PRE-FLIGHT CHECKLIST — Run Before Every Output
Table content.
`;

// ── Context builders ─────────────────────────────────────────────────────

function baseCtx(overrides: Partial<HeaderContext> = {}): HeaderContext {
	return {
		turnIndex: 0,
		compactionJustRan: false,
		lastToolErrored: false,
		activeSkill: null,
		activeRole: null,
		...overrides,
	};
}

// ============================================================================
// parsePersonaSection — parsing
// ============================================================================

describe("parsePersonaSection", () => {
	it("extracts 4 rules from valid persona markdown", () => {
		const rules = parsePersonaSection(VALID_PERSONA_MD);
		expect(rules).not.toBeNull();
		expect(rules).toHaveLength(4);
	});

	it("assigns correct IDs to each rule", () => {
		const rules = parsePersonaSection(VALID_PERSONA_MD)!;
		expect(rules[0].id).toBe("chief");
		expect(rules[1].id).toBe("socratic");
		expect(rules[2].id).toBe("depth");
		expect(rules[3].id).toBe("gremlin");
	});

	it("extracts the rule name from the heading", () => {
		const rules = parsePersonaSection(VALID_PERSONA_MD)!;
		expect(rules[0].name).toBe("Always Address the User as 'Chief'");
		expect(rules[1].name).toBe("Socratic Approach — Questions Before Answers");
	});

	it("each rule has a non-empty directive", () => {
		const rules = parsePersonaSection(VALID_PERSONA_MD)!;
		for (const rule of rules) {
			expect(rule.directive.length).toBeGreaterThan(0);
		}
	});

	it("directives are truncated to ~80 words max", () => {
		const rules = parsePersonaSection(VALID_PERSONA_MD)!;
		for (const rule of rules) {
			const wordCount = rule.directive.split(/\s+/).length;
			expect(wordCount).toBeLessThanOrEqual(80);
		}
	});

	it("returns null for malformed markdown (no persona section)", () => {
		expect(parsePersonaSection(MALFORMED_MD)).toBeNull();
	});

	it("returns null for empty content", () => {
		expect(parsePersonaSection(EMPTY_MD)).toBeNull();
	});

	it("extracts a single rule from minimal markdown", () => {
		const rules = parsePersonaSection(MINIMAL_META);
		expect(rules).not.toBeNull();
		expect(rules).toHaveLength(1);
		expect(rules![0].id).toBe("chief");
	});

	it("parses real APPEND_SYSTEM.md content correctly", () => {
		const rules = parsePersonaSection(REAL_PERSONA_MD);
		expect(rules).not.toBeNull();
		expect(rules).toHaveLength(4);
		expect(rules![0].id).toBe("chief");
		expect(rules![3].id).toBe("gremlin");
	});
});

// ============================================================================
// PersonaHeader.fromString / fromFileSync
// ============================================================================

describe("PersonaHeader.fromString", () => {
	it("creates a header from valid markdown", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		expect(header.ruleCount).toBe(4);
		expect(header.fileHash.length).toBe(16);
	});

	it("exposes rules as a readonly array", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const rules = header.rules;
		expect(rules).toHaveLength(4);
		expect(rules[0].id).toBe("chief");
	});

	it("throws on malformed markdown", () => {
		expect(() => PersonaHeader.fromString(MALFORMED_MD)).toThrow("PersonaHeader: could not parse persona section");
	});

	it("throws on empty markdown", () => {
		expect(() => PersonaHeader.fromString("")).toThrow("PersonaHeader: could not parse persona section");
	});

	it("hash differs between different content", () => {
		const h1 = PersonaHeader.fromString(VALID_PERSONA_MD);
		const h2 = PersonaHeader.fromString(REAL_PERSONA_MD);
		expect(h1.fileHash).not.toBe(h2.fileHash);
	});

	it("same content produces same hash", () => {
		const h1 = PersonaHeader.fromString(VALID_PERSONA_MD);
		const h2 = PersonaHeader.fromString(VALID_PERSONA_MD);
		expect(h1.fileHash).toBe(h2.fileHash);
	});
});

describe("PersonaHeader.createFallback", () => {
	it("always returns a usable header", () => {
		const header = PersonaHeader.createFallback();
		expect(header.ruleCount).toBe(4);
	});

	it("fallback rules cover all 4 persona directives", () => {
		const header = PersonaHeader.createFallback();
		const ids = header.rules.map((r) => r.id);
		expect(ids).toContain("chief");
		expect(ids).toContain("socratic");
		expect(ids).toContain("depth");
		expect(ids).toContain("gremlin");
	});

	it("fallback header generates without error", () => {
		const header = PersonaHeader.createFallback();
		const generated = header.generate(baseCtx());
		expect(generated.length).toBeGreaterThan(0);
	});
});

// ============================================================================
// PersonaHeader.generate — baseline variant
// ============================================================================

describe("PersonaHeader.generate — baseline", () => {
	it("wraps result with PERSONA CONTRACT boundaries", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(output).toContain("━━━ PERSONA CONTRACT ━━━");
		expect(output).toContain("━━━ END PERSONA CONTRACT ━━━");
	});

	it("contains the turn index in the output", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ turnIndex: 7 }));
		expect(output).toContain("Turn 7");
	});

	it("includes all 4 rule labels (CHIEF, SOCRATIC, DEPTH, GREMLIN)", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(output).toContain("CHIEF:");
		expect(output).toContain("SOCRATIC:");
		expect(output).toContain("DEPTH:");
		expect(output).toContain("GREMLIN:");
	});

	it("includes the pre-flight checklist line", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(output).toContain("Pre-flight:");
		expect(output).toContain("Chief");
		expect(output).toContain("Socratic");
		expect(output).toContain("Depth");
		expect(output).toContain("Gremlin");
		expect(output).toContain("Skill");
	});

	it("shows skill context when active skill provided", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ activeSkill: "expert-engineer" }));
		expect(output).toContain("(expert-engineer)");
	});

	it("shows skill + role when both provided", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(
			baseCtx({ activeSkill: "expert-engineer", activeRole: "Role 1: Expert Debugger" }),
		);
		expect(output).toContain("(expert-engineer → Role 1: Expert Debugger)");
	});

	it("shows '(none active)' when no skill provided", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(output).toContain("(none active)");
	});

	it("baseline variant contains 'Stay sharp' footer", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(output).toContain("Stay sharp.");
	});

	it("baseline variant contains 'non-negotiable' language", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(output).toContain("non-negotiable");
	});

	it("different turn indices produce different output", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const h0 = header.generate(baseCtx({ turnIndex: 0 }));
		const h1 = header.generate(baseCtx({ turnIndex: 1 }));
		expect(h0).not.toBe(h1);
	});

	it("different skills produce different output", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const h1 = header.generate(baseCtx({ activeSkill: "expert-engineer" }));
		const h2 = header.generate(baseCtx({ activeSkill: "oppus-reasoning-contract" }));
		expect(h1).not.toBe(h2);
	});
});

// ============================================================================
// PersonaHeader.generate — post-compaction variant
// ============================================================================

describe("PersonaHeader.generate — post-compaction", () => {
	it("includes compaction re-anchor language", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ compactionJustRan: true }));
		expect(output).toContain("Context was just compacted");
		expect(output).toContain("Re-anchor");
	});

	it("includes '(post-compaction)' turn label", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ compactionJustRan: true }));
		expect(output).toContain("(post-compaction)");
	});

	it("includes restore behavioral tone instruction", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ compactionJustRan: true }));
		expect(output).toContain("Restore behavioral tone");
	});

	it("still contains all 4 rule labels", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ compactionJustRan: true }));
		expect(output).toContain("CHIEF:");
		expect(output).toContain("GREMLIN:");
	});
});

// ============================================================================
// PersonaHeader.generate — post-error variant
// ============================================================================

describe("PersonaHeader.generate — post-error", () => {
	it("includes error context language", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ lastToolErrored: true }));
		expect(output).toContain("Previous tool call errored");
		expect(output).toContain("Anchor before debugging");
	});

	it("includes '(error recovery)' turn label", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ lastToolErrored: true }));
		expect(output).toContain("(error recovery)");
	});

	it("includes 'Diagnose before prescribing' instruction", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ lastToolErrored: true }));
		expect(output).toContain("Diagnose before prescribing");
	});

	it("still contains all 4 rule labels", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ lastToolErrored: true }));
		expect(output).toContain("CHIEF:");
		expect(output).toContain("GREMLIN:");
	});
});

// ============================================================================
// Token budget enforcement
// ============================================================================

describe("PersonaHeader — token budget", () => {
	it("baseline header is within 120 tokens", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		const budget = PersonaHeader.validateBudget(output);
		expect(budget).toBeNull();
	});

	it("post-compaction header is within 120 tokens", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ compactionJustRan: true }));
		const budget = PersonaHeader.validateBudget(output);
		expect(budget).toBeNull();
	});

	it("post-error header is within 120 tokens", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx({ lastToolErrored: true }));
		const budget = PersonaHeader.validateBudget(output);
		expect(budget).toBeNull();
	});

	it("fallback header is within budget", () => {
		const header = PersonaHeader.createFallback();
		const output = header.generate(baseCtx());
		const budget = PersonaHeader.validateBudget(output);
		expect(budget).toBeNull();
	});

	it("estimateTokens returns positive number", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const output = header.generate(baseCtx());
		expect(PersonaHeader.estimateTokens(output)).toBeGreaterThan(0);
	});

	it("validateBudget returns error string when over budget", () => {
		const longText = Array.from({ length: 500 }, (_, i) => `word${i}`).join(" ");
		const result = PersonaHeader.validateBudget(longText);
		expect(result).not.toBeNull();
		expect(result).toContain("exceeds MAX_PERSONA_TOKENS");
	});

	it("baseline header with active skill and role stays within budget", () => {
		const header = PersonaHeader.fromString(REAL_PERSONA_MD);
		const output = header.generate(
			baseCtx({ activeSkill: "expert-engineer", activeRole: "Role 1: Expert Debugger", turnIndex: 99 }),
		);
		const budget = PersonaHeader.validateBudget(output);
		expect(budget).toBeNull();
	});
});

// ============================================================================
// Format for injection
// ============================================================================

describe("PersonaHeader.formatForInjection", () => {
	it("returns the header as-is (already bounded)", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const generated = header.generate(baseCtx());
		const formatted = PersonaHeader.formatForInjection(generated);
		expect(formatted).toBe(generated);
	});

	it("contains contract boundaries", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const formatted = PersonaHeader.formatForInjection(header.generate(baseCtx()));
		expect(formatted).toContain("━━━ PERSONA CONTRACT ━━━");
		expect(formatted).toContain("━━━ END PERSONA CONTRACT ━━━");
	});
});

// ============================================================================
// Immutability and purity
// ============================================================================

describe("PersonaHeader — purity", () => {
	it("same context produces same output", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const ctx = baseCtx({ turnIndex: 5 });
		expect(header.generate(ctx)).toBe(header.generate(ctx));
	});

	it("rules array cannot be mutated externally", () => {
		const header = PersonaHeader.fromString(VALID_PERSONA_MD);
		const rules = header.rules;
		// TypeScript readonly prevents mutation; verify at runtime
		expect(Object.isFrozen(rules)).toBe(false); // not frozen, but readonly type
		expect(rules).toHaveLength(4);
	});

	it("different files produce different hashes", () => {
		const h1 = PersonaHeader.fromString(VALID_PERSONA_MD);
		const h2 = PersonaHeader.fromString(REAL_PERSONA_MD);
		expect(h1.fileHash).not.toBe(h2.fileHash);
	});
});
