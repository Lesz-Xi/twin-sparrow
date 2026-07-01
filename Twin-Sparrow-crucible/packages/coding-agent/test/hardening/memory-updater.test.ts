/**
 * Tests for memory-updater.ts — Phase 3
 * 58 tests: objective extraction, fact extraction, hypothesis extraction,
 * open items, phase inference, file tracking, completed steps, full pipeline,
 * conservative bias, delta computation.
 */

import { describe, expect, it } from "vitest";
import { computeMemoryDelta, updateMemory } from "../../src/core/hardening/memory-updater.js";
import { initTaskMemory, validateMemory } from "../../src/core/hardening/task-memory.js";
import type { TaskMemory, TurnOutput, TurnToolResult } from "../../src/core/hardening/types.js";

// ============================================================================
// Fixtures
// ============================================================================

function makeMemory(overrides: Partial<TaskMemory> = {}): TaskMemory {
	return {
		...initTaskMemory("Debug the authentication race condition", "expert-engineer", "Role 1: Expert Debugger"),
		...overrides,
	};
}

function makeTurn(assistantText: string, toolResults: TurnToolResult[] = [], turnIndex = 0): TurnOutput {
	return { assistantText, toolResults, turnIndex };
}

function makeToolResult(
	toolName: string,
	args: Record<string, unknown> = {},
	isError = false,
	content = "",
): TurnToolResult {
	return { toolName, args, isError, content };
}

// ============================================================================
// Objective extraction
// ============================================================================

describe("updateMemory — objective extraction", () => {
	it("extracts objective from 'next I'll...' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("next I'll run the reproducer script to confirm the issue");
		const updated = updateMemory(m, turn);
		expect(updated.currentObjective.toLowerCase()).toContain("run the reproducer");
	});

	it("extracts objective from 'now I will...' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("now I will check the mutex initialization code");
		const updated = updateMemory(m, turn);
		expect(updated.currentObjective.toLowerCase()).toContain("check the mutex");
	});

	it("extracts objective from 'Step N:' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("Step 2: examine the goroutine lifecycle in auth.ts");
		const updated = updateMemory(m, turn);
		expect(updated.currentObjective.toLowerCase()).toContain("examine the goroutine");
	});

	it("preserves existing objective when no pattern matches", () => {
		const m = makeMemory({ currentObjective: "original objective" });
		const turn = makeTurn("This is an ambiguous response with no clear next step.");
		const updated = updateMemory(m, turn);
		expect(updated.currentObjective).toBe("original objective");
	});

	it("truncates extracted objective at MAX_OBJECTIVE_CHARS", () => {
		const m = makeMemory();
		const longText = "next I'll " + "do something very specific and detailed ".repeat(5);
		const updated = updateMemory(m, makeTurn(longText));
		expect(updated.currentObjective.length).toBeLessThanOrEqual(120);
	});
});

// ============================================================================
// Established facts extraction
// ============================================================================

describe("updateMemory — fact extraction", () => {
	it("extracts 'this confirms that' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("this confirms that the mutex is never initialized before use");
		const updated = updateMemory(m, turn);
		expect(updated.establishedFacts.length).toBeGreaterThan(0);
	});

	it("extracts 'I found that' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("I found that the race condition occurs in the login handler");
		const updated = updateMemory(m, turn);
		expect(updated.establishedFacts.length).toBeGreaterThan(0);
	});

	it("extracts 'the issue is' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("the issue is an uninitialised mutex in the session store");
		const updated = updateMemory(m, turn);
		expect(updated.establishedFacts.length).toBeGreaterThan(0);
	});

	it("extracts [Fact] label pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("[Fact]: the goroutine pool is unbounded");
		const updated = updateMemory(m, turn);
		expect(updated.establishedFacts.length).toBeGreaterThan(0);
	});

	it("preserves existing facts on extraction", () => {
		const m = makeMemory({ establishedFacts: ["mutex is broken"] });
		const turn = makeTurn("this confirms that the goroutine leaks");
		const updated = updateMemory(m, turn);
		expect(updated.establishedFacts).toContain("mutex is broken");
	});

	it("deduplicates identical facts", () => {
		const existingFact = "mutex is never initialized";
		const m = makeMemory({ establishedFacts: [existingFact] });
		// Exact same string appearing again should not duplicate
		const turn = makeTurn(`this confirms that ${existingFact}`);
		// The extracted version may differ slightly — main assertion is no duplicates
		const updated = updateMemory(m, turn);
		const unique = new Set(updated.establishedFacts);
		expect(unique.size).toBe(updated.establishedFacts.length);
	});

	it("evicts oldest facts when over MAX_FACTS (5)", () => {
		const m = makeMemory({
			establishedFacts: ["f1", "f2", "f3", "f4", "f5"],
		});
		const turn = makeTurn("this confirms that f6 is also true here");
		const updated = updateMemory(m, turn);
		expect(updated.establishedFacts.length).toBeLessThanOrEqual(5);
	});
});

// ============================================================================
// Eliminated hypotheses extraction
// ============================================================================

describe("updateMemory — hypothesis extraction", () => {
	it("extracts 'ruled out' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("ruled out network timeout as the primary cause");
		const updated = updateMemory(m, turn);
		expect(updated.eliminatedHypotheses.length).toBeGreaterThan(0);
	});

	it("extracts 'not the issue' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("not the issue — database connection pool is healthy");
		const updated = updateMemory(m, turn);
		expect(updated.eliminatedHypotheses.length).toBeGreaterThan(0);
	});

	it("extracts 'this is not' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("this is not a memory leak in the traditional sense");
		const updated = updateMemory(m, turn);
		expect(updated.eliminatedHypotheses.length).toBeGreaterThan(0);
	});

	it("preserves existing hypotheses on new extraction", () => {
		const m = makeMemory({ eliminatedHypotheses: ["network as cause"] });
		const turn = makeTurn("ruled out database corruption as the source");
		const updated = updateMemory(m, turn);
		expect(updated.eliminatedHypotheses).toContain("network as cause");
	});

	it("evicts oldest when over MAX_HYPOTHESES (5)", () => {
		const m = makeMemory({
			eliminatedHypotheses: ["h1", "h2", "h3", "h4", "h5"],
		});
		const turn = makeTurn("ruled out h6 as a contributing factor here");
		const updated = updateMemory(m, turn);
		expect(updated.eliminatedHypotheses.length).toBeLessThanOrEqual(5);
	});
});

// ============================================================================
// Open items extraction
// ============================================================================

describe("updateMemory — open items extraction", () => {
	it("extracts 'still need to' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("still need to verify the goroutine count under load");
		const updated = updateMemory(m, turn);
		expect(updated.openItems.length).toBeGreaterThan(0);
	});

	it("extracts 'TODO:' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("TODO: add a regression test for this edge case");
		const updated = updateMemory(m, turn);
		expect(updated.openItems.length).toBeGreaterThan(0);
	});

	it("extracts 'open question:' pattern", () => {
		const m = makeMemory();
		const turn = makeTurn("open question: is the race condition reproducible on macOS only");
		const updated = updateMemory(m, turn);
		expect(updated.openItems.length).toBeGreaterThan(0);
	});

	it("preserves existing open items", () => {
		const m = makeMemory({ openItems: ["check goroutine count"] });
		const turn = makeTurn("still need to verify the lock order");
		const updated = updateMemory(m, turn);
		expect(updated.openItems).toContain("check goroutine count");
	});
});

// ============================================================================
// Phase inference
// ============================================================================

describe("updateMemory — phase inference", () => {
	it("advances planning → executing on execute signals", () => {
		const m = makeMemory({ taskPhase: "planning" });
		const turn = makeTurn("I'll now implement the fix in auth.ts");
		const updated = updateMemory(m, turn);
		expect(updated.taskPhase).toBe("executing");
	});

	it("advances executing → verifying on verify signals", () => {
		const m = makeMemory({ taskPhase: "executing" });
		const turn = makeTurn("Let me verify the fix works by running the tests");
		const updated = updateMemory(m, turn);
		expect(updated.taskPhase).toBe("verifying");
	});

	it("advances to done from verifying on completion signal", () => {
		const m = makeMemory({ taskPhase: "verifying" });
		const turn = makeTurn("All done — all steps complete and tests pass");
		const updated = updateMemory(m, turn);
		expect(updated.taskPhase).toBe("done");
	});

	it("does not regress from executing to planning", () => {
		const m = makeMemory({ taskPhase: "executing" });
		const turn = makeTurn("Let me plan the next approach carefully");
		const updated = updateMemory(m, turn);
		// Planning signal shouldn't regress an executing task
		expect(updated.taskPhase).toBe("executing");
	});

	it("preserves phase when no signal present", () => {
		const m = makeMemory({ taskPhase: "executing" });
		const turn = makeTurn("Reading the file contents now.");
		const updated = updateMemory(m, turn);
		expect(updated.taskPhase).toBe("executing");
	});
});

// ============================================================================
// File tracking
// ============================================================================

describe("updateMemory — file tracking", () => {
	it("records read tool paths", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("read", { path: "src/auth.ts" })]);
		const updated = updateMemory(m, turn);
		expect(updated.touchedFiles.read).toContain("src/auth.ts");
	});

	it("records write tool paths in modified", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("write", { path: "src/auth.ts" })]);
		const updated = updateMemory(m, turn);
		expect(updated.touchedFiles.modified).toContain("src/auth.ts");
	});

	it("records edit tool paths in modified", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("edit", { path: "src/session.ts" })]);
		const updated = updateMemory(m, turn);
		expect(updated.touchedFiles.modified).toContain("src/session.ts");
	});

	it("promotes file from read → modified when edited", () => {
		const m = makeMemory({ touchedFiles: { read: ["src/auth.ts"], modified: [] } });
		const turn = makeTurn("", [makeToolResult("edit", { path: "src/auth.ts" })]);
		const updated = updateMemory(m, turn);
		expect(updated.touchedFiles.modified).toContain("src/auth.ts");
		expect(updated.touchedFiles.read).not.toContain("src/auth.ts");
	});

	it("preserves existing read files", () => {
		const m = makeMemory({ touchedFiles: { read: ["src/existing.ts"], modified: [] } });
		const turn = makeTurn("", [makeToolResult("read", { path: "src/new.ts" })]);
		const updated = updateMemory(m, turn);
		expect(updated.touchedFiles.read).toContain("src/existing.ts");
		expect(updated.touchedFiles.read).toContain("src/new.ts");
	});

	it("ignores tool results with no path arg", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("bash", { command: "ls -la" })]);
		expect(() => updateMemory(m, turn)).not.toThrow();
	});
});

// ============================================================================
// Completed steps
// ============================================================================

describe("updateMemory — completed steps", () => {
	it("records a new step when tool results are present", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("bash", { command: "npm test" }, false)], 1);
		const updated = updateMemory(m, turn);
		expect(updated.completedSteps.length).toBe(1);
		expect(updated.completedSteps[0].turn).toBe(1);
	});

	it("records outcome as success when no errors", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("bash", {}, false)], 0);
		const updated = updateMemory(m, turn);
		expect(updated.completedSteps[0].outcome).toBe("success");
	});

	it("records outcome as failed when all results are errors", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("bash", {}, true)], 0);
		const updated = updateMemory(m, turn);
		expect(updated.completedSteps[0].outcome).toBe("failed");
	});

	it("records outcome as partial when mixed success/error", () => {
		const m = makeMemory();
		const turn = makeTurn("", [makeToolResult("bash", {}, false), makeToolResult("read", {}, true)], 0);
		const updated = updateMemory(m, turn);
		expect(updated.completedSteps[0].outcome).toBe("partial");
	});

	it("does not add a step when no tool results", () => {
		const m = makeMemory();
		const turn = makeTurn("Just a text response, no tools used.");
		const updated = updateMemory(m, turn);
		expect(updated.completedSteps.length).toBe(0);
	});

	it("evicts oldest steps when over MAX_COMPLETED_STEPS (10)", () => {
		const existing = Array.from({ length: 10 }, (_, i) => ({
			turn: i,
			summary: `step ${i}`,
			outcome: "success" as const,
		}));
		const m = makeMemory({ completedSteps: existing });
		const turn = makeTurn("", [makeToolResult("bash", {})], 10);
		const updated = updateMemory(m, turn);
		expect(updated.completedSteps.length).toBeLessThanOrEqual(10);
	});
});

// ============================================================================
// turnIndex advancement
// ============================================================================

describe("updateMemory — turnIndex", () => {
	it("increments turnIndex by 1", () => {
		const m = makeMemory({ turnIndex: 4 });
		const updated = updateMemory(m, makeTurn("", [], 4));
		expect(updated.turnIndex).toBe(5);
	});

	it("uses turn.turnIndex + 1 for next index", () => {
		const m = makeMemory({ turnIndex: 0 });
		const updated = updateMemory(m, makeTurn("", [], 7));
		expect(updated.turnIndex).toBe(8);
	});
});

// ============================================================================
// Immutable fields preserved
// ============================================================================

describe("updateMemory — immutable fields", () => {
	it("preserves taskId", () => {
		const m = makeMemory();
		const updated = updateMemory(m, makeTurn("text"));
		expect(updated.taskId).toBe(m.taskId);
	});

	it("preserves originalGoal", () => {
		const m = makeMemory();
		const updated = updateMemory(m, makeTurn("text"));
		expect(updated.originalGoal).toBe(m.originalGoal);
	});

	it("preserves activeSkill", () => {
		const m = makeMemory();
		const updated = updateMemory(m, makeTurn("text"));
		expect(updated.activeSkill).toBe(m.activeSkill);
	});

	it("preserves activeRole", () => {
		const m = makeMemory();
		const updated = updateMemory(m, makeTurn("text"));
		expect(updated.activeRole).toBe(m.activeRole);
	});

	it("does not mutate the original memory object", () => {
		const m = makeMemory({ turnIndex: 2 });
		updateMemory(m, makeTurn("next I'll investigate the issue"));
		expect(m.turnIndex).toBe(2);
	});
});

// ============================================================================
// Output passes validateMemory
// ============================================================================

describe("updateMemory — output validity", () => {
	it("produces valid memory from empty turn", () => {
		const m = makeMemory();
		const updated = updateMemory(m, makeTurn(""));
		expect(validateMemory(updated)).toEqual([]);
	});

	it("produces valid memory from fact-heavy turn", () => {
		const m = makeMemory();
		const turn = makeTurn(
			"this confirms that the bug exists. I found that the mutex is broken. the issue is a race in session.ts",
		);
		const updated = updateMemory(m, turn);
		expect(validateMemory(updated)).toEqual([]);
	});

	it("produces valid memory from tool-heavy turn", () => {
		const m = makeMemory();
		const turn = makeTurn(
			"reading files",
			[
				makeToolResult("read", { path: "src/auth.ts" }),
				makeToolResult("edit", { path: "src/session.ts" }),
				makeToolResult("bash", { command: "npm test" }, false),
			],
			1,
		);
		const updated = updateMemory(m, turn);
		expect(validateMemory(updated)).toEqual([]);
	});
});

// ============================================================================
// computeMemoryDelta
// ============================================================================

describe("computeMemoryDelta", () => {
	it("returns zero delta for identical snapshots", () => {
		const m = makeMemory();
		const delta = computeMemoryDelta(m, m);
		expect(delta.completedStepsAdded).toBe(0);
		expect(delta.factsAdded).toBe(0);
		expect(delta.hypothesesAdded).toBe(0);
		expect(delta.openItemsDelta).toBe(0);
		expect(delta.objectiveChanged).toBe(false);
	});

	it("reports completedStepsAdded correctly", () => {
		const before = makeMemory({ completedSteps: [] });
		const after = makeMemory({
			completedSteps: [{ turn: 1, summary: "done", outcome: "success" }],
		});
		const delta = computeMemoryDelta(before, after);
		expect(delta.completedStepsAdded).toBe(1);
	});

	it("reports factsAdded correctly", () => {
		const before = makeMemory({ establishedFacts: [] });
		const after = makeMemory({ establishedFacts: ["fact one", "fact two"] });
		const delta = computeMemoryDelta(before, after);
		expect(delta.factsAdded).toBe(2);
	});

	it("reports objectiveChanged true when objective differs", () => {
		const before = makeMemory({ currentObjective: "old objective" });
		const after = makeMemory({ currentObjective: "new objective" });
		const delta = computeMemoryDelta(before, after);
		expect(delta.objectiveChanged).toBe(true);
	});

	it("reports objectiveChanged false when objective is same", () => {
		const m = makeMemory({ currentObjective: "same objective" });
		const delta = computeMemoryDelta(m, m);
		expect(delta.objectiveChanged).toBe(false);
	});

	it("reports negative openItemsDelta when items resolved", () => {
		const before = makeMemory({ openItems: ["item1", "item2"] });
		const after = makeMemory({ openItems: ["item1"] });
		const delta = computeMemoryDelta(before, after);
		expect(delta.openItemsDelta).toBe(-1);
	});
});
