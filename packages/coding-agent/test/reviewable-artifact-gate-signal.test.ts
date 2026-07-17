import { describe, expect, it } from "vitest";
import {
	type ArtifactCriterion,
	ReviewableArtifactLedger,
} from "../src/core/reviewable-artifacts/index.js";
import {
	reviewableArtifactToAdmissionSummary,
	reviewableArtifactToGateSignal,
} from "../src/core/admission/reviewable-artifact-adapter.js";

const criterion: ArtifactCriterion = {
	id: "technical-check",
	label: "Technical check",
	required: true,
	requiresIndependentEvaluation: true,
	acceptedRelationships: ["deterministic_tool"],
};

function ledgerWithVersion(digest = "digest-1"): ReviewableArtifactLedger {
	const ledger = new ReviewableArtifactLedger();
	ledger.produceVersion({
		artifactId: "code-1",
		digest,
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

describe("reviewableArtifactToGateSignal", () => {
	it("matches reviewableArtifactToAdmissionSummary's mapping for every gate state", () => {
		// locked: unrelated criterion evidence never resolves the required one.
		const locked = ledgerWithVersion();
		locked.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: { id: "t", kind: "tool", relationship: "deterministic_tool" },
			verdict: "pass",
			criterionResults: [
				{
					criterionId: "different-check",
					status: "pass",
					rationale: "unrelated",
					evidenceRefs: [{ id: "r", kind: "tool_result", description: "x" }],
				},
			],
			evidenceRefs: [],
		});

		// blocked: the required criterion fails.
		const blocked = ledgerWithVersion();
		blocked.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: { id: "t", kind: "tool", relationship: "deterministic_tool" },
			verdict: "fail",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "fail",
					rationale: "failed",
					evidenceRefs: [{ id: "r", kind: "tool_result", description: "x" }],
				},
			],
			evidenceRefs: [],
		});

		// ready: the required criterion passes on the current digest.
		const ready = ledgerWithVersion();
		ready.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: { id: "t", kind: "tool", relationship: "deterministic_tool" },
			verdict: "pass",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "pass",
					rationale: "passed",
					evidenceRefs: [{ id: "r", kind: "tool_result", description: "x" }],
				},
			],
			evidenceRefs: [],
		});

		// stale: digest-1 was fully evaluated and passing, then a NEW digest is
		// produced with zero evaluations bound to it — the old evaluation is
		// orphaned (staleEvaluationIds) and nothing has judged the new digest yet.
		const stale = ledgerWithVersion();
		stale.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: { id: "t", kind: "tool", relationship: "deterministic_tool" },
			verdict: "pass",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "pass",
					rationale: "passed",
					evidenceRefs: [{ id: "r", kind: "tool_result", description: "x" }],
				},
			],
			evidenceRefs: [],
		});
		stale.produceVersion({
			artifactId: "code-1",
			digest: "digest-2",
			kind: "code_change",
			gateKind: "acceptance",
			taskRef: "Change code",
			label: "Code artifact",
			payloadRef: { kind: "session_entries", entryIds: ["entry-2"] },
			producer: { id: "worker", kind: "subagent" },
			contextRefs: [],
			criteria: [criterion],
			approvalRequired: false,
		});

		const cases: Array<[ReviewableArtifactLedger, string]> = [
			[locked, "locked"],
			[blocked, "blocked"],
			[ready, "ready"],
			[stale, "stale"],
		];

		for (const [ledger, expectedGateState] of cases) {
			const state = ledger.getState("code-1");
			expect(state).toBeDefined();
			expect(state!.gate.state).toBe(expectedGateState); // fixture sanity check

			const signal = reviewableArtifactToGateSignal(state!);
			const summary = reviewableArtifactToAdmissionSummary(state!);

			// No divergent logic: the new projection matches the existing one exactly.
			expect(signal.gateState).toBe(summary.gateState);
			expect(signal.status).toBe(summary.status);
			expect(signal.staleJudgmentCount).toBe(summary.staleJudgmentCount ?? 0);
			expect(signal.artifactId).toBe(summary.id);
			expect(signal.label).toBe(summary.label);
		}
	});

	it("carries a defined staleJudgmentCount even when the summary's is undefined", () => {
		const ready = ledgerWithVersion();
		ready.recordEvaluation({
			artifactId: "code-1",
			artifactDigest: "digest-1",
			evaluator: { id: "t", kind: "tool", relationship: "deterministic_tool" },
			verdict: "pass",
			criterionResults: [
				{
					criterionId: criterion.id,
					status: "pass",
					rationale: "passed",
					evidenceRefs: [{ id: "r", kind: "tool_result", description: "x" }],
				},
			],
			evidenceRefs: [],
		});
		const signal = reviewableArtifactToGateSignal(ready.getState("code-1")!);
		expect(signal.staleJudgmentCount).toBe(0);
		expect(Number.isFinite(signal.staleJudgmentCount)).toBe(true);
	});
});
