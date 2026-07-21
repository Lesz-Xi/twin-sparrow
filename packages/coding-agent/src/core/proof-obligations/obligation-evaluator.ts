import type { ClaimEpistemicStatus } from "../claim-status.js";
import {
	canClaimReachVerified,
	deriveClaimMemoryDecision,
} from "../claim-status.js";
import type {
	ObligationEvaluationResult,
	ObligationType,
	ProofCompilationResult,
	ProofEvaluationResult,
	RuntimeClaimState,
} from "./obligation-verifier.js";
import {
	type EvaluationDecision,
	isFailDecision,
	isUnresolvedDecision,
} from "./verification-status.js";
import type { VerifierRegistry } from "./verifier-registry.js";

interface EvaluationAggregate {
	passedRequired: number;
	failedRequired: number;
	warnedRequired: number;
	inconclusiveRequired: number;
	blockedBy: ObligationType[];
	unresolvedBy: ObligationType[];
	verifierSummary: Partial<Record<string, EvaluationDecision>>;
}

export interface EvaluateProofCompilationOptions {
	priorStatus?: ClaimEpistemicStatus;
	acceptedClaims?: ReadonlyArray<
		Pick<RuntimeClaimState, "claimId" | "text" | "status" | "kind" | "domain">
	>;
}

function getTransitionReason(
	nextStatus: ClaimEpistemicStatus,
	aggregate: EvaluationAggregate,
): string {
	if (aggregate.blockedBy.length > 0) {
		return `Required obligations failed: ${aggregate.blockedBy.join(", ")}.`;
	}
	if (aggregate.unresolvedBy.length > 0) {
		return `Required obligations remain unresolved: ${aggregate.unresolvedBy.join(", ")}.`;
	}
	if (nextStatus === "verified") {
		return "All required obligations passed, including the declared authoritative verifier.";
	}
	if (nextStatus === "derived") {
		return "All required local obligations passed within the current status ceiling.";
	}
	if (nextStatus === "constrained") {
		return "Provenance and consistency passed, but stronger support remains pending.";
	}
	return "Claim remains in generated state pending required local checks.";
}

function aggregateResults(
	results: readonly ObligationEvaluationResult[],
): EvaluationAggregate {
	const aggregate: EvaluationAggregate = {
		passedRequired: 0,
		failedRequired: 0,
		warnedRequired: 0,
		inconclusiveRequired: 0,
		blockedBy: [],
		unresolvedBy: [],
		verifierSummary: {},
	};

	for (const result of results) {
		aggregate.verifierSummary[result.verifierTarget] = result.decision;
		if (!result.required) {
			continue;
		}
		if (result.decision === "pass") {
			aggregate.passedRequired += 1;
			continue;
		}
		if (result.decision === "warn") {
			aggregate.warnedRequired += 1;
		}
		if (result.decision === "inconclusive" || result.decision === "pending") {
			aggregate.inconclusiveRequired += 1;
		}
		if (isFailDecision(result.decision)) {
			aggregate.failedRequired += 1;
			aggregate.blockedBy.push(result.obligationType);
			continue;
		}
		if (isUnresolvedDecision(result.decision)) {
			aggregate.unresolvedBy.push(result.obligationType);
		}
	}

	return aggregate;
}

function determineNextStatus(
	compilation: ProofCompilationResult,
	aggregate: EvaluationAggregate,
): ClaimEpistemicStatus {
	if (aggregate.blockedBy.length > 0) {
		return "rejected";
	}
	if (aggregate.unresolvedBy.length > 0) {
		return "inconclusive";
	}

	const provenancePassed = compilation.obligations.some(
		(obligation) => obligation.type === "provenance",
	)
		? !aggregate.blockedBy.includes("provenance") &&
			!aggregate.unresolvedBy.includes("provenance")
		: false;
	const consistencyPassed = compilation.obligations.some(
		(obligation) => obligation.type === "consistency",
	)
		? !aggregate.blockedBy.includes("consistency") &&
			!aggregate.unresolvedBy.includes("consistency")
		: false;
	if (!provenancePassed || !consistencyPassed) {
		return "generated";
	}

	const hasAuthoritativePass = compilation.obligations.some(
		(obligation) =>
			obligation.authoritative &&
			aggregate.verifierSummary[obligation.verifierTarget] === "pass",
	);
	if (
		canClaimReachVerified({
			authoritativeVerifier: compilation.claim.authoritativeVerifier,
		}) &&
		hasAuthoritativePass
	) {
		return "verified";
	}
	if (compilation.maxStatusCeiling === "verified" && !hasAuthoritativePass) {
		return "derived";
	}
	return compilation.maxStatusCeiling === "derived" ? "derived" : "constrained";
}

export class ObligationEvaluator {
	constructor(private readonly registry: VerifierRegistry) {}

	async evaluate(
		compilation: ProofCompilationResult,
		options: EvaluateProofCompilationOptions = {},
	): Promise<ProofEvaluationResult> {
		const priorStatus = options.priorStatus ?? "generated";
		const acceptedClaims = options.acceptedClaims ?? [];
		const obligationResults: ObligationEvaluationResult[] = [];

		for (const obligation of compilation.obligations) {
			const verifier = this.registry.get(obligation.verifierTarget);
			if (!verifier) {
				obligationResults.push({
					obligationId: obligation.id,
					obligationType: obligation.type,
					required: obligation.required,
					verifierTarget: obligation.verifierTarget,
					decision: "inconclusive",
					rationale: `No verifier registered for target ${obligation.verifierTarget}.`,
					evidenceRefs: [],
					evaluatedAt: new Date().toISOString(),
				});
				continue;
			}

			obligationResults.push(
				await verifier.evaluate({
					claim: compilation.claim,
					obligation,
					compilation,
					priorStatus,
					acceptedClaims,
				}),
			);
		}

		const aggregate = aggregateResults(obligationResults);
		const nextStatus = determineNextStatus(compilation, aggregate);
		const memoryDecision = deriveClaimMemoryDecision(
			nextStatus,
			compilation.claim.memoryOverride,
		);
		const evaluatedAt = new Date().toISOString();
		const reason = getTransitionReason(nextStatus, aggregate);

		return {
			claimId: compilation.claim.claimId,
			priorStatus,
			nextStatus,
			transition: {
				from: priorStatus,
				to: nextStatus,
				reason,
			},
			obligationResults,
			passedRequired: aggregate.passedRequired,
			failedRequired: aggregate.failedRequired,
			warnedRequired: aggregate.warnedRequired,
			inconclusiveRequired: aggregate.inconclusiveRequired,
			blockedBy: aggregate.blockedBy,
			unresolvedBy: aggregate.unresolvedBy,
			verifierSummary: aggregate.verifierSummary,
			evaluatedAt,
			notes: [...compilation.notes],
			memoryDecision,
		};
	}
}
