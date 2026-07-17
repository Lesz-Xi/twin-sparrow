import {
	projectReviewableArtifact,
	type ReviewableArtifactState,
} from "../reviewable-artifacts/index.js";
import type {
	AdmissionStatus,
	ApprovalState,
	ArtifactGateSignal,
	ArtifactReviewSummary,
	OperationVerificationSummary,
} from "./types.js";

function artifactType(
	kind: ReviewableArtifactState["currentVersion"]["kind"],
): ArtifactReviewSummary["artifactType"] {
	switch (kind) {
		case "code_change":
			return "diff";
		case "plan":
			return "plan";
		case "spec":
			return "spec";
		case "review":
		case "research":
			return "review";
	}
}

function admissionStatus(
	state: ReviewableArtifactState["gate"]["state"],
): AdmissionStatus {
	switch (state) {
		case "ready":
			return "verified";
		case "blocked":
			return "blocked";
		case "stale":
			return "stale";
		case "locked":
			return "requires_approval";
	}
}

function approvalState(state: ReviewableArtifactState): ApprovalState {
	const currentApproval = [...state.approvals]
		.reverse()
		.find(
			(approval) => approval.artifactDigest === state.currentVersion.digest,
		);
	if (!currentApproval) {
		return state.currentVersion.approvalRequired ? "required" : "not_required";
	}
	switch (currentApproval.decision) {
		case "approved":
			return "approved";
		case "approved_with_notes":
			return "approved_with_notes";
		case "revise":
			return "required";
		case "rejected":
			return "rejected";
	}
}

export function reviewableArtifactToAdmissionSummary(
	state: ReviewableArtifactState,
): ArtifactReviewSummary {
	const projection = projectReviewableArtifact(state);
	return {
		id: projection.id,
		artifactType: artifactType(projection.kind),
		label: projection.label,
		source: "reviewable-artifact.ledger",
		approvalState: approvalState(state),
		status: admissionStatus(projection.gateState),
		lifecycle: "produced",
		detail: projection.reasons.join(" "),
		actionGate: projection.gateState === "ready" ? "unlocked" : "locked",
		actionGateReason: projection.reasons.join(" "),
		version: projection.version,
		digest: projection.digest,
		producer: projection.producer,
		evaluationState: projection.evaluationState,
		gateState: projection.gateState,
		unresolvedCriteria: projection.unresolvedCriteria,
		staleJudgmentCount: projection.staleJudgmentCount,
	};
}

/**
 * Ambient gate signal for the continuity ribbon — reuses the same gate-state
 * mapping as reviewableArtifactToAdmissionSummary rather than re-deriving it.
 */
export function reviewableArtifactToGateSignal(
	state: ReviewableArtifactState,
): ArtifactGateSignal {
	const summary = reviewableArtifactToAdmissionSummary(state);
	return {
		artifactId: summary.id,
		label: summary.label,
		gateState: summary.gateState ?? "locked",
		status: summary.status,
		reason: summary.actionGateReason?.trim() || undefined,
		staleJudgmentCount: summary.staleJudgmentCount ?? 0,
	};
}

export function reviewableArtifactsToAdmissionSummaries(
	states: readonly ReviewableArtifactState[],
	limit = 6,
): readonly ArtifactReviewSummary[] {
	return states
		.slice(0, Math.max(0, limit))
		.map(reviewableArtifactToAdmissionSummary);
}

export function reviewableArtifactsToOperationRows(
	states: readonly ReviewableArtifactState[],
	limit = 6,
): readonly OperationVerificationSummary[] {
	const rows: OperationVerificationSummary[] = [];
	for (const state of states) {
		for (const criterion of state.currentVersion.criteria) {
			if (rows.length >= limit) return rows;
			const satisfied = state.gate.satisfiedCriteria.includes(criterion.id);
			const currentEvaluation = [...state.evaluations]
				.reverse()
				.find(
					(evaluation) =>
						evaluation.artifactDigest === state.currentVersion.digest &&
						evaluation.criterionResults.some(
							(result) => result.criterionId === criterion.id,
						),
				);
			const evidenceRef = currentEvaluation?.criterionResults
				.find((result) => result.criterionId === criterion.id)
				?.evidenceRefs.at(0)?.id;
			rows.push({
				id: `artifact-criterion:${state.currentVersion.artifactId}:${state.currentVersion.digest}:${criterion.id}`,
				label: criterion.label,
				status: satisfied
					? "verified"
					: state.gate.state === "blocked"
						? "blocked"
						: state.gate.state === "stale"
							? "stale"
							: "requires_approval",
				detail: `${state.currentVersion.kind} v${state.currentVersion.version} · ${state.currentVersion.digest.slice(0, 8)}`,
				artifactId: state.currentVersion.artifactId,
				artifactDigest: state.currentVersion.digest,
				criterionId: criterion.id,
				...(evidenceRef ? { evidenceRef, evidenceState: "addressable" } : {}),
			});
		}
	}
	return rows;
}
