import {
	CLAIM_EPISTEMIC_STATUSES,
	type ClaimEpistemicStatus,
	type ClaimMemoryScope,
} from "../claim-status.js";
import type {
	ClaimDomain,
	ClaimKind,
	RuntimeClaimState,
} from "./obligation-verifier.js";

const CLAIM_MEMORY_SCOPES = [
	"none",
	"session",
	"durable",
] as const satisfies readonly ClaimMemoryScope[];
const CLAIM_KINDS = [
	"assertion",
	"hypothesis",
	"theorem_candidate",
	"intervention",
] as const satisfies readonly ClaimKind[];
const CLAIM_DOMAINS = [
	"general",
	"formal",
	"causal",
	"scientific",
] as const satisfies readonly ClaimDomain[];

export interface RuntimeClaimQuery {
	status?: ClaimEpistemicStatus;
	memoryScope?: ClaimMemoryScope;
	kind?: ClaimKind;
	domain?: ClaimDomain;
	memoryEligible?: boolean;
	unresolvedOnly?: boolean;
	blockedOnly?: boolean;
	limit?: number;
}

export function isClaimEpistemicStatus(
	value: string,
): value is ClaimEpistemicStatus {
	return (CLAIM_EPISTEMIC_STATUSES as readonly string[]).includes(value);
}

export function isClaimMemoryScope(value: string): value is ClaimMemoryScope {
	return (CLAIM_MEMORY_SCOPES as readonly string[]).includes(value);
}

export function isClaimKind(value: string): value is ClaimKind {
	return (CLAIM_KINDS as readonly string[]).includes(value);
}

export function isClaimDomain(value: string): value is ClaimDomain {
	return (CLAIM_DOMAINS as readonly string[]).includes(value);
}

export function queryRuntimeClaims(
	runtimeClaims: readonly RuntimeClaimState[],
	query: RuntimeClaimQuery = {},
): RuntimeClaimState[] {
	const filtered = runtimeClaims.filter((claim) => {
		if (query.status && claim.status !== query.status) {
			return false;
		}
		if (query.memoryScope && claim.memoryScope !== query.memoryScope) {
			return false;
		}
		if (query.kind && claim.kind !== query.kind) {
			return false;
		}
		if (query.domain && claim.domain !== query.domain) {
			return false;
		}
		if (
			query.memoryEligible !== undefined &&
			claim.memoryEligible !== query.memoryEligible
		) {
			return false;
		}
		if (query.unresolvedOnly && claim.unresolvedBy.length === 0) {
			return false;
		}
		if (query.blockedOnly && claim.blockedBy.length === 0) {
			return false;
		}
		return true;
	});

	const sorted = filtered.sort((left, right) => {
		if (left.updatedAt !== right.updatedAt) {
			return right.updatedAt.localeCompare(left.updatedAt);
		}
		return left.claimId.localeCompare(right.claimId);
	});

	if (query.limit !== undefined) {
		return sorted.slice(0, query.limit);
	}

	return sorted;
}
