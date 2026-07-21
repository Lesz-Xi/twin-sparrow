import {
	compareMemoryScope,
	getDefaultMemoryScopeForStatus,
} from "../../claim-status.js";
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

export class InternalMemoryPolicyVerifier implements ObligationVerifier {
	readonly target = "internal-memory-policy-verifier" as const;

	evaluate({
		claim,
		obligation,
		priorStatus,
	}: ObligationVerifierContext): ObligationEvaluationResult {
		const defaultScope = getDefaultMemoryScopeForStatus(priorStatus);
		const override = claim.memoryOverride;
		if (!override) {
			return buildResult({
				obligationId: obligation.id,
				obligationType: obligation.type,
				required: obligation.required,
				verifierTarget: obligation.verifierTarget,
				decision: "pass",
				rationale: `No explicit memory override requested; default ${defaultScope} policy remains in force.`,
				evidenceRefs: [],
			});
		}

		if (!override.reason.trim()) {
			return buildResult({
				obligationId: obligation.id,
				obligationType: obligation.type,
				required: obligation.required,
				verifierTarget: obligation.verifierTarget,
				decision: "inconclusive",
				rationale: "Memory override request is missing an explicit reason.",
				evidenceRefs: [],
			});
		}

		const widening =
			compareMemoryScope(override.requestedScope, defaultScope) > 0;
		return buildResult({
			obligationId: obligation.id,
			obligationType: obligation.type,
			required: obligation.required,
			verifierTarget: obligation.verifierTarget,
			decision: widening ? "warn" : "pass",
			rationale: widening
				? `Override requests wider memory scope (${override.requestedScope}) than the default ${defaultScope} ceiling for the prior status.`
				: `Override remains within the default ${defaultScope} memory ceiling.`,
			evidenceRefs: [],
		});
	}
}
