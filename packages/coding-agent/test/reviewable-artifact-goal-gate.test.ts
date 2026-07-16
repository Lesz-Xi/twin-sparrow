import { describe, expect, it } from "vitest";
import { constrainGoalJudgeByArtifactGate } from "../src/core/goal/goal-runtime-controller.js";

describe("standing goal artifact acceptance gate", () => {
	it("prevents done while current code evidence is unresolved", () => {
		const result = constrainGoalJudgeByArtifactGate(
			{ verdict: "done", reason: "implementation appears complete" },
			{
				label: "Code change",
				state: "locked",
				reasons: ["Tests are unresolved."],
			},
		);
		expect(result.verdict).toBe("continue");
		expect(result.reason).toContain("acceptance gate is locked");
	});

	it("allows done when the exact artifact version is ready", () => {
		const result = constrainGoalJudgeByArtifactGate(
			{ verdict: "done", reason: "complete" },
			{ label: "Code change", state: "ready", reasons: [] },
		);
		expect(result.verdict).toBe("done");
	});
});
