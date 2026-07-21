import type {
	AdmissionStatus,
	SubagentRole,
	SubagentRunSummary,
} from "./types.js";

export const ADMISSION_DELEGATION_CUSTOM_TYPE = "admission.delegation_dock";

export interface AdmissionDelegationSnapshot {
	readonly schemaVersion: 1;
	readonly runs: readonly SubagentRunSummary[];
}

export interface AdmissionDelegationSnapshotEntry {
	readonly type: string;
	readonly customType?: string;
	readonly data?: unknown;
}

const SUBAGENT_ROLES: readonly SubagentRole[] = [
	"scout",
	"researcher",
	"planner",
	"worker",
	"reviewer",
	"oracle",
	"custom",
];
const ADMISSION_STATUSES: readonly AdmissionStatus[] = [
	"admitted",
	"candidate",
	"blocked",
	"requires_approval",
	"verified",
	"stale",
	"empty",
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

function parseRun(value: unknown): SubagentRunSummary | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const id = value.id;
	const role = value.role;
	const label = value.label;
	const boundary = value.boundary;
	const outputContract = value.outputContract;
	const status = value.status;
	if (
		!isString(id) ||
		!isOneOf(role, SUBAGENT_ROLES) ||
		!isString(label) ||
		!isString(boundary) ||
		!isString(outputContract) ||
		!isOneOf(status, ADMISSION_STATUSES)
	) {
		return undefined;
	}
	return { id, role, label, boundary, outputContract, status };
}

export function createAdmissionDelegationSnapshot(
	runs: readonly SubagentRunSummary[],
): AdmissionDelegationSnapshot {
	return {
		schemaVersion: 1,
		runs,
	};
}

export function parseAdmissionDelegationSnapshot(
	value: unknown,
): AdmissionDelegationSnapshot | undefined {
	if (
		!isRecord(value) ||
		value.schemaVersion !== 1 ||
		!Array.isArray(value.runs)
	) {
		return undefined;
	}
	const runs = value.runs.map(parseRun);
	if (!runs.every((run): run is SubagentRunSummary => run !== undefined)) {
		return undefined;
	}
	return { schemaVersion: 1, runs };
}

export function restoreAdmissionDelegationSnapshot(
	entries: readonly AdmissionDelegationSnapshotEntry[],
): AdmissionDelegationSnapshot | undefined {
	for (let index = entries.length - 1; index >= 0; index -= 1) {
		const entry = entries[index];
		if (
			entry?.type !== "custom" ||
			entry.customType !== ADMISSION_DELEGATION_CUSTOM_TYPE
		) {
			continue;
		}
		const snapshot = parseAdmissionDelegationSnapshot(entry.data);
		if (snapshot) {
			return snapshot;
		}
	}
	return undefined;
}
