import type { AdmissionStatus, OperationVerificationSummary } from "./types.js";

export interface OperationVerificationInput {
	readonly label: string;
	readonly createdAt: number;
	readonly status?: AdmissionStatus;
	readonly detail?: string;
	readonly operationId?: string;
	readonly artifactId?: string;
	readonly artifactDigest?: string;
	readonly criterionId?: string;
	readonly evidenceRef?: string;
}

function normalizeLine(text: string, maxLength = 180): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	return normalized.length > maxLength
		? `${normalized.slice(0, maxLength - 3)}...`
		: normalized;
}

function slugify(text: string): string {
	return (
		normalizeLine(text, 60)
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "verification"
	);
}

export function createOperationVerificationSummary(
	input: OperationVerificationInput,
): OperationVerificationSummary {
	const label = normalizeLine(input.label);
	const evidenceState = input.evidenceRef
		? "addressable"
		: input.status === "verified"
			? "reported_only"
			: undefined;
	const detail = input.detail
		? normalizeLine(input.detail, 220)
		: evidenceState === "reported_only"
			? "reported verification only; no addressable evidence"
			: undefined;
	return {
		id:
			input.operationId ??
			`operation-verification:${slugify(label)}:${input.createdAt}`,
		label,
		status: input.status ?? "requires_approval",
		...(detail ? { detail } : {}),
		...(input.artifactId ? { artifactId: input.artifactId } : {}),
		...(input.artifactDigest ? { artifactDigest: input.artifactDigest } : {}),
		...(input.criterionId ? { criterionId: input.criterionId } : {}),
		...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}),
		...(evidenceState ? { evidenceState } : {}),
	};
}

export function updateOperationVerificationSummary(
	summary: OperationVerificationSummary,
	input: Pick<
		OperationVerificationInput,
		| "status"
		| "detail"
		| "artifactId"
		| "artifactDigest"
		| "criterionId"
		| "evidenceRef"
	>,
): OperationVerificationSummary {
	const evidenceState = input.evidenceRef
		? "addressable"
		: input.status === "verified" && !summary.evidenceRef
			? "reported_only"
			: summary.evidenceState;
	return {
		...summary,
		...(input.status ? { status: input.status } : {}),
		...(input.detail ? { detail: normalizeLine(input.detail, 220) } : {}),
		...(input.artifactId ? { artifactId: input.artifactId } : {}),
		...(input.artifactDigest ? { artifactDigest: input.artifactDigest } : {}),
		...(input.criterionId ? { criterionId: input.criterionId } : {}),
		...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}),
		...(evidenceState ? { evidenceState } : {}),
	};
}
