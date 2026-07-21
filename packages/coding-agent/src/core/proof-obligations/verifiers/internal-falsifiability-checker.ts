import type {
	ObligationEvaluationResult,
	ObligationVerifier,
	ObligationVerifierContext,
} from "../obligation-verifier.js";

const ABSOLUTE_CERTAINTY_PATTERN =
	/\b(always|never|definitely|certainly|proved|proven)\b/i;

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

export class InternalFalsifiabilityChecker implements ObligationVerifier {
	readonly target = "internal-falsifiability-checker" as const;

	evaluate({
		claim,
		obligation,
	}: ObligationVerifierContext): ObligationEvaluationResult {
		const note = claim.falsifiabilityNote?.trim();
		if (note) {
			return buildResult({
				obligationId: obligation.id,
				obligationType: obligation.type,
				required: obligation.required,
				verifierTarget: obligation.verifierTarget,
				decision: "pass",
				rationale:
					"Claim includes an explicit falsifiability or disconfirming-path note.",
				evidenceRefs: [],
			});
		}

		if (ABSOLUTE_CERTAINTY_PATTERN.test(claim.text)) {
			return buildResult({
				obligationId: obligation.id,
				obligationType: obligation.type,
				required: obligation.required,
				verifierTarget: obligation.verifierTarget,
				decision: "fail",
				rationale:
					"Claim uses absolute certainty language without an explicit falsifiability boundary.",
				evidenceRefs: [],
			});
		}

		return buildResult({
			obligationId: obligation.id,
			obligationType: obligation.type,
			required: obligation.required,
			verifierTarget: obligation.verifierTarget,
			decision: "inconclusive",
			rationale:
				"Claim does not include an explicit falsifiability or disconfirming-path note.",
			evidenceRefs: [],
		});
	}
}
