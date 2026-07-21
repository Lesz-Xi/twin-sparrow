export const EVALUATION_DECISIONS = [
	"pass",
	"fail",
	"warn",
	"inconclusive",
	"pending",
] as const;

export type EvaluationDecision = (typeof EVALUATION_DECISIONS)[number];

export function isFailDecision(decision: EvaluationDecision): boolean {
	return decision === "fail";
}

export function isUnresolvedDecision(decision: EvaluationDecision): boolean {
	return (
		decision === "warn" || decision === "inconclusive" || decision === "pending"
	);
}
