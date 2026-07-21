import type {
	AdmissionStatus,
	ApprovalState,
	ArtifactActionGateState,
	ArtifactReviewLifecycle,
	ArtifactReviewSectionApproval,
	ArtifactReviewSectionSummary,
	ArtifactReviewSummary,
} from "./types.js";

export const ADMISSION_ARTIFACTS_CUSTOM_TYPE = "admission.command_artifacts";

export interface AdmissionArtifactSnapshot {
	readonly schemaVersion: 1;
	readonly artifacts: readonly ArtifactReviewSummary[];
	readonly pendingArtifactIds: readonly string[];
}

export interface AdmissionArtifactSnapshotEntry {
	readonly type: string;
	readonly customType?: string;
	readonly data?: unknown;
}

const ARTIFACT_TYPES = [
	"plan",
	"spec",
	"diff",
	"review",
	"raw_output",
	"unknown",
] as const;
const APPROVAL_STATES: readonly ApprovalState[] = [
	"not_required",
	"required",
	"approved",
	"approved_with_notes",
	"rejected",
	"blocked",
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
const ARTIFACT_LIFECYCLES: readonly ArtifactReviewLifecycle[] = [
	"requested",
	"produced",
	"approved",
	"blocked",
];
const SECTION_APPROVAL_STATES: readonly ArtifactReviewSectionApproval[] = [
	"required",
	"approved",
	"needs_revision",
	"blocked",
];
const ACTION_GATE_STATES: readonly ArtifactActionGateState[] = [
	"locked",
	"unlocked",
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

function readOptionalString(
	record: Record<string, unknown>,
	key: string,
): string | undefined {
	const value = record[key];
	return isString(value) ? value : undefined;
}

function parseSection(
	value: unknown,
): ArtifactReviewSectionSummary | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const heading = value.heading;
	const preview = value.preview;
	const approvalState = value.approvalState;
	if (
		!isString(heading) ||
		!isString(preview) ||
		!isOneOf(approvalState, SECTION_APPROVAL_STATES)
	) {
		return undefined;
	}
	return {
		heading,
		preview,
		approvalState,
		...(isString(value.note) ? { note: value.note } : {}),
	};
}

function parseSections(
	value: unknown,
): readonly ArtifactReviewSectionSummary[] | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (!Array.isArray(value)) {
		return undefined;
	}
	const sections = value.map(parseSection);
	return sections.every(
		(section): section is ArtifactReviewSectionSummary => section !== undefined,
	)
		? sections
		: undefined;
}

function parseArtifact(value: unknown): ArtifactReviewSummary | undefined {
	if (!isRecord(value)) {
		return undefined;
	}
	const id = value.id;
	const artifactType = value.artifactType;
	const label = value.label;
	const source = value.source;
	const approvalState = value.approvalState;
	const status = value.status;
	if (
		!isString(id) ||
		!isOneOf(artifactType, ARTIFACT_TYPES) ||
		!isString(label) ||
		!isString(source) ||
		!isOneOf(approvalState, APPROVAL_STATES) ||
		!isOneOf(status, ADMISSION_STATUSES)
	) {
		return undefined;
	}
	const lifecycle = value.lifecycle;
	const actionGate = value.actionGate;
	const sections = parseSections(value.sections);
	if (value.sections !== undefined && sections === undefined) {
		return undefined;
	}
	return {
		id,
		artifactType,
		label,
		source,
		approvalState,
		status,
		...(isOneOf(lifecycle, ARTIFACT_LIFECYCLES) ? { lifecycle } : {}),
		...(readOptionalString(value, "detail")
			? { detail: readOptionalString(value, "detail") }
			: {}),
		...(readOptionalString(value, "preview")
			? { preview: readOptionalString(value, "preview") }
			: {}),
		...(sections ? { sections } : {}),
		...(isOneOf(actionGate, ACTION_GATE_STATES) ? { actionGate } : {}),
		...(readOptionalString(value, "actionGateReason")
			? { actionGateReason: readOptionalString(value, "actionGateReason") }
			: {}),
	};
}

export function createAdmissionArtifactSnapshot(
	artifacts: readonly ArtifactReviewSummary[],
	pendingArtifactIds: readonly string[],
): AdmissionArtifactSnapshot {
	return {
		schemaVersion: 1,
		artifacts,
		pendingArtifactIds,
	};
}

export function parseAdmissionArtifactSnapshot(
	value: unknown,
): AdmissionArtifactSnapshot | undefined {
	if (!isRecord(value) || value.schemaVersion !== 1) {
		return undefined;
	}
	const artifactsValue = value.artifacts;
	const pendingValue = value.pendingArtifactIds;
	if (!Array.isArray(artifactsValue) || !Array.isArray(pendingValue)) {
		return undefined;
	}
	const artifacts = artifactsValue.map(parseArtifact);
	if (
		!artifacts.every(
			(artifact): artifact is ArtifactReviewSummary => artifact !== undefined,
		)
	) {
		return undefined;
	}
	if (!pendingValue.every(isString)) {
		return undefined;
	}
	return {
		schemaVersion: 1,
		artifacts,
		pendingArtifactIds: pendingValue,
	};
}

export function restoreAdmissionArtifactSnapshot(
	entries: readonly AdmissionArtifactSnapshotEntry[],
): AdmissionArtifactSnapshot | undefined {
	for (let index = entries.length - 1; index >= 0; index -= 1) {
		const entry = entries[index];
		if (
			entry?.type !== "custom" ||
			entry.customType !== ADMISSION_ARTIFACTS_CUSTOM_TYPE
		) {
			continue;
		}
		const snapshot = parseAdmissionArtifactSnapshot(entry.data);
		if (snapshot) {
			return snapshot;
		}
	}
	return undefined;
}
