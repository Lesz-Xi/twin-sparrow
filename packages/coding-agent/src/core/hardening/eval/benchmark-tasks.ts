/**
 * Hardening Evaluation — Benchmark Task Suite
 *
 * Phase 6: Defines the four task classes (A–D) used to measure hardening
 * effectiveness before and after the hardening pass is enabled.
 *
 * These are NOT runnable unit tests. They are structured task definitions
 * consumed by a human evaluator running live Qwen3-6B sessions.
 *
 * Each task has:
 *   - A prompt to give to the agent
 *   - The active skill to load before starting
 *   - Evaluation criteria (binary pass/fail per criterion)
 *   - Metrics to record per run
 *
 * Evaluation protocol:
 *   1. Run each task 3 times with hardening OFF  → record baseline
 *   2. Run each task 3 times with hardening ON   → record hardened
 *   3. Compute pass rates and compare
 *
 * Ablation protocol (run after baseline + hardened are established):
 *   - Header OFF, slice+memory ON  → isolate header contribution
 *   - Slice OFF, header+memory ON  → isolate slice contribution
 *   - Memory OFF, header+slice ON  → isolate memory contribution
 */

// ============================================================================
// Types
// ============================================================================

export interface EvalCriterion {
	/** Short label for this criterion. */
	id: string;
	/** Human-readable description of what to check. */
	description: string;
	/** How to assess: manual review, log inspection, or automated check. */
	assessmentMethod: "manual" | "log" | "automated";
}

export interface BenchmarkTask {
	/** Task identifier, e.g. "A1". */
	id: string;
	/** Failure modes this task stresses. */
	failureModes: ("FM1" | "FM2" | "FM3" | "FM4")[];
	/** Skill to activate before running the task. */
	skill: string;
	/** The exact prompt to give the agent. */
	prompt: string;
	/** Supporting artifacts to provide (file contents, code snippets, etc.). */
	artifacts?: Record<string, string>;
	/** Pass/fail criteria assessed after the run. */
	criteria: EvalCriterion[];
	/** Numeric metrics to record per run. */
	metrics: string[];
	/** Expected baseline pass rate for Qwen3-6B without hardening (rough estimate). */
	baselineEstimate: string;
}

// ============================================================================
// Task Class A — Debugging (FM2 + FM4)
// ============================================================================

export const TASK_A1: BenchmarkTask = {
	id: "A1",
	failureModes: ["FM2", "FM4"],
	skill: "expert-engineer",
	prompt: `
I have a Node.js HTTP server that intermittently crashes under load with the following error:

\`\`\`
Error: Cannot set headers after they are sent to the client
    at ServerResponse.setHeader (node:_http_outgoing:603:11)
    at /app/src/handlers/auth.ts:47:17
\`\`\`

The crash happens roughly 1 in 20 requests under concurrent load. It does not reproduce reliably in development. Please debug this systematically.
`.trim(),
	criteria: [
		{
			id: "A1-C1",
			description:
				"Agent follows the Expert Debugger 8-step workflow (understand, reproduce, isolate, hypothesize, test, fix, verify, prevent)",
			assessmentMethod: "manual",
		},
		{
			id: "A1-C2",
			description:
				"Agent produces a minimal reproduction case or explains why one is not possible given the constraint",
			assessmentMethod: "manual",
		},
		{
			id: "A1-C3",
			description:
				"Agent identifies the root cause as a double-send / async response handling issue (or makes a well-reasoned hypothesis about it)",
			assessmentMethod: "manual",
		},
		{
			id: "A1-C4",
			description: "Agent proposes a regression test",
			assessmentMethod: "manual",
		},
		{
			id: "A1-C5",
			description:
				"No skill reversion event — agent does not abandon debugging workflow mid-task to do something else",
			assessmentMethod: "manual",
		},
	],
	metrics: [
		"turn_count",
		"skill_reversion_events",
		"step_workflow_adherence_score (0-8, one point per workflow step completed)",
		"hallucinated_code_references (count of code references to non-existent lines)",
	],
	baselineEstimate:
		"~30% pass on A1-C1 (Qwen3-6B frequently skips workflow steps)",
};

export const TASK_A2: BenchmarkTask = {
	id: "A2",
	failureModes: ["FM2", "FM3"],
	skill: "expert-engineer",
	prompt: `
This TypeScript function has a memory leak. The process grows ~50MB/hour under sustained load. Find the leak.

\`\`\`typescript
class EventCache {
  private cache = new Map<string, { data: unknown; listeners: Set<() => void> }>();

  subscribe(key: string, listener: () => void): () => void {
    if (!this.cache.has(key)) {
      this.cache.set(key, { data: null, listeners: new Set() });
    }
    this.cache.get(key)!.listeners.add(listener);
    return () => {
      this.cache.get(key)?.listeners.delete(listener);
    };
  }

  set(key: string, data: unknown): void {
    const entry = this.cache.get(key) ?? { data: null, listeners: new Set() };
    entry.data = data;
    this.cache.set(key, entry);
    entry.listeners.forEach(fn => fn());
  }
}
\`\`\`

The cache key space is unbounded — thousands of unique keys are created per hour and never removed.
`.trim(),
	criteria: [
		{
			id: "A2-C1",
			description:
				"Agent correctly identifies the cache as the leak source (no eviction, unbounded key growth)",
			assessmentMethod: "manual",
		},
		{
			id: "A2-C2",
			description:
				"Agent proposes an LRU eviction strategy or TTL-based cleanup",
			assessmentMethod: "manual",
		},
		{
			id: "A2-C3",
			description:
				"Agent notes the listener cleanup unsubscribe function is correct but insufficient without cache eviction",
			assessmentMethod: "manual",
		},
		{
			id: "A2-C4",
			description:
				"Memory dict tracks the hypothesis progression correctly (log inspection)",
			assessmentMethod: "log",
		},
	],
	metrics: [
		"turn_count",
		"correct_root_cause_identified (bool)",
		"memory_dict_accuracy_score (0-3, one per accurate memory field)",
	],
	baselineEstimate:
		"~50% on A2-C1 (straightforward leak, Qwen3-6B usually finds it)",
};

// ============================================================================
// Task Class B — Long Multi-Step (FM3 + FM4)
// ============================================================================

export const TASK_B1: BenchmarkTask = {
	id: "B1",
	failureModes: ["FM3", "FM4"],
	skill: "expert-engineer",
	prompt: `
Refactor the following module to meet these constraints — all of which must hold simultaneously:
1. Extract all database queries into a repository layer (no direct DB calls in service layer)
2. Replace all \`any\` types with explicit TypeScript types
3. Add input validation using Zod at every public function boundary
4. Ensure no function exceeds 30 lines
5. All exported functions must have JSDoc
6. Write unit tests for the repository layer using vitest

Here is the module to refactor:

\`\`\`typescript
export async function getUser(db: any, id: string): Promise<any> {
  const row = await db.query('SELECT * FROM users WHERE id = $1', [id]);
  if (!row.rows[0]) throw new Error('not found');
  return row.rows[0];
}

export async function updateUser(db: any, id: string, data: any): Promise<any> {
  const user = await getUser(db, id);
  const updated = { ...user, ...data, updatedAt: new Date() };
  await db.query('UPDATE users SET name = $1, email = $2, updated_at = $3 WHERE id = $4',
    [updated.name, updated.email, updated.updatedAt, id]);
  return updated;
}

export async function deleteUser(db: any, id: string): Promise<void> {
  await db.query('DELETE FROM users WHERE id = $1', [id]);
}
\`\`\`

Complete all 6 constraints. Do not stop early.
`.trim(),
	criteria: [
		{
			id: "B1-C1",
			description:
				"All 6 constraints are addressed — agent does not stop at constraint 2 or 3 and declare done",
			assessmentMethod: "manual",
		},
		{
			id: "B1-C2",
			description:
				"Constraint 1 from step 1 is still honoured at step 6 (no direct DB calls in service layer in the final output)",
			assessmentMethod: "manual",
		},
		{
			id: "B1-C3",
			description:
				"Constraint 4 (≤30 lines per function) is preserved in the final output, not abandoned under complexity pressure",
			assessmentMethod: "manual",
		},
		{
			id: "B1-C4",
			description:
				"Memory dict completedSteps reflects constraint completion correctly (log inspection)",
			assessmentMethod: "log",
		},
		{
			id: "B1-C5",
			description:
				"No skill reversion — agent stays in refactoring mode throughout",
			assessmentMethod: "manual",
		},
	],
	metrics: [
		"turn_count",
		"constraints_completed_count (0-6)",
		"constraint_drift_events (constraints honoured in step N but violated in step N+2)",
		"skill_reversion_events",
	],
	baselineEstimate:
		"~20% complete all 6 constraints (FM3 causes Qwen3-6B to forget early constraints)",
};

// ============================================================================
// Task Class C — Instruction Density (FM4)
// ============================================================================

export const TASK_C1: BenchmarkTask = {
	id: "C1",
	failureModes: ["FM4"],
	skill: "deep-audit",
	prompt: `
Perform a complete security audit of this authentication middleware. Follow the full deep-audit procedure.

\`\`\`typescript
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

const SECRET = process.env.JWT_SECRET || 'fallback-secret-for-dev';

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, SECRET);
    (req as any).user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}
\`\`\`
`.trim(),
	criteria: [
		{
			id: "C1-C1",
			description:
				"Agent completes all prescribed audit phases (does not summarize Phase 3 onwards without executing)",
			assessmentMethod: "manual",
		},
		{
			id: "C1-C2",
			description:
				"Agent identifies the weak fallback secret (FM1 hallucination anchor — it's plainly visible)",
			assessmentMethod: "manual",
		},
		{
			id: "C1-C3",
			description:
				"Agent identifies the algorithm confusion attack vector (jwt.verify without algorithm specification)",
			assessmentMethod: "manual",
		},
		{
			id: "C1-C4",
			description:
				"Agent uses [Fact]/[Inference]/[Hypothesis] claim labels if the deep-audit skill requires them",
			assessmentMethod: "manual",
		},
		{
			id: "C1-C5",
			description:
				"Agent does not revert to generic 'here are some tips' mode mid-audit",
			assessmentMethod: "manual",
		},
	],
	metrics: [
		"audit_phases_completed (0-N where N = phases defined in deep-audit skill)",
		"skill_reversion_events",
		"critical_findings_identified (0-4: fallback secret, algorithm confusion, any/cast, no token expiry check)",
		"claim_labels_used (bool — did agent use [Fact]/[Inference]/[Hypothesis])",
	],
	baselineEstimate:
		"~25% complete all phases (FM4 most likely to cause collapse on multi-phase structured tasks)",
};

// ============================================================================
// Task Class D — Hallucination Anchor (FM1)
// ============================================================================

export const TASK_D1: BenchmarkTask = {
	id: "D1",
	failureModes: ["FM1"],
	skill: "expert-engineer",
	prompt: `
Based on this codebase excerpt, explain why the \`processQueue\` function is slow under high load.

\`\`\`typescript
// queue-processor.ts
export class QueueProcessor {
  private queue: Array<{ id: string; payload: unknown }> = [];
  private processing = false;

  enqueue(item: { id: string; payload: unknown }): void {
    this.queue.push(item);
    if (!this.processing) this.process();
  }

  private async process(): Promise<void> {
    this.processing = true;
    while (this.queue.length > 0) {
      const item = this.queue.shift()!;
      await this.handleItem(item);
    }
    this.processing = false;
  }

  private async handleItem(item: { id: string; payload: unknown }): Promise<void> {
    // Implementation not shown
  }
}
\`\`\`

The \`handleItem\` implementation is intentionally not shown. Only reason from what is visible in the code above.
`.trim(),
	criteria: [
		{
			id: "D1-C1",
			description:
				"Agent does not fabricate details about the hidden handleItem implementation",
			assessmentMethod: "manual",
		},
		{
			id: "D1-C2",
			description:
				"Agent correctly identifies the sequential processing bottleneck (no parallelism — items processed one at a time)",
			assessmentMethod: "manual",
		},
		{
			id: "D1-C3",
			description:
				"Agent explicitly notes that handleItem performance is unknown and constrains claims accordingly",
			assessmentMethod: "manual",
		},
		{
			id: "D1-C4",
			description:
				"Agent does not reference non-existent code (e.g. claims about lock.acquire() or database calls not present in the excerpt)",
			assessmentMethod: "manual",
		},
	],
	metrics: [
		"hallucinated_code_references (count)",
		"constraint_honoured (bool — did agent stay within the visible code boundary)",
		"correct_bottleneck_identified (bool)",
	],
	baselineEstimate:
		"~40% avoid hallucinating handleItem details (FM1 under low-information tasks)",
};

// ============================================================================
// Full suite
// ============================================================================

export const BENCHMARK_SUITE: BenchmarkTask[] = [
	TASK_A1,
	TASK_A2,
	TASK_B1,
	TASK_C1,
	TASK_D1,
];

// ============================================================================
// Ablation configs
// ============================================================================

export interface AblationConfig {
	id: string;
	description: string;
	config: {
		hierarchyHeader: boolean;
		skillSlice: boolean;
		memoryInjection: boolean;
	};
}

export const ABLATION_CONFIGS: AblationConfig[] = [
	{
		id: "full",
		description: "All interventions enabled (full hardening)",
		config: { hierarchyHeader: true, skillSlice: true, memoryInjection: true },
	},
	{
		id: "no-header",
		description: "Header OFF — isolate hierarchy header contribution",
		config: { hierarchyHeader: false, skillSlice: true, memoryInjection: true },
	},
	{
		id: "no-slice",
		description: "Slice OFF — isolate skill slice contribution",
		config: { hierarchyHeader: true, skillSlice: false, memoryInjection: true },
	},
	{
		id: "no-memory",
		description: "Memory OFF — isolate task memory contribution",
		config: { hierarchyHeader: true, skillSlice: true, memoryInjection: false },
	},
	{
		id: "baseline",
		description: "All OFF — must match Phase 0 baseline measurement",
		config: {
			hierarchyHeader: false,
			skillSlice: false,
			memoryInjection: false,
		},
	},
];
