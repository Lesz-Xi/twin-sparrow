import { describe, expect, it } from "vitest";
import {
	parseReviewableArtifactEvent,
	REVIEWABLE_ARTIFACT_EVENT_CUSTOM_TYPE,
	ReviewableArtifactLedger,
	restoreReviewableArtifactEvents,
} from "../src/core/reviewable-artifacts/index.js";

function producedEvent() {
	const ledger = new ReviewableArtifactLedger();
	const mutation = ledger.produceVersion({
		artifactId: "artifact-1",
		digest: "digest-1",
		kind: "review",
		gateKind: "acceptance",
		taskRef: "Review",
		label: "Review artifact",
		payloadRef: { kind: "session_entries", entryIds: ["entry-1"] },
		producer: { id: "reviewer", kind: "subagent" },
		contextRefs: [],
		criteria: [],
		approvalRequired: false,
		createdAt: "2026-07-15T00:00:00.000Z",
	});
	if (!mutation.event) throw new Error("event expected");
	return mutation.event;
}

describe("reviewable artifact persistence", () => {
	it("restores valid events in branch order", () => {
		const event = producedEvent();
		const restored = restoreReviewableArtifactEvents([
			{ type: "custom", customType: "other", data: event },
			{
				type: "custom",
				customType: REVIEWABLE_ARTIFACT_EVENT_CUSTOM_TYPE,
				data: event,
			},
		]);
		expect(restored).toEqual([event]);
	});

	it("rejects malformed and unknown-schema events", () => {
		expect(
			parseReviewableArtifactEvent({
				schemaVersion: 2,
				type: "artifact.version_produced",
			}),
		).toBeUndefined();
		expect(
			parseReviewableArtifactEvent({
				schemaVersion: 1,
				type: "artifact.version_produced",
				version: { artifactId: "missing-fields" },
			}),
		).toBeUndefined();
	});

	it("does not truncate ledger history to a UI projection limit", () => {
		const ledger = new ReviewableArtifactLedger();
		for (let index = 0; index < 8; index += 1) {
			ledger.produceVersion({
				artifactId: `artifact-${index}`,
				digest: `digest-${index}`,
				kind: "review",
				gateKind: "acceptance",
				taskRef: `Task ${index}`,
				label: `Artifact ${index}`,
				payloadRef: { kind: "session_entries", entryIds: [`entry-${index}`] },
				producer: { id: "reviewer", kind: "subagent" },
				contextRefs: [],
				criteria: [],
				approvalRequired: false,
				createdAt: `2026-07-15T00:00:${String(index).padStart(2, "0")}.000Z`,
			});
		}
		expect(ledger.project().artifacts).toHaveLength(8);
	});
});
