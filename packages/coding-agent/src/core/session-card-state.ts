import * as path from "node:path";
import type { WorkingState } from "./working-state.js";

export type SessionLifecycle =
	| "idle"
	| "routing"
	| "planning"
	| "executing"
	| "verifying"
	| "waiting"
	| "partial"
	| "done"
	| "failed";

export type SessionCardItemKind =
	| "file"
	| "action"
	| "verification"
	| "question";

export interface SessionCardItem {
	id: string;
	title: string;
	kind: SessionCardItemKind;
}

export interface SessionCardState {
	sessionTitle: string;
	activeGoal?: string;
	lifecycle: SessionLifecycle;
	latestStateText: string;
	activeCompanion?: "solaris" | "atoman" | "blended";
	activeItems: SessionCardItem[];
	inProgress: boolean;
	stale: boolean;
	lastUpdatedAt: number;
}

export interface SessionCardSnapshotInput {
	sessionTitle: string;
	workingState: WorkingState;
	activeCompanion?: "solaris" | "atoman" | "blended";
	maxActiveItems?: number;
}

export interface SessionCardRuntimePatch {
	lifecycle?: SessionLifecycle;
	latestStateText?: string;
	stale?: boolean;
	lastUpdatedAt?: number;
}

function normalizeLine(
	text: string | undefined,
	fallback: string,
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

function deriveActiveGoal(workingState: WorkingState): string | undefined {
	const goal = normalizeLine(workingState.goal, "", 220);
	if (goal) {
		return goal;
	}
	const nextStep = normalizeLine(workingState.nextStep, "", 220);
	return nextStep || undefined;
}

function deriveActiveItems(
	workingState: WorkingState,
	maxItems: number,
): SessionCardItem[] {
	if (workingState.activeFiles.length > 0) {
		return workingState.activeFiles.slice(-maxItems).map((file) => ({
			id: `file:${file.path}`,
			title: `${path.basename(file.path)} [${file.status}]`,
			kind: "file",
		}));
	}

	if (workingState.pendingActions.length > 0) {
		return workingState.pendingActions
			.slice(0, maxItems)
			.map((action, index) => ({
				id: `action:${index}:${action}`,
				title: normalizeLine(action, action, 180),
				kind: "action",
			}));
	}

	if (workingState.verification.required.length > 0) {
		return workingState.verification.required
			.slice(0, maxItems)
			.map((item, index) => ({
				id: `verification:${index}:${item}`,
				title: normalizeLine(item, item, 180),
				kind: "verification",
			}));
	}

	if (workingState.openQuestions.length > 0) {
		return workingState.openQuestions
			.slice(0, maxItems)
			.map((question, index) => ({
				id: `question:${index}:${question}`,
				title: normalizeLine(question, question, 180),
				kind: "question",
			}));
	}

	return [];
}

export class SessionCardStateTracker {
	private lifecycle: SessionLifecycle;
	private latestStateText: string;
	private stale: boolean;
	private lastUpdatedAt: number;

	constructor(initial?: SessionCardRuntimePatch) {
		this.lifecycle = initial?.lifecycle ?? "idle";
		this.latestStateText = normalizeLine(
			initial?.latestStateText,
			"Ready",
			220,
		);
		this.stale = initial?.stale ?? false;
		this.lastUpdatedAt = initial?.lastUpdatedAt ?? Date.now();
	}

	applyPatch(patch?: SessionCardRuntimePatch): void {
		if (!patch) {
			return;
		}
		if (patch.lifecycle) {
			this.lifecycle = patch.lifecycle;
		}
		if (patch.latestStateText !== undefined) {
			this.latestStateText = normalizeLine(
				patch.latestStateText,
				this.latestStateText,
				220,
			);
		}
		if (patch.stale !== undefined) {
			this.stale = patch.stale;
		}
		this.lastUpdatedAt = patch.lastUpdatedAt ?? Date.now();
	}

	build(input: SessionCardSnapshotInput): SessionCardState {
		const maxActiveItems = Math.max(1, input.maxActiveItems ?? 3);
		return {
			sessionTitle: normalizeLine(input.sessionTitle, "Session", 80),
			activeGoal: deriveActiveGoal(input.workingState),
			lifecycle: this.lifecycle,
			latestStateText: this.latestStateText,
			activeCompanion: input.activeCompanion,
			activeItems: deriveActiveItems(input.workingState, maxActiveItems),
			inProgress: SessionCardStateTracker.isInProgressLifecycle(this.lifecycle),
			stale: this.stale,
			lastUpdatedAt: this.lastUpdatedAt,
		};
	}

	static isInProgressLifecycle(lifecycle: SessionLifecycle): boolean {
		return (
			lifecycle === "routing" ||
			lifecycle === "planning" ||
			lifecycle === "executing" ||
			lifecycle === "verifying" ||
			lifecycle === "partial"
		);
	}
}
