import type {
	ArtifactApproval,
	ArtifactCriterion,
	ArtifactCriterionResult,
	ArtifactEvaluation,
	ArtifactEvaluatorRelationship,
	ArtifactGateDecision,
	ReviewableArtifactVersion,
} from "./types.js";

const ACCEPTING_APPROVALS = new Set(["approved", "approved_with_notes"]);
const BLOCKING_APPROVALS = new Set(["revise", "rejected"]);

function relationshipCanSatisfyCriterion(
	criterion: ArtifactCriterion,
	relationship: ArtifactEvaluatorRelationship,
): boolean {
	if (criterion.requiresIndependentEvaluation && relationship === "self") {
		return false;
	}
	const accepted = criterion.acceptedRelationships;
	return !accepted || accepted.length === 0 || accepted.includes(relationship);
}

function matchingCriterionResults(
	criterion: ArtifactCriterion,
	evaluations: readonly ArtifactEvaluation[],
): readonly {
	readonly evaluation: ArtifactEvaluation;
	readonly result: ArtifactCriterionResult;
}[] {
	const matches: Array<{
		evaluation: ArtifactEvaluation;
		result: ArtifactCriterionResult;
	}> = [];
	for (const evaluation of evaluations) {
		if (
			!relationshipCanSatisfyCriterion(
				criterion,
				evaluation.evaluator.relationship,
			)
		) {
			continue;
		}
		for (const result of evaluation.criterionResults) {
			if (result.criterionId === criterion.id) {
				matches.push({ evaluation, result });
			}
		}
	}
	return matches;
}

export function deriveArtifactGateDecision(
	currentVersion: ReviewableArtifactVersion,
	allEvaluations: readonly ArtifactEvaluation[],
	allApprovals: readonly ArtifactApproval[],
): ArtifactGateDecision {
	const matchingEvaluations = allEvaluations.filter(
		(evaluation) => evaluation.artifactDigest === currentVersion.digest,
	);
	const matchingApprovals = allApprovals.filter(
		(approval) => approval.artifactDigest === currentVersion.digest,
	);
	const staleEvaluationIds = allEvaluations
		.filter((evaluation) => evaluation.artifactDigest !== currentVersion.digest)
		.map((evaluation) => evaluation.id);
	const staleApprovalIds = allApprovals
		.filter((approval) => approval.artifactDigest !== currentVersion.digest)
		.map((approval) => approval.id);

	const reasons: string[] = [];
	const satisfiedCriteria: string[] = [];
	const unresolvedCriteria: string[] = [];
	let blocked = false;

	for (const criterion of currentVersion.criteria) {
		if (!criterion.required) {
			continue;
		}
		const results = [
			...matchingCriterionResults(criterion, matchingEvaluations),
		].sort((left, right) =>
			left.evaluation.createdAt.localeCompare(right.evaluation.createdAt),
		);
		const latest = results.at(-1);
		const hasFailure = latest?.result.status === "fail";
		const hasPass =
			latest?.result.status === "pass" && latest.result.evidenceRefs.length > 0;
		if (hasFailure) {
			blocked = true;
			reasons.push(`Required criterion failed: ${criterion.label}.`);
			unresolvedCriteria.push(criterion.id);
			continue;
		}
		if (hasPass) {
			satisfiedCriteria.push(criterion.id);
			continue;
		}
		unresolvedCriteria.push(criterion.id);
		reasons.push(`Required criterion unresolved: ${criterion.label}.`);
	}

	const latestUnscopedEvaluation = matchingEvaluations
		.filter((evaluation) => evaluation.criterionResults.length === 0)
		.sort((left, right) => left.createdAt.localeCompare(right.createdAt))
		.at(-1);
	if (
		latestUnscopedEvaluation?.verdict === "fail" ||
		latestUnscopedEvaluation?.verdict === "needs_revision"
	) {
		blocked = true;
		reasons.push("The latest unscoped evaluation blocks the current version.");
	}

	if (currentVersion.approvalRequired) {
		if (
			matchingApprovals.some((approval) =>
				BLOCKING_APPROVALS.has(approval.decision),
			)
		) {
			blocked = true;
			reasons.push(
				"The current artifact version was rejected or returned for revision.",
			);
		} else if (
			!matchingApprovals.some((approval) =>
				ACCEPTING_APPROVALS.has(approval.decision),
			)
		) {
			reasons.push(
				"Human approval is required for the current artifact version.",
			);
		}
	}

	let state: ArtifactGateDecision["state"];
	if (blocked) {
		state = "blocked";
	} else if (
		unresolvedCriteria.length === 0 &&
		(!currentVersion.approvalRequired ||
			matchingApprovals.some((approval) =>
				ACCEPTING_APPROVALS.has(approval.decision),
			))
	) {
		state = "ready";
		reasons.push(
			currentVersion.gateKind === "execution"
				? "Execution requirements are satisfied for this exact artifact version."
				: "Acceptance requirements are satisfied for this exact artifact version.",
		);
	} else if (
		(staleEvaluationIds.length > 0 || staleApprovalIds.length > 0) &&
		matchingEvaluations.length === 0 &&
		matchingApprovals.length === 0
	) {
		state = "stale";
		reasons.push("Prior judgments target an older artifact digest.");
	} else {
		state = "locked";
	}

	return {
		artifactId: currentVersion.artifactId,
		artifactDigest: currentVersion.digest,
		gateKind: currentVersion.gateKind,
		state,
		reasons,
		satisfiedCriteria,
		unresolvedCriteria,
		staleEvaluationIds,
		staleApprovalIds,
	};
}
