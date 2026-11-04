import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createPlanStepToolDefinition } from "../src/core/plan-steps/plan-step-tool.js";
import {
	type ApprovedPlanRef,
	applyPlanStepCommand,
	findLatestApprovedPlan,
	PLAN_STEP_EVENT_CUSTOM_TYPE,
	type PlanStepEvent,
	parsePhaseTodoLedger,
	projectPlanSteps,
	restorePlanStepEvents,
} from "../src/core/plan-steps/plan-steps.js";
import { ReviewableArtifactLedger } from "../src/core/reviewable-artifacts/artifact-ledger.js";
import { createPlanArtifactVersionInput } from "../src/core/reviewable-artifacts/plan-artifact.js";

const LEDGER_PLAN = [
	"# Native artifacts",
	"",
	"Summary line.",
	"",
	"## Phase TODO Ledger",
	"- [x] Phase 0 — Freeze the native contract",
	"  status: done",
	"- [ ] Phase 1 — Create and keep a **real** object",
	"  status: current",
	"- [ ] Phase 2 — Preview a saved revision",
	"  status: next",
	"",
	"## Approach",
	"- [ ] Phase 9 — not a step: outside the ledger block",
].join("\n");

const PROSE_PLAN = "# Plan\n\n## 1. Inherited representation\n\nText.";

function plan(body: string, digest = "d1"): ApprovedPlanRef {
	return {
		artifactId: "plan:a",
		digest,
		label: "Native artifacts",
		body,
		approvedAt: "2026-11-02T00:00:00.000Z",
	};
}

const at = "2026-11-02T01:00:00.000Z";

function run(
	ref: ApprovedPlanRef | undefined,
	events: PlanStepEvent[],
	command: Parameters<typeof applyPlanStepCommand>[2],
) {
	const result = applyPlanStepCommand(ref, events, command, at);
	if (result.ok && result.event) events.push(result.event);
	return result;
}

describe("parsePhaseTodoLedger", () => {
	it("reads only the explicit ledger block, in the format /plan asks for", () => {
		expect(parsePhaseTodoLedger(LEDGER_PLAN)).toEqual([
			{ id: "P0", label: "Freeze the native contract", initiallyDone: true },
			{
				id: "P1",
				label: "Create and keep a real object",
				initiallyDone: false,
			},
			{ id: "P2", label: "Preview a saved revision", initiallyDone: false },
		]);
	});

	it("accepts P-numbered rows", () => {
		const body = "## Phase TODO Ledger\n- [ ] P1 — One\n- [ ] P2: Two";
		expect(parsePhaseTodoLedger(body).map((s) => [s.id, s.label])).toEqual([
			["P1", "One"],
			["P2", "Two"],
		]);
	});

	it("falls back to positional ids when numbers are missing or repeat", () => {
		const body = "## Phase TODO Ledger\n- [ ] Phase 1 — A\n- [ ] Phase 1 — B";
		expect(parsePhaseTodoLedger(body).map((s) => s.id)).toEqual(["1", "2"]);
	});

	it("never guesses steps from headings", () => {
		expect(parsePhaseTodoLedger(PROSE_PLAN)).toEqual([]);
		// The approved native-artifacts plan keeps its phases in a table:
		// headings must not be mistaken for steps.
		const real = readFileSync(
			new URL(
				"../../../docs/architecture/native-artifacts-plan.md",
				import.meta.url,
			),
			"utf8",
		);
		expect(parsePhaseTodoLedger(real)).toEqual([]);
	});
});

describe("findLatestApprovedPlan", () => {
	function approve(
		ledger: ReviewableArtifactLedger,
		artifactId: string,
		body: string,
		createdAt: string,
		decision: "approved" | "revise" = "approved",
	) {
		const produced = ledger.produceVersion(
			createPlanArtifactVersionInput({
				artifactId,
				taskRef: "task",
				label: artifactId,
				body,
				producer: { id: "companion", kind: "companion" },
			}),
		);
		ledger.recordApproval({
			artifactId,
			artifactDigest: produced.value.digest,
			actor: { id: "chief", kind: "human", role: "operator" },
			decision,
			createdAt,
		});
		return produced.value.digest;
	}

	it("returns the most recently approved plan version", () => {
		const ledger = new ReviewableArtifactLedger();
		approve(ledger, "plan:old", "# Old", "2026-11-01T00:00:00.000Z");
		const digest = approve(
			ledger,
			"plan:new",
			LEDGER_PLAN,
			"2026-11-02T00:00:00.000Z",
		);
		const found = findLatestApprovedPlan(ledger.project());
		expect(found?.artifactId).toBe("plan:new");
		expect(found?.digest).toBe(digest);
		expect(found?.body).toBe(LEDGER_PLAN);
	});

	it("a later non-approving decision withdraws the plan", () => {
		const ledger = new ReviewableArtifactLedger();
		approve(ledger, "plan:a", "# A", "2026-11-01T00:00:00.000Z");
		approve(ledger, "plan:a", "# A", "2026-11-01T01:00:00.000Z", "revise");
		expect(findLatestApprovedPlan(ledger.project())).toBeUndefined();
	});

	it("is undefined without approvals", () => {
		expect(
			findLatestApprovedPlan(new ReviewableArtifactLedger().project()),
		).toBeUndefined();
	});
});

describe("projectPlanSteps and applyPlanStepCommand", () => {
	it("starts from the ledger's checkboxes; nothing is active until started", () => {
		const snapshot = projectPlanSteps(plan(LEDGER_PLAN), []);
		expect(snapshot?.source).toBe("ledger");
		expect(snapshot?.steps.map((s) => s.status)).toEqual([
			"done",
			"open",
			"open",
		]);
	});

	it("keeps exactly one active step and records done as a claim", () => {
		const ref = plan(LEDGER_PLAN);
		const events: PlanStepEvent[] = [];
		expect(run(ref, events, { action: "start", step: "P1" }).ok).toBe(true);
		expect(run(ref, events, { action: "start", step: "2" }).ok).toBe(true);
		let steps = projectPlanSteps(ref, events)?.steps ?? [];
		expect(steps.map((s) => s.status)).toEqual(["done", "open", "active"]);
		run(ref, events, { action: "done", step: "phase 2" });
		steps = projectPlanSteps(ref, events)?.steps ?? [];
		expect(steps.map((s) => s.status)).toEqual(["done", "open", "done"]);
	});

	it("repeating a state writes no event", () => {
		const ref = plan(LEDGER_PLAN);
		const events: PlanStepEvent[] = [];
		run(ref, events, { action: "start", step: "P1" });
		const again = run(ref, events, { action: "start", step: "P1" });
		expect(again).toEqual({ ok: true, event: undefined });
		expect(events).toHaveLength(1);
	});

	it("a re-approved (new digest) plan starts fresh", () => {
		const events: PlanStepEvent[] = [];
		run(plan(LEDGER_PLAN, "d1"), events, { action: "done", step: "P1" });
		const fresh = projectPlanSteps(plan(LEDGER_PLAN, "d2"), events);
		expect(fresh?.steps.map((s) => s.status)).toEqual(["done", "open", "open"]);
	});

	it("without a ledger block the agent declares steps once", () => {
		const ref = plan(PROSE_PLAN);
		const events: PlanStepEvent[] = [];
		expect(projectPlanSteps(ref, events)).toBeUndefined();
		expect(run(ref, events, { action: "start", step: "1" })).toMatchObject({
			ok: false,
			error: expect.stringContaining("Declare its steps first"),
		});
		expect(
			run(ref, events, { action: "declare", steps: ["Build", " Ship "] }).ok,
		).toBe(true);
		const snapshot = projectPlanSteps(ref, events);
		expect(snapshot?.source).toBe("declared");
		expect(snapshot?.steps.map((s) => [s.id, s.label])).toEqual([
			["1", "Build"],
			["2", "Ship"],
		]);
		expect(
			run(ref, events, { action: "declare", steps: ["Other"] }),
		).toMatchObject({ ok: false, error: expect.stringContaining("already") });
	});

	it("declared steps keep the plan's own phase ids when every label has a distinct one", () => {
		const events: PlanStepEvent[] = [];
		run(plan(PROSE_PLAN), events, {
			action: "declare",
			steps: ["P0 · Freeze the native contract", "P1 Create and keep"],
		});
		expect(
			projectPlanSteps(plan(PROSE_PLAN), events)?.steps.map((s) => [
				s.id,
				s.label,
			]),
		).toEqual([
			["P0", "Freeze the native contract"],
			["P1", "Create and keep"],
		]);
		const mixed: PlanStepEvent[] = [];
		run(plan(PROSE_PLAN, "d9"), mixed, {
			action: "declare",
			steps: ["P0 · First", "Second"],
		});
		expect(
			projectPlanSteps(plan(PROSE_PLAN, "d9"), mixed)?.steps.map((s) => s.id),
		).toEqual(["1", "2"]);
	});

	it("refuses to declare over a plan's own ledger", () => {
		const result = run(plan(LEDGER_PLAN), [], {
			action: "declare",
			steps: ["Mine"],
		});
		expect(result).toMatchObject({
			ok: false,
			error: expect.stringContaining("Phase TODO Ledger"),
		});
	});

	it("names valid ids for an unknown step, and needs an explicit list", () => {
		expect(
			run(plan(LEDGER_PLAN), [], { action: "done", step: "P7" }),
		).toMatchObject({
			ok: false,
			error: expect.stringContaining("P0, P1, P2"),
		});
		expect(run(undefined, [], { action: "start", step: "P1" })).toMatchObject({
			ok: false,
			error:
				"No step list in this session. Declare a list first (action: declare).",
		});
	});
});

describe("restorePlanStepEvents", () => {
	it("keeps valid plan-step entries in order and skips the rest", () => {
		const good: PlanStepEvent = {
			schemaVersion: 1,
			type: "plan_step.status",
			planDigest: "d1",
			stepId: "P1",
			status: "active",
			at,
		};
		const restored = restorePlanStepEvents([
			{ type: "message" },
			{ type: "custom", customType: "other", data: good },
			{
				type: "custom",
				customType: PLAN_STEP_EVENT_CUSTOM_TYPE,
				data: { ...good, status: "verified" },
			},
			{ type: "custom", customType: PLAN_STEP_EVENT_CUSTOM_TYPE, data: good },
		]);
		expect(restored).toEqual([good]);
	});
});

describe("plan_step tool", () => {
	function host(ref: ApprovedPlanRef | undefined) {
		const events: PlanStepEvent[] = [];
		const tool = createPlanStepToolDefinition({
			getApprovedPlan: () => ref,
			getEvents: () => events,
			appendEvent: (event) => events.push(event),
			now: () => at,
		});
		const exec = (params: Parameters<typeof tool.execute>[1]) =>
			tool.execute("call-1", params, undefined, undefined, {} as never);
		return { events, exec };
	}

	it("records progress and returns the current list", async () => {
		const { events, exec } = host(plan(LEDGER_PLAN));
		const result = await exec({ action: "start", step: "P1" });
		expect(events).toHaveLength(1);
		const text = result.content[0];
		expect(text?.type === "text" && text.text).toContain(
			"[ ] P1  Create and keep a real object  ← now",
		);
		expect(text?.type === "text" && text.text).toContain("1 of 3 done");
	});

	it("fails loudly and writes nothing on a bad request", async () => {
		const { events, exec } = host(plan(LEDGER_PLAN));
		await expect(exec({ action: "done", step: "P9" })).rejects.toThrow(
			/Unknown step/,
		);
		await expect(exec({ action: "start" })).rejects.toThrow(/needs step/);
		expect(events).toHaveLength(0);
	});
});
