---
name: sequential-thinking
description: >
  Dynamic, reflective step-by-step problem solving: break complex tasks into thoughts,
  revise as understanding deepens, branch alternatives, verify hypotheses before final answers.
  Use when the user runs /sequential-thinking, /seq-think, @sequential-thinking, @seq-think,
  or asks for sequential thinking, structured thought chains, hypothesis revision, or
  deliberate multi-step reasoning on hard problems.
---

# Sequential Thinking

A dual-mode skill for dynamic and reflective problem-solving. Break complex problems into manageable steps, revise thoughts as understanding deepens, branch into alternative paths, and verify solution hypotheses before delivering a final answer.

## Enforcement gate

**Do not provide a final answer until you have performed a Sequential Thinking cycle.**

1. **Trigger analysis** — Assess task complexity.
2. **Mode selection**
   - Complex but linear → **Internal mode** (structured reasoning block).
   - Non-linear, branching/reverting, or multiple hypotheses → **MCP mode** if a sequential-thinking MCP tool is available; otherwise use Internal mode with explicit branch/revision labels.
3. **Execution** — Follow the selected process to a verified solution.
4. **Verification** — Proceed to the final answer only after the thinking cycle marks `nextThoughtNeeded` as false.

## Mode 1: Internal reasoning (fast, structured)

Use for complex problems that fit a structured thought chain without external tool overhead. Perform this reasoning *before* acting on implementation when stakes are high.

### Thinking protocol

- **thought** — Current thinking step
- **thoughtNumber** — Current step in sequence
- **totalThoughts** — Estimated steps needed (adjustable)
- **nextThoughtNeeded** — Boolean; set false **only** when you have a verified answer
- **isRevision** — Boolean; mark if this step revises a previous thought

### Execution rules

1. Start with a hypothesis.
2. Break the problem into distinct analytical steps.
3. Verify each step against problem constraints.
4. Recurse/branch if a step is invalid:
   - **Revision:** Explicitly state “revising thought [X]…” and provide the new logic.
   - **Branching:** Explicitly state “branching from thought [X]…” to explore alternatives.
5. **Final verification:** Ensure the chain leads to the conclusion without gaps.

### Visibility

Prefix steps clearly for the user when transparency helps (e.g. `Thought 1: [Analysis]`). Keep internal monologue private when the harness prefers it, but **do not skip** the cycle—still run the full verification before the final answer.

## Mode 2: MCP tool escalation (deep, explicit)

Use when the problem space is ambiguous, requires backtracking, or involves multiple conflicting hypotheses **and** a sequential-thinking MCP tool is available.

### Tool inputs

| Parameter | Type | Description |
|-----------|------|-------------|
| `thought` | string | Current reasoning step |
| `nextThoughtNeeded` | boolean | True if more thinking is required |
| `thoughtNumber` | integer | Current step number |
| `totalThoughts` | integer | Estimate of total steps (adjustable) |
| `isRevision` | boolean | True if revising a previous thought |
| `revisesThought` | integer | Which thought is being reconsidered |
| `branchFromThought` | integer | Branching point |
| `branchId` | string | Current branch id |
| `needsMoreThoughts` | boolean | True if more steps needed near the end |

### Execution flow

1. Estimate scope: start `totalThoughts` at 5–10; adjust dynamically.
2. Call the tool for each thought step.
3. Propose a solution in a dedicated thought.
4. Verify/refute with subsequent thoughts.
5. Course-correct with `isRevision` or branching if a hypothesis fails.
6. Set `nextThoughtNeeded: false` only when a verified answer is reached.

**Fallback:** If no MCP sequential-thinking tool exists in this session, run Mode 1 with explicit Thought N labels and revision/branch language—do not block the user.

## Output conventions

- **Explicit state tracking** in Internal mode when useful for the user.
- **No skipping** — do not jump to the conclusion without completing the cycle.
- **Adaptive scope** — if more thoughts are needed, increase `totalThoughts` explicitly.
- **Final answer** — one clear answer derived from the thinking process.

## When not to force a full cycle

- Trivial lookups, single-line fixes, or pure formatting where over-reasoning wastes context.
- User explicitly says “skip sequential thinking” or wants a quick draft only.

When in doubt on complex multi-step design/engineering work, **run the cycle**.
