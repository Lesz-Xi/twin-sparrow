import type {
	AdmissionStatus,
	SubagentRole,
	SubagentRunSummary,
} from "./types.js";

export interface DelegationRunInput {
	readonly role: SubagentRole;
	readonly label: string;
	readonly boundary: string;
	readonly outputContract: string;
	readonly createdAt: number;
	readonly status?: AdmissionStatus;
}

function normalizeLine(text: string, maxLength = 180): string {
	const normalized = text.replace(/\s+/g, " ").trim();
	return normalized.length > maxLength
		? `${normalized.slice(0, maxLength - 3)}...`
		: normalized;
}

export function createDelegationRunSummary(
	input: DelegationRunInput,
): SubagentRunSummary {
	const label = normalizeLine(input.label, 180);
	const boundary = normalizeLine(input.boundary, 180);
	const outputContract = normalizeLine(input.outputContract, 180);
	return {
		id: `twin-sparrow-subagents:${input.role}:${input.createdAt}`,
		role: input.role,
		label,
		boundary,
		outputContract,
		status: input.status ?? "candidate",
	};
}

export function updateDelegationRunStatus(
	run: SubagentRunSummary,
	status: AdmissionStatus,
): SubagentRunSummary {
	return { ...run, status };
}
