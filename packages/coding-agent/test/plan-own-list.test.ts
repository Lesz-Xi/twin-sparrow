import { describe, expect, it } from "vitest";
import { createPlanStepToolDefinition } from "../src/core/plan-steps/plan-step-tool.js";
import {
	type ApprovedPlanRef,
	applyPlanStepCommand,
	formatPlanStepsText,
	isPlanStepEvent,
	PLAN_STEP_EVENT_CUSTOM_TYPE,
	type PlanStepCommand,
	type PlanStepEvent,
	projectPlanSteps,
	restorePlanStepEvents,
} from "../src/core/plan-steps/plan-steps.js";

const AT = "2026-11-02T01:00:00.000Z";
const LATER = "2026-11-02T02:00:00.000Z";
const PLAN: ApprovedPlanRef = {
	artifactId: "plan:a",
	digest: "digest:a",
	label: "Approved work",
	body: "# Approved work\n\n## Phase TODO Ledger\n- [ ] Phase 1 — Build\n- [ ] Phase 2 — Check",
	approvedAt: AT,
};

function command(
	events: PlanStepEvent[],
	cmd: PlanStepCommand,
	plan?: ApprovedPlanRef,
	at = AT,
) {
	const result = applyPlanStepCommand(plan, events, cmd, at);
	if (result.ok && result.event) events.push(result.event);
	return result;
}

function declare(events: PlanStepEvent[], at = AT) {
	return command(
		events,
		{ action: "declare", steps: ["Trace", "Build", "Check"] },
		undefined,
		at,
	);
}

describe("the companion's own list (P1)", () => {
	it("exists only after declare, has its own identity, and never implies approval", () => {
		const events: PlanStepEvent[] = [];
		expect(projectPlanSteps(undefined, events)).toBeUndefined();
		expect(declare(events).ok).toBe(true);
		expect(events[0]).toMatchObject({
			type: "plan_step.list_declared",
			schemaVersion: 1,
			at: AT,
		});
		const snapshot = projectPlanSteps(undefined, events);
		expect(snapshot).toMatchObject({
			source: "own",
			listId: expect.any(String),
			steps: [
				{ id: "1", label: "Trace", status: "open" },
				{ id: "2", label: "Build", status: "open" },
				{ id: "3", label: "Check", status: "open" },
			],
		});
		expect(snapshot).not.toHaveProperty("planDigest");
		expect(snapshot).not.toHaveProperty("planArtifactId");
		if (!snapshot) throw new Error("Missing own-list snapshot");
		expect(formatPlanStepsText(snapshot)).toContain(
			"its own list · not an approved plan",
		);
	});

	it("start/done address the shown list, with at most one active step", () => {
		const events: PlanStepEvent[] = [];
		declare(events);
		command(events, { action: "start", step: "1" });
		command(events, { action: "start", step: "2" });
		expect(
			projectPlanSteps(undefined, events)?.steps.map((s) => s.status),
		).toEqual(["open", "active", "open"]);
		command(events, { action: "done", step: "2" });
		expect(events.at(-1)).toMatchObject({
			type: "plan_step.list_status",
			stepId: "2",
			status: "done",
		});
		expect(command(events, { action: "done", step: "2" })).toEqual({
			ok: true,
			event: undefined,
		});
	});

	it("done clears attribution even when completing an inactive or already-done step", () => {
		for (const ref of [undefined, PLAN]) {
			const events: PlanStepEvent[] = [];
			if (!ref) declare(events);
			const first = ref ? "P1" : "1";
			const second = ref ? "P2" : "2";
			command(events, { action: "start", step: first }, ref);
			command(events, { action: "done", step: second }, ref);
			expect(
				projectPlanSteps(ref, events)?.steps.some(
					(step) => step.status === "active",
				),
			).toBe(false);
			command(events, { action: "start", step: first }, ref);
			command(events, { action: "done", step: second }, ref);
			expect(
				projectPlanSteps(ref, events)?.steps.some(
					(step) => step.status === "active",
				),
			).toBe(false);
		}
	});

	it("a replacement has a fresh identity even at the same timestamp; old statuses cannot leak", () => {
		const events: PlanStepEvent[] = [];
		declare(events);
		command(events, { action: "done", step: "1" });
		const first = projectPlanSteps(undefined, events);
		declare(events);
		const second = projectPlanSteps(undefined, events);
		expect(first?.source === "own" && first.listId).not.toBe(
			second?.source === "own" && second.listId,
		);
		expect(second?.steps.every((s) => s.status === "open")).toBe(true);
		expect(events).toHaveLength(3);
	});

	it("retains phase ids only when all labels name distinct phases", () => {
		const events: PlanStepEvent[] = [];
		command(events, {
			action: "declare",
			steps: ["P0 · Trace", "Phase 1 — Build"],
		});
		expect(projectPlanSteps(undefined, events)?.steps.map((s) => s.id)).toEqual(
			["P0", "P1"],
		);
		command(events, { action: "declare", steps: ["P1 Trace", "P1 Build"] });
		expect(projectPlanSteps(undefined, events)?.steps.map((s) => s.id)).toEqual(
			["1", "2"],
		);
	});

	it("newer human approval replaces the own list, including a plan without steps", () => {
		const events: PlanStepEvent[] = [];
		declare(events);
		command(events, { action: "start", step: "1" });
		expect(
			projectPlanSteps({ ...PLAN, approvedAt: LATER }, events)?.source,
		).toBe("ledger");
		expect(
			projectPlanSteps(
				{ ...PLAN, approvedAt: LATER, body: "# New plan" },
				events,
			),
		).toBeUndefined();
	});

	it("human approval wins timestamp ties", () => {
		const events: PlanStepEvent[] = [];
		declare(events);
		expect(projectPlanSteps(PLAN, events)?.source).toBe("ledger");
	});

	it("a newer own declaration can replace a completed approved plan", () => {
		const events: PlanStepEvent[] = [];
		command(events, { action: "done", step: "P1" }, PLAN);
		command(events, { action: "done", step: "P2" }, PLAN);
		expect(
			command(
				events,
				{ action: "declare", steps: ["Next request"] },
				PLAN,
				LATER,
			).ok,
		).toBe(true);
		expect(projectPlanSteps(PLAN, events)?.source).toBe("own");
		command(events, { action: "start", step: "1" }, PLAN, LATER);
		expect(projectPlanSteps(PLAN, events)?.steps[0]?.status).toBe("active");
	});

	it("refuses replacement while an approved plan has steps left, without an event", () => {
		const events: PlanStepEvent[] = [];
		command(events, { action: "done", step: "P1" }, PLAN);
		expect(
			command(
				events,
				{ action: "declare", steps: ["Ignore approval"] },
				PLAN,
				LATER,
			),
		).toMatchObject({
			ok: false,
			error: expect.stringContaining("steps left"),
		});
		expect(events).toHaveLength(1);
	});

	it("preserves the legacy one-time declaration for approved prose plans", () => {
		const events: PlanStepEvent[] = [];
		const prose = { ...PLAN, body: "# Prose plan" };
		command(events, { action: "declare", steps: ["Build", "Check"] }, prose);
		expect(events[0]?.type).toBe("plan_step.declared");
		expect(projectPlanSteps(prose, events)?.source).toBe("declared");
	});

	it("replays mixed old and new events and ignores malformed identities/statuses", () => {
		const events: PlanStepEvent[] = [];
		command(events, { action: "done", step: "P1" }, PLAN);
		command(events, { action: "done", step: "P2" }, PLAN);
		command(events, { action: "declare", steps: ["Next"] }, PLAN, LATER);
		command(events, { action: "start", step: "1" }, PLAN, LATER);
		const entries = events.map((data) => ({
			type: "custom",
			customType: PLAN_STEP_EVENT_CUSTOM_TYPE,
			data,
		}));
		const replay = restorePlanStepEvents(JSON.parse(JSON.stringify(entries)));
		expect(replay).toEqual(events);
		expect(projectPlanSteps(PLAN, replay)).toEqual(
			projectPlanSteps(PLAN, events),
		);
		for (const invalid of [
			{ ...events[2], listId: "" },
			{ ...events[3], status: "verified" },
			{
				...events[2],
				steps: [
					{ id: "1", label: "A" },
					{ id: "1", label: "B" },
				],
			},
		])
			expect(isPlanStepEvent(invalid)).toBe(false);
	});

	it("rejects empty/oversized lists and unknown steps without creating work from prose", () => {
		const events: PlanStepEvent[] = [];
		expect(command(events, { action: "declare", steps: [" "] }).ok).toBe(false);
		expect(
			command(events, {
				action: "declare",
				steps: Array.from({ length: 31 }, () => "Step"),
			}).ok,
		).toBe(false);
		expect(command(events, { action: "start", step: "1" }).ok).toBe(false);
		declare(events);
		expect(command(events, { action: "start", step: "9" }).ok).toBe(false);
		expect(events).toHaveLength(1);
	});

	it("the tool declares and advances its own list without touching approval authority", async () => {
		const events: PlanStepEvent[] = [];
		const tool = createPlanStepToolDefinition({
			getApprovedPlan: () => undefined,
			getEvents: () => events,
			appendEvent: (event) => events.push(event),
			now: () => AT,
		});
		await tool.execute(
			"declare",
			{ action: "declare", steps: ["Trace", "Build", "Check"] },
			undefined,
			undefined,
			{} as never,
		);
		const result = await tool.execute(
			"start",
			{ action: "start", step: "1" },
			undefined,
			undefined,
			{} as never,
		);
		expect(JSON.stringify(result.content)).toContain("not an approved plan");
		expect(events.map((e) => e.type)).toEqual([
			"plan_step.list_declared",
			"plan_step.list_status",
		]);
	});
});
