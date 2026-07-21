import {
	type RetrievalOptions,
	retrieveRelevantRecords,
} from "./companion-memory-engine.js";
import type { CompanionStore } from "./companion-store.js";
import type {
	ActionTier,
	AuthorizationRecord,
	CompanionId,
	CompanionRecord,
	CompanionScope,
	PromotionStage,
} from "./companion-types.js";

export type CompanionOrientation = CompanionId | "blended";

export interface CompanionContextPacket {
	orientation: CompanionOrientation;
	rationale: string;
	activeScopes: CompanionScope[];
	continuity: {
		commitments: string[];
		rituals: string[];
		unresolved: string[];
		stableTruths: string[];
	};
	retrievedMemories: string[];
	sensitivityFlags: string[];
	autonomyState: {
		maxAllowedTier: ActionTier;
		standingAuthorizations: string[];
	};
}

export interface CompanionContextPacketOptions {
	orientation?: CompanionOrientation;
	rationale?: string;
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>;
	now?: string;
	maxRetrieved?: number;
	includeSubjective?: boolean;
}

export function createCompanionContextPacket(
	records: CompanionRecord[],
	authorizations: AuthorizationRecord[],
	options: CompanionContextPacketOptions = {},
): CompanionContextPacket {
	const orientation = options.orientation ?? "blended";
	const visibleRecords = records.filter(
		(record) => !isInvisibleToContinuityPacket(record),
	);
	const activeScopes = resolveActiveScopes(
		visibleRecords,
		options.scopes ?? [],
	);
	const retrievalOptions: RetrievalOptions = {
		scopes: options.scopes,
		includeSubjective: options.includeSubjective ?? true,
		maxResults: options.maxRetrieved ?? 8,
	};
	const retrieved = ensureOrientationSignal(
		retrieveRelevantRecords(visibleRecords, retrievalOptions)
			.filter(
				({ record }) =>
					orientation === "blended" ||
					record.sourceCompanion === undefined ||
					record.sourceCompanion === orientation,
			)
			.slice(0, options.maxRetrieved ?? 5),
		visibleRecords,
		orientation,
		options.maxRetrieved ?? 5,
	);
	const now = options.now ?? new Date().toISOString();
	const standingAuthorizations = selectStandingAuthorizations(
		authorizations,
		orientation,
		now,
	);
	const sensitiveRecords = selectSensitiveRecords(
		visibleRecords,
		orientation,
		options.scopes,
	);

	return {
		orientation,
		rationale:
			options.rationale ??
			defaultRationale(orientation, activeScopes, retrieved.length),
		activeScopes,
		continuity: {
			commitments: selectCommitments(visibleRecords, options.scopes),
			rituals: selectRituals(visibleRecords, options.scopes),
			unresolved: selectUnresolved(visibleRecords, options.scopes),
			stableTruths: selectStableTruths(visibleRecords, options.scopes),
		},
		retrievedMemories: retrieved.map(({ record }) => summarizeRecord(record)),
		sensitivityFlags: collectSensitivityFlags(sensitiveRecords),
		autonomyState: {
			maxAllowedTier: resolveMaxAllowedTier(standingAuthorizations),
			standingAuthorizations: standingAuthorizations.map((record) =>
				summarizeAuthorization(record),
			),
		},
	};
}

export function createCompanionContextPacketFromStore(
	store: CompanionStore,
	options: CompanionContextPacketOptions = {},
): CompanionContextPacket {
	return createCompanionContextPacket(
		store.readObjects(),
		store.readAuthorizations(),
		options,
	);
}

export const SHARED_DOCTRINE_LINE =
	"Reason/Explanation/Rationality: Solaris understands the shape, Atoman chooses the move, both make meaning clear and keep claims answerable to reality.";

export interface FormatCompanionContextPacketOptions {
	includeRetrievedMemories?: boolean;
}

export function formatCompanionContextPacket(
	packet: CompanionContextPacket,
	options: FormatCompanionContextPacketOptions = {},
): string[] {
	const lines = [
		`Orientation: ${formatOrientation(packet.orientation)}`,
		`Rationale: ${packet.rationale}`,
		SHARED_DOCTRINE_LINE,
		formatInlineList(
			"Active scopes",
			packet.activeScopes.map((scope) => `${scope.label} (${scope.type})`),
		),
		formatInlineList("Commitments", packet.continuity.commitments),
		formatInlineList("Rituals", packet.continuity.rituals),
		formatInlineList("Unresolved", packet.continuity.unresolved),
		formatInlineList("Stable truths", packet.continuity.stableTruths),
		formatInlineList("Sensitivity flags", packet.sensitivityFlags),
		`Autonomy max tier: ${packet.autonomyState.maxAllowedTier}`,
		formatInlineList(
			"Standing authorizations",
			packet.autonomyState.standingAuthorizations,
		),
	];

	if (options.includeRetrievedMemories ?? true) {
		lines.push(
			formatInlineList("Retrieved memories", packet.retrievedMemories),
		);
	}

	return lines;
}

function isSupersededCandidateCognitiveRecord(
	record: CompanionRecord,
): boolean {
	return (
		record.family === "observation" &&
		record.promotionStage === "candidate" &&
		record.tags.includes("cognitive") &&
		record.supersededByIds.length > 0
	);
}

function isInvisibleToContinuityPacket(record: CompanionRecord): boolean {
	return (
		record.promotionStage === "superseded" ||
		isSupersededCandidateCognitiveRecord(record)
	);
}

function resolveActiveScopes(
	records: CompanionRecord[],
	queryScopes: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): CompanionScope[] {
	if (queryScopes.length > 0) {
		const matchedScopes = records.flatMap((record) =>
			record.scopes.filter((scope) =>
				queryScopes.some(
					(queryScope) =>
						queryScope.type === scope.type && queryScope.id === scope.id,
				),
			),
		);
		return dedupeScopes(matchedScopes);
	}

	const preferredScopes = records
		.flatMap((record) => record.scopes)
		.filter((scope) => scope.type !== "global")
		.slice(0, 6);
	return dedupeScopes(preferredScopes);
}

function selectCommitments(
	records: CompanionRecord[],
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): string[] {
	return records
		.filter(
			(record): record is Extract<CompanionRecord, { family: "commitment" }> =>
				record.family === "commitment" &&
				record.active &&
				isDurableEnough(record.promotionStage) &&
				matchesScopes(record, scopes),
		)
		.sort(compareByPromotionThenTime)
		.slice(0, 4)
		.map((record) => record.statement);
}

function selectRituals(
	records: CompanionRecord[],
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): string[] {
	return records
		.filter(
			(record): record is Extract<CompanionRecord, { family: "ritual" }> =>
				record.family === "ritual" &&
				isDurableEnough(record.promotionStage) &&
				matchesScopes(record, scopes),
		)
		.sort(compareByPromotionThenTime)
		.slice(0, 4)
		.map((record) => record.statement);
}

function selectUnresolved(
	records: CompanionRecord[],
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): string[] {
	return records
		.filter((record) => matchesScopes(record, scopes))
		.filter(
			(record) =>
				record.contradictsIds.length > 0 ||
				(record.family === "world_model_node" &&
					record.status === "under_tension") ||
				(record.family === "topic_thread" && record.active),
		)
		.sort(compareByPromotionThenTime)
		.slice(0, 4)
		.map((record) => summarizeRecord(record));
}

function selectStableTruths(
	records: CompanionRecord[],
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): string[] {
	return records
		.filter((record) => matchesScopes(record, scopes))
		.filter(
			(record) =>
				(record.claimLevel === "fact" || record.claimLevel === "confirmed") &&
				isDurableEnough(record.promotionStage) &&
				record.family !== "interpretation" &&
				record.family !== "reflection" &&
				record.family !== "trait_hypothesis",
		)
		.sort(compareByPromotionThenTime)
		.slice(0, 4)
		.map((record) => summarizeRecord(record));
}

function collectSensitivityFlags(records: CompanionRecord[]): string[] {
	const flags = new Set<string>();
	for (const record of records) {
		if (record.sensitivity === "low") {
			continue;
		}
		flags.add(`${record.sensitivity}: ${summarizeRecord(record)}`);
	}
	return [...flags].slice(0, 5);
}

function selectSensitiveRecords(
	records: CompanionRecord[],
	orientation: CompanionOrientation,
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): CompanionRecord[] {
	return records
		.filter((record) => record.sensitivity !== "low")
		.filter((record) => matchesScopes(record, scopes))
		.filter(
			(record) =>
				orientation === "blended" ||
				record.sourceCompanion === undefined ||
				record.sourceCompanion === orientation,
		)
		.sort(compareByPromotionThenTime)
		.slice(0, 5);
}

function selectStandingAuthorizations(
	authorizations: AuthorizationRecord[],
	orientation: CompanionOrientation,
	now: string,
): AuthorizationRecord[] {
	return authorizations
		.filter((record) => record.granted)
		.filter((record) => !record.expiresAt || record.expiresAt >= now)
		.filter(
			(record) =>
				orientation === "blended" ||
				record.subjectCompanion === "shared" ||
				record.subjectCompanion === orientation,
		)
		.sort(
			(left, right) =>
				right.actionTier - left.actionTier ||
				right.updatedAt.localeCompare(left.updatedAt),
		);
}

function resolveMaxAllowedTier(
	authorizations: AuthorizationRecord[],
): ActionTier {
	let tier: ActionTier = 0;
	for (const authorization of authorizations) {
		if (authorization.actionTier > tier) {
			tier = authorization.actionTier;
		}
	}
	return tier;
}

function summarizeAuthorization(record: AuthorizationRecord): string {
	return `${record.subjectCompanion} may ${record.actionType} at tier ${record.actionTier}`;
}

function formatObservationSummary(
	record: Extract<CompanionRecord, { family: "observation" }>,
): string {
	if (
		record.promotionStage === "candidate" &&
		record.tags.includes("cognitive")
	) {
		return `Provisional cognitive support: ${record.content}`;
	}
	return record.content;
}

function summarizeRecord(record: CompanionRecord): string {
	switch (record.family) {
		case "artifact":
			return record.title ?? record.path ?? `artifact ${record.id}`;
		case "observation":
			return formatObservationSummary(record);
		case "interpretation":
			return `${record.interpreter}: ${record.content}`;
		case "reflection":
			return `${record.title}: ${record.content}`;
		case "trait_hypothesis":
			return record.statement;
		case "commitment":
			return record.statement;
		case "ritual":
			return record.statement;
		case "topic_thread":
			return `${record.title}: ${record.summary}`;
		case "domain_node":
			return `${record.domain}: ${record.description}`;
		case "world_model_node":
			return record.statement;
		case "authorization":
			return summarizeAuthorization(record);
		case "event":
			return `${record.eventType} (${record.id})`;
	}
}

function ensureOrientationSignal(
	retrieved: Array<{
		record: CompanionRecord;
		score: number;
		reasons: string[];
	}>,
	records: CompanionRecord[],
	orientation: CompanionOrientation,
	maxRetrieved: number,
): Array<{ record: CompanionRecord; score: number; reasons: string[] }> {
	if (orientation === "blended") {
		return retrieved;
	}
	if (
		retrieved.some(
			({ record }) =>
				record.sourceCompanion === orientation &&
				isOrientationSpecificSubjective(record),
		)
	) {
		return retrieved;
	}

	const candidate = records.find(
		(record) =>
			record.sourceCompanion === orientation &&
			isOrientationSpecificSubjective(record),
	);
	if (!candidate) {
		return retrieved;
	}

	const injected = dedupeRetrieved([
		...retrieved,
		{
			record: candidate,
			score: Number.MIN_SAFE_INTEGER,
			reasons: ["orientation-signal"],
		},
	]);
	if (injected.length <= maxRetrieved) {
		return injected;
	}
	return [
		...injected.slice(0, Math.max(0, maxRetrieved - 1)),
		injected[injected.length - 1]!,
	];
}

function defaultRationale(
	orientation: CompanionOrientation,
	activeScopes: CompanionScope[],
	retrievedCount: number,
): string {
	const scopePhrase =
		activeScopes.length > 0
			? `focused on ${activeScopes.map((scope) => scope.label).join(", ")}`
			: "operating without a narrowed scope";
	return `${formatOrientation(orientation)} is foregrounded, ${scopePhrase}, with ${retrievedCount} continuity memories selected.`;
}

function formatOrientation(orientation: CompanionOrientation): string {
	switch (orientation) {
		case "solaris":
			return "Solaris";
		case "atoman":
			return "Atoman";
		case "blended":
			return "Atoman & Solaris";
	}
}

function formatInlineList(label: string, items: string[]): string {
	return `${label}: ${items.length > 0 ? items.join(" | ") : "none"}`;
}

function matchesScopes(
	record: CompanionRecord,
	scopes?: Array<
		Pick<CompanionScope, "type"> & Partial<Pick<CompanionScope, "id">>
	>,
): boolean {
	if (!scopes || scopes.length === 0) {
		return true;
	}
	return scopes.every((scopeQuery) =>
		record.scopes.some(
			(scope) =>
				scope.type === scopeQuery.type &&
				(scopeQuery.id === undefined || scope.id === scopeQuery.id),
		),
	);
}

function dedupeRetrieved(
	retrieved: Array<{
		record: CompanionRecord;
		score: number;
		reasons: string[];
	}>,
): Array<{ record: CompanionRecord; score: number; reasons: string[] }> {
	const seen = new Set<string>();
	const deduped: Array<{
		record: CompanionRecord;
		score: number;
		reasons: string[];
	}> = [];
	for (const entry of retrieved) {
		if (seen.has(entry.record.id)) {
			continue;
		}
		seen.add(entry.record.id);
		deduped.push(entry);
	}
	return deduped;
}

function dedupeScopes(scopes: CompanionScope[]): CompanionScope[] {
	const seen = new Set<string>();
	const deduped: CompanionScope[] = [];
	for (const scope of scopes) {
		const key = `${scope.type}:${scope.id}`;
		if (seen.has(key)) {
			continue;
		}
		seen.add(key);
		deduped.push(scope);
	}
	return deduped;
}

function compareByPromotionThenTime(
	left: CompanionRecord,
	right: CompanionRecord,
): number {
	return (
		promotionRank(right.promotionStage) - promotionRank(left.promotionStage) ||
		right.updatedAt.localeCompare(left.updatedAt)
	);
}

function promotionRank(stage: PromotionStage): number {
	switch (stage) {
		case "canonical":
			return 4;
		case "durable":
			return 3;
		case "scoped":
			return 2;
		case "candidate":
			return 1;
		case "captured":
			return 0;
		case "deprecated":
			return -1;
		case "superseded":
			return -2;
	}
}

function isDurableEnough(stage: PromotionStage): boolean {
	return stage === "durable" || stage === "canonical";
}

function isOrientationSpecificSubjective(record: CompanionRecord): boolean {
	return (
		record.family === "interpretation" ||
		record.family === "reflection" ||
		record.family === "trait_hypothesis"
	);
}
