import type { StructuredJournalNotebookCandidate } from "../hardening/journal-writer.js";
import type {
	AdmissionStatus,
	ApprovalState,
	CreativeLoopSummary,
} from "./types.js";

export interface CreativeLoopCandidateInput {
	readonly intention: string;
	readonly critiqueSignal: string;
	readonly tasteCandidate: string;
	readonly createdAt: number;
	readonly status?: AdmissionStatus;
	readonly approvalState?: ApprovalState;
	readonly note?: string;
}

export interface CreativeLoopApprovalInput {
	readonly approvalState: Exclude<ApprovalState, "not_required">;
	readonly note?: string;
}

function normalizeText(value: string, fallback: string): string {
	const normalized = value.replace(/\s+/g, " ").trim();
	return normalized.length > 0 ? normalized : fallback;
}

function slugify(value: string): string {
	const slug = value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 42);
	return slug.length > 0 ? slug : "candidate";
}

function statusForApprovalState(
	approvalState: ApprovalState | undefined,
): AdmissionStatus | undefined {
	switch (approvalState) {
		case "required":
			return "requires_approval";
		case "approved":
		case "approved_with_notes":
			return "verified";
		case "rejected":
		case "blocked":
			return "blocked";
		case "not_required":
			return "candidate";
		case undefined:
			return undefined;
	}
}

function approvalStateForStatus(
	status: AdmissionStatus | undefined,
): ApprovalState {
	switch (status) {
		case "verified":
			return "approved";
		case "blocked":
			return "blocked";
		case "requires_approval":
		case undefined:
			return "required";
		case "admitted":
		case "candidate":
		case "stale":
		case "empty":
			return "required";
	}
}

export function createCreativeLoopSummary(
	input: CreativeLoopCandidateInput,
): CreativeLoopSummary {
	const intention = normalizeText(
		input.intention,
		"Review creative loop candidate",
	);
	const approvalState =
		input.approvalState ?? approvalStateForStatus(input.status);
	return {
		id: `creative-loop:${slugify(intention)}:${input.createdAt}`,
		intention,
		critiqueSignal: normalizeText(
			input.critiqueSignal,
			"creative/taste signal requires review",
		),
		tasteCandidate: normalizeText(
			input.tasteCandidate,
			"No durable taste rule proposed yet.",
		),
		status:
			input.status ??
			statusForApprovalState(approvalState) ??
			"requires_approval",
		approvalState,
		...(input.note ? { note: normalizeText(input.note, input.note) } : {}),
	};
}

export function createCreativeLoopSummaryFromNotebookCandidate(
	candidate: StructuredJournalNotebookCandidate,
	createdAt: number,
): CreativeLoopSummary {
	return createCreativeLoopSummary({
		intention: `${candidate.type} candidate → ${candidate.suggestedTarget}`,
		critiqueSignal: `${candidate.confidence} confidence · ${candidate.reason}`,
		tasteCandidate: candidate.possibleDurableTasteRule,
		createdAt,
		status: "requires_approval",
	});
}

export function updateCreativeLoopStatus(
	loop: CreativeLoopSummary,
	status: AdmissionStatus,
): CreativeLoopSummary {
	return {
		...loop,
		status,
		approvalState: loop.approvalState ?? approvalStateForStatus(status),
	};
}

export function updateCreativeLoopApproval(
	loop: CreativeLoopSummary,
	input: CreativeLoopApprovalInput,
): CreativeLoopSummary {
	return {
		...loop,
		approvalState: input.approvalState,
		status: statusForApprovalState(input.approvalState) ?? loop.status,
		...(input.note ? { note: normalizeText(input.note, input.note) } : {}),
	};
}
