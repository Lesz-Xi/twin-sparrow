export const CLAIM_EPISTEMIC_STATUSES = [
	"generated",
	"constrained",
	"derived",
	"verified",
	"rejected",
	"inconclusive",
] as const;

export type ClaimEpistemicStatus = (typeof CLAIM_EPISTEMIC_STATUSES)[number];
export type ClaimMemoryScope = "none" | "session" | "durable";

export interface ClaimVerificationAuthority {
	name: string;
	target: string;
}

export interface ClaimVerificationEligibilityInput {
	authoritativeVerifier?: ClaimVerificationAuthority;
}

export interface ClaimMemoryOverride {
	requestedScope: ClaimMemoryScope;
	reason: string;
	operatorId?: string;
}

export interface ClaimMemoryDecision {
	eligible: boolean;
	scope: ClaimMemoryScope;
	rationale: string;
	overridden: boolean;
	overrideReason?: string;
}

const MEMORY_SCOPE_RANK: Record<ClaimMemoryScope, number> = {
	none: 0,
	session: 1,
	durable: 2,
};

export function canClaimReachVerified(
	input: ClaimVerificationEligibilityInput,
): boolean {
	return Boolean(
		input.authoritativeVerifier?.target && input.authoritativeVerifier.name,
	);
}

export function getClaimStatusCeiling(
	input: ClaimVerificationEligibilityInput,
): ClaimEpistemicStatus {
	return canClaimReachVerified(input) ? "verified" : "derived";
}

export function isClaimStatusTerminal(status: ClaimEpistemicStatus): boolean {
	return status === "verified" || status === "rejected";
}

export function compareMemoryScope(
	left: ClaimMemoryScope,
	right: ClaimMemoryScope,
): number {
	return MEMORY_SCOPE_RANK[left] - MEMORY_SCOPE_RANK[right];
}

export function getDefaultMemoryScopeForStatus(
	status: ClaimEpistemicStatus,
): ClaimMemoryScope {
	switch (status) {
		case "verified":
			return "durable";
		case "derived":
		case "constrained":
		case "inconclusive":
			return "session";
		default:
			return "none";
	}
}

export function deriveClaimMemoryDecision(
	status: ClaimEpistemicStatus,
	override?: ClaimMemoryOverride,
): ClaimMemoryDecision {
	const defaultScope = getDefaultMemoryScopeForStatus(status);
	if (!override) {
		return {
			eligible: defaultScope !== "none",
			scope: defaultScope,
			rationale: `Default memory scope for ${status} claims is ${defaultScope}.`,
			overridden: false,
		};
	}

	if (compareMemoryScope(override.requestedScope, defaultScope) <= 0) {
		return {
			eligible: override.requestedScope !== "none",
			scope: override.requestedScope,
			rationale: `Memory scope set to ${override.requestedScope} by explicit override within status policy.`,
			overridden: true,
			overrideReason: override.reason,
		};
	}

	return {
		eligible: defaultScope !== "none",
		scope: defaultScope,
		rationale: `Requested memory override to ${override.requestedScope} exceeds the default ${defaultScope} ceiling for ${status} claims.`,
		overridden: true,
		overrideReason: override.reason,
	};
}
