import { createHash } from "node:crypto";
import type { CompanionOrientation } from "../companion/companion-context-packet.js";
import type { CompanionStore } from "../companion/companion-store.js";
import type {
	ClaimLevel,
	CompanionId,
	CompanionRecord,
	CompanionScope,
	EventRecord,
	JsonValue,
	ObservationRecord,
} from "../companion/companion-types.js";
import type {
	CognitiveBelief,
	CognitiveOption,
	CognitiveState,
	CognitiveUncertainty,
} from "./cognitive-types.js";

const MAX_PROMOTED_BELIEFS = 2;
const MAX_PROMOTED_UNCERTAINTIES = 2;
const MAX_PROMOTED_OPTIONS = 2;

type CognitivePromotionCategory = "belief" | "uncertainty" | "option";

type DesiredCognitiveCandidate = {
	record: ObservationRecord;
	category: CognitivePromotionCategory;
	slot: number;
};

export interface CognitiveCompanionPromotionInput {
	store: CompanionStore;
	state: CognitiveState;
	workspaceName: string;
	sessionId: string;
	companionOrientation?: CompanionOrientation;
	now?: string;
}

export interface CognitiveCompanionPromotionResult {
	promotedIds: string[];
}

function normalizeCompanion(
	orientation: CompanionOrientation | undefined,
): CompanionId | undefined {
	if (orientation === "solaris" || orientation === "atoman") {
		return orientation;
	}
	return undefined;
}

function stableId(prefix: string, seed: string): string {
	return `${prefix}-${createHash("sha256").update(seed).digest("hex").slice(0, 16)}`;
}

function toEvidenceProvenance(
	evidence: ReadonlyArray<{ source: string; ref: string; note?: string }>,
	limit = 6,
): string[] {
	return evidence.slice(0, limit).map((entry) => {
		const note = entry.note ? `:${entry.note}` : "";
		return `${entry.source}:${entry.ref}${note}`;
	});
}

function buildScopes(
	workspaceName: string,
	sessionId: string,
): CompanionScope[] {
	return [
		{ type: "project", id: workspaceName, label: workspaceName },
		{ type: "session", id: sessionId, label: sessionId },
	];
}

function clampConfidence(value: number): number {
	if (!Number.isFinite(value)) {
		return 0.5;
	}
	return Math.max(0, Math.min(1, value));
}

function scoreBelief(belief: CognitiveBelief): number {
	let score = belief.kind === "fact" ? 20 : 10;
	if (/^(Current goal|Current objective):/i.test(belief.statement)) {
		score += 40;
	}
	if (/Task phase is /i.test(belief.statement)) {
		score += 20;
	}
	if (/active file\(s\)/i.test(belief.statement)) {
		score -= 30;
	}
	score += belief.confidence * 10;
	return score;
}

function selectBeliefs(beliefs: readonly CognitiveBelief[]): CognitiveBelief[] {
	return [...beliefs]
		.sort((left, right) => scoreBelief(right) - scoreBelief(left))
		.slice(0, MAX_PROMOTED_BELIEFS);
}

function selectUncertainties(
	uncertainties: readonly CognitiveUncertainty[],
): CognitiveUncertainty[] {
	return [...uncertainties]
		.sort(
			(left, right) =>
				Number(right.blocking) - Number(left.blocking) ||
				left.statement.localeCompare(right.statement),
		)
		.slice(0, MAX_PROMOTED_UNCERTAINTIES);
}

function selectOptions(state: CognitiveState): CognitiveOption[] {
	const selectedOptionId = state.decision?.selectedOptionId;
	return [...state.options]
		.sort((left, right) => {
			const leftSelected = Number(left.id === selectedOptionId);
			const rightSelected = Number(right.id === selectedOptionId);
			if (rightSelected !== leftSelected) {
				return rightSelected - leftSelected;
			}
			return left.blockedBy.length - right.blockedBy.length;
		})
		.slice(0, MAX_PROMOTED_OPTIONS);
}

function serializeEvidence(
	evidence: ReadonlyArray<{ source: string; ref: string; note?: string }>,
): JsonValue[] {
	return evidence.map((entry) => ({
		source: entry.source,
		ref: entry.ref,
		note: entry.note ?? null,
	}));
}

function buildBaseObservation(params: {
	id: string;
	content: string;
	claimLevel: ClaimLevel;
	now: string;
	sourceCompanion?: CompanionId;
	tags: string[];
	confidence: number;
	workspaceName: string;
	sessionId: string;
	provenance: string[];
	structured: JsonValue;
}): ObservationRecord {
	return {
		id: params.id,
		family: "observation",
		modality: "derived",
		subject: "world",
		content: params.content,
		structured: params.structured,
		claimLevel: params.claimLevel,
		promotionStage: "candidate",
		createdAt: params.now,
		updatedAt: params.now,
		authoredBy: "system",
		sourceCompanion: params.sourceCompanion,
		confidence: clampConfidence(params.confidence),
		sensitivity: "low",
		scopes: buildScopes(params.workspaceName, params.sessionId),
		tags: params.tags,
		provenance: ["cognitive-core", ...params.provenance],
		supportIds: [],
		contradictsIds: [],
		supersedesIds: [],
		supersededByIds: [],
		userConfirmed: false,
	};
}

function buildBeliefRecord(
	belief: CognitiveBelief,
	slot: number,
	context: {
		now: string;
		workspaceName: string;
		sessionId: string;
		sourceCompanion?: CompanionId;
	},
): ObservationRecord {
	const claimLevel: ClaimLevel = belief.kind === "fact" ? "fact" : "inference";
	return buildBaseObservation({
		id: stableId("cog-belief", `${slot}:${claimLevel}:${belief.statement}`),
		content: belief.statement,
		claimLevel,
		now: context.now,
		sourceCompanion: context.sourceCompanion,
		tags: ["cognitive", "cognitive-belief", `claim:${claimLevel}`],
		confidence: belief.confidence,
		workspaceName: context.workspaceName,
		sessionId: context.sessionId,
		provenance: toEvidenceProvenance(belief.evidence),
		structured: {
			cognitiveKind: "belief",
			promotionSlot: slot,
			beliefId: belief.id,
			beliefKind: belief.kind,
			dependsOn: belief.dependsOn ?? [],
			contradictedBy: belief.contradictedBy ?? [],
			evidence: serializeEvidence(belief.evidence),
		},
	});
}

function buildUncertaintyRecord(
	uncertainty: CognitiveUncertainty,
	slot: number,
	context: {
		now: string;
		workspaceName: string;
		sessionId: string;
		sourceCompanion?: CompanionId;
	},
): ObservationRecord {
	return buildBaseObservation({
		id: stableId(
			"cog-uncertainty",
			`${slot}:${uncertainty.blocking}:${uncertainty.statement}`,
		),
		content: uncertainty.statement,
		claimLevel: "hypothesis",
		now: context.now,
		sourceCompanion: context.sourceCompanion,
		tags: [
			"cognitive",
			"cognitive-uncertainty",
			uncertainty.blocking ? "blocking" : "non-blocking",
		],
		confidence: uncertainty.blocking ? 0.55 : 0.45,
		workspaceName: context.workspaceName,
		sessionId: context.sessionId,
		provenance: toEvidenceProvenance(uncertainty.evidence),
		structured: {
			cognitiveKind: "uncertainty",
			promotionSlot: slot,
			uncertaintyId: uncertainty.id,
			blocking: uncertainty.blocking,
			evidence: serializeEvidence(uncertainty.evidence),
		},
	});
}

function buildOptionRecord(
	option: CognitiveOption,
	slot: number,
	selected: boolean,
	context: {
		now: string;
		workspaceName: string;
		sessionId: string;
		sourceCompanion?: CompanionId;
	},
): ObservationRecord {
	const blockedPenalty = Math.min(0.2, option.blockedBy.length * 0.05);
	return buildBaseObservation({
		id: stableId("cog-option", `${slot}:${option.kind}:${option.title}`),
		content: option.title,
		claimLevel: "hypothesis",
		now: context.now,
		sourceCompanion: context.sourceCompanion,
		tags: [
			"cognitive",
			"cognitive-option",
			option.kind,
			selected ? "selected" : "available",
		],
		confidence: selected ? 0.75 - blockedPenalty : 0.6 - blockedPenalty,
		workspaceName: context.workspaceName,
		sessionId: context.sessionId,
		provenance: toEvidenceProvenance(option.groundedBy),
		structured: {
			cognitiveKind: "option",
			promotionSlot: slot,
			optionId: option.id,
			optionKind: option.kind,
			rationale: option.rationale,
			blockedBy: option.blockedBy,
			selected,
			actionKind: option.actionCandidate?.kind ?? null,
			groundedBy: serializeEvidence(option.groundedBy),
		},
	});
}

function buildPromotionEvent(
	promotedIds: string[],
	context: {
		now: string;
		workspaceName: string;
		sessionId: string;
		sourceCompanion?: CompanionId;
		state: CognitiveState;
	},
): EventRecord {
	return {
		id: stableId(
			"cog-promotion",
			`${context.sessionId}:${context.now}:${promotedIds.join(",")}`,
		),
		family: "event",
		eventType: "memory_promotion",
		payload: {
			source: "cognitive_state",
			promotedIds,
			selectedOptionId: context.state.decision?.selectedOptionId ?? null,
			beliefCount: context.state.beliefs.length,
			uncertaintyCount: context.state.uncertainties.length,
			optionCount: context.state.options.length,
		},
		claimLevel: "fact",
		promotionStage: "candidate",
		createdAt: context.now,
		updatedAt: context.now,
		authoredBy: "system",
		sourceCompanion: context.sourceCompanion,
		confidence: 0.9,
		sensitivity: "low",
		scopes: buildScopes(context.workspaceName, context.sessionId),
		tags: ["cognitive", "memory-promotion"],
		provenance: [
			"cognitive-core",
			`cognitive-state:${context.state.updatedAt}`,
		],
		supportIds: promotedIds,
		contradictsIds: [],
		supersedesIds: [],
		supersededByIds: [],
		userConfirmed: false,
	};
}

function appendUnique(values: string[], next: string): string[] {
	return values.includes(next) ? values : [...values, next];
}

function getCognitiveCategory(
	record: CompanionRecord,
): CognitivePromotionCategory | undefined {
	if (record.family !== "observation") {
		return undefined;
	}
	if (record.tags.includes("cognitive-belief")) {
		return "belief";
	}
	if (record.tags.includes("cognitive-uncertainty")) {
		return "uncertainty";
	}
	if (record.tags.includes("cognitive-option")) {
		return "option";
	}
	return undefined;
}

function getPromotionSlot(record: CompanionRecord): number | undefined {
	if (
		record.family !== "observation" ||
		!record.structured ||
		typeof record.structured !== "object" ||
		Array.isArray(record.structured)
	) {
		return undefined;
	}
	const raw = (record.structured as Record<string, JsonValue>).promotionSlot;
	return typeof raw === "number" && Number.isInteger(raw) && raw >= 0
		? raw
		: undefined;
}

function buildDesiredCandidates(
	state: CognitiveState,
	context: {
		now: string;
		workspaceName: string;
		sessionId: string;
		sourceCompanion?: CompanionId;
	},
): DesiredCognitiveCandidate[] {
	const selectedOptionId = state.decision?.selectedOptionId;
	return [
		...selectBeliefs(state.beliefs).map((belief, slot) => ({
			record: buildBeliefRecord(belief, slot, context),
			category: "belief" as const,
			slot,
		})),
		...selectUncertainties(state.uncertainties).map((uncertainty, slot) => ({
			record: buildUncertaintyRecord(uncertainty, slot, context),
			category: "uncertainty" as const,
			slot,
		})),
		...selectOptions(state).map((option, slot) => ({
			record: buildOptionRecord(
				option,
				slot,
				option.id === selectedOptionId,
				context,
			),
			category: "option" as const,
			slot,
		})),
	];
}

function sameObservationState(
	left: ObservationRecord,
	right: ObservationRecord,
): boolean {
	const {
		createdAt: leftCreatedAt,
		updatedAt: leftUpdatedAt,
		...leftComparable
	} = left;
	const {
		createdAt: rightCreatedAt,
		updatedAt: rightUpdatedAt,
		...rightComparable
	} = right;
	void leftCreatedAt;
	void leftUpdatedAt;
	void rightCreatedAt;
	void rightUpdatedAt;
	return JSON.stringify(leftComparable) === JSON.stringify(rightComparable);
}

function mergeObservationVersion(
	existing: ObservationRecord,
	desired: ObservationRecord,
	now: string,
): ObservationRecord {
	return {
		...desired,
		createdAt: existing.createdAt,
		updatedAt: now,
		supersedesIds: Array.from(
			new Set([...existing.supersedesIds, ...desired.supersedesIds]),
		),
		supersededByIds: existing.supersededByIds,
		userConfirmed: existing.userConfirmed,
	};
}

function findPriorCandidateForSlot(
	records: CompanionRecord[],
	category: CognitivePromotionCategory,
	slot: number,
	excludeId: string,
): ObservationRecord | undefined {
	return records
		.filter(
			(record): record is ObservationRecord =>
				record.family === "observation" &&
				record.promotionStage === "candidate" &&
				getCognitiveCategory(record) === category &&
				getPromotionSlot(record) === slot &&
				record.id !== excludeId,
		)
		.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
}

export function promoteCognitiveStateToCompanionMemory(
	input: CognitiveCompanionPromotionInput,
): CognitiveCompanionPromotionResult {
	const now = input.now ?? new Date().toISOString();
	const sourceCompanion = normalizeCompanion(input.companionOrientation);
	const context = {
		now,
		workspaceName: input.workspaceName,
		sessionId: input.sessionId,
		sourceCompanion,
	};
	const existingRecords = input.store.readObjects();
	const existingById = new Map(
		existingRecords.map((record) => [record.id, record]),
	);
	const desiredCandidates = buildDesiredCandidates(input.state, context);
	const recordsToAppend: CompanionRecord[] = [];
	const promotedIds: string[] = [];

	for (const candidate of desiredCandidates) {
		const prior = findPriorCandidateForSlot(
			existingRecords,
			candidate.category,
			candidate.slot,
			candidate.record.id,
		);
		let nextRecord = candidate.record;

		if (prior) {
			recordsToAppend.push({
				...prior,
				promotionStage: "superseded",
				updatedAt: now,
				supersededByIds: appendUnique(
					prior.supersededByIds,
					candidate.record.id,
				),
			});
			nextRecord = {
				...nextRecord,
				supersedesIds: appendUnique(nextRecord.supersedesIds, prior.id),
			};
		}

		const existing = existingById.get(nextRecord.id);
		if (existing?.family === "observation") {
			const merged = mergeObservationVersion(existing, nextRecord, now);
			if (!sameObservationState(existing, merged)) {
				recordsToAppend.push(merged);
				promotedIds.push(merged.id);
			}
			continue;
		}

		recordsToAppend.push(nextRecord);
		promotedIds.push(nextRecord.id);
	}

	for (const record of recordsToAppend) {
		input.store.appendObject(record);
	}

	if (promotedIds.length > 0) {
		input.store.appendObject(
			buildPromotionEvent(promotedIds, { ...context, state: input.state }),
		);
	}

	return {
		promotedIds,
	};
}
