import { getClaimStatusCeiling } from "../claim-status.js";
import type {
	ClaimCandidate,
	ObligationType,
	ProofCompilationResult,
	ProofObligation,
	VerifierTarget,
} from "./obligation-verifier.js";

function createObligation(
	claim: ClaimCandidate,
	type: ObligationType,
	required: boolean,
	verifierTarget: VerifierTarget,
	description: string,
	authoritative = false,
): ProofObligation {
	return {
		id: `${claim.claimId}:${type}`,
		type,
		required,
		verifierTarget,
		description,
		authoritative,
	};
}

export function compileProofObligations(
	claim: ClaimCandidate,
): ProofCompilationResult {
	const obligations: ProofObligation[] = [
		createObligation(
			claim,
			"provenance",
			true,
			"internal-provenance-checker",
			"Claim must carry explicit evidence references or structured support.",
		),
		createObligation(
			claim,
			"consistency",
			true,
			"internal-consistency-checker",
			"Claim must not directly conflict with accepted local structured claims.",
		),
		createObligation(
			claim,
			"memory_commit_policy",
			true,
			"internal-memory-policy-verifier",
			"Claim memory scope must remain status-derived unless an override is explicitly recorded.",
		),
	];
	const notes: string[] = [];

	if (claim.kind === "hypothesis" || claim.kind === "intervention") {
		obligations.push(
			createObligation(
				claim,
				"falsifiability",
				true,
				"internal-falsifiability-checker",
				"Hypotheses and interventions must expose a disconfirming path or explicit falsifiability note.",
			),
		);
	}

	if (claim.kind === "theorem_candidate") {
		obligations.push(
			createObligation(
				claim,
				"formalization",
				true,
				"formal-proof-checker",
				"Theorem candidates require an explicit formalization or accepted formal proof artifact.",
			),
		);
		notes.push(
			"Theorem candidates remain unresolved in the local-only phase unless a formal checker is declared.",
		);
	}

	if (claim.authoritativeVerifier) {
		obligations.push(
			createObligation(
				claim,
				"certificate",
				true,
				claim.authoritativeVerifier.target,
				`Claim requires certificate pass through ${claim.authoritativeVerifier.name}.`,
				true,
			),
		);
	}

	const maxStatusCeiling = getClaimStatusCeiling({
		authoritativeVerifier: claim.authoritativeVerifier,
	});
	if (maxStatusCeiling !== "verified") {
		notes.push(
			"No declared authoritative verifier exists for this claim class; local runtime ceiling remains below verified.",
		);
	}

	return {
		claim,
		obligations,
		maxStatusCeiling,
		notes,
	};
}
