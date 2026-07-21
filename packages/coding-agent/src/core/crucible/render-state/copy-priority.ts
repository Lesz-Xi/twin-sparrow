import type {
	CompareContext,
	DeltaSummary,
	EpistemicState,
	ProvenanceSummary,
} from "./types.js";

export type RenderSurface =
	| "node"
	| "edge"
	| "inspector"
	| "provenance"
	| "intervention";

interface CopyPriorityInput {
	epistemic: EpistemicState;
	provenance?: ProvenanceSummary;
	delta?: DeltaSummary;
	compare?: CompareContext;
	warnings?: string[];
}

export function getCopyPrioritySections(
	surface: RenderSurface,
	input: CopyPriorityInput,
): string[] {
	switch (surface) {
		case "node":
			return getNodeCopyPriority(input);
		case "edge":
			return getEdgeCopyPriority(input);
		case "inspector":
			return getInspectorCopyPriority(input);
		case "provenance":
			return getProvenanceCopyPriority(input);
		case "intervention":
			return getInterventionCopyPriority(input);
	}
}

function getNodeCopyPriority({
	provenance,
	compare,
}: CopyPriorityInput): string[] {
	const sections = ["identity", "epistemic-state", "support-status"];
	if (compare?.mode !== undefined && compare.mode !== "none") {
		sections.push("comparison-status");
	}
	if (provenance?.hasAssumptions || provenance?.hasConflicts) {
		sections.push("warnings");
	}
	sections.push("secondary-metadata");
	return sections;
}

function getEdgeCopyPriority({
	provenance,
	delta,
}: CopyPriorityInput): string[] {
	const sections = ["identity", "epistemic-state", "support-status"];
	if (provenance?.hasConflicts) {
		sections.push("warnings");
	}
	if (delta?.changed) {
		sections.push("comparison-status");
	}
	sections.push("secondary-metadata");
	return sections;
}

function getInspectorCopyPriority({
	provenance,
	warnings,
}: CopyPriorityInput): string[] {
	const sections = ["identity", "epistemic-state", "support-status"];
	if (
		provenance?.hasAssumptions ||
		provenance?.hasConflicts ||
		(warnings?.length ?? 0) > 0
	) {
		sections.push("warnings");
	}
	sections.push("interpretation", "secondary-metadata");
	return sections;
}

function getProvenanceCopyPriority({
	provenance,
}: CopyPriorityInput): string[] {
	const sections = ["identity", "support-status"];
	if (!provenance?.hasDirectEvidence) {
		sections.push("warnings");
	}
	sections.push("evidence");
	if (provenance?.hasAssumptions || provenance?.hasConflicts) {
		sections.push("warnings");
	}
	sections.push("interpretation", "secondary-metadata");
	return Array.from(new Set(sections));
}

function getInterventionCopyPriority({
	compare,
	provenance,
}: CopyPriorityInput): string[] {
	const sections = ["identity", "epistemic-state"];
	if (provenance?.hasAssumptions || provenance?.hasConflicts) {
		sections.push("warnings");
	}
	sections.push("predicted-effects");
	if (compare?.mode !== undefined && compare.mode !== "none") {
		sections.push("comparison-status");
	}
	sections.push("execution", "secondary-metadata");
	return sections;
}
