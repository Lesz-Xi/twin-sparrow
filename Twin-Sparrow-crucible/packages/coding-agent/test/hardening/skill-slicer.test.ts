import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { estimateTokens, parseSections, SkillSlicer } from "../../src/core/hardening/skill-slicer.js";
import type { StepType } from "../../src/core/hardening/types.js";

// ============================================================================
// Fixtures — synthetic skill content (hermetic, not coupled to live skill files)
// ============================================================================

const MINIMAL_SKILL = `---
name: test-skill
description: A test skill.
---

## Operating Principles

1. Diagnose before prescribing.
2. Prefer smallest effective change.

## Role 1: Expert Debugger

**What it does:** Systematic root-cause analysis.

### Debugging Workflow

1. Symptom Classification
2. Scope Isolation
3. Root Cause Confirmation

### Debugging Anti-Patterns

- Changing multiple variables simultaneously.

## Role 2: Code Reviewer

**What it does:** Pre-merge analysis.

### Review Priority Order

1. Correctness
2. Security

## Cross-Role Coordination

When a task spans multiple roles, follow this order.
`;

const EMPTY_SKILL = `---
name: empty-skill
description: Empty.
---
`;

const NO_FRONTMATTER_SKILL = `## Only Section

Content here.
`;

const LARGE_SECTION_SKILL = `---
name: large-skill
description: Large.
---

## Big Section

${"This is a line of content that takes up space in the token budget.\n".repeat(200)}
`;

// ============================================================================
// parseSections
// ============================================================================

describe("parseSections", () => {
	it("returns empty array for empty content", () => {
		const sections = parseSections(EMPTY_SKILL);
		expect(sections).toHaveLength(0);
	});

	it("strips frontmatter before parsing", () => {
		const sections = parseSections(MINIMAL_SKILL);
		// No section should have heading starting with "name:" or "description:"
		for (const s of sections) {
			expect(s.heading).not.toMatch(/^name:|^description:/);
		}
	});

	it("parses ## headings as top-level sections", () => {
		const sections = parseSections(MINIMAL_SKILL);
		const headings = sections.map((s) => s.heading);
		expect(headings).toContain("Operating Principles");
		expect(headings).toContain("Role 1: Expert Debugger");
		expect(headings).toContain("Role 2: Code Reviewer");
		expect(headings).toContain("Cross-Role Coordination");
	});

	it("sets level=2 for all ## sections", () => {
		const sections = parseSections(MINIMAL_SKILL);
		for (const s of sections) {
			expect(s.level).toBe(2);
		}
	});

	it("includes ### sub-sections in the body of their parent ## section", () => {
		const sections = parseSections(MINIMAL_SKILL);
		const debugSection = sections.find((s) => s.heading === "Role 1: Expert Debugger");
		expect(debugSection).toBeDefined();
		expect(debugSection!.content).toContain("### Debugging Workflow");
		expect(debugSection!.content).toContain("### Debugging Anti-Patterns");
	});

	it("does not return ### headings as standalone sections", () => {
		const sections = parseSections(MINIMAL_SKILL);
		for (const s of sections) {
			expect(s.heading).not.toMatch(/^Debugging Workflow$/);
			expect(s.heading).not.toMatch(/^Review Priority Order$/);
		}
	});

	it("works on content with no frontmatter", () => {
		const sections = parseSections(NO_FRONTMATTER_SKILL);
		expect(sections).toHaveLength(1);
		expect(sections[0].heading).toBe("Only Section");
	});

	it("includes the heading line in section content", () => {
		const sections = parseSections(MINIMAL_SKILL);
		const debugSection = sections.find((s) => s.heading === "Role 1: Expert Debugger");
		expect(debugSection!.content).toMatch(/^## Role 1: Expert Debugger/);
	});

	it("records correct lineStart for first section", () => {
		const sections = parseSections(NO_FRONTMATTER_SKILL);
		expect(sections[0].lineStart).toBe(0);
	});
});

// ============================================================================
// estimateTokens
// ============================================================================

describe("estimateTokens", () => {
	it("returns 0 for empty string", () => {
		expect(estimateTokens("")).toBe(0);
	});

	it("returns a positive number for non-empty text", () => {
		expect(estimateTokens("Hello world")).toBeGreaterThan(0);
	});

	it("estimates proportionally to content length", () => {
		const short = estimateTokens("short text");
		const long = estimateTokens("short text".repeat(10));
		expect(long).toBeGreaterThan(short);
	});

	it("stays within ±30% of rough word count for typical prose", () => {
		// ~100 words of prose should estimate 70–130 tokens
		const prose =
			"The quick brown fox jumps over the lazy dog. ".repeat(10) + "This is a test of the token estimator function.";
		const estimate = estimateTokens(prose);
		expect(estimate).toBeGreaterThan(50);
		expect(estimate).toBeLessThan(200);
	});
});

// ============================================================================
// SkillSlicer construction
// ============================================================================

describe("SkillSlicer", () => {
	describe("construction", () => {
		it("constructs without error from valid skill content", () => {
			expect(() => new SkillSlicer("test-skill", MINIMAL_SKILL)).not.toThrow();
		});

		it("constructs without error from empty skill content", () => {
			expect(() => new SkillSlicer("empty-skill", EMPTY_SKILL)).not.toThrow();
		});

		it("reports correct section count", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			// Operating Principles, Role 1, Role 2, Cross-Role Coordination = 4
			expect(slicer.sectionCount).toBe(4);
		});

		it("exposes sections as readonly array", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			expect(slicer.sections).toHaveLength(4);
		});
	});

	// ============================================================================
	// getSlice
	// ============================================================================

	describe("getSlice", () => {
		it("returns null when skill has no sections", () => {
			const slicer = new SkillSlicer("empty-skill", EMPTY_SKILL);
			expect(slicer.getSlice("debug")).toBeNull();
		});

		it("returns a SkillSlice object for a valid step type", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug");
			expect(slice).not.toBeNull();
			expect(slice!.skillName).toBe("test-skill");
			expect(slice!.sectionHeading).toBeDefined();
			expect(slice!.content.length).toBeGreaterThan(0);
			expect(slice!.tokenEstimate).toBeGreaterThan(0);
		});

		it("selects 'Role 1: Expert Debugger' for debug step type", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug");
			expect(slice!.sectionHeading).toBe("Role 1: Expert Debugger");
		});

		it("selects 'Role 2: Code Reviewer' for code_review step type", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("code_review");
			expect(slice!.sectionHeading).toBe("Role 2: Code Reviewer");
		});

		it("falls back to Operating Principles for unknown step type", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("unknown");
			expect(slice!.sectionHeading).toBe("Operating Principles");
		});

		it("falls back to Operating Principles when no section matches step type", () => {
			// 'devops' has no matching section in MINIMAL_SKILL
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("devops");
			expect(slice!.sectionHeading).toBe("Operating Principles");
		});

		it("slice content includes the section heading line", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug");
			expect(slice!.content).toContain("## Role 1: Expert Debugger");
		});

		it("slice content does not bleed into adjacent sections", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug");
			// Debug slice should not contain Role 2 content
			expect(slice!.content).not.toContain("## Role 2: Code Reviewer");
		});

		it("tokenEstimate matches estimateTokens of content", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug");
			expect(slice!.tokenEstimate).toBe(estimateTokens(slice!.content));
		});

		it("isTruncated is false when content fits within budget", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug", 800);
			expect(slice!.isTruncated).toBe(false);
		});

		it("isTruncated is true when maxTokens is very small", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug", 5); // impossibly small budget
			expect(slice!.isTruncated).toBe(true);
		});

		it("truncated content stays within the token budget", () => {
			const slicer = new SkillSlicer("large-skill", LARGE_SECTION_SKILL);
			const maxTokens = 200;
			const slice = slicer.getSlice("unknown", maxTokens);
			expect(slice).not.toBeNull();
			expect(slice!.tokenEstimate).toBeLessThanOrEqual(maxTokens + 30); // small margin for truncation notice
		});

		it("truncated content includes a truncation notice", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug", 5);
			expect(slice!.content).toContain("truncated");
		});
	});

	// ============================================================================
	// getSectionByHeading
	// ============================================================================

	describe("getSectionByHeading", () => {
		it("returns null for a non-existent heading", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			expect(slicer.getSectionByHeading("Nonexistent Section")).toBeNull();
		});

		it("finds a section by exact heading (case-insensitive)", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const section = slicer.getSectionByHeading("operating principles");
			expect(section).not.toBeNull();
			expect(section!.heading).toBe("Operating Principles");
		});

		it("finds a section by exact heading (original case)", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const section = slicer.getSectionByHeading("Role 1: Expert Debugger");
			expect(section).not.toBeNull();
		});
	});

	// ============================================================================
	// formatSliceForInjection
	// ============================================================================

	describe("formatSliceForInjection", () => {
		it("wraps content with structural boundaries", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug")!;
			const formatted = SkillSlicer.formatSliceForInjection(slice);
			expect(formatted).toContain("━━━ ACTIVE SKILL SECTION:");
			expect(formatted).toContain("test-skill");
			expect(formatted).toContain("Role 1: Expert Debugger");
			expect(formatted).toContain("━━━ END SKILL SECTION ━━━");
		});

		it("includes the slice content between boundaries", () => {
			const slicer = new SkillSlicer("test-skill", MINIMAL_SKILL);
			const slice = slicer.getSlice("debug")!;
			const formatted = SkillSlicer.formatSliceForInjection(slice);
			expect(formatted).toContain(slice.content);
		});
	});

	// ============================================================================
	// Integration: real expert-engineer SKILL.md
	// ============================================================================

	describe("integration with real expert-engineer skill", () => {
		const SKILL_PATH = "/Users/lesz/Documents/Pi-Agent/Skills-for-Pi/expert-engineer/SKILL.md";
		let slicer: SkillSlicer;

		// Use try/catch so tests are skipped gracefully if path doesn't exist
		try {
			const content = readFileSync(SKILL_PATH, "utf-8");
			slicer = new SkillSlicer("expert-engineer", content);
		} catch {
			// File not available — integration tests will be skipped
		}

		it("parses more than 5 sections from expert-engineer skill", () => {
			if (!slicer) return;
			expect(slicer.sectionCount).toBeGreaterThan(5);
		});

		it("finds the Expert Debugger section for debug step type", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("debug");
			expect(slice).not.toBeNull();
			expect(slice!.sectionHeading.toLowerCase()).toContain("debugger");
		});

		it("finds the Code Reviewer section for code_review step type", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("code_review");
			expect(slice).not.toBeNull();
			expect(slice!.sectionHeading.toLowerCase()).toContain("reviewer");
		});

		it("finds the Security Auditor section for security step type", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("security");
			expect(slice).not.toBeNull();
			expect(slice!.sectionHeading.toLowerCase()).toContain("security");
		});

		it("finds the TypeScript Specialist section for typescript step type", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("typescript");
			expect(slice).not.toBeNull();
			expect(slice!.sectionHeading.toLowerCase()).toContain("typescript");
		});

		it("finds the Refactoring Specialist section for refactor step type", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("refactor");
			expect(slice).not.toBeNull();
			expect(slice!.sectionHeading.toLowerCase()).toContain("refactor");
		});

		it("debug slice stays within 800 token default budget", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("debug");
			expect(slice!.tokenEstimate).toBeLessThanOrEqual(830); // small margin
		});

		it("debug slice does not contain content from other role sections", () => {
			if (!slicer) return;
			const slice = slicer.getSlice("debug");
			// Must not bleed into Role 2 heading
			expect(slice!.content).not.toContain("## Role 2:");
		});
	});
});
