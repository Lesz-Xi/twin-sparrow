import type { CrucibleVerifierFailure } from "../../../core/crucible/crucible-orchestrator.js";
import type { SupportStrength } from "../../../core/crucible/render-state/index.js";
import type { CrucibleSemanticPreviewOptions } from "./crucible-semantic-preview.js";

export type CrucibleSemanticSummaryStatus =
	| "pending"
	| "live"
	| "verified"
	| "blocked";

export interface CrucibleSemanticState {
	selectedObjectLabel?: string;
	selectedRelationLabel?: string;
	supportClassification?: SupportStrength;
	summaryStatus?: CrucibleSemanticSummaryStatus;
	resultLabel?: string;
	failureClassification?: CrucibleVerifierFailure["classification"];
}

export interface CrucibleSemanticPreviewSource {
	task: string;
	status: "idle" | "running" | "success" | "failed";
	phase: string;
	command?: string;
	resultLine?: string;
	semanticState?: CrucibleSemanticState;
}

export function createCrucibleSemanticPreview(
	source: CrucibleSemanticPreviewSource,
): CrucibleSemanticPreviewOptions | undefined {
	const semanticState = source.semanticState;
	const taskLabel =
		semanticState?.selectedObjectLabel ?? summarizeTask(source.task);
	if (!taskLabel) {
		return undefined;
	}

	const inferredEdge =
		semanticState?.selectedRelationLabel ?? summarizeCommand(source.command);
	const supportStrength =
		semanticState?.supportClassification ??
		resolveSupportStrength(source.status, source.command);
	const summaryStatus =
		semanticState?.summaryStatus ?? resolveSummaryStatus(source.status);
	const failureClassification = semanticState?.failureClassification;
	const nodeOverlays = resolveNodeOverlays(summaryStatus);
	const summaryOverlays = resolveSummaryOverlays(summaryStatus);
	const edgeOverlays = resolveEdgeOverlays(summaryStatus);
	const resultLabel =
		semanticState?.resultLabel ??
		summarizeResult(source.resultLine, source.status);
	const baseState = resolveBaseState(supportStrength, failureClassification);
	const edgeSupportType = resolveEdgeSupportType(
		supportStrength,
		failureClassification,
	);
	const hasConflict = resolveConflictPresentation(
		supportStrength,
		failureClassification,
	);
	const hasAssumptions = resolveAssumptionPresentation(
		summaryStatus,
		failureClassification,
	);

	return {
		title: "Semantic Preview",
		summary: {
			epistemic: {
				base: baseState,
				overlays: summaryOverlays,
				supportStrength,
			},
			provenance: {
				sourceCount: source.command ? 1 : 0,
				hasDirectEvidence: summaryStatus === "verified",
				hasConflicts: hasConflict,
				hasAssumptions: hasAssumptions,
				summary: resultLabel,
			},
			compact: true,
			failureClassification,
		},
		node: {
			label: taskLabel,
			valueLabel: resultLabel,
			epistemic: {
				base: baseState,
				overlays: nodeOverlays,
				supportStrength,
			},
			failureClassification,
		},
		edge: {
			label: inferredEdge,
			supportType: edgeSupportType,
			epistemic: {
				base: "inferred",
				overlays: edgeOverlays,
				supportStrength,
			},
			failureClassification,
		},
	};
}

function summarizeTask(task: string): string {
	const normalized = task.replace(/\s+/g, " ").trim();
	if (!normalized) {
		return "Crucible target";
	}
	return normalized.length > 28 ? `${normalized.slice(0, 25)}...` : normalized;
}

function summarizeCommand(command: string | undefined): string {
	if (!command) {
		return "Phase → Runtime evidence";
	}
	const normalized = command.replace(/\s+/g, " ").trim();
	return normalized.length > 36 ? `${normalized.slice(0, 33)}...` : normalized;
}

export function createCrucibleSemanticState(source: {
	task: string;
	status: CrucibleSemanticPreviewSource["status"];
	command?: string;
	resultLine?: string;
}): CrucibleSemanticState {
	return {
		selectedObjectLabel: summarizeTask(source.task),
		selectedRelationLabel: summarizeCommand(source.command),
		supportClassification: resolveSupportStrength(
			source.status,
			source.command,
		),
		summaryStatus: resolveSummaryStatus(source.status),
		resultLabel: summarizeResult(source.resultLine, source.status),
	};
}

function summarizeResult(
	resultLine: string | undefined,
	status: CrucibleSemanticPreviewSource["status"],
): string {
	if (resultLine && resultLine.trim().length > 0) {
		const normalized = resultLine.replace(/\s+/g, " ").trim();
		return normalized.length > 18
			? `${normalized.slice(0, 15)}...`
			: normalized;
	}
	switch (status) {
		case "success":
			return "verified";
		case "failed":
			return "blocked";
		case "running":
			return "live";
		case "idle":
			return "pending";
	}
}

function resolveSupportStrength(
	status: CrucibleSemanticPreviewSource["status"],
	command: string | undefined,
): "strong" | "moderate" | "weak" | "conflicted" | "unknown" {
	if (status === "success") {
		return "strong";
	}
	if (status === "failed") {
		return "conflicted";
	}
	if (command) {
		return "moderate";
	}
	return "unknown";
}

function resolveSummaryStatus(
	status: CrucibleSemanticPreviewSource["status"],
): CrucibleSemanticSummaryStatus {
	switch (status) {
		case "success":
			return "verified";
		case "failed":
			return "blocked";
		case "running":
			return "live";
		case "idle":
			return "pending";
	}
}

function resolveBaseState(
	supportStrength: SupportStrength,
	failureClassification: CrucibleSemanticState["failureClassification"],
): "observed" | "inferred" | "latent" {
	if (
		failureClassification === "missing-dependency" ||
		failureClassification === "module-resolution"
	) {
		return "latent";
	}
	if (supportStrength === "conflicted") {
		return "inferred";
	}
	return "observed";
}

function resolveEdgeSupportType(
	supportStrength: SupportStrength,
	failureClassification: CrucibleSemanticState["failureClassification"],
): "weak" | "inferred" {
	if (
		supportStrength === "weak" ||
		supportStrength === "conflicted" ||
		failureClassification === "missing-dependency" ||
		failureClassification === "module-resolution"
	) {
		return "weak";
	}
	return "inferred";
}

function resolveConflictPresentation(
	supportStrength: SupportStrength,
	failureClassification: CrucibleSemanticState["failureClassification"],
): boolean {
	if (
		failureClassification === "missing-dependency" ||
		failureClassification === "module-resolution"
	) {
		return false;
	}
	return supportStrength === "conflicted";
}

function resolveAssumptionPresentation(
	summaryStatus: CrucibleSemanticSummaryStatus,
	failureClassification: CrucibleSemanticState["failureClassification"],
): boolean {
	if (
		failureClassification === "missing-dependency" ||
		failureClassification === "module-resolution"
	) {
		return true;
	}
	return summaryStatus === "pending";
}

function resolveSummaryOverlays(
	status: CrucibleSemanticSummaryStatus,
): Array<"intervened" | "uncertain" | "changed"> {
	switch (status) {
		case "verified":
			return ["intervened"];
		case "blocked":
			return ["uncertain"];
		case "live":
			return ["changed"];
		case "pending":
			return [];
	}
}

function resolveNodeOverlays(
	status: CrucibleSemanticSummaryStatus,
): Array<"intervened" | "selected" | "uncertain"> {
	switch (status) {
		case "verified":
			return ["intervened", "selected"];
		case "blocked":
			return ["uncertain", "selected"];
		case "live":
			return ["selected"];
		case "pending":
			return [];
	}
}

function resolveEdgeOverlays(
	status: CrucibleSemanticSummaryStatus,
): Array<"changed" | "uncertain"> {
	switch (status) {
		case "verified":
			return ["changed"];
		case "blocked":
			return ["uncertain", "changed"];
		case "live":
			return ["changed"];
		case "pending":
			return [];
	}
}
