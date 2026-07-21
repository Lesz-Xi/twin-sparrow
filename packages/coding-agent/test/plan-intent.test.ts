import { describe, expect, it } from "vitest";
import { formatAutonomyPosturePromptSection } from "../src/core/autonomy-posture.js";
import {
	isConversationalUserTurn,
	shouldCaptureAsPlan,
	shouldKeepPlanApertureSticky,
	shouldRouteTurnToPlanAperture,
	userTurnLooksPlanWorthy,
} from "../src/modes/interactive/plan-intent.js";

describe("isConversationalUserTurn", () => {
	it("treats greetings as conversational", () => {
		expect(isConversationalUserTurn("Hey, Chief")).toBe(true);
		expect(isConversationalUserTurn("hi")).toBe(true);
		expect(isConversationalUserTurn("Hello!")).toBe(true);
		expect(isConversationalUserTurn("good morning")).toBe(true);
	});

	it("treats social / thanks / short affirmations as conversational", () => {
		expect(isConversationalUserTurn("thanks")).toBe(true);
		expect(isConversationalUserTurn("how are you")).toBe(true);
		expect(isConversationalUserTurn("ok")).toBe(true);
		expect(isConversationalUserTurn("yep")).toBe(true);
	});

	it("does not treat work requests as conversational", () => {
		expect(isConversationalUserTurn("implement the footer ribbon")).toBe(false);
		expect(
			isConversationalUserTurn("fix plan mode so greetings stay in chat"),
		).toBe(false);
	});
});

describe("userTurnLooksPlanWorthy", () => {
	it("rejects greetings", () => {
		expect(userTurnLooksPlanWorthy("Hey, Chief")).toBe(false);
		expect(userTurnLooksPlanWorthy("hi there")).toBe(false);
	});

	it("accepts explicit plan language", () => {
		expect(userTurnLooksPlanWorthy("make a plan for the footer redesign")).toBe(
			true,
		);
		expect(userTurnLooksPlanWorthy("design first before we touch code")).toBe(
			true,
		);
	});

	it("accepts work / multi-step requests", () => {
		expect(
			userTurnLooksPlanWorthy("implement plan intent gating then add tests"),
		).toBe(true);
		expect(
			userTurnLooksPlanWorthy("refactor the plan aperture streaming path"),
		).toBe(true);
	});

	it("soft-routes substantial non-social messages", () => {
		const long =
			"I want to rethink how the continuity ribbon shows posture and focus without adding more chrome or toasts in the main transcript area.";
		expect(long.length).toBeGreaterThanOrEqual(80);
		expect(userTurnLooksPlanWorthy(long)).toBe(true);
	});
});

describe("shouldRouteTurnToPlanAperture", () => {
	const planPosture = {
		planPostureActive: true,
		planSkillTurnActive: false,
		awaitingRevision: false,
	};

	it("does not route greetings under plan posture alone", () => {
		expect(shouldRouteTurnToPlanAperture(planPosture, "Hey, Chief")).toBe(
			false,
		);
	});

	it("routes work requests under plan posture", () => {
		expect(
			shouldRouteTurnToPlanAperture(
				planPosture,
				"implement intelligent plan mode routing",
			),
		).toBe(true);
	});

	it("hard-forces /plan skill turns even for short text", () => {
		expect(
			shouldRouteTurnToPlanAperture(
				{
					planPostureActive: false,
					planSkillTurnActive: true,
					awaitingRevision: false,
				},
				"hi",
			),
		).toBe(true);
	});

	it("hard-forces awaiting revision", () => {
		expect(
			shouldRouteTurnToPlanAperture(
				{
					planPostureActive: true,
					planSkillTurnActive: false,
					awaitingRevision: true,
				},
				"make the phases shorter",
			),
		).toBe(true);
	});

	it("does not route under auto posture without skill/revision", () => {
		expect(
			shouldRouteTurnToPlanAperture(
				{
					planPostureActive: false,
					planSkillTurnActive: false,
					awaitingRevision: false,
				},
				"implement the footer",
			),
		).toBe(false);
	});
});

describe("shouldCaptureAsPlan", () => {
	it("rejects short text", () => {
		expect(shouldCaptureAsPlan("Hello there friend")).toBe(false);
	});

	it("rejects length alone without structure", () => {
		const prose =
			"Sure thing Chief, glad you're here. We can chat about whatever is on your mind today and I will keep things light until you bring a real task.";
		expect(prose.length).toBeGreaterThan(40);
		expect(shouldCaptureAsPlan(prose)).toBe(false);
	});

	it("accepts structured plans with headings and phases", () => {
		const plan = `
## Context
Plan posture should not hijack chat.

## Approach
1. Add intent gate for user turns
2. Structure-aware capture for assistant body
3. Soften the plan posture prompt

## Verification
- Unit tests for greetings
- Manual smoke: Hey, Chief stays in chat
`.trim();
		expect(shouldCaptureAsPlan(plan)).toBe(true);
	});

	it("accepts phase-labeled multi-step bodies", () => {
		const plan = `
Phase 1 — extract pure helpers for plan intent
Phase 2 — wire routing in interactive mode
Phase 3 — update the autonomy posture prompt and verify with tests
`.trim();
		expect(shouldCaptureAsPlan(plan)).toBe(true);
	});
});

describe("plan posture prompt", () => {
	it("tells the model not to plan casual conversation", () => {
		const section = formatAutonomyPosturePromptSection("plan");
		expect(section).toBeDefined();
		expect(section).toMatch(/casual conversation|greetings/i);
		expect(section).toMatch(/normal chat/i);
		expect(section).not.toMatch(
			/^Design and structure first\. Prefer a single structured plan/m,
		);
	});
});

describe("shouldKeepPlanApertureSticky", () => {
	const base = {
		handleOpen: false,
		streamingActive: false,
		agentTurnLive: false,
		bodyQualifiesAsPlan: false,
		dismissedThisTurn: false,
		hasSubstantiveBody: false,
	};

	it("never sticks after Chief dismisses", () => {
		expect(
			shouldKeepPlanApertureSticky({
				...base,
				handleOpen: true,
				bodyQualifiesAsPlan: true,
				dismissedThisTurn: true,
			}),
		).toBe(false);
	});

	it("sticks when body qualifies as plan", () => {
		expect(
			shouldKeepPlanApertureSticky({
				...base,
				bodyQualifiesAsPlan: true,
			}),
		).toBe(true);
	});

	it("sticks while exclusive handle is open (even mid-tool)", () => {
		expect(
			shouldKeepPlanApertureSticky({
				...base,
				handleOpen: true,
				agentTurnLive: true,
			}),
		).toBe(true);
	});

	it("sticks through live tool phases before first open", () => {
		// Prevents: stream open-ish → close on short message_end → Working → reopen
		expect(
			shouldKeepPlanApertureSticky({
				...base,
				streamingActive: true,
				agentTurnLive: true,
			}),
		).toBe(true);
	});

	it("releases when turn is dead and body is not a plan", () => {
		expect(
			shouldKeepPlanApertureSticky({
				...base,
				streamingActive: true,
				agentTurnLive: false,
				bodyQualifiesAsPlan: false,
				handleOpen: false,
			}),
		).toBe(false);
	});
});
