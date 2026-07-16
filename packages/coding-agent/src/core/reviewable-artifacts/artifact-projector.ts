import type {
	ArtifactApprovalDecision,
	ArtifactGateState,
	ReviewableArtifactState,
} from "./types.js";

export interface ReviewableArtifactProjection {
	readonly id: string;
	readonly label: string;
	readonly kind: ReviewableArtifactState["currentVersion"]["kind"];
	readonly version: number;
	readonly digest: string;
	readonly producer: string;
	readonly gateKind: ReviewableArtifactState["currentVersion"]["gateKind"];
	readonly gateState: ArtifactGateState;
	readonly evaluationState: "not_evaluated" | "passed" | "failed" | "mixed";
	readonly approvalDecision?: ArtifactApprovalDecision;
	readonly unresolvedCriteria: readonly string[];
	readonly reasons: readonly string[];
	readonly staleJudgmentCount: number;
}

export function projectReviewableArtifact(
	state: ReviewableArtifactState,
): ReviewableArtifactProjection {
	const currentEvaluations = state.evaluations.filter(
		(evaluation) => evaluation.artifactDigest === state.currentVersion.digest,
	);
	const hasPass = currentEvaluations.some(
		(evaluation) => evaluation.verdict === "pass",
	);
	const hasFailure = currentEvaluations.some(
		(evaluation) =>
			evaluation.verdict === "fail" || evaluation.verdict === "needs_revision",
	);
	const evaluationState =
		currentEvaluations.length === 0
			? "not_evaluated"
			: hasPass && hasFailure
				? "mixed"
				: hasFailure
					? "failed"
					: "passed";
	const approvalDecision = [...state.approvals]
		.reverse()
		.find(
			(approval) => approval.artifactDigest === state.currentVersion.digest,
		)?.decision;
	return {
		id: state.currentVersion.artifactId,
		label: state.currentVersion.label,
		kind: state.currentVersion.kind,
		version: state.currentVersion.version,
		digest: state.currentVersion.digest,
		producer: state.currentVersion.producer.role
			? `${state.currentVersion.producer.id} (${state.currentVersion.producer.role})`
			: state.currentVersion.producer.id,
		gateKind: state.currentVersion.gateKind,
		gateState: state.gate.state,
		evaluationState,
		...(approvalDecision ? { approvalDecision } : {}),
		unresolvedCriteria: state.gate.unresolvedCriteria,
		reasons: state.gate.reasons,
		staleJudgmentCount:
			state.gate.staleEvaluationIds.length + state.gate.staleApprovalIds.length,
	};
}

export function projectReviewableArtifacts(
	states: readonly ReviewableArtifactState[],
	limit?: number,
): readonly ReviewableArtifactProjection[] {
	const projected = states.map(projectReviewableArtifact);
	return limit === undefined
		? projected
		: projected.slice(0, Math.max(0, limit));
}
