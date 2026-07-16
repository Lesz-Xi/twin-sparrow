import { describe, expect, it } from "vitest";
import {
	createPlanArtifactVersionInput,
	type ProduceArtifactVersionInput,
	ReviewableArtifactLedger,
} from "../src/core/reviewable-artifacts/index.js";

function input(digest: string): ProduceArtifactVersionInput {
	return {
		artifactId: "artifact-1",
		digest,
		kind: "plan",
		gateKind: "execution",
		taskRef: "Plan a change",
		label: "Plan",
		payloadRef: {
			kind: "inline",
			mediaType: "text/markdown",
			content: digest,
		},
		producer: { id: "solaris", kind: "companion" },
		contextRefs: [],
		criteria: [],
		approvalRequired: true,
		createdAt: `2026-07-15T00:00:0${digest === "a" ? "1" : "2"}.000Z`,
	};
}

describe("ReviewableArtifactLedger", () => {
	it("versions changed content and deduplicates an unchanged digest", () => {
		const ledger = new ReviewableArtifactLedger();
		const first = ledger.produceVersion(input("a"));
		const duplicate = ledger.produceVersion(input("a"));
		const second = ledger.produceVersion(input("b"));

		expect(first.created).toBe(true);
		expect(first.value.version).toBe(1);
		expect(duplicate.created).toBe(false);
		expect(duplicate.event).toBeUndefined();
		expect(second.value.version).toBe(2);
	});

	it("keeps old judgments but marks them stale after a revision", () => {
		const ledger = new ReviewableArtifactLedger();
		const first = ledger.produceVersion(input("a")).value;
		ledger.recordApproval({
			id: "approval-a",
			artifactId: first.artifactId,
			artifactDigest: first.digest,
			actor: { id: "chief", kind: "human" },
			decision: "approved",
			createdAt: "2026-07-15T00:00:03.000Z",
		});
		expect(ledger.getState("artifact-1")?.gate.state).toBe("ready");

		ledger.produceVersion(input("b"));
		const revised = ledger.getState("artifact-1");
		expect(revised?.gate.state).toBe("stale");
		expect(revised?.gate.staleApprovalIds).toEqual(["approval-a"]);
	});

	it("makes approval stale when an edited plan produces a new digest", () => {
		const ledger = new ReviewableArtifactLedger();
		const first = ledger.produceVersion(
			createPlanArtifactVersionInput({
				artifactId: "plan-1",
				taskRef: "Plan",
				label: "Plan",
				body: "## Phase 1\nOriginal",
				producer: { id: "solaris", kind: "companion" },
			}),
		).value;
		ledger.recordApproval({
			artifactId: first.artifactId,
			artifactDigest: first.digest,
			actor: { id: "chief", kind: "human" },
			decision: "approved",
		});
		expect(ledger.getState("plan-1")?.gate.state).toBe("ready");
		ledger.produceVersion(
			createPlanArtifactVersionInput({
				artifactId: "plan-1",
				taskRef: "Plan",
				label: "Plan",
				body: "## Phase 1\nRevised",
				producer: { id: "solaris", kind: "companion" },
			}),
		);
		expect(ledger.getState("plan-1")?.gate.state).toBe("stale");
	});

	it("replays append-only events deterministically", () => {
		const source = new ReviewableArtifactLedger();
		const produced = source.produceVersion(input("a"));
		if (!produced.event) throw new Error("event expected");
		const approval = source.recordApproval({
			id: "approval-a",
			artifactId: produced.value.artifactId,
			artifactDigest: produced.value.digest,
			actor: { id: "chief", kind: "human" },
			decision: "approved",
			createdAt: "2026-07-15T00:00:03.000Z",
		});
		if (!approval.event) throw new Error("event expected");

		const restored = new ReviewableArtifactLedger();
		restored.rebuild([produced.event, approval.event]);
		expect(restored.project()).toEqual(source.project());
	});
});
