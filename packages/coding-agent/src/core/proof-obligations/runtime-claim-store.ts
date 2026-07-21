import type { CustomMessage } from "../messages.js";
import type {
	ClaimDomain,
	ClaimKind,
	RuntimeClaimState,
} from "./obligation-verifier.js";

export type ProofObligationEvaluationDetails = {
	claimId: string;
	text: string;
	kind: ClaimKind;
	domain: ClaimDomain;
	status: RuntimeClaimState["status"];
	statusReason: string;
	blockedBy: RuntimeClaimState["blockedBy"];
	unresolvedBy: RuntimeClaimState["unresolvedBy"];
	memoryEligible: boolean;
	memoryScope: RuntimeClaimState["memoryScope"];
	createdAt: string;
	updatedAt: string;
};

export function isProofObligationEvaluationDetails(
	details: unknown,
): details is ProofObligationEvaluationDetails {
	if (!details || typeof details !== "object") {
		return false;
	}

	const candidate = details as Record<string, unknown>;
	return (
		typeof candidate.claimId === "string" &&
		typeof candidate.text === "string" &&
		typeof candidate.kind === "string" &&
		typeof candidate.domain === "string" &&
		typeof candidate.status === "string" &&
		typeof candidate.statusReason === "string" &&
		Array.isArray(candidate.blockedBy) &&
		Array.isArray(candidate.unresolvedBy) &&
		typeof candidate.memoryEligible === "boolean" &&
		typeof candidate.memoryScope === "string" &&
		typeof candidate.createdAt === "string" &&
		typeof candidate.updatedAt === "string"
	);
}

export function toProofObligationEvaluationDetails(
	runtimeClaimState: RuntimeClaimState,
): ProofObligationEvaluationDetails {
	return {
		claimId: runtimeClaimState.claimId,
		text: runtimeClaimState.text,
		kind: runtimeClaimState.kind,
		domain: runtimeClaimState.domain,
		status: runtimeClaimState.status,
		statusReason: runtimeClaimState.statusReason,
		blockedBy: runtimeClaimState.blockedBy,
		unresolvedBy: runtimeClaimState.unresolvedBy,
		memoryEligible: runtimeClaimState.memoryEligible,
		memoryScope: runtimeClaimState.memoryScope,
		createdAt: runtimeClaimState.createdAt,
		updatedAt: runtimeClaimState.updatedAt,
	};
}

export function toStoredRuntimeClaimState(
	details: ProofObligationEvaluationDetails,
): RuntimeClaimState {
	return {
		claimId: details.claimId,
		text: details.text,
		domain: details.domain,
		kind: details.kind,
		status: details.status,
		statusReason: details.statusReason,
		obligations: [],
		obligationResults: [],
		blockedBy: details.blockedBy,
		unresolvedBy: details.unresolvedBy,
		memoryEligible: details.memoryEligible,
		memoryScope: details.memoryScope,
		createdAt: details.createdAt,
		updatedAt: details.updatedAt,
	};
}

export const PROOF_OBLIGATION_EVALUATION_CUSTOM_TYPE =
	"proof-obligation-evaluation";

export class RuntimeClaimStore {
	private readonly claims = new Map<string, RuntimeClaimState>();

	clear(): void {
		this.claims.clear();
	}

	upsert(runtimeClaimState: RuntimeClaimState): void {
		this.claims.set(runtimeClaimState.claimId, runtimeClaimState);
	}

	get(claimId: string): RuntimeClaimState | undefined {
		return this.claims.get(claimId);
	}

	values(): RuntimeClaimState[] {
		return Array.from(this.claims.values());
	}

	toAcceptedClaims(): Array<
		Pick<RuntimeClaimState, "claimId" | "text" | "status" | "kind" | "domain">
	> {
		return this.values().map((runtimeClaimState) => ({
			claimId: runtimeClaimState.claimId,
			text: runtimeClaimState.text,
			status: runtimeClaimState.status,
			kind: runtimeClaimState.kind,
			domain: runtimeClaimState.domain,
		}));
	}

	consumeMessage(message: CustomMessage): void {
		if (
			message.customType === PROOF_OBLIGATION_EVALUATION_CUSTOM_TYPE &&
			isProofObligationEvaluationDetails(message.details)
		) {
			this.upsert(toStoredRuntimeClaimState(message.details));
		}
	}

	rebuildFromMessages(messages: readonly CustomMessage[]): void {
		this.clear();
		for (const message of messages) {
			this.consumeMessage(message);
		}
	}
}
