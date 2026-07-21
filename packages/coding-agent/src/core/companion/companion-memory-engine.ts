import type {
	AuthorizationRecord,
	ClaimLevel,
	CompanionObjectQuery,
	CompanionRecord,
	CompanionScope,
	MemoryFamily,
	PromotionStage,
	Sensitivity,
} from "./companion-types.js";

export const CONFLICT_TYPES = [
	"factual_conflict",
	"interpretive_tension",
	"temporal_update",
	"scope_mismatch",
	"authorization_conflict",
] as const;
export type ConflictType = (typeof CONFLICT_TYPES)[number];

export interface PromotionDecision {
	allowed: boolean;
	currentStage: PromotionStage;
	targetStage: PromotionStage;
	reasons: string[];
}

export interface RetrievalOptions {
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>;
	sourceCompanion?: CompanionRecord["sourceCompanion"];
	maxResults?: number;
	includeSubjective?: boolean;
	query?: Omit<CompanionObjectQuery, "scopes" | "sourceCompanion">;
}

export interface RetrievalResult {
	record: CompanionRecord;
	score: number;
	reasons: string[];
}

export interface ConflictResolution {
	type: ConflictType;
	reasons: string[];
}

const STAGE_ORDER: Record<PromotionStage, number> = {
	captured: 0,
	candidate: 1,
	scoped: 2,
	durable: 3,
	canonical: 4,
	deprecated: 5,
	superseded: 6,
};

const SUBJECTIVE_FAMILIES: MemoryFamily[] = [
	"interpretation",
	"reflection",
	"trait_hypothesis",
];
const STRONG_CLAIMS: ClaimLevel[] = ["fact", "confirmed"];
const HIGH_SENSITIVITY: Sensitivity[] = ["high", "sacred"];

export function assessPromotion(
	record: CompanionRecord,
	targetStage: PromotionStage,
	supportRecords: CompanionRecord[] = [],
): PromotionDecision {
	const reasons: string[] = [];
	const currentRank = STAGE_ORDER[record.promotionStage];
	const targetRank = STAGE_ORDER[targetStage];

	if (targetRank < currentRank) {
		return {
			allowed: false,
			currentStage: record.promotionStage,
			targetStage,
			reasons: ["Target stage cannot move backward"],
		};
	}

	if (record.promotionStage === targetStage) {
		return {
			allowed: true,
			currentStage: record.promotionStage,
			targetStage,
			reasons: ["Record is already at the target stage"],
		};
	}

	if (targetStage === "candidate") {
		reasons.push(
			"Candidate promotion is allowed for validated captured records",
		);
		return {
			allowed: true,
			currentStage: record.promotionStage,
			targetStage,
			reasons,
		};
	}

	if (targetStage === "scoped") {
		const hasNonGlobalScope = record.scopes.some(
			(scope) => scope.type !== "global",
		);
		if (!hasNonGlobalScope) {
			return {
				allowed: false,
				currentStage: record.promotionStage,
				targetStage,
				reasons: ["Scoped promotion requires at least one non-global scope"],
			};
		}
		reasons.push("Record has a non-global scope and can be promoted to scoped");
		return {
			allowed: true,
			currentStage: record.promotionStage,
			targetStage,
			reasons,
		};
	}

	if (targetStage === "durable") {
		return {
			allowed: canPromoteToDurable(record, supportRecords, reasons),
			currentStage: record.promotionStage,
			targetStage,
			reasons,
		};
	}

	if (targetStage === "canonical") {
		return {
			allowed: canPromoteToCanonical(record, supportRecords, reasons),
			currentStage: record.promotionStage,
			targetStage,
			reasons,
		};
	}

	if (targetStage === "deprecated" || targetStage === "superseded") {
		reasons.push("Administrative stage change is allowed");
		return {
			allowed: true,
			currentStage: record.promotionStage,
			targetStage,
			reasons,
		};
	}

	return {
		allowed: false,
		currentStage: record.promotionStage,
		targetStage,
		reasons: ["Unhandled promotion target"],
	};
}

export function promoteRecord(
	record: CompanionRecord,
	targetStage: PromotionStage,
	supportRecords: CompanionRecord[] = [],
	now = new Date().toISOString(),
): CompanionRecord {
	const decision = assessPromotion(record, targetStage, supportRecords);
	if (!decision.allowed) {
		throw new Error(
			`Cannot promote record ${record.id} to ${targetStage}: ${decision.reasons.join("; ")}`,
		);
	}

	return {
		...record,
		promotionStage: targetStage,
		updatedAt: now,
	};
}

export function resolveConflict(
	current: CompanionRecord,
	incoming: CompanionRecord,
): ConflictResolution | null {
	const currentKey = logicalIdentityKey(current);
	const incomingKey = logicalIdentityKey(incoming);
	if (!currentKey || !incomingKey || currentKey !== incomingKey) {
		return null;
	}

	if (
		current.family === "authorization" &&
		incoming.family === "authorization"
	) {
		if (
			current.granted !== incoming.granted ||
			current.actionTier !== incoming.actionTier ||
			current.actionType !== incoming.actionType
		) {
			return {
				type: "authorization_conflict",
				reasons: [
					"Authorization records with the same logical key disagree on grant state or action tier",
				],
			};
		}
	}

	if (
		current.family === "interpretation" &&
		incoming.family === "interpretation"
	) {
		if (
			current.content !== incoming.content ||
			current.interpreter !== incoming.interpreter
		) {
			return {
				type: "interpretive_tension",
				reasons: [
					"Interpretations share a target but differ in content or companion perspective",
				],
			};
		}
	}

	if (hasScopeMismatch(current, incoming)) {
		return {
			type: "scope_mismatch",
			reasons: [
				"Records describe the same logical entity but carry different scopes",
			],
		};
	}

	if (
		isStrongClaim(current.claimLevel) &&
		isStrongClaim(incoming.claimLevel) &&
		textualValue(current) !== textualValue(incoming)
	) {
		return {
			type: "factual_conflict",
			reasons: ["Strong-claim records disagree on factual content"],
		};
	}

	if (
		incoming.updatedAt > current.updatedAt &&
		textualValue(current) !== textualValue(incoming)
	) {
		return {
			type: "temporal_update",
			reasons: ["Incoming record is newer and updates the same logical entity"],
		};
	}

	return null;
}

export function applySupersession(
	previous: CompanionRecord,
	replacement: CompanionRecord,
	now = new Date().toISOString(),
): { previous: CompanionRecord; replacement: CompanionRecord } {
	return {
		previous: {
			...previous,
			promotionStage: "superseded",
			updatedAt: now,
			supersededByIds: appendUnique(previous.supersededByIds, replacement.id),
		},
		replacement: {
			...replacement,
			updatedAt: now,
			supersedesIds: appendUnique(replacement.supersedesIds, previous.id),
		},
	};
}

export function retrieveRelevantRecords(
	records: CompanionRecord[],
	options: RetrievalOptions = {},
): RetrievalResult[] {
	const filtered = records.filter((record) => {
		if (
			!options.includeSubjective &&
			SUBJECTIVE_FAMILIES.includes(record.family)
		) {
			return false;
		}
		if (
			options.sourceCompanion &&
			record.sourceCompanion !== options.sourceCompanion
		) {
			return false;
		}
		if (options.query && !matchesQuery(record, options.query)) {
			return false;
		}
		if (
			record.promotionStage === "deprecated" ||
			record.promotionStage === "superseded"
		) {
			return false;
		}
		return true;
	});

	const scored = filtered.map((record) => scoreRecord(record, options));
	scored.sort(
		(left, right) =>
			right.score - left.score ||
			right.record.updatedAt.localeCompare(left.record.updatedAt),
	);

	return options.maxResults ? scored.slice(0, options.maxResults) : scored;
}

function scoreRecord(
	record: CompanionRecord,
	options: RetrievalOptions,
): RetrievalResult {
	let score = 0;
	const reasons: string[] = [];

	score += promotionScore(record.promotionStage);
	reasons.push(`promotion:${record.promotionStage}`);

	score += claimScore(record.claimLevel);
	reasons.push(`claim:${record.claimLevel}`);

	score += Math.round(record.confidence * 10);
	reasons.push(`confidence:${record.confidence.toFixed(2)}`);

	if (record.userConfirmed) {
		score += 15;
		reasons.push("userConfirmed");
	}

	const scopeScoreValue = scopeScore(record, options.scopes ?? []);
	if (scopeScoreValue > 0) {
		score += scopeScoreValue;
		reasons.push(`scope:${scopeScoreValue}`);
	}

	if (
		options.sourceCompanion &&
		record.sourceCompanion === options.sourceCompanion
	) {
		score += 8;
		reasons.push(`companion:${options.sourceCompanion}`);
	}

	if (record.sensitivity === "sacred") {
		score -= 3;
		reasons.push("sensitivity:sacred");
	} else if (record.sensitivity === "high") {
		score -= 1;
		reasons.push("sensitivity:high");
	}

	return { record, score, reasons };
}

function canPromoteToDurable(
	record: CompanionRecord,
	supportRecords: CompanionRecord[],
	reasons: string[],
): boolean {
	if (record.claimLevel === "hypothesis" && !record.userConfirmed) {
		reasons.push(
			"Hypotheses require explicit user confirmation before durable promotion",
		);
		return false;
	}
	if (HIGH_SENSITIVITY.includes(record.sensitivity) && !record.userConfirmed) {
		reasons.push(
			"High- and sacred-sensitivity records require user confirmation before durable promotion",
		);
		return false;
	}
	if (record.userConfirmed) {
		reasons.push("User confirmation allows durable promotion");
		return true;
	}
	if (supportRecords.length >= 2) {
		reasons.push("At least two supporting records allow durable promotion");
		return true;
	}
	if (hasOperationalSignificance(record)) {
		reasons.push("Operational significance allows durable promotion");
		return true;
	}
	reasons.push(
		"Durable promotion requires confirmation, repeated support, or operational significance",
	);
	return false;
}

function canPromoteToCanonical(
	record: CompanionRecord,
	supportRecords: CompanionRecord[],
	reasons: string[],
): boolean {
	if (record.claimLevel === "hypothesis") {
		reasons.push("Hypotheses cannot be promoted directly to canonical");
		return false;
	}
	if (HIGH_SENSITIVITY.includes(record.sensitivity) && !record.userConfirmed) {
		reasons.push(
			"High- and sacred-sensitivity records require user confirmation before canonical promotion",
		);
		return false;
	}
	if (record.userConfirmed) {
		reasons.push("User confirmation allows canonical promotion");
		return true;
	}
	if (distinctSupportScopeCount(supportRecords) >= 3) {
		reasons.push("Three distinct supporting scopes allow canonical promotion");
		return true;
	}
	if (record.family === "authorization") {
		const authorization = record as AuthorizationRecord;
		if (authorization.granted) {
			reasons.push(
				"Granted authorization records may be canonical due to continuity significance",
			);
			return true;
		}
	}
	if (record.family === "commitment" && record.claimLevel === "confirmed") {
		reasons.push(
			"Confirmed commitments may be canonical when they shape continuity",
		);
		return true;
	}
	reasons.push(
		"Canonical promotion requires confirmation, broad support, or continuity-defining significance",
	);
	return false;
}

function hasOperationalSignificance(record: CompanionRecord): boolean {
	if (record.family === "commitment") {
		return record.active;
	}
	if (record.family === "authorization") {
		return record.granted;
	}
	if (record.family === "topic_thread") {
		return record.active;
	}
	return false;
}

function distinctSupportScopeCount(records: CompanionRecord[]): number {
	const scopeKeys = new Set<string>();
	for (const record of records) {
		for (const scope of record.scopes) {
			scopeKeys.add(`${scope.type}:${scope.id}`);
		}
	}
	return scopeKeys.size;
}

function matchesQuery(
	record: CompanionRecord,
	query: Omit<CompanionObjectQuery, "scopes" | "sourceCompanion">,
): boolean {
	if (query.family && record.family !== query.family) return false;
	if (query.claimLevel && record.claimLevel !== query.claimLevel) return false;
	if (query.promotionStage && record.promotionStage !== query.promotionStage)
		return false;
	if (query.authoredBy && record.authoredBy !== query.authoredBy) return false;
	if (query.sensitivity && record.sensitivity !== query.sensitivity)
		return false;
	if (query.tags && !query.tags.every((tag) => record.tags.includes(tag)))
		return false;
	return true;
}

function promotionScore(stage: PromotionStage): number {
	switch (stage) {
		case "canonical":
			return 80;
		case "durable":
			return 60;
		case "scoped":
			return 40;
		case "candidate":
			return 20;
		case "captured":
			return 10;
		case "deprecated":
			return -20;
		case "superseded":
			return -30;
	}
}

function claimScore(level: ClaimLevel): number {
	switch (level) {
		case "confirmed":
			return 30;
		case "fact":
			return 25;
		case "inference":
			return 10;
		case "hypothesis":
			return -10;
	}
}

function scopeScore(
	record: CompanionRecord,
	queryScopes: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): number {
	let score = 0;
	for (const queryScope of queryScopes) {
		for (const scope of record.scopes) {
			if (scope.type !== queryScope.type) {
				continue;
			}
			score += scope.id === queryScope.id ? 25 : 10;
		}
	}
	return score;
}

function logicalIdentityKey(record: CompanionRecord): string | null {
	switch (record.family) {
		case "interpretation":
			return `interpretation:${record.targetId}:${record.interpretationType}`;
		case "trait_hypothesis":
			return `trait:${record.target}:${record.traitKey}`;
		case "commitment":
			return `commitment:${record.owner}:${record.commitmentType}`;
		case "topic_thread":
			return `topic:${record.topicKey}`;
		case "domain_node":
			return `domain:${record.domain}:${record.role}`;
		case "world_model_node":
			return `world_model:${record.conceptKey}`;
		case "authorization":
			return `authorization:${record.subjectCompanion}:${record.actionType}`;
		case "artifact":
			return record.sha256
				? `artifact:sha256:${record.sha256}`
				: record.path
					? `artifact:path:${record.path}`
					: null;
		default:
			return null;
	}
}

function textualValue(record: CompanionRecord): string {
	switch (record.family) {
		case "artifact":
			return record.title ?? record.path ?? record.id;
		case "observation":
			return record.content;
		case "interpretation":
			return record.content;
		case "reflection":
			return `${record.title}:${record.content}`;
		case "trait_hypothesis":
			return record.statement;
		case "commitment":
			return record.statement;
		case "ritual":
			return record.statement;
		case "topic_thread":
			return `${record.title}:${record.summary}`;
		case "domain_node":
			return record.description;
		case "world_model_node":
			return record.statement;
		case "authorization":
			return `${record.actionType}:${record.actionTier}:${record.granted}`;
		case "event":
			return record.eventType;
	}
}

function hasScopeMismatch(
	current: CompanionRecord,
	incoming: CompanionRecord,
): boolean {
	if (textualValue(current) !== textualValue(incoming)) {
		return false;
	}
	const currentScopeKeys = new Set(
		current.scopes.map((scope) => `${scope.type}:${scope.id}`),
	);
	const incomingScopeKeys = new Set(
		incoming.scopes.map((scope) => `${scope.type}:${scope.id}`),
	);
	if (currentScopeKeys.size !== incomingScopeKeys.size) {
		return true;
	}
	for (const key of currentScopeKeys) {
		if (!incomingScopeKeys.has(key)) {
			return true;
		}
	}
	return false;
}

function isStrongClaim(level: ClaimLevel): boolean {
	return STRONG_CLAIMS.includes(level);
}

function appendUnique(values: string[], next: string): string[] {
	return values.includes(next) ? values : [...values, next];
}
