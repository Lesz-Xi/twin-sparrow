export const REVIEWABLE_ARTIFACT_KINDS = [
	"code_change",
	"plan",
	"spec",
	"review",
	"research",
] as const;
export type ReviewableArtifactKind = (typeof REVIEWABLE_ARTIFACT_KINDS)[number];

export const ARTIFACT_GATE_KINDS = [
	"execution",
	"acceptance",
	"promotion",
] as const;
export type ArtifactGateKind = (typeof ARTIFACT_GATE_KINDS)[number];

export const ARTIFACT_ACTOR_KINDS = [
	"human",
	"companion",
	"subagent",
	"tool",
	"external",
] as const;
export type ArtifactActorKind = (typeof ARTIFACT_ACTOR_KINDS)[number];

export const ARTIFACT_EVALUATOR_RELATIONSHIPS = [
	"self",
	"separate_run",
	"separate_role",
	"deterministic_tool",
	"human",
	"external_authority",
] as const;
export type ArtifactEvaluatorRelationship =
	(typeof ARTIFACT_EVALUATOR_RELATIONSHIPS)[number];

export const ARTIFACT_EVIDENCE_KINDS = [
	"session_entry",
	"tool_call",
	"tool_result",
	"file",
	"url",
	"manual_note",
] as const;
export type ArtifactEvidenceKind = (typeof ARTIFACT_EVIDENCE_KINDS)[number];

export const ARTIFACT_EVALUATION_VERDICTS = [
	"pass",
	"fail",
	"needs_revision",
	"inconclusive",
] as const;
export type ArtifactEvaluationVerdict =
	(typeof ARTIFACT_EVALUATION_VERDICTS)[number];

export const ARTIFACT_CRITERION_STATUSES = [
	"pass",
	"fail",
	"inconclusive",
	"not_run",
] as const;
export type ArtifactCriterionStatus =
	(typeof ARTIFACT_CRITERION_STATUSES)[number];

export const ARTIFACT_APPROVAL_DECISIONS = [
	"approved",
	"approved_with_notes",
	"revise",
	"rejected",
] as const;
export type ArtifactApprovalDecision =
	(typeof ARTIFACT_APPROVAL_DECISIONS)[number];

export const ARTIFACT_GATE_STATES = [
	"locked",
	"ready",
	"blocked",
	"stale",
] as const;
export type ArtifactGateState = (typeof ARTIFACT_GATE_STATES)[number];

export interface ArtifactActorReference {
	readonly id: string;
	readonly kind: ArtifactActorKind;
	readonly role?: string;
	readonly runId?: string;
}

export interface ArtifactEvaluatorReference extends ArtifactActorReference {
	readonly relationship: ArtifactEvaluatorRelationship;
}

export interface ArtifactEvidenceReference {
	readonly id: string;
	readonly kind: ArtifactEvidenceKind;
	readonly description: string;
	readonly location?: string;
}

export type ArtifactPayloadReference =
	| {
			readonly kind: "session_entries";
			readonly entryIds: readonly string[];
	  }
	| {
			readonly kind: "code_manifest";
			readonly targetNodeId: string;
			readonly files: readonly CodeArtifactFileReference[];
	  }
	| {
			readonly kind: "inline";
			readonly mediaType: "text/markdown" | "text/plain" | "application/json";
			readonly content: string;
	  }
	| {
			readonly kind: "external";
			readonly uri: string;
			readonly sha256?: string;
	  };

export interface CodeArtifactFileReference {
	readonly path: string;
	readonly firstHash?: string;
	readonly lastHash?: string;
	readonly mutationEntryIds: readonly string[];
}

export interface ArtifactCriterion {
	readonly id: string;
	readonly label: string;
	readonly required: boolean;
	readonly requiresIndependentEvaluation: boolean;
	readonly acceptedRelationships?: readonly ArtifactEvaluatorRelationship[];
}

export interface ArtifactCriterionResult {
	readonly criterionId: string;
	readonly status: ArtifactCriterionStatus;
	readonly rationale: string;
	readonly evidenceRefs: readonly ArtifactEvidenceReference[];
}

export interface ReviewableArtifactVersion {
	readonly artifactId: string;
	readonly version: number;
	readonly digest: string;
	readonly kind: ReviewableArtifactKind;
	readonly gateKind: ArtifactGateKind;
	readonly taskRef: string;
	readonly label: string;
	readonly payloadRef: ArtifactPayloadReference;
	readonly producer: ArtifactActorReference;
	readonly contextRefs: readonly ArtifactEvidenceReference[];
	readonly criteria: readonly ArtifactCriterion[];
	readonly approvalRequired: boolean;
	readonly createdAt: string;
}

export interface ArtifactEvaluation {
	readonly id: string;
	readonly artifactId: string;
	readonly artifactDigest: string;
	readonly evaluator: ArtifactEvaluatorReference;
	readonly verdict: ArtifactEvaluationVerdict;
	readonly criterionResults: readonly ArtifactCriterionResult[];
	readonly evidenceRefs: readonly ArtifactEvidenceReference[];
	readonly createdAt: string;
}

export interface ArtifactApproval {
	readonly id: string;
	readonly artifactId: string;
	readonly artifactDigest: string;
	readonly actor: ArtifactActorReference;
	readonly decision: ArtifactApprovalDecision;
	readonly note?: string;
	readonly createdAt: string;
}

export interface ArtifactGateDecision {
	readonly artifactId: string;
	readonly artifactDigest: string;
	readonly gateKind: ArtifactGateKind;
	readonly state: ArtifactGateState;
	readonly reasons: readonly string[];
	readonly satisfiedCriteria: readonly string[];
	readonly unresolvedCriteria: readonly string[];
	readonly staleEvaluationIds: readonly string[];
	readonly staleApprovalIds: readonly string[];
}

export type ReviewableArtifactEvent =
	| {
			readonly schemaVersion: 1;
			readonly type: "artifact.version_produced";
			readonly version: ReviewableArtifactVersion;
	  }
	| {
			readonly schemaVersion: 1;
			readonly type: "artifact.evaluation_recorded";
			readonly evaluation: ArtifactEvaluation;
	  }
	| {
			readonly schemaVersion: 1;
			readonly type: "artifact.approval_recorded";
			readonly approval: ArtifactApproval;
	  };

export interface ReviewableArtifactState {
	readonly currentVersion: ReviewableArtifactVersion;
	readonly versions: readonly ReviewableArtifactVersion[];
	readonly evaluations: readonly ArtifactEvaluation[];
	readonly approvals: readonly ArtifactApproval[];
	readonly gate: ArtifactGateDecision;
}

export interface ArtifactLedgerProjection {
	readonly artifacts: readonly ReviewableArtifactState[];
}
