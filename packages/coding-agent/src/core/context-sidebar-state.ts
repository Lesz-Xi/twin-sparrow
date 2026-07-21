import * as path from "node:path";
import type { WorkingState } from "./working-state.js";

export type ContextItemKind =
	| "file"
	| "action"
	| "verification"
	| "question"
	| "fact"
	| "artifact";
export type ContextItemSection = "active" | "suggested" | "available";

export interface ContextItem {
	id: string;
	title: string;
	kind: ContextItemKind;
	section: ContextItemSection;
	detail?: string;
}

export interface ContextSidebarState {
	active: ContextItem[];
	suggested: ContextItem[];
	available: ContextItem[];
}

export interface ContextSidebarSnapshotInput {
	workingState: WorkingState;
	maxItemsPerSection?: number;
}

function normalizeLine(
	text: string | undefined,
	fallback = "",
	maxLength = 220,
): string {
	const normalized = text?.replace(/\s+/g, " ").trim();
	if (!normalized) {
		return fallback;
	}
	return normalized.length > maxLength
		? `${normalized.slice(0, maxLength - 3)}...`
		: normalized;
}

function limitItems<T>(items: T[], maxItems: number): T[] {
	return items.slice(0, Math.max(1, maxItems));
}

function deriveActiveItems(workingState: WorkingState): ContextItem[] {
	return workingState.activeFiles.map((file) => ({
		id: `file:${file.path}`,
		title: `${path.basename(file.path)} [${file.status}]`,
		kind: "file",
		section: "active",
		detail: normalizeLine(file.path, file.path, 240),
	}));
}

function deriveSuggestedItems(workingState: WorkingState): ContextItem[] {
	const actionItems = workingState.pendingActions.map((action, index) => ({
		id: `action:${index}:${action}`,
		title: normalizeLine(action, action, 180),
		kind: "action" as const,
		section: "suggested" as const,
	}));

	const verificationItems = workingState.verification.required
		.filter((item) => !workingState.verification.completed.includes(item))
		.map((item, index) => ({
			id: `verification:${index}:${item}`,
			title: normalizeLine(item, item, 180),
			kind: "verification" as const,
			section: "suggested" as const,
		}));

	const questionItems = workingState.openQuestions.map((question, index) => ({
		id: `question:${index}:${question}`,
		title: normalizeLine(question, question, 180),
		kind: "question" as const,
		section: "suggested" as const,
	}));

	return [...actionItems, ...verificationItems, ...questionItems];
}

function deriveAvailableItems(workingState: WorkingState): ContextItem[] {
	const factItems = workingState.establishedFacts.map((fact, index) => ({
		id: `fact:${index}:${fact}`,
		title: normalizeLine(fact, fact, 180),
		kind: "fact" as const,
		section: "available" as const,
	}));

	const artifactItems = workingState.artifacts.rawOutputs.map(
		(artifact, index) => ({
			id: `artifact:${index}:${artifact.location}`,
			title: normalizeLine(
				artifact.summary || artifact.location,
				artifact.location,
				180,
			),
			kind: "artifact" as const,
			section: "available" as const,
			detail: normalizeLine(
				`${artifact.source}: ${artifact.location}`,
				artifact.location,
				220,
			),
		}),
	);

	return [...factItems, ...artifactItems];
}

export function buildContextSidebarState(
	input: ContextSidebarSnapshotInput,
): ContextSidebarState {
	const maxItems = Math.max(1, input.maxItemsPerSection ?? 6);
	return {
		active: limitItems(deriveActiveItems(input.workingState), maxItems),
		suggested: limitItems(deriveSuggestedItems(input.workingState), maxItems),
		available: limitItems(deriveAvailableItems(input.workingState), maxItems),
	};
}
