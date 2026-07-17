import type { WorkingStateTaskType } from "../working-state.js";

export type AdmissionDecision =
	| "admit_to_working_context"
	| "promote_to_memory_candidate"
	| "promote_to_artifact"
	| "delegate_to_subagent"
	| "require_human_approval"
	| "forget"
	| "reject_as_unsupported";

export type AdmissionStatus =
	| "admitted"
	| "candidate"
	| "blocked"
	| "requires_approval"
	| "verified"
	| "stale"
	| "empty";

export type EvidenceClaimStatus =
	| "observed"
	| "inferred"
	| "hypothesis"
	| "ungrounded";

export type TaskArcPhase =
	| "exploring"
	| "planning"
	| "implementing"
	| "verifying"
	| "closing";

export type MemoryAtomKind =
	| "fact"
	| "preference"
	| "correction"
	| "failure"
	| "insight"
	| "convention"
	| "tool_quirk"
	| "procedure"
	| "session_trace"
	| "doctrine_anchor"
	| "taste_rule";

export type SubagentRole =
	| "scout"
	| "researcher"
	| "planner"
	| "worker"
	| "reviewer"
	| "oracle"
	| "custom";

export type ApprovalState =
	| "not_required"
	| "required"
	| "approved"
	| "approved_with_notes"
	| "rejected"
	| "blocked";

export type VerificationState =
	| "not_required"
	| "required"
	| "partial"
	| "passed"
	| "failed";

export type ArtifactReviewLifecycle =
	| "requested"
	| "produced"
	| "approved"
	| "blocked";

export type ArtifactReviewSectionApproval =
	| "required"
	| "approved"
	| "needs_revision"
	| "blocked";

export type ArtifactActionGateState = "locked" | "unlocked";

export type AdmissionSurfaceId =
	| "sovereign_header"
	| "context_shelf"
	| "memory_ledger"
	| "delegation_dock"
	| "artifact_review"
	| "creative_loop"
	| "operation_dock";

export interface TaskArcSummary {
	readonly goal: string;
	readonly taskType: WorkingStateTaskType;
	readonly phase: TaskArcPhase;
	readonly approvalState: ApprovalState;
	readonly verificationState: VerificationState;
	readonly nextStep?: string;
}

export interface EvidenceSlice {
	readonly id: string;
	readonly source: string;
	readonly label: string;
	readonly detail?: string;
	readonly claimStatus: EvidenceClaimStatus;
	readonly decision: AdmissionDecision;
	readonly status: AdmissionStatus;
}

export interface MemoryAtomSummary {
	readonly id: string;
	readonly kind: MemoryAtomKind;
	readonly label: string;
	readonly scope: "session" | "project" | "user" | "doctrine";
	readonly provenance: string;
	readonly status: AdmissionStatus;
}

export interface SubagentRunSummary {
	readonly id: string;
	readonly role: SubagentRole;
	readonly label: string;
	readonly boundary: string;
	readonly outputContract: string;
	readonly status: AdmissionStatus;
}

export interface ArtifactReviewSectionSummary {
	readonly heading: string;
	readonly preview: string;
	readonly approvalState: ArtifactReviewSectionApproval;
	readonly note?: string;
}

export interface ArtifactReviewSummary {
	readonly id: string;
	readonly artifactType:
		| "plan"
		| "spec"
		| "diff"
		| "review"
		| "raw_output"
		| "unknown";
	readonly label: string;
	readonly source: string;
	readonly approvalState: ApprovalState;
	readonly status: AdmissionStatus;
	readonly lifecycle?: ArtifactReviewLifecycle;
	readonly detail?: string;
	readonly preview?: string;
	readonly sections?: readonly ArtifactReviewSectionSummary[];
	readonly actionGate?: ArtifactActionGateState;
	readonly actionGateReason?: string;
	readonly version?: number;
	readonly digest?: string;
	readonly producer?: string;
	readonly evaluationState?: "not_evaluated" | "passed" | "failed" | "mixed";
	readonly gateState?: "locked" | "ready" | "blocked" | "stale";
	readonly unresolvedCriteria?: readonly string[];
	readonly staleJudgmentCount?: number;
}

/**
 * Derived gate signal for the CURRENT code artifact — the ambient continuity-
 * ribbon reads this. Deliberately inlines the gate-state literal union rather
 * than importing the reviewable-artifacts domain type directly, matching the
 * existing convention on ArtifactReviewSummary.gateState above and preserving
 * the domain separation required by docs/architecture/reviewable-artifact-
 * contract.md (invariant 12).
 */
export interface ArtifactGateSignal {
	readonly artifactId: string;
	readonly label: string;
	readonly gateState: "locked" | "ready" | "blocked" | "stale";
	readonly status: AdmissionStatus;
	readonly reason?: string;
	readonly staleJudgmentCount: number;
}

export interface CreativeLoopSummary {
	readonly id: string;
	readonly intention: string;
	readonly critiqueSignal: string;
	readonly tasteCandidate: string;
	readonly status: AdmissionStatus;
	readonly approvalState?: ApprovalState;
	readonly note?: string;
}

export interface OperationVerificationSummary {
	readonly id: string;
	readonly label: string;
	readonly status: AdmissionStatus;
	readonly detail?: string;
	readonly artifactId?: string;
	readonly artifactDigest?: string;
	readonly criterionId?: string;
	readonly evidenceRef?: string;
	readonly evidenceState?: "addressable" | "reported_only";
}

export interface AdmissionInstrumentState {
	readonly taskArc: TaskArcSummary;
	readonly contextShelf: readonly EvidenceSlice[];
	readonly memoryLedger: readonly MemoryAtomSummary[];
	readonly delegationDock: readonly SubagentRunSummary[];
	readonly artifactReview: readonly ArtifactReviewSummary[];
	readonly creativeLoop: readonly CreativeLoopSummary[];
	readonly operationDock: readonly OperationVerificationSummary[];
}
