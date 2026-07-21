import type {
	ObligationEvaluationResult,
	ObligationVerifier,
	ObligationVerifierContext,
} from "../obligation-verifier.js";

function buildResult(
	result: Pick<
		ObligationEvaluationResult,
		| "obligationId"
		| "obligationType"
		| "required"
		| "verifierTarget"
		| "decision"
		| "rationale"
		| "evidenceRefs"
	>,
): ObligationEvaluationResult {
	return {
		...result,
		evaluatedAt: new Date().toISOString(),
	};
}

export class InternalProvenanceChecker implements ObligationVerifier {
	readonly target = "internal-provenance-checker" as const;

	evaluate({
		claim,
		obligation,
	}: ObligationVerifierContext): ObligationEvaluationResult {
		const hasEvidenceRefs = claim.evidenceRefs.length > 0;
		const hasStructuredSupport = Boolean(claim.structuredSupport?.length);

		if (hasEvidenceRefs || hasStructuredSupport) {
			return buildResult({
				obligationId: obligation.id,
				obligationType: obligation.type,
				required: obligation.required,
				verifierTarget: obligation.verifierTarget,
				decision: "pass",
				rationale:
					"Claim includes explicit evidence references or structured support.",
				evidenceRefs: claim.evidenceRefs.map((ref: { id: string }) => ref.id),
			});
		}

		return buildResult({
			obligationId: obligation.id,
			obligationType: obligation.type,
			required: obligation.required,
			verifierTarget: obligation.verifierTarget,
			decision: "inconclusive",
			rationale:
				"Claim is missing explicit evidence references and structured support.",
			evidenceRefs: [],
		});
	}
}
