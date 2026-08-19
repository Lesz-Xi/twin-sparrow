/**
 * Shared context-pressure policy for UI signaling and runtime safeguards.
 *
 * The footer is observational; session/runtime code owns side effects. Keeping
 * the thresholds here prevents the visible risk state from drifting away from
 * the compaction circuit breaker.
 */

export const CONTEXT_WARNING_THRESHOLD_PERCENT = 70;
export const CONTEXT_CRITICAL_THRESHOLD_PERCENT = 90;

export type ContextPressureLevel = "normal" | "warning" | "critical";

export function getContextPressureLevel(percent: number): ContextPressureLevel {
	if (!Number.isFinite(percent)) return "normal";
	if (percent > CONTEXT_CRITICAL_THRESHOLD_PERCENT) return "critical";
	if (percent > CONTEXT_WARNING_THRESHOLD_PERCENT) return "warning";
	return "normal";
}
