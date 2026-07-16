import { describe, expect, it } from "vitest";
import {
	type ArtifactCriterion,
	ReviewableArtifactLedger,
} from "../src/core/reviewable-artifacts/index.js";

const criterion: ArtifactCriterion = {
	id: "technical-check",
	label: "Technical check",
	required: true,
	requiresIndependentEvaluation: true,
	acceptedRelationships: ["deterministic_tool"],
};

function ledgerWithVersion(): ReviewableArtifactLedger {
	const ledger = new ReviewableArtifactLedger();
	ledger.produceVersion({
		artifactId: "code-1",
		digest: "digest-1",
		kind: "code_change",
		gateKind: "acceptance",
		taskRef: "Change code",
		label: "Code artifact",
		payloadRef: { kind: "session_entries", entryIds: ["entry-1"] },
		producer: { id: "worker", kind: "subagent" },
		contextRefs: [],
		criteria: [criterion],
		approvalRequired: false,
	});
	return ledger;
}

describe("artifact acceptance gate", () => {
	it("blocks a failed required check", () => {
		const ledger = ledgerWithVersion();
		ledger.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: {
				id: "test-tool",
				kind: "tool",
				relationship: "deterministic_tool",
			},
			verdict: "fail",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "fail",
					rationale: "test failed",
					evidenceRefs: [
						{
							id: "result-1",
							kind: "tool_result",
							description: "failed output",
						},
					],
				},
			],
			evidenceRefs: [],
		});
		expect(ledger.getState("code-1")?.gate.state).toBe("blocked");
	});

	it("allows a later passing rerun to supersede an earlier failed check", () => {
		const ledger = ledgerWithVersion();
		const base = {
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: {
				id: "test-tool",
				kind: "tool" as const,
				relationship: "deterministic_tool" as const,
			},
			evidenceRefs: [],
		};
		ledger.recordEvaluation({
			...base,
			id: "failed-run",
			createdAt: "2026-07-15T00:00:01.000Z",
			verdict: "fail",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "fail",
					rationale: "failed",
					evidenceRefs: [
						{ id: "failed", kind: "tool_result", description: "failed" },
					],
				},
			],
		});
		ledger.recordEvaluation({
			...base,
			id: "passing-run",
			createdAt: "2026-07-15T00:00:02.000Z",
			verdict: "pass",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "pass",
					rationale: "passed",
					evidenceRefs: [
						{ id: "passed", kind: "tool_result", description: "passed" },
					],
				},
			],
		});
		expect(ledger.getState("code-1")?.gate.state).toBe("ready");
	});

	it("does not let unrelated criterion evidence unlock the gate", () => {
		const ledger = ledgerWithVersion();
		ledger.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: {
				id: "test-tool",
				kind: "tool",
				relationship: "deterministic_tool",
			},
			verdict: "pass",
			criterionResults: [
				{
					criterionId: "different-check",
					status: "pass",
					rationale: "different command passed",
					evidenceRefs: [
						{
							id: "result-2",
							kind: "tool_result",
							description: "other output",
						},
					],
				},
			],
			evidenceRefs: [],
		});
		expect(ledger.getState("code-1")?.gate.state).toBe("locked");
	});
});
