import { describe, expect, it } from "vitest";
import {
	type AnaApproval,
	type AnaContextItem,
	type AnaRequestedAction,
	type AnaSynthesisClaim,
	type AnaTask,
	anaAuthorizationHeader,
	applyApprovalDecision,
	canClaimBeGroundedAsFact,
	canSourceSupportFact,
	canTaskExecute,
	getDefaultRiskForAction,
	getMissingSourceIdsForFactClaim,
	getTaskExecutionBlockReason,
	isAnaDeviceActive,
	notificationIntentForLedgerEvent,
	notificationNeverExecutesAction,
	redactAnaAuthorizationHeader,
	requiresApprovalForAction,
	taskStateForApprovalDecision,
} from "../src/mobile-contract.js";

const now = "2026-06-29T00:00:00.000Z";

function context(overrides: Partial<AnaContextItem>): AnaContextItem {
	return {
		id: "ctx-1",
		deviceId: "device-1",
		kind: "text",
		title: "Field note",
		preview: "Cross only when the next move is clear.",
		status: "attached",
		localOnly: false,
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

function factClaim(sourceIds: readonly string[]): AnaSynthesisClaim {
	return {
		id: "claim-1",
		status: "fact",
		text: "A grounded statement.",
		sourceIds,
	};
}

function action(overrides: Partial<AnaRequestedAction>): AnaRequestedAction {
	return {
		kind: "synthesize_only",
		title: "Synthesize",
		affectedTarget: "Ana",
		risk: "low",
		willDo: ["Create synthesis"],
		willNotDo: ["Modify files"],
		...overrides,
	};
}

function task(overrides: Partial<AnaTask> = {}): AnaTask {
	return {
		id: "task-1",
		commandId: "command-1",
		title: "Publish synthesis",
		route: "aurelian",
		state: "needs_approval",
		risk: "high",
		contextIds: ["ctx-1"],
		approvalId: "approval-1",
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

function approval(overrides: Partial<AnaApproval> = {}): AnaApproval {
	return {
		id: "approval-1",
		taskId: "task-1",
		actionTitle: "Publish synthesis",
		affectedTarget: "Aurelian workspace",
		risk: "high",
		willDo: ["Write artifact"],
		willNotDo: ["Post externally"],
		createdAt: now,
		...overrides,
	};
}

describe("Ana mobile contract", () => {
	it("models device auth tokens without exposing them in logs", () => {
		expect(
			isAnaDeviceActive({
				id: "device-1",
				name: "Chief iPhone",
				platform: "ios",
				registeredAt: now,
			}),
		).toBe(true);
		expect(
			isAnaDeviceActive({
				id: "device-1",
				name: "Chief iPhone",
				platform: "ios",
				registeredAt: now,
				revokedAt: now,
			}),
		).toBe(false);
		expect(anaAuthorizationHeader("secret-token")).toBe("Bearer secret-token");
		expect(redactAnaAuthorizationHeader("Bearer secret-token")).toBe(
			"Bearer [redacted]",
		);
		expect(redactAnaAuthorizationHeader("Basic abc")).toBe("[redacted]");
	});

	it("allows fact claims only from fact-bearing source statuses", () => {
		expect(canSourceSupportFact("attached")).toBe(true);
		expect(canSourceSupportFact("retrieved")).toBe(true);
		expect(canSourceSupportFact("read")).toBe(true);
		expect(canSourceSupportFact("metadata_only")).toBe(false);
		expect(canSourceSupportFact("unverified")).toBe(false);
		expect(canSourceSupportFact("failed")).toBe(false);
	});

	it("detects whether a fact claim is grounded by its sources", () => {
		const claim = factClaim(["ctx-1", "ctx-2"]);
		const contexts = [
			context({ id: "ctx-1", status: "attached" }),
			context({ id: "ctx-2", status: "read" }),
		];

		expect(canClaimBeGroundedAsFact(claim, contexts)).toBe(true);
		expect(getMissingSourceIdsForFactClaim(claim, contexts)).toEqual([]);
	});

	it("returns missing source ids for ungrounded fact claims", () => {
		const claim = factClaim(["ctx-1", "ctx-2", "ctx-3"]);
		const contexts = [
			context({ id: "ctx-1", status: "attached" }),
			context({ id: "ctx-2", status: "metadata_only" }),
		];

		expect(canClaimBeGroundedAsFact(claim, contexts)).toBe(false);
		expect(getMissingSourceIdsForFactClaim(claim, contexts)).toEqual([
			"ctx-2",
			"ctx-3",
		]);
	});

	it("derives risk and approval requirements from requested action semantics", () => {
		expect(getDefaultRiskForAction("synthesize_only")).toBe("low");
		expect(getDefaultRiskForAction("modify_file")).toBe("high");
		expect(
			requiresApprovalForAction(
				action({ kind: "synthesize_only", risk: "low" }),
			),
		).toBe(false);
		expect(
			requiresApprovalForAction(
				action({ kind: "synthesize_only", risk: "high" }),
			),
		).toBe(true);
		expect(
			requiresApprovalForAction(action({ kind: "post_external", risk: "low" })),
		).toBe(true);
	});

	it("maps approval decisions onto safe task states", () => {
		expect(taskStateForApprovalDecision("approved")).toBe("queued");
		expect(taskStateForApprovalDecision("denied")).toBe("blocked");
		expect(taskStateForApprovalDecision("revise")).toBe("clarifying");
	});

	it("blocks high-risk execution until a matching approval is approved", () => {
		expect(canTaskExecute(task({ state: "queued" }))).toBe(false);
		expect(
			getTaskExecutionBlockReason(
				task({ state: "needs_approval" }),
				approval(),
			),
		).toBe("Task requires approval before execution.");
		expect(
			canTaskExecute(
				task({ state: "queued" }),
				approval({ decision: "denied" }),
			),
		).toBe(false);
		expect(
			canTaskExecute(
				task({ state: "queued" }),
				approval({ decision: "approved" }),
			),
		).toBe(true);
		expect(
			canTaskExecute(
				task({ state: "queued", risk: "low", approvalId: undefined }),
			),
		).toBe(true);
	});

	it("creates non-executing notification intents from wake-worthy ledger events", () => {
		const notification = notificationIntentForLedgerEvent(
			{
				id: "event-1",
				type: "approval.requested",
				deviceId: "device-1",
				commandId: "command-1",
				taskId: "task-1",
				approvalId: "approval-1",
				payload: { risk: "high" },
				createdAt: now,
			},
			"notification-1",
		);

		expect(notification?.kind).toBe("approval_requested");
		expect(notification?.openTarget).toBe("approval");
		expect(notification?.executesAction).toBe(false);
		expect(
			notification === undefined
				? false
				: notificationNeverExecutesAction(notification),
		).toBe(true);
	});

	it("creates source-failure and clarification notifications without action execution", () => {
		const sourceFailure = notificationIntentForLedgerEvent(
			{
				id: "event-source",
				type: "source.read",
				deviceId: "device-1",
				contextId: "ctx-1",
				payload: { status: "failed" },
				createdAt: now,
			},
			"notification-source",
		);
		const clarification = notificationIntentForLedgerEvent(
			{
				id: "event-approval",
				type: "approval.decided",
				deviceId: "device-1",
				commandId: "command-1",
				taskId: "task-1",
				approvalId: "approval-1",
				payload: { decision: "revise" },
				createdAt: now,
			},
			"notification-clarify",
		);

		expect(sourceFailure?.kind).toBe("source_read_failed");
		expect(sourceFailure?.openTarget).toBe("context");
		expect(sourceFailure?.executesAction).toBe(false);
		expect(clarification?.kind).toBe("clarification_required");
		expect(clarification?.openTarget).toBe("task");
		expect(clarification?.executesAction).toBe(false);
	});

	it("applies an approval decision and emits an approval ledger event", () => {
		const result = applyApprovalDecision(
			task(),
			approval(),
			"approved",
			"2026-06-29T00:01:00.000Z",
		);

		expect(result.approval.decision).toBe("approved");
		expect(result.task.state).toBe("queued");
		expect(result.events).toEqual([
			{
				id: "approval-1:decision:approved",
				type: "approval.decided",
				deviceId: "server",
				commandId: "command-1",
				taskId: "task-1",
				approvalId: "approval-1",
				payload: { decision: "approved" },
				createdAt: "2026-06-29T00:01:00.000Z",
			},
		]);
	});

	it("rejects approval decisions for mismatched tasks", () => {
		expect(() =>
			applyApprovalDecision(task({ id: "task-2" }), approval(), "denied", now),
		).toThrow("Approval does not belong to task");
	});
});
