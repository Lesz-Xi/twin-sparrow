import type { ClaimEpistemicStatus } from "../claim-status.js";
import { ObligationEvaluator } from "./obligation-evaluator.js";
import type { RuntimeClaimState } from "./obligation-verifier.js";
import { compileProofObligations } from "./proof-obligation-compiler.js";
import type { ClaimCandidate } from "./types.js";
import { VerifierRegistry } from "./verifier-registry.js";
import { InternalConsistencyChecker } from "./verifiers/internal-consistency-checker.js";
import { InternalFalsifiabilityChecker } from "./verifiers/internal-falsifiability-checker.js";
import { InternalMemoryPolicyVerifier } from "./verifiers/internal-memory-policy-verifier.js";
import { InternalProvenanceChecker } from "./verifiers/internal-provenance-checker.js";

export interface EvaluateRuntimeClaimOptions {
	priorStatus?: ClaimEpistemicStatus;
	acceptedClaims?: ReadonlyArray<
		Pick<RuntimeClaimState, "claimId" | "text" | "status" | "kind" | "domain">
	>;
	registry?: VerifierRegistry;
	now?: string;
}

export interface EvaluateRuntimeClaimResult {
	runtimeClaimState: RuntimeClaimState;
	compilation: ReturnType<typeof compileProofObligations>;
	evaluation: Awaited<ReturnType<ObligationEvaluator["evaluate"]>>;
}

export function createDefaultVerifierRegistry(): VerifierRegistry {
	return new VerifierRegistry().registerMany([
		new InternalProvenanceChecker(),
		new InternalConsistencyChecker(),
		new InternalMemoryPolicyVerifier(),
		new InternalFalsifiabilityChecker(),
	]);
}

export async function evaluateRuntimeClaim(
	claim: ClaimCandidate,
	options: EvaluateRuntimeClaimOptions = {},
): Promise<EvaluateRuntimeClaimResult> {
	const compilation = compileProofObligations(claim);
	const registry = options.registry ?? createDefaultVerifierRegistry();
	const evaluator = new ObligationEvaluator(registry);
	const evaluation = await evaluator.evaluate(compilation, {
		priorStatus: options.priorStatus,
		acceptedClaims: options.acceptedClaims,
	});
	const now = options.now ?? new Date().toISOString();
	const createdAt = claim.createdAt ?? now;
	const memoryDecision = evaluation.memoryDecision;
	if (!memoryDecision) {
		throw new Error("Memory decision must exist after proof evaluation.");
	}

	return {
		compilation,
		evaluation,
		runtimeClaimState: {
			claimId: claim.claimId,
			text: claim.text,
			domain: claim.domain,
			kind: claim.kind,
			status: evaluation.nextStatus,
			statusReason: evaluation.transition.reason,
			obligations: compilation.obligations,
			obligationResults: evaluation.obligationResults,
			blockedBy: evaluation.blockedBy,
			unresolvedBy: evaluation.unresolvedBy,
			memoryEligible: memoryDecision.eligible,
			memoryScope: memoryDecision.scope,
			createdAt,
			updatedAt: now,
		},
	};
}
