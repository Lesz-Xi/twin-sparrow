import type { AdmissionStatus, OperationVerificationSummary } from "./types.js";

export interface OperationVerificationInput {
	readonly label: string;
	readonly createdAt: number;
	readonly status?: AdmissionStatus;
	readonly detail?: string;
	readonly operationId?: string;
}

function normalizeLine(text: string, maxLength = 180): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	return normalized.length > maxLength ? `${normalized.slice(0, maxLength - 3)}...` : normalized;
}

function slugify(text: string): string {
	return (
		normalizeLine(text, 60)
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "verification"
	);
}

export function createOperationVerificationSummary(input: OperationVerificationInput): OperationVerificationSummary {
	const label = normalizeLine(input.label);
	return {
		id: input.operationId ?? `operation-verification:${slugify(label)}:${input.createdAt}`,
		label,
		status: input.status ?? "requires_approval",
		...(input.detail ? { detail: normalizeLine(input.detail, 220) } : {}),
	};
}

export function updateOperationVerificationSummary(
	summary: OperationVerificationSummary,
	input: Pick<OperationVerificationInput, "status" | "detail">,
): OperationVerificationSummary {
	return {
		...summary,
		...(input.status ? { status: input.status } : {}),
		...(input.detail ? { detail: normalizeLine(input.detail, 220) } : {}),
	};
}
