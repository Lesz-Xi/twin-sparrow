import type {
	RuntimeClaimState,
	TuiClaimRenderModel,
} from "./obligation-verifier.js";

function compactWhitespace(value: string): string {
	return value.replace(/\s+/g, " ").trim();
}

export function toTuiClaimRenderModel(
	runtimeClaimState: RuntimeClaimState,
): TuiClaimRenderModel {
	const label = compactWhitespace(runtimeClaimState.text);
	return {
		claimId: runtimeClaimState.claimId,
		label,
		status: runtimeClaimState.status,
		statusReason: runtimeClaimState.statusReason,
		blockedBy: [...runtimeClaimState.blockedBy],
		unresolvedBy: [...runtimeClaimState.unresolvedBy],
		unresolvedCount: runtimeClaimState.unresolvedBy.length,
		memoryEligible: runtimeClaimState.memoryEligible,
		memoryScope: runtimeClaimState.memoryScope,
	};
}
