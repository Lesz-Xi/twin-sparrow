import { fauxAssistantMessage, fauxToolCall } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it } from "vitest";
import { PLAN_STEP_TOOL_NAME } from "../src/core/plan-steps/plan-step-tool.js";
import { PLAN_STEP_EVENT_CUSTOM_TYPE } from "../src/core/plan-steps/plan-steps.js";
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

	it("a failed step command is a tool error and records nothing", async () => {
		const h = await harness();
		h.session.recordPlanArtifactApproval({ body: PLAN });
		h.setResponses([
			fauxAssistantMessage(
				fauxToolCall(PLAN_STEP_TOOL_NAME, { action: "done", step: "P9" }),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage("Noted."),
		]);
		await h.session.prompt("Mark a step");
		const result = h.session.messages.find(
			(message) => message.role === "toolResult",
		);
		expect(result).toMatchObject({ isError: true });
		expect(statuses(h)).toEqual(["done", "open", "open"]);
	});
});
