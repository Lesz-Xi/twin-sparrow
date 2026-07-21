import type {
	AdmissionStatus,
	ApprovalState,
	CreativeLoopSummary,
} from "./types.js";

export const ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE = "admission.creative_loop";

export interface AdmissionCreativeLoopSnapshot {
	readonly schemaVersion: 1;
	readonly loops: readonly CreativeLoopSummary[];
}

export interface AdmissionCreativeLoopSnapshotEntry {
	readonly type: string;
	readonly customType?: string;
	readonly data?: unknown;
}

const ADMISSION_STATUSES: readonly AdmissionStatus[] = [
	"admitted",
	"candidate",
	"blocked",
	"requires_approval",
	"verified",
	"stale",
	"empty",
];
const APPROVAL_STATES: readonly ApprovalState[] = [
	"not_required",
	"required",
	"approved",
	"approved_with_notes",
	"rejected",
	"blocked",
];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
	return typeof value === "string";
}

function isOneOf<T extends string>(
	value: unknown,
	values: readonly T[],
): value is T {
	return isString(value) && values.includes(value as T);
}

function parseLoop(value: unknown): CreativeLoopSummary | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const id = value.id;
	const intention = value.intention;
	const critiqueSignal = value.critiqueSignal;
	const tasteCandidate = value.tasteCandidate;
	const status = value.status;
	// Asserted, then validated by the isOneOf guard below — strict:false does not
	// narrow `unknown` through a negated type guard, so annotate the intent.
	const approvalState = value.approvalState as ApprovalState | undefined;
	if (
		!isString(id) ||
		!isString(intention) ||
		!isString(critiqueSignal) ||
		!isString(tasteCandidate) ||
		!isOneOf(status, ADMISSION_STATUSES)
	) {
		return undefined;
	}
	if (approvalState !== undefined && !isOneOf(approvalState, APPROVAL_STATES)) {
		return undefined;
	}
	return {
		id,
		intention,
		critiqueSignal,
		tasteCandidate,
		status,
		...(approvalState ? { approvalState } : {}),
		...(isString(value.note) ? { note: value.note } : {}),
	};
}

export function createAdmissionCreativeLoopSnapshot(
	loops: readonly CreativeLoopSummary[],
): AdmissionCreativeLoopSnapshot {
	return {
		schemaVersion: 1,
		loops,
	};
}

export function parseAdmissionCreativeLoopSnapshot(
	value: unknown,
): AdmissionCreativeLoopSnapshot | undefined {
	if (
		!isRecord(value) ||
		value.schemaVersion !== 1 ||
		!Array.isArray(value.loops)
	) {
		return undefined;
	}
	const loops = value.loops.map(parseLoop);
	if (!loops.every((loop): loop is CreativeLoopSummary => loop !== undefined)) {
		return undefined;
	}
	return { schemaVersion: 1, loops };
}

export function restoreAdmissionCreativeLoopSnapshot(
	entries: readonly AdmissionCreativeLoopSnapshotEntry[],
): AdmissionCreativeLoopSnapshot | undefined {
	for (let index = entries.length - 1; index >= 0; index -= 1) {
		const entry = entries[index];
		if (
			entry?.type !== "custom" ||
			entry.customType !== ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE
		) {
			continue;
		}
		const snapshot = parseAdmissionCreativeLoopSnapshot(entry.data);
		if (snapshot) {
			return snapshot;
		}
	}
	return undefined;
}
