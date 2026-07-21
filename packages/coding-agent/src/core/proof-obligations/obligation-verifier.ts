import type {
	ClaimEpistemicStatus,
	ClaimMemoryDecision,
} from "../claim-status.js";
import type { EvaluationDecision } from "./verification-status.js";

export type ClaimDomain = "general" | "formal" | "causal" | "scientific";
export type ClaimKind =
	| "assertion"
	| "hypothesis"
	| "theorem_candidate"
	| "intervention";
export type ObligationType =
	| "provenance"
	| "consistency"
	| "memory_commit_policy"
	| "falsifiability"
	| "formalization"
	| "certificate";
export type VerifierTarget =
	| "internal-provenance-checker"
	| "internal-consistency-checker"
	| "internal-memory-policy-verifier"
	| "internal-falsifiability-checker"
	| "formal-proof-checker"
	| "authoritative-domain-verifier";

export interface ClaimEvidenceRef {
	id: string;
	type: "message" | "tool" | "file" | "note" | "url";
	description: string;
}

export interface ClaimMemoryOverride {
	requestedScope: "none" | "session" | "durable";
	reason: string;
	operatorId?: string;
}

export interface ClaimCandidate {
	claimId: string;
	text: string;
	domain: ClaimDomain;
	kind: ClaimKind;
	evidenceRefs: ClaimEvidenceRef[];
	structuredSupport?: string[];
	falsifiabilityNote?: string;
	authoritativeVerifier?: {
		name: string;
		target: VerifierTarget;
	};
	memoryOverride?: ClaimMemoryOverride;
	metadata?: Record<string, string>;
	createdAt?: string;
}

export interface ProofObligation {
	id: string;
	type: ObligationType;
	required: boolean;
	verifierTarget: VerifierTarget;
	description: string;
	authoritative?: boolean;
}

export interface ObligationEvaluationResult {
	obligationId: string;
	obligationType: ObligationType;
	required: boolean;
	verifierTarget: VerifierTarget;
	decision: EvaluationDecision;
	rationale: string;
	evidenceRefs: string[];
	evaluatedAt: string;
}

export interface ClaimStatusTransition {
	from: ClaimEpistemicStatus;
	to: ClaimEpistemicStatus;
	reason: string;
}

export interface ProofCompilationResult {
	claim: ClaimCandidate;
	obligations: ProofObligation[];
	maxStatusCeiling: ClaimEpistemicStatus;
	notes: string[];
}

export interface ProofEvaluationResult {
	claimId: string;
	priorStatus: ClaimEpistemicStatus;
	nextStatus: ClaimEpistemicStatus;
	transition: ClaimStatusTransition;
	obligationResults: ObligationEvaluationResult[];
	passedRequired: number;
	failedRequired: number;
	warnedRequired: number;
	inconclusiveRequired: number;
	blockedBy: ObligationType[];
	unresolvedBy: ObligationType[];
	verifierSummary: Partial<Record<VerifierTarget, EvaluationDecision>>;
	evaluatedAt: string;
	notes: string[];
	memoryDecision?: ClaimMemoryDecision;
}

export interface RuntimeClaimState {
	claimId: string;
	text: string;
	domain: ClaimDomain;
	kind: ClaimKind;
	status: ClaimEpistemicStatus;
	statusReason: string;
	obligations: ProofObligation[];
	obligationResults: ObligationEvaluationResult[];
	blockedBy: ObligationType[];
	unresolvedBy: ObligationType[];
	memoryEligible: boolean;
	memoryScope: "none" | "session" | "durable";
	createdAt: string;
	updatedAt: string;
}

export interface TuiClaimRenderModel {
	claimId: string;
	label: string;
	status: ClaimEpistemicStatus;
	statusReason: string;
	blockedBy: ObligationType[];
	unresolvedBy: ObligationType[];
	unresolvedCount: number;
	memoryEligible: boolean;
	memoryScope: "none" | "session" | "durable";
}

export interface ObligationVerifierContext {
	claim: ClaimCandidate;
	obligation: ProofObligation;
	compilation: ProofCompilationResult;
	priorStatus: ClaimEpistemicStatus;
	acceptedClaims: ReadonlyArray<
		Pick<RuntimeClaimState, "claimId" | "text" | "status" | "kind" | "domain">
	>;
}

export interface ObligationVerifier {
	readonly target: VerifierTarget;
	evaluate(
		context: ObligationVerifierContext,
	): Promise<ObligationEvaluationResult> | ObligationEvaluationResult;
}
