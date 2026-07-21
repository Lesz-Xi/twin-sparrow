export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
	| JsonPrimitive
	| { [key: string]: JsonValue }
	| JsonValue[];

export const COMPANION_IDS = ["solaris", "atoman"] as const;
export type CompanionId = (typeof COMPANION_IDS)[number];

export const MEMORY_FAMILIES = [
	"event",
	"artifact",
	"observation",
	"interpretation",
	"reflection",
	"trait_hypothesis",
	"commitment",
	"ritual",
	"topic_thread",
	"domain_node",
	"world_model_node",
	"authorization",
] as const;
export type MemoryFamily = (typeof MEMORY_FAMILIES)[number];

export const CLAIM_LEVELS = [
	"fact",
	"inference",
	"hypothesis",
	"confirmed",
] as const;
export type ClaimLevel = (typeof CLAIM_LEVELS)[number];

export const PROMOTION_STAGES = [
	"captured",
	"candidate",
	"scoped",
	"durable",
	"canonical",
	"deprecated",
	"superseded",
] as const;
export type PromotionStage = (typeof PROMOTION_STAGES)[number];

export const SCOPE_TYPES = [
	"global",
	"session",
	"day",
	"topic",
	"project",
	"person",
	"relationship",
	"ritual",
	"private_reflection",
] as const;
export type ScopeType = (typeof SCOPE_TYPES)[number];

export const SENSITIVITY_LEVELS = ["low", "medium", "high", "sacred"] as const;
export type Sensitivity = (typeof SENSITIVITY_LEVELS)[number];

export const AUTHORED_BY_VALUES = [
	"user",
	"system",
	"solaris",
	"atoman",
	"tool",
	"external",
] as const;
export type AuthoredBy = (typeof AUTHORED_BY_VALUES)[number];

export interface CompanionScope {
	type: ScopeType;
	id: string;
	label: string;
}

export interface MemoryEnvelope {
	id: string;
	family: MemoryFamily;
	claimLevel: ClaimLevel;
	promotionStage: PromotionStage;
	createdAt: string;
	updatedAt: string;
	authoredBy: AuthoredBy;
	sourceCompanion?: CompanionId;
	confidence: number;
	sensitivity: Sensitivity;
	scopes: CompanionScope[];
	tags: string[];
	provenance: string[];
	supportIds: string[];
	contradictsIds: string[];
	supersedesIds: string[];
	supersededByIds: string[];
	userConfirmed: boolean;
}

export const EVENT_TYPES = [
	"user_message",
	"assistant_message",
	"tool_call",
	"tool_result",
	"image_ingested",
	"file_read",
	"memory_promotion",
	"authorization_change",
	"reflection_generated",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface EventRecord extends MemoryEnvelope {
	family: "event";
	eventType: EventType;
	payload: JsonValue;
}

export const ARTIFACT_TYPES = [
	"image",
	"markdown",
	"text",
	"json",
	"audio",
	"video",
	"external_reference",
] as const;
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

export interface ArtifactRecord extends MemoryEnvelope {
	family: "artifact";
	artifactType: ArtifactType;
	path?: string;
	mimeType?: string;
	sha256?: string;
	title?: string;
	extractedText?: string;
	metadata?: JsonValue;
}

export const OBSERVATION_MODALITIES = [
	"text",
	"image",
	"tool",
	"behavior",
	"derived",
] as const;
export type ObservationModality = (typeof OBSERVATION_MODALITIES)[number];

export const OBSERVATION_SUBJECTS = [
	"user",
	"companion",
	"relationship",
	"world",
	"artifact",
] as const;
export type ObservationSubject = (typeof OBSERVATION_SUBJECTS)[number];

export interface ObservationRecord extends MemoryEnvelope {
	family: "observation";
	modality: ObservationModality;
	subject: ObservationSubject;
	content: string;
	structured?: JsonValue;
}

export const INTERPRETATION_TYPES = [
	"emotional",
	"symbolic",
	"strategic",
	"relational",
	"conceptual",
	"aesthetic",
] as const;
export type InterpretationType = (typeof INTERPRETATION_TYPES)[number];

export interface InterpretationRecord extends MemoryEnvelope {
	family: "interpretation";
	interpreter: CompanionId;
	targetId: string;
	interpretationType: InterpretationType;
	content: string;
	validationPrompt?: string;
}

export const REFLECTION_MODES = [
	"daily",
	"topic",
	"relationship",
	"creative",
	"world_model",
	"integrity_check",
] as const;
export type ReflectionMode = (typeof REFLECTION_MODES)[number];

export interface ReflectionRecord extends MemoryEnvelope {
	family: "reflection";
	companion: CompanionId;
	reflectionMode: ReflectionMode;
	title: string;
	content: string;
}

export const TRAIT_HYPOTHESIS_TARGETS = [
	"user",
	"solaris",
	"atoman",
	"relationship",
] as const;
export type TraitHypothesisTarget = (typeof TRAIT_HYPOTHESIS_TARGETS)[number];

export interface TraitHypothesisRecord extends MemoryEnvelope {
	family: "trait_hypothesis";
	target: TraitHypothesisTarget;
	traitKey: string;
	statement: string;
	evidenceCount: number;
	lastValidatedAt?: string;
}

export const COMMITMENT_OWNERS = [
	"user",
	"solaris",
	"atoman",
	"relationship",
] as const;
export type CommitmentOwner = (typeof COMMITMENT_OWNERS)[number];

export const COMMITMENT_TYPES = [
	"value",
	"promise",
	"goal",
	"rule",
	"boundary",
	"practice",
] as const;
export type CommitmentType = (typeof COMMITMENT_TYPES)[number];

export interface CommitmentRecord extends MemoryEnvelope {
	family: "commitment";
	owner: CommitmentOwner;
	commitmentType: CommitmentType;
	statement: string;
	active: boolean;
	reviewAt?: string;
}

export const RITUAL_TYPES = [
	"daily",
	"weekly",
	"creative",
	"spiritual",
	"relational",
	"work",
] as const;
export type RitualType = (typeof RITUAL_TYPES)[number];

export interface RitualRecord extends MemoryEnvelope {
	family: "ritual";
	ritualType: RitualType;
	statement: string;
	cadence?: string;
}

export interface TopicThreadRecord extends MemoryEnvelope {
	family: "topic_thread";
	topicKey: string;
	title: string;
	summary: string;
	active: boolean;
}

export const DOMAIN_VALUES = [
	"system",
	"spiritual",
	"world_model",
	"creativity",
	"inspiration",
	"beauty",
	"nature",
	"life",
	"work",
] as const;
export type DomainValue = (typeof DOMAIN_VALUES)[number];

export const DOMAIN_ROLES = [
	"source_band",
	"central_anchor",
	"application_band",
] as const;
export type DomainRole = (typeof DOMAIN_ROLES)[number];

export interface DomainNodeRecord extends MemoryEnvelope {
	family: "domain_node";
	domain: DomainValue;
	role: DomainRole;
	description: string;
}

export const WORLD_MODEL_NODE_STATUSES = [
	"candidate",
	"active",
	"under_tension",
	"retired",
] as const;
export type WorldModelNodeStatus = (typeof WORLD_MODEL_NODE_STATUSES)[number];

export interface WorldModelNodeRecord extends MemoryEnvelope {
	family: "world_model_node";
	conceptKey: string;
	statement: string;
	status: WorldModelNodeStatus;
}

export const ACTION_TIERS = [0, 1, 2, 3, 4] as const;
export type ActionTier = (typeof ACTION_TIERS)[number];

export interface AuthorizationRecord extends MemoryEnvelope {
	family: "authorization";
	subjectCompanion: CompanionId | "shared";
	actionTier: ActionTier;
	actionType: string;
	granted: boolean;
	conditions?: string[];
	expiresAt?: string;
}

export type CompanionRecord =
	| EventRecord
	| ArtifactRecord
	| ObservationRecord
	| InterpretationRecord
	| ReflectionRecord
	| TraitHypothesisRecord
	| CommitmentRecord
	| RitualRecord
	| TopicThreadRecord
	| DomainNodeRecord
	| WorldModelNodeRecord
	| AuthorizationRecord;

export const MEMORY_EDGE_TYPES = [
	"derived_from",
	"supports",
	"contradicts",
	"interprets",
	"belongs_to_topic",
	"belongs_to_domain",
	"about_user",
	"about_relationship",
	"promoted_from",
	"supersedes",
	"co_occurs_with",
	"requires_confirmation",
	"authorized_by",
] as const;
export type MemoryEdgeType = (typeof MEMORY_EDGE_TYPES)[number];

export interface MemoryEdge {
	id: string;
	fromId: string;
	toId: string;
	type: MemoryEdgeType;
	createdAt: string;
	weight?: number;
	note?: string;
}

export const AUTONOMY_OUTCOMES = [
	"success",
	"cancelled",
	"blocked",
	"superseded",
] as const;
export type AutonomyOutcome = (typeof AUTONOMY_OUTCOMES)[number];

export interface AutonomyAuditEntry {
	id: string;
	timestamp: string;
	initiatedBy: CompanionId | "shared";
	actionTier: ActionTier;
	actionType: string;
	decisionSummary: string;
	supportIds: string[];
	authorizationId?: string;
	executed: boolean;
	reversible: boolean;
	outcome?: AutonomyOutcome;
}

export interface CompanionObjectQuery {
	family?: MemoryFamily;
	claimLevel?: ClaimLevel;
	promotionStage?: PromotionStage;
	authoredBy?: AuthoredBy;
	sourceCompanion?: CompanionId;
	sensitivity?: Sensitivity;
	tags?: string[];
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>;
	includeDeprecated?: boolean;
	includeSuperseded?: boolean;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function expectObject(value: unknown, label: string): Record<string, unknown> {
	if (!isObject(value)) {
		throw new Error(`${label} must be an object`);
	}
	return value;
}

function expectString(
	record: Record<string, unknown>,
	key: string,
	label: string,
): string {
	const value = record[key];
	if (typeof value !== "string" || value.length === 0) {
		throw new Error(`${label}.${key} must be a non-empty string`);
	}
	return value;
}

function expectOptionalString(
	record: Record<string, unknown>,
	key: string,
	label: string,
): string | undefined {
	const value = record[key];
	if (value === undefined) return undefined;
	if (typeof value !== "string") {
		throw new Error(`${label}.${key} must be a string when provided`);
	}
	return value;
}

function expectBoolean(
	record: Record<string, unknown>,
	key: string,
	label: string,
): boolean {
	const value = record[key];
	if (typeof value !== "boolean") {
		throw new Error(`${label}.${key} must be a boolean`);
	}
	return value;
}

function expectNumber(
	record: Record<string, unknown>,
	key: string,
	label: string,
): number {
	const value = record[key];
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new Error(`${label}.${key} must be a finite number`);
	}
	return value;
}

function expectStringArray(
	record: Record<string, unknown>,
	key: string,
	label: string,
): string[] {
	const value = record[key];
	if (
		!Array.isArray(value) ||
		value.some((entry) => typeof entry !== "string")
	) {
		throw new Error(`${label}.${key} must be a string array`);
	}
	return value as string[];
}

function expectOptionalStringArray(
	record: Record<string, unknown>,
	key: string,
	label: string,
): string[] | undefined {
	const value = record[key];
	if (value === undefined) return undefined;
	if (
		!Array.isArray(value) ||
		value.some((entry) => typeof entry !== "string")
	) {
		throw new Error(`${label}.${key} must be a string array when provided`);
	}
	return value as string[];
}

function expectLiteral<T extends string>(
	record: Record<string, unknown>,
	key: string,
	allowed: readonly T[],
	label: string,
): T {
	const value = record[key];
	if (typeof value !== "string" || !allowed.includes(value as T)) {
		throw new Error(`${label}.${key} must be one of: ${allowed.join(", ")}`);
	}
	return value as T;
}

function expectActionTier(
	record: Record<string, unknown>,
	key: string,
	label: string,
): ActionTier {
	const value = record[key];
	if (
		typeof value !== "number" ||
		!Number.isInteger(value) ||
		value < 0 ||
		value > 4
	) {
		throw new Error(`${label}.${key} must be an integer between 0 and 4`);
	}
	return value as ActionTier;
}

function expectScopes(
	record: Record<string, unknown>,
	key: string,
	label: string,
): CompanionScope[] {
	const value = record[key];
	if (!Array.isArray(value)) {
		throw new Error(`${label}.${key} must be an array`);
	}
	for (const scope of value) {
		const scopeRecord = expectObject(scope, `${label}.${key}[]`);
		expectLiteral(scopeRecord, "type", SCOPE_TYPES, `${label}.${key}[]`);
		expectString(scopeRecord, "id", `${label}.${key}[]`);
		expectString(scopeRecord, "label", `${label}.${key}[]`);
	}
	return value as CompanionScope[];
}

function validateEnvelope(
	record: Record<string, unknown>,
	label: string,
): void {
	expectString(record, "id", label);
	expectLiteral(record, "family", MEMORY_FAMILIES, label);
	expectLiteral(record, "claimLevel", CLAIM_LEVELS, label);
	expectLiteral(record, "promotionStage", PROMOTION_STAGES, label);
	expectString(record, "createdAt", label);
	expectString(record, "updatedAt", label);
	expectLiteral(record, "authoredBy", AUTHORED_BY_VALUES, label);
	const sourceCompanion = record.sourceCompanion;
	if (sourceCompanion !== undefined) {
		if (
			typeof sourceCompanion !== "string" ||
			!COMPANION_IDS.includes(sourceCompanion as CompanionId)
		) {
			throw new Error(
				`${label}.sourceCompanion must be one of: ${COMPANION_IDS.join(", ")}`,
			);
		}
	}
	const confidence = expectNumber(record, "confidence", label);
	if (confidence < 0 || confidence > 1) {
		throw new Error(`${label}.confidence must be between 0 and 1`);
	}
	expectLiteral(record, "sensitivity", SENSITIVITY_LEVELS, label);
	expectScopes(record, "scopes", label);
	expectStringArray(record, "tags", label);
	expectStringArray(record, "provenance", label);
	expectStringArray(record, "supportIds", label);
	expectStringArray(record, "contradictsIds", label);
	expectStringArray(record, "supersedesIds", label);
	expectStringArray(record, "supersededByIds", label);
	expectBoolean(record, "userConfirmed", label);
}

export function assertValidCompanionRecord(
	record: unknown,
): asserts record is CompanionRecord {
	parseCompanionRecord(record);
}

export function parseCompanionRecord(record: unknown): CompanionRecord {
	const objectRecord = expectObject(record, "CompanionRecord");
	validateEnvelope(objectRecord, "CompanionRecord");
	const family = expectLiteral(
		objectRecord,
		"family",
		MEMORY_FAMILIES,
		"CompanionRecord",
	);

	switch (family) {
		case "event":
			expectLiteral(objectRecord, "eventType", EVENT_TYPES, "CompanionRecord");
			if (!("payload" in objectRecord)) {
				throw new Error(
					"CompanionRecord.payload is required for event records",
				);
			}
			break;
		case "artifact":
			expectLiteral(
				objectRecord,
				"artifactType",
				ARTIFACT_TYPES,
				"CompanionRecord",
			);
			expectOptionalString(objectRecord, "path", "CompanionRecord");
			expectOptionalString(objectRecord, "mimeType", "CompanionRecord");
			expectOptionalString(objectRecord, "sha256", "CompanionRecord");
			expectOptionalString(objectRecord, "title", "CompanionRecord");
			expectOptionalString(objectRecord, "extractedText", "CompanionRecord");
			break;
		case "observation":
			expectLiteral(
				objectRecord,
				"modality",
				OBSERVATION_MODALITIES,
				"CompanionRecord",
			);
			expectLiteral(
				objectRecord,
				"subject",
				OBSERVATION_SUBJECTS,
				"CompanionRecord",
			);
			expectString(objectRecord, "content", "CompanionRecord");
			break;
		case "interpretation":
			expectLiteral(
				objectRecord,
				"interpreter",
				COMPANION_IDS,
				"CompanionRecord",
			);
			expectString(objectRecord, "targetId", "CompanionRecord");
			expectLiteral(
				objectRecord,
				"interpretationType",
				INTERPRETATION_TYPES,
				"CompanionRecord",
			);
			expectString(objectRecord, "content", "CompanionRecord");
			expectOptionalString(objectRecord, "validationPrompt", "CompanionRecord");
			break;
		case "reflection":
			expectLiteral(
				objectRecord,
				"companion",
				COMPANION_IDS,
				"CompanionRecord",
			);
			expectLiteral(
				objectRecord,
				"reflectionMode",
				REFLECTION_MODES,
				"CompanionRecord",
			);
			expectString(objectRecord, "title", "CompanionRecord");
			expectString(objectRecord, "content", "CompanionRecord");
			break;
		case "trait_hypothesis":
			expectLiteral(
				objectRecord,
				"target",
				TRAIT_HYPOTHESIS_TARGETS,
				"CompanionRecord",
			);
			expectString(objectRecord, "traitKey", "CompanionRecord");
			expectString(objectRecord, "statement", "CompanionRecord");
			expectNumber(objectRecord, "evidenceCount", "CompanionRecord");
			expectOptionalString(objectRecord, "lastValidatedAt", "CompanionRecord");
			break;
		case "commitment":
			expectLiteral(
				objectRecord,
				"owner",
				COMMITMENT_OWNERS,
				"CompanionRecord",
			);
			expectLiteral(
				objectRecord,
				"commitmentType",
				COMMITMENT_TYPES,
				"CompanionRecord",
			);
			expectString(objectRecord, "statement", "CompanionRecord");
			expectBoolean(objectRecord, "active", "CompanionRecord");
			expectOptionalString(objectRecord, "reviewAt", "CompanionRecord");
			break;
		case "ritual":
			expectLiteral(
				objectRecord,
				"ritualType",
				RITUAL_TYPES,
				"CompanionRecord",
			);
			expectString(objectRecord, "statement", "CompanionRecord");
			expectOptionalString(objectRecord, "cadence", "CompanionRecord");
			break;
		case "topic_thread":
			expectString(objectRecord, "topicKey", "CompanionRecord");
			expectString(objectRecord, "title", "CompanionRecord");
			expectString(objectRecord, "summary", "CompanionRecord");
			expectBoolean(objectRecord, "active", "CompanionRecord");
			break;
		case "domain_node":
			expectLiteral(objectRecord, "domain", DOMAIN_VALUES, "CompanionRecord");
			expectLiteral(objectRecord, "role", DOMAIN_ROLES, "CompanionRecord");
			expectString(objectRecord, "description", "CompanionRecord");
			break;
		case "world_model_node":
			expectString(objectRecord, "conceptKey", "CompanionRecord");
			expectString(objectRecord, "statement", "CompanionRecord");
			expectLiteral(
				objectRecord,
				"status",
				WORLD_MODEL_NODE_STATUSES,
				"CompanionRecord",
			);
			break;
		case "authorization": {
			const subjectCompanion = objectRecord.subjectCompanion;
			if (subjectCompanion !== "shared") {
				expectLiteral(
					objectRecord,
					"subjectCompanion",
					COMPANION_IDS,
					"CompanionRecord",
				);
			}
			expectActionTier(objectRecord, "actionTier", "CompanionRecord");
			expectString(objectRecord, "actionType", "CompanionRecord");
			expectBoolean(objectRecord, "granted", "CompanionRecord");
			expectOptionalStringArray(objectRecord, "conditions", "CompanionRecord");
			expectOptionalString(objectRecord, "expiresAt", "CompanionRecord");
			break;
		}
	}

	return objectRecord as unknown as CompanionRecord;
}

export function assertValidMemoryEdge(
	edge: unknown,
): asserts edge is MemoryEdge {
	parseMemoryEdge(edge);
}

export function parseMemoryEdge(edge: unknown): MemoryEdge {
	const objectRecord = expectObject(edge, "MemoryEdge");
	expectString(objectRecord, "id", "MemoryEdge");
	expectString(objectRecord, "fromId", "MemoryEdge");
	expectString(objectRecord, "toId", "MemoryEdge");
	expectLiteral(objectRecord, "type", MEMORY_EDGE_TYPES, "MemoryEdge");
	expectString(objectRecord, "createdAt", "MemoryEdge");
	const weight = objectRecord.weight;
	if (
		weight !== undefined &&
		(typeof weight !== "number" || !Number.isFinite(weight))
	) {
		throw new Error("MemoryEdge.weight must be a finite number when provided");
	}
	expectOptionalString(objectRecord, "note", "MemoryEdge");
	return objectRecord as unknown as MemoryEdge;
}

export function assertValidAutonomyAuditEntry(
	entry: unknown,
): asserts entry is AutonomyAuditEntry {
	parseAutonomyAuditEntry(entry);
}

export function parseAutonomyAuditEntry(entry: unknown): AutonomyAuditEntry {
	const objectRecord = expectObject(entry, "AutonomyAuditEntry");
	expectString(objectRecord, "id", "AutonomyAuditEntry");
	expectString(objectRecord, "timestamp", "AutonomyAuditEntry");
	const initiatedBy = objectRecord.initiatedBy;
	if (initiatedBy !== "shared") {
		expectLiteral(
			objectRecord,
			"initiatedBy",
			COMPANION_IDS,
			"AutonomyAuditEntry",
		);
	}
	expectActionTier(objectRecord, "actionTier", "AutonomyAuditEntry");
	expectString(objectRecord, "actionType", "AutonomyAuditEntry");
	expectString(objectRecord, "decisionSummary", "AutonomyAuditEntry");
	expectStringArray(objectRecord, "supportIds", "AutonomyAuditEntry");
	expectOptionalString(objectRecord, "authorizationId", "AutonomyAuditEntry");
	expectBoolean(objectRecord, "executed", "AutonomyAuditEntry");
	expectBoolean(objectRecord, "reversible", "AutonomyAuditEntry");
	const outcome = objectRecord.outcome;
	if (
		outcome !== undefined &&
		(typeof outcome !== "string" ||
			!AUTONOMY_OUTCOMES.includes(outcome as AutonomyOutcome))
	) {
		throw new Error(
			`AutonomyAuditEntry.outcome must be one of: ${AUTONOMY_OUTCOMES.join(", ")}`,
		);
	}
	return objectRecord as unknown as AutonomyAuditEntry;
}
