import * as path from "node:path";
import type {
	WorkingState,
	WorkingStateArtifactReference,
	WorkingStateTaskType,
} from "../working-state.js";
import {
	type AdmissionContextBundle,
	createContextBundleEvidenceSlices,
	createContextBundleOperationRows,
	type VisibleContextSourceInput,
} from "./admission-context-bundle.js";
import type {
	AdmissionInstrumentState,
	AdmissionStatus,
	ApprovalState,
	ArtifactReviewSummary,
	CreativeLoopSummary,
	EvidenceSlice,
	MemoryAtomSummary,
	OperationVerificationSummary,
	SubagentRunSummary,
	TaskArcPhase,
	VerificationState,
} from "./types.js";

export interface AdmissionInstrumentSupplementalState {
	readonly contextShelf?: readonly EvidenceSlice[];
	readonly memoryLedger?: readonly MemoryAtomSummary[];
	readonly delegationDock?: readonly SubagentRunSummary[];
	readonly artifactReview?: readonly ArtifactReviewSummary[];
	readonly creativeLoop?: readonly CreativeLoopSummary[];
	readonly operationDock?: readonly OperationVerificationSummary[];
}

export interface AdmissionInstrumentSnapshotInput {
	readonly workingState: WorkingState;
	readonly maxItemsPerSurface?: number;
	readonly supplemental?: AdmissionInstrumentSupplementalState;
	readonly contextBundle?: AdmissionContextBundle;
}

function normalizeLine(
	text: string | undefined,
	fallback = "",
	maxLength = 180,
): string {
	const normalized = text?.replace(/\s+/g, " ").trim();
	if (!normalized) {
		return fallback;
	}
	return normalized.length > maxLength
		? `${normalized.slice(0, maxLength - 3)}...`
		: normalized;
}

function limitItems<T>(items: readonly T[], maxItems: number): readonly T[] {
	return items.slice(0, Math.max(1, maxItems));
}

function mergeSurface<T>(
	derived: readonly T[],
	supplemental: readonly T[] | undefined,
	maxItems: number,
): readonly T[] {
	return limitItems([...derived, ...(supplemental ?? [])], maxItems);
}

function taskTypeToPhase(taskType: WorkingStateTaskType): TaskArcPhase {
	switch (taskType) {
		case "implementation":
		case "debug":
			return "implementing";
		case "review":
		case "analysis":
		case "docs":
			return "planning";
	}
	return "planning";
}

function deriveVerificationState(
	workingState: WorkingState,
): VerificationState {
	const required = workingState.verification.required;
	if (required.length === 0) {
		return "not_required";
	}
	const completed = new Set(workingState.verification.completed);
	const completedCount = required.filter((item) => completed.has(item)).length;
	if (completedCount === 0) {
		return "required";
	}
	return completedCount === required.length ? "passed" : "partial";
}

function deriveApprovalState(workingState: WorkingState): ApprovalState {
	if (workingState.openQuestions.length > 0) {
		return "required";
	}
	if (workingState.pendingActions.length > 0) {
		return "required";
	}
	return "not_required";
}

function fileStatusToAdmissionStatus(status: string): AdmissionStatus {
	return status === "done" ? "verified" : "admitted";
}

function visibleSourcesFromWorkingState(
	workingState: WorkingState,
): VisibleContextSourceInput[] {
	return workingState.activeFiles.map((file) => ({
		path: file.path,
		displayName: path.basename(file.path),
		sourceKind: "file",
		detail: normalizeLine(
			file.lastChangeSummary ?? `${file.path} · visible · not admitted`,
			file.path,
			220,
		),
	}));
}

function deriveContextShelf(
	workingState: WorkingState,
	contextBundle: AdmissionContextBundle | undefined,
): EvidenceSlice[] {
	if (contextBundle) {
		return createContextBundleEvidenceSlices(
			contextBundle,
			visibleSourcesFromWorkingState(workingState),
		);
	}
	return workingState.activeFiles.map((file) => ({
		id: `file:${file.path}`,
		source: "working-state",
		label: `${path.basename(file.path)} [${file.status}]`,
		detail: normalizeLine(file.lastChangeSummary ?? file.path, file.path, 220),
		claimStatus: "observed",
		decision: "admit_to_working_context",
		status: fileStatusToAdmissionStatus(file.status),
	}));
}

function deriveMemoryLedger(workingState: WorkingState): MemoryAtomSummary[] {
	return workingState.establishedFacts.map((fact, index) => ({
		id: `fact:${index}:${fact}`,
		kind: "fact",
		label: normalizeLine(fact, fact, 180),
		scope: "session",
		provenance: "working-state.establishedFacts",
		status: "admitted",
	}));
}

function inferArtifactType(
	artifact: WorkingStateArtifactReference,
): ArtifactReviewSummary["artifactType"] {
	const lowerLocation = artifact.location.toLowerCase();
	const lowerSummary = artifact.summary.toLowerCase();
	if (lowerLocation.endsWith(".diff") || lowerSummary.includes("diff")) {
		return "diff";
	}
	if (lowerLocation.endsWith(".md") && lowerSummary.includes("plan")) {
		return "plan";
	}
	if (lowerLocation.endsWith(".md") && lowerSummary.includes("spec")) {
		return "spec";
	}
	if (lowerSummary.includes("review")) {
		return "review";
	}
	return "raw_output";
}

function deriveArtifactReview(
	workingState: WorkingState,
): ArtifactReviewSummary[] {
	const artifactRows = workingState.artifacts.rawOutputs.map(
		(artifact, index) => ({
			id: `artifact:${index}:${artifact.location}`,
			artifactType: inferArtifactType(artifact),
			label: normalizeLine(
				artifact.summary || artifact.location,
				artifact.location,
				180,
			),
			source: artifact.source,
			approvalState: "not_required" as const,
			status: "candidate" as const,
			detail: normalizeLine(artifact.location, artifact.location, 220),
		}),
	);

	const pendingActionRows = workingState.pendingActions.map(
		(action, index) => ({
			id: `pending-action:${index}:${action}`,
			artifactType: "plan" as const,
			label: normalizeLine(action, action, 180),
			source: "working-state.pendingActions",
			approvalState: "required" as const,
			status: "requires_approval" as const,
		}),
	);

	const questionRows = workingState.openQuestions.map((question, index) => ({
		id: `open-question:${index}:${question}`,
		artifactType: "review" as const,
		label: normalizeLine(question, question, 180),
		source: "working-state.openQuestions",
		approvalState: "required" as const,
		status: "requires_approval" as const,
	}));

	return [...pendingActionRows, ...questionRows, ...artifactRows];
}

function deriveOperationDock(
	workingState: WorkingState,
): OperationVerificationSummary[] {
	const completed = new Set(workingState.verification.completed);
	return workingState.verification.required.map((item, index) => {
		const verified = completed.has(item);
		return {
			id: `verification:${index}:${item}`,
			label: normalizeLine(item, item, 180),
			status: verified ? "verified" : "requires_approval",
			detail: verified ? "verification passed" : "verification required",
		};
	});
}

export function buildAdmissionInstrumentState(
	input: AdmissionInstrumentSnapshotInput,
): AdmissionInstrumentState {
	const maxItems = Math.max(1, input.maxItemsPerSurface ?? 6);
	const workingState = input.workingState;
	const supplemental = input.supplemental;
	return {
		taskArc: {
			goal: normalizeLine(
				workingState.goal || workingState.nextStep,
				"No active goal",
				220,
			),
			taskType: workingState.taskType,
			phase: taskTypeToPhase(workingState.taskType),
			approvalState: deriveApprovalState(workingState),
			verificationState: deriveVerificationState(workingState),
			nextStep: normalizeLine(workingState.nextStep, "", 220) || undefined,
		},
		contextShelf: mergeSurface(
			deriveContextShelf(workingState, input.contextBundle),
			supplemental?.contextShelf,
			maxItems,
		),
		memoryLedger: mergeSurface(
			deriveMemoryLedger(workingState),
			supplemental?.memoryLedger,
			maxItems,
		),
		delegationDock: mergeSurface([], supplemental?.delegationDock, maxItems),
		artifactReview: mergeSurface(
			deriveArtifactReview(workingState),
			supplemental?.artifactReview,
			maxItems,
		),
		creativeLoop: mergeSurface([], supplemental?.creativeLoop, maxItems),
		operationDock: mergeSurface(
			deriveOperationDock(workingState),
			[
				...(input.contextBundle
					? createContextBundleOperationRows(input.contextBundle, maxItems)
					: []),
				...(supplemental?.operationDock ?? []),
			],
			maxItems,
		),
	};
}
