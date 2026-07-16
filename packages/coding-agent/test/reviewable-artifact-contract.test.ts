import { describe, expect, it } from "vitest";
import {
	type ArtifactApproval,
	type ArtifactEvaluation,
	deriveArtifactGateDecision,
	type ReviewableArtifactVersion,
} from "../src/core/reviewable-artifacts/index.js";

function version(digest = "digest-a"): ReviewableArtifactVersion {
	return {
		artifactId: "artifact-1",
		version: digest === "digest-a" ? 1 : 2,
		digest,
		kind: "code_change",
		gateKind: "acceptance",
		taskRef: "Implement contract",
		label: "Code change · Implement contract",
		payloadRef: { kind: "session_entries", entryIds: ["node-1"] },
		producer: { id: "atoman", kind: "companion" },
		contextRefs: [],
		criteria: [
			{
				id: "tests",
				label: "Tests pass",
				required: true,
				requiresIndependentEvaluation: true,
				acceptedRelationships: ["deterministic_tool", "separate_role"],
			},
		],
		approvalRequired: false,
		createdAt: "2026-07-15T00:00:00.000Z",
	};
}

function evaluation(
	artifactDigest: string,
	relationship: ArtifactEvaluation["evaluator"]["relationship"],
): ArtifactEvaluation {
	return {
		id: `evaluation-${artifactDigest}-${relationship}`,
		artifactId: "artifact-1",
		artifactDigest,
		evaluator: {
			id: relationship,
			kind: relationship === "deterministic_tool" ? "tool" : "companion",
			relationship,
		},
		verdict: "pass",
		criterionResults: [
			{
				criterionId: "tests",
				status: "pass",
				rationale: "passed",
				evidenceRefs: [
					{
						id: "tool-result-1",
						kind: "tool_result",
						description: "test output",
					},
				],
			},
		],
		evidenceRefs: [],
		createdAt: "2026-07-15T00:01:00.000Z",
	};
}

describe("reviewable artifact contract", () => {
	it("does not let producer self-check satisfy an independent criterion", () => {
		const gate = deriveArtifactGateDecision(
			version(),
			[evaluation("digest-a", "self")],
			[],
		);
		expect(gate.state).toBe("locked");
		expect(gate.unresolvedCriteria).toEqual(["tests"]);
	});

	it("requires addressable evidence even when an evaluator says pass", () => {
		const withoutEvidence: ArtifactEvaluation = {
			...evaluation("digest-a", "deterministic_tool"),
			criterionResults: [
				{
					criterionId: "tests",
					status: "pass",
					rationale: "claimed pass",
					evidenceRefs: [],
				},
			],
		};
		const gate = deriveArtifactGateDecision(version(), [withoutEvidence], []);
		expect(gate.state).toBe("locked");
	});

	it("treats approval as authorization rather than technical evaluation", () => {
		const approval: ArtifactApproval = {
			id: "approval-1",
			artifactId: "artifact-1",
			artifactDigest: "digest-a",
			actor: { id: "chief", kind: "human" },
			decision: "approved",
			createdAt: "2026-07-15T00:02:00.000Z",
		};
		const gate = deriveArtifactGateDecision(version(), [], [approval]);
		expect(gate.state).toBe("locked");
		expect(gate.unresolvedCriteria).toContain("tests");
	});

	it("accepts matching deterministic evidence for the exact digest", () => {
		const gate = deriveArtifactGateDecision(
			version(),
			[evaluation("digest-a", "deterministic_tool")],
			[],
		);
		expect(gate.state).toBe("ready");
		expect(gate.satisfiedCriteria).toEqual(["tests"]);
	});
});
