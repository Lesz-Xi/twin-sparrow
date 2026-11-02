import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAN_STEP_TOOL_NAME } from "../src/core/plan-steps/plan-step-tool.js";
import { PLAN_STEP_EVENT_CUSTOM_TYPE } from "../src/core/plan-steps/plan-steps.js";
import { summarizeStepEffects } from "../src/core/plan-steps/step-effects.js";
import { createHarness, type Harness } from "./suite/harness.js";

const PLAN = [
	"# Native artifacts",
	"",
	"## Phase TODO Ledger",
	"- [x] Phase 0 — Freeze the native contract",
	"- [ ] Phase 1 — Create and keep a real object",
	"- [ ] Phase 2 — Preview a saved revision",
].join("\n");

const harnesses: Harness[] = [];
afterEach(() => {
	for (const harness of harnesses.splice(0)) harness.cleanup();
});

async function harness(options?: Parameters<typeof createHarness>[0]) {
	const created = await createHarness(options);
	harnesses.push(created);
	return created;
}

function statuses(h: Harness) {
	return h.session.getPlanStepSnapshot()?.steps.map((s) => s.status);
}

describe("plan steps through a real AgentSession", () => {
	it("is active by default and has no list until a plan is approved", async () => {
		const h = await harness();
		expect(h.session.getActiveToolNames()).toContain(PLAN_STEP_TOOL_NAME);
		expect(h.session.getPlanStepSnapshot()).toBeUndefined();
	});

	it("leaves explicit tool overrides exact", async () => {
		const h = await harness({ tools: [] });
		expect(h.session.getActiveToolNames()).not.toContain(PLAN_STEP_TOOL_NAME);
	});

	it("approval yields the plan's steps; the agent's tool call moves them; reload restores them", async () => {
		const h = await harness();
		h.session.recordPlanArtifactApproval({
			body: PLAN,
			label: "Native artifacts",
		});
		expect(statuses(h)).toEqual(["done", "open", "open"]);

		h.setResponses([
			fauxAssistantMessage(
				fauxToolCall(PLAN_STEP_TOOL_NAME, { action: "start", step: "P1" }),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage("Working on P1."),
		]);
		await h.session.prompt("Execute the approved plan");

		expect(statuses(h)).toEqual(["done", "active", "open"]);
		const result = h.session.messages.find(
			(message) => message.role === "toolResult",
		);
		expect(JSON.stringify(result)).toContain("1 of 3 done");
		const entries = h.sessionManager
			.getBranch()
			.filter(
				(entry) =>
					entry.type === "custom" &&
					entry.customType === PLAN_STEP_EVENT_CUSTOM_TYPE,
			);
		expect(entries).toHaveLength(1);

		// Loading a session runs this rebuild over the saved branch (constructor,
		// tree navigation, compaction). Drop the in-memory events and replay.
		const session = h.session as unknown as {
			_planStepEvents: unknown[];
			_rebuildReviewableArtifactLedgerFromSessionBranch(): void;
		};
		session._planStepEvents = [];
		expect(statuses(h)).toEqual(["done", "open", "open"]);
		session._rebuildReviewableArtifactLedgerFromSessionBranch();
		expect(statuses(h)).toEqual(["done", "active", "open"]);
	});

	it("own lists persist through the real tool and branch rebuild without an approval", async () => {
		const h = await harness();
		h.setResponses([
			fauxAssistantMessage(
				fauxToolCall(PLAN_STEP_TOOL_NAME, {
					action: "declare",
					steps: ["Trace", "Build", "Check"],
				}),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage(
				fauxToolCall(PLAN_STEP_TOOL_NAME, { action: "start", step: "2" }),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage("Working."),
		]);
		await h.session.prompt("Implement a multi-step request");
		const before = h.session.getPlanStepSnapshot();
		expect(before?.source).toBe("own");
		expect(statuses(h)).toEqual(["open", "active", "open"]);
		const session = h.session as unknown as {
			_planStepEvents: unknown[];
			_rebuildReviewableArtifactLedgerFromSessionBranch(): void;
		};
		session._planStepEvents = [];
		expect(h.session.getPlanStepSnapshot()).toBeUndefined();
		session._rebuildReviewableArtifactLedgerFromSessionBranch();
		expect(h.session.getPlanStepSnapshot()).toEqual(before);
		// A later human approval replaces the own list without remapping status.
		h.session.recordPlanArtifactApproval({ body: PLAN });
		expect(h.session.getPlanStepSnapshot()?.source).toBe("ledger");
		expect(statuses(h)).toEqual(["done", "open", "open"]);
	});

	it("projects real tool results, caches the branch leaf, and rebuilds the same effects", async () => {
		const h = await harness();
		const path = join(h.tempDir, "source.ts");
		const check = join(h.tempDir, "vitest");
		writeFileSync(path, "const value = 1;\n");
		// Deterministic local check fixture, not a model/network or nested suite.
		writeFileSync(check, "#!/bin/sh\nprintf 'fixture check passed\\n'\n", {
			mode: 0o755,
		});
		h.setResponses([
			fauxAssistantMessage(
				fauxToolCall(PLAN_STEP_TOOL_NAME, {
					action: "declare",
					steps: ["Trace", "Change", "Report"],
				}),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage(
				[
					fauxToolCall(PLAN_STEP_TOOL_NAME, { action: "start", step: "1" }),
					fauxToolCall("read", { path }),
					fauxToolCall(PLAN_STEP_TOOL_NAME, { action: "start", step: "2" }),
					fauxToolCall("edit", {
						path,
						edits: [
							{ oldText: "const value = 1;", newText: "const value = 2;" },
						],
					}),
					fauxToolCall("bash", { command: `${check} run` }),
				],
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage("Finished fixture."),
		]);
		await h.session.prompt("Implement and check the fixture");
		const branch = vi.spyOn(h.sessionManager, "getBranch");
		const effects = h.session.getPlanStepEffects();
		expect(summarizeStepEffects(effects.get("1"))).toBe("read 1");
		expect(summarizeStepEffects(effects.get("2"))).toBe(
			"changed 1 · checked 1 of 1",
		);
		expect(effects.get("2")?.changed[0]).toMatchObject({
			added: 1,
			removed: 1,
		});
		expect(h.session.getPlanStepEffects()).toBe(effects);
		expect(branch).toHaveBeenCalledTimes(1);
		h.sessionManager.appendCustomEntry("cache-leaf-fixture", {});
		const refreshed = h.session.getPlanStepEffects();
		expect(refreshed).toEqual(effects);
		expect(refreshed).not.toBe(effects);
		expect(branch).toHaveBeenCalledTimes(2);
		const session = h.session as unknown as {
			_rebuildReviewableArtifactLedgerFromSessionBranch(): void;
		};
		session._rebuildReviewableArtifactLedgerFromSessionBranch();
		expect(h.session.getPlanStepEffects()).toEqual(effects);
		expect(h.session.getPlanStepEffects()).not.toBe(refreshed);
		branch.mockRestore();
		h.session.recordPlanArtifactApproval({ body: PLAN });
		expect(h.session.getPlanStepSnapshot()?.source).toBe("ledger");
		// Effects already owned by the superseded own list are not unassigned
		// work in the new plan's "before the list" row.
		expect(h.session.getPlanStepEffects().size).toBe(0);
	});

	it.each([
		{ action: "done", step: "P9" },
		{ action: "declare", steps: ["Ignore the approved work"] },
	])(
		"a refused command is a tool error and records nothing: $action",
		async (command) => {
			const h = await harness();
			h.session.recordPlanArtifactApproval({ body: PLAN });
			h.setResponses([
				fauxAssistantMessage(fauxToolCall(PLAN_STEP_TOOL_NAME, command), {
					stopReason: "toolUse",
				}),
				fauxAssistantMessage("Noted."),
			]);
			await h.session.prompt("Mark a step");
			const result = h.session.messages.find(
				(message) => message.role === "toolResult",
			);
			expect(result).toMatchObject({ isError: true });
			expect(statuses(h)).toEqual(["done", "open", "open"]);
		},
	);
});
