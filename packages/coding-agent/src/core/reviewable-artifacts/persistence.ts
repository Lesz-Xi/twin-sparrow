import {
	ARTIFACT_ACTOR_KINDS,
	ARTIFACT_APPROVAL_DECISIONS,
	ARTIFACT_CRITERION_STATUSES,
	ARTIFACT_EVALUATION_VERDICTS,
	ARTIFACT_EVALUATOR_RELATIONSHIPS,
	ARTIFACT_EVIDENCE_KINDS,
	ARTIFACT_GATE_KINDS,
	type ArtifactActorReference,
	type ArtifactApproval,
	type ArtifactCriterion,
	type ArtifactCriterionResult,
	type ArtifactEvaluation,
	type ArtifactEvaluatorReference,
	type ArtifactEvidenceReference,
	type ArtifactPayloadReference,
	REVIEWABLE_ARTIFACT_KINDS,
	type ReviewableArtifactEvent,
	type ReviewableArtifactVersion,
} from "./types.js";

export const REVIEWABLE_ARTIFACT_EVENT_CUSTOM_TYPE =
	"reviewable-artifact.event";

export interface ReviewableArtifactSessionEntry {
	readonly type: string;
	readonly customType?: string;
	readonly data?: unknown;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
	return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
	return typeof value === "boolean";
}

function isPositiveInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isOneOf<T extends string>(
	value: unknown,
	allowed: readonly T[],
): value is T {
	return isString(value) && allowed.includes(value as T);
}

function isStringArray(value: unknown): value is readonly string[] {
	return Array.isArray(value) && value.every(isString);
}

function isActor(value: unknown): value is ArtifactActorReference {
	return (
		isRecord(value) &&
		isString(value.id) &&
		isOneOf(value.kind, ARTIFACT_ACTOR_KINDS) &&
		(value.role === undefined || isString(value.role)) &&
		(value.runId === undefined || isString(value.runId))
	);
}

function isEvaluator(value: unknown): value is ArtifactEvaluatorReference {
	return (
		isActor(value) &&
		isRecord(value) &&
		isOneOf(value.relationship, ARTIFACT_EVALUATOR_RELATIONSHIPS)
	);
}

function isEvidence(value: unknown): value is ArtifactEvidenceReference {
	return (
		isRecord(value) &&
		isString(value.id) &&
		isOneOf(value.kind, ARTIFACT_EVIDENCE_KINDS) &&
		isString(value.description) &&
		(value.location === undefined || isString(value.location))
	);
}

function isEvidenceArray(
	value: unknown,
): value is readonly ArtifactEvidenceReference[] {
	return Array.isArray(value) && value.every(isEvidence);
}

function isCodeFileReference(value: unknown): boolean {
	return (
		isRecord(value) &&
		isString(value.path) &&
		(value.firstHash === undefined || isString(value.firstHash)) &&
		(value.lastHash === undefined || isString(value.lastHash)) &&
		isStringArray(value.mutationEntryIds)
	);
}

function isPayload(value: unknown): value is ArtifactPayloadReference {
	if (!isRecord(value) || !isString(value.kind)) return false;
	switch (value.kind) {
		case "session_entries":
			return isStringArray(value.entryIds);
		case "code_manifest":
			return (
				isString(value.targetNodeId) &&
				Array.isArray(value.files) &&
				value.files.every(isCodeFileReference)
			);
		case "inline":
			return (
				(value.mediaType === "text/markdown" ||
					value.mediaType === "text/plain" ||
					value.mediaType === "application/json") &&
				isString(value.content)
			);
		case "external":
			return (
				isString(value.uri) &&
				(value.sha256 === undefined || isString(value.sha256))
			);
		default:
			return false;
	}
}

function isCriterion(value: unknown): value is ArtifactCriterion {
	return (
		isRecord(value) &&
		isString(value.id) &&
		isString(value.label) &&
		isBoolean(value.required) &&
		isBoolean(value.requiresIndependentEvaluation) &&
		(value.acceptedRelationships === undefined ||
			(Array.isArray(value.acceptedRelationships) &&
				value.acceptedRelationships.every((relationship) =>
					isOneOf(relationship, ARTIFACT_EVALUATOR_RELATIONSHIPS),
				)))
	);
}

function isCriterionResult(value: unknown): value is ArtifactCriterionResult {
	return (
		isRecord(value) &&
		isString(value.criterionId) &&
		isOneOf(value.status, ARTIFACT_CRITERION_STATUSES) &&
		isString(value.rationale) &&
		isEvidenceArray(value.evidenceRefs)
	);
}

function isVersion(value: unknown): value is ReviewableArtifactVersion {
	return (
		isRecord(value) &&
		isString(value.artifactId) &&
		isPositiveInteger(value.version) &&
		isString(value.digest) &&
		isOneOf(value.kind, REVIEWABLE_ARTIFACT_KINDS) &&
		isOneOf(value.gateKind, ARTIFACT_GATE_KINDS) &&
		isString(value.taskRef) &&
		isString(value.label) &&
		isPayload(value.payloadRef) &&
		isActor(value.producer) &&
		isEvidenceArray(value.contextRefs) &&
		Array.isArray(value.criteria) &&
		value.criteria.every(isCriterion) &&
		isBoolean(value.approvalRequired) &&
		isString(value.createdAt)
	);
}

function isEvaluation(value: unknown): value is ArtifactEvaluation {
	return (
		isRecord(value) &&
		isString(value.id) &&
		isString(value.artifactId) &&
		isString(value.artifactDigest) &&
		isEvaluator(value.evaluator) &&
		isOneOf(value.verdict, ARTIFACT_EVALUATION_VERDICTS) &&
		Array.isArray(value.criterionResults) &&
		value.criterionResults.every(isCriterionResult) &&
		isEvidenceArray(value.evidenceRefs) &&
		isString(value.createdAt)
	);
}

function isApproval(value: unknown): value is ArtifactApproval {
	return (
		isRecord(value) &&
		isString(value.id) &&
		isString(value.artifactId) &&
		isString(value.artifactDigest) &&
		isActor(value.actor) &&
		isOneOf(value.decision, ARTIFACT_APPROVAL_DECISIONS) &&
		(value.note === undefined || isString(value.note)) &&
		isString(value.createdAt)
	);
}

export function parseReviewableArtifactEvent(
	value: unknown,
): ReviewableArtifactEvent | undefined {
	if (!isRecord(value) || value.schemaVersion !== 1 || !isString(value.type)) {
		return undefined;
	}
	switch (value.type) {
		case "artifact.version_produced":
			return isVersion(value.version)
				? {
						schemaVersion: 1,
						type: "artifact.version_produced",
						version: value.version,
					}
				: undefined;
		case "artifact.evaluation_recorded":
			return isEvaluation(value.evaluation)
				? {
						schemaVersion: 1,
						type: "artifact.evaluation_recorded",
						evaluation: value.evaluation,
					}
				: undefined;
		case "artifact.approval_recorded":
			return isApproval(value.approval)
				? {
						schemaVersion: 1,
						type: "artifact.approval_recorded",
						approval: value.approval,
					}
				: undefined;
		default:
			return undefined;
	}
}

export function restoreReviewableArtifactEvents(
	entries: readonly ReviewableArtifactSessionEntry[],
): readonly ReviewableArtifactEvent[] {
	const events: ReviewableArtifactEvent[] = [];
	for (const entry of entries) {
		if (
			entry.type !== "custom" ||
			entry.customType !== REVIEWABLE_ARTIFACT_EVENT_CUSTOM_TYPE
		) {
			continue;
		}
		const event = parseReviewableArtifactEvent(entry.data);
		if (event) events.push(event);
	}
	return events;
}
