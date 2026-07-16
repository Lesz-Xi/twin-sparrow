import type { AdmissionStatus, OperationVerificationSummary } from "./types.js";

export const ADMISSION_OPERATION_CUSTOM_TYPE = "admission.operation_dock";

export interface AdmissionOperationSnapshot {
	readonly schemaVersion: 1;
	readonly operations: readonly OperationVerificationSummary[];
}

export interface AdmissionOperationSnapshotEntry {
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

function parseOperation(
	value: unknown,
): OperationVerificationSummary | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const id = value.id;
	const label = value.label;
	const status = value.status;
	if (
		!isString(id) ||
		!isString(label) ||
		!isOneOf(status, ADMISSION_STATUSES)
	) {
		return undefined;
	}
	const rawEvidenceState = value.evidenceState;
	if (
		rawEvidenceState !== undefined &&
		rawEvidenceState !== "addressable" &&
		rawEvidenceState !== "reported_only"
	) {
		return undefined;
	}
	const evidenceState:
		| OperationVerificationSummary["evidenceState"]
		| undefined =
		rawEvidenceState === "addressable" || rawEvidenceState === "reported_only"
			? rawEvidenceState
			: undefined;
	return {
		id,
		label,
		status,
		...(isString(value.detail) ? { detail: value.detail } : {}),
		...(isString(value.artifactId) ? { artifactId: value.artifactId } : {}),
		...(isString(value.artifactDigest)
			? { artifactDigest: value.artifactDigest }
			: {}),
		...(isString(value.criterionId) ? { criterionId: value.criterionId } : {}),
		...(isString(value.evidenceRef) ? { evidenceRef: value.evidenceRef } : {}),
		...(evidenceState ? { evidenceState } : {}),
	};
}

export function createAdmissionOperationSnapshot(
	operations: readonly OperationVerificationSummary[],
): AdmissionOperationSnapshot {
	return {
		schemaVersion: 1,
		operations,
	};
}

export function parseAdmissionOperationSnapshot(
	value: unknown,
): AdmissionOperationSnapshot | undefined {
	if (
		!isRecord(value) ||
		value.schemaVersion !== 1 ||
		!Array.isArray(value.operations)
	) {
		return undefined;
	}
	const operations = value.operations.map(parseOperation);
	if (
		!operations.every(
			(operation): operation is OperationVerificationSummary =>
				operation !== undefined,
		)
	) {
		return undefined;
	}
	return { schemaVersion: 1, operations };
}

export function restoreAdmissionOperationSnapshot(
	entries: readonly AdmissionOperationSnapshotEntry[],
): AdmissionOperationSnapshot | undefined {
	for (let index = entries.length - 1; index >= 0; index -= 1) {
		const entry = entries[index];
		if (
			entry?.type !== "custom" ||
			entry.customType !== ADMISSION_OPERATION_CUSTOM_TYPE
		) {
			continue;
		}
		const snapshot = parseAdmissionOperationSnapshot(entry.data);
		if (snapshot) {
			return snapshot;
		}
	}
	return undefined;
}
