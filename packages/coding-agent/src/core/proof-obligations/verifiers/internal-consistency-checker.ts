import type {
	ObligationEvaluationResult,
	ObligationVerifier,
	ObligationVerifierContext,
} from "../obligation-verifier.js";

const NEGATION_PREFIXES = ["not ", "no ", "never ", "cannot ", "can't "];

function normalizeClaimText(text: string): string {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9\s]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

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

function isDirectNegationPair(left: string, right: string): boolean {
	for (const prefix of NEGATION_PREFIXES) {
		if (left.startsWith(prefix) && left.slice(prefix.length) === right)
			return true;
		if (right.startsWith(prefix) && right.slice(prefix.length) === left)
			return true;
	}
	return false;
}

export class InternalConsistencyChecker implements ObligationVerifier {
	readonly target = "internal-consistency-checker" as const;

	evaluate({
		claim,
		obligation,
		acceptedClaims,
	}: ObligationVerifierContext): ObligationEvaluationResult {
		const normalizedClaim = normalizeClaimText(claim.text);
		const conflictingClaim = acceptedClaims.find(
			(acceptedClaim: (typeof acceptedClaims)[number]) => {
				if (acceptedClaim.claimId === claim.claimId) return false;
				if (acceptedClaim.status === "rejected") return false;
				const normalizedAcceptedClaim = normalizeClaimText(acceptedClaim.text);
				return (
					normalizedAcceptedClaim === normalizedClaim ||
					isDirectNegationPair(normalizedAcceptedClaim, normalizedClaim)
				);
			},
		);

		if (!conflictingClaim) {
			return buildResult({
				obligationId: obligation.id,
				obligationType: obligation.type,
				required: obligation.required,
				verifierTarget: obligation.verifierTarget,
				decision: "pass",
				rationale:
					"No direct contradiction found in accepted local structured claims.",
				evidenceRefs: [],
			});
		}

		const decision = conflictingClaim.status === "verified" ? "fail" : "warn";
		return buildResult({
			obligationId: obligation.id,
			obligationType: obligation.type,
			required: obligation.required,
			verifierTarget: obligation.verifierTarget,
			decision,
			rationale:
				decision === "fail"
					? `Claim directly conflicts with accepted verified claim ${conflictingClaim.claimId}.`
					: `Claim overlaps or conflicts with accepted claim ${conflictingClaim.claimId}; review required.`,
			evidenceRefs: [conflictingClaim.claimId],
		});
	}
}
