import type { WorkingState } from "./working-state.js";

export type ContradictionKind =
	| "verification_gap"
	| "plan_evidence_conflict"
	| "state_staleness";

export type ContradictionSeverity = "high" | "medium" | "low";
export type ContradictionConfidence = "high" | "medium" | "low";

export type IntentClass =
	| "inspect"
	| "edit"
	| "verify"
	| "ship"
	| "clarify"
	| "recover"
	| "unknown";

export interface RecentEvidence {
	recentEditedFiles: string[];
	recentReadFiles: string[];
	recentFailures: string[];
	recentSuccesses: string[];
	recentStatusMessages: string[];
	recentActions: IntentClass[];
}

export interface ContradictionInputSnapshot {
	goal: string;
	nextStep: string;
	pendingActions: string[];
	openQuestions: string[];
	activeFiles: string[];
	verification: {
		required: string[];
		completed: string[];
	};
	evidence: RecentEvidence;
}

export interface ContradictionSignal {
	kind: ContradictionKind;
	severity: ContradictionSeverity;
	confidence: ContradictionConfidence;
	message: string;
	evidence: string[];
	suggestedCorrection?: string;
}

export type ContradictionDetector = (
	snapshot: ContradictionInputSnapshot,
) => ContradictionSignal[];

const COMPLETION_POSTURE_PATTERN =
	/\b(done|complete|completed|completion|successful|success|ready to ship|ship it|all clear|looks good|fully green)\b/i;

function normalizeLine(text: string | undefined, maxLength = 220): string {
	if (!text) {
		return "";
	}
	const normalized = text.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) {
		return normalized;
	}
	return `${normalized.slice(0, maxLength - 1)}…`;
}

function normalizePath(text: string): string {
	return normalizeLine(text, 260);
}

function normalizeVerificationLabel(label: string): string {
	return normalizeLine(label)
		.replace(/^Verify\s+/i, "")
		.replace(/^Verified\s+/i, "")
		.toLowerCase();
}

function toUniqueEvidence(items: string[]): string[] {
	const seen = new Set<string>();
	const result: string[] = [];
	for (const item of items) {
		const normalized = normalizeLine(item);
		if (!normalized || seen.has(normalized)) {
			continue;
		}
		seen.add(normalized);
		result.push(normalized);
	}
	return result;
}

function buildEmptyEvidence(): RecentEvidence {
	return {
		recentEditedFiles: [],
		recentReadFiles: [],
		recentFailures: [],
		recentSuccesses: [],
		recentStatusMessages: [],
		recentActions: [],
	};
}

export function createContradictionInputSnapshot(
	workingState: WorkingState,
	evidence: Partial<RecentEvidence> = {},
): ContradictionInputSnapshot {
	return {
		goal: normalizeLine(workingState.goal),
		nextStep: normalizeLine(workingState.nextStep),
		pendingActions: workingState.pendingActions
			.map((action) => normalizeLine(action))
			.filter(Boolean),
		openQuestions: workingState.openQuestions
			.map((question) => normalizeLine(question))
			.filter(Boolean),
		activeFiles: workingState.activeFiles
			.map((file) => normalizePath(file.path))
			.filter(Boolean),
		verification: {
			required: workingState.verification.required
				.map((item) => normalizeLine(item))
				.filter(Boolean),
			completed: workingState.verification.completed
				.map((item) => normalizeLine(item))
				.filter(Boolean),
		},
		evidence: {
			...buildEmptyEvidence(),
			...evidence,
			recentEditedFiles: (evidence.recentEditedFiles ?? [])
				.map((file) => normalizePath(file))
				.filter(Boolean),
			recentReadFiles: (evidence.recentReadFiles ?? [])
				.map((file) => normalizePath(file))
				.filter(Boolean),
			recentFailures: (evidence.recentFailures ?? [])
				.map((item) => normalizeLine(item))
				.filter(Boolean),
			recentSuccesses: (evidence.recentSuccesses ?? [])
				.map((item) => normalizeLine(item))
				.filter(Boolean),
			recentStatusMessages: (evidence.recentStatusMessages ?? [])
				.map((item) => normalizeLine(item))
				.filter(Boolean),
			recentActions: evidence.recentActions ?? [],
		},
	};
}

export function classifyIntent(text: string | undefined): IntentClass {
	const normalized = normalizeLine(text).toLowerCase();
	if (!normalized) {
		return "unknown";
	}
	if (
		/(\bclarify\b|\bask\b|\bconfirm\b|\bquestion\b|\bunderstand\b)/.test(
			normalized,
		)
	) {
		return "clarify";
	}
	if (
		/(\brecover\b|\bfix\b|\bdebug\b|\bresolve\b|\baddress\b|\brepair\b)/.test(
			normalized,
		)
	) {
		return "recover";
	}
	if (
		/(\bship\b|\bmerge\b|\brelease\b|\bcomplete\b|\bfinalize\b|\bready\b)/.test(
			normalized,
		)
	) {
		return "ship";
	}
	if (
		/(\bverify\b|\bcheck\b|\blint\b|\btest\b|\btypecheck\b|\bvalidate\b)/.test(
			normalized,
		)
	) {
		return "verify";
	}
	if (
		/(\bedit\b|\bpatch\b|\bchange\b|\bimplement\b|\bbuild\b|\bwire\b|\bintegrate\b|\brefactor\b|\bcontinue\b)/.test(
			normalized,
		)
	) {
		return "edit";
	}
	if (
		/(\binspect\b|\bread\b|\breview\b|\blook at\b|\binvestigate\b|\bexplore\b)/.test(
			normalized,
		)
	) {
		return "inspect";
	}
	return "unknown";
}

function findOpenVerificationItems(
	snapshot: ContradictionInputSnapshot,
): string[] {
	const completed = new Set(
		snapshot.verification.completed.map(normalizeVerificationLabel),
	);
	return snapshot.verification.required.filter(
		(item) => !completed.has(normalizeVerificationLabel(item)),
	);
}

function hasCompletionPosture(snapshot: ContradictionInputSnapshot): boolean {
	if (classifyIntent(snapshot.nextStep) === "ship") {
		return true;
	}
	if (snapshot.evidence.recentActions.includes("ship")) {
		return true;
	}
	return snapshot.evidence.recentStatusMessages.some((message) =>
		COMPLETION_POSTURE_PATTERN.test(message),
	);
}

export function detectVerificationGap(
	snapshot: ContradictionInputSnapshot,
): ContradictionSignal[] {
	const openItems = findOpenVerificationItems(snapshot);
	if (openItems.length === 0 || !hasCompletionPosture(snapshot)) {
		return [];
	}

	return [
		{
			kind: "verification_gap",
			severity: "high",
			confidence: "high",
			message:
				"Completion posture conflicts with unresolved required verification.",
			evidence: toUniqueEvidence([
				...openItems
					.slice(0, 4)
					.map((item) => `verification required: ${item}`),
				...snapshot.evidence.recentStatusMessages
					.filter((message) => COMPLETION_POSTURE_PATTERN.test(message))
					.slice(0, 2)
					.map((message) => `status: ${message}`),
				snapshot.nextStep ? `next step: ${snapshot.nextStep}` : "",
			]),
			suggestedCorrection: `Resolve or explicitly complete verification before treating the task as done: ${openItems[0]}`,
		},
	];
}

function hasRecentRecovery(snapshot: ContradictionInputSnapshot): boolean {
	if (snapshot.evidence.recentActions.includes("recover")) {
		return true;
	}
	return snapshot.pendingActions.some(
		(action) => classifyIntent(action) === "recover",
	);
}

export function detectPlanEvidenceConflict(
	snapshot: ContradictionInputSnapshot,
): ContradictionSignal[] {
	if (snapshot.evidence.recentFailures.length === 0) {
		return [];
	}

	const nextIntent = classifyIntent(snapshot.nextStep);
	if (
		!(nextIntent === "ship" || nextIntent === "edit") ||
		hasRecentRecovery(snapshot)
	) {
		return [];
	}

	return [
		{
			kind: "plan_evidence_conflict",
			severity: "high",
			confidence: "medium",
			message: "The planned next move conflicts with fresh failure evidence.",
			evidence: toUniqueEvidence([
				snapshot.nextStep ? `next step: ${snapshot.nextStep}` : "",
				...snapshot.evidence.recentFailures
					.slice(0, 3)
					.map((failure) => `failure: ${failure}`),
			]),
			suggestedCorrection:
				"Insert an explicit recovery step before continuing implementation or completion.",
		},
	];
}

export function detectStateStaleness(
	snapshot: ContradictionInputSnapshot,
): ContradictionSignal[] {
	const signals: ContradictionSignal[] = [];
	const openVerification = findOpenVerificationItems(snapshot);

	if (
		snapshot.evidence.recentSuccesses.length > 0 &&
		openVerification.length > 0
	) {
		signals.push({
			kind: "state_staleness",
			severity: "medium",
			confidence: "medium",
			message:
				"Recent success evidence has not been reflected in verification state.",
			evidence: toUniqueEvidence([
				...snapshot.evidence.recentSuccesses
					.slice(0, 2)
					.map((success) => `success: ${success}`),
				...openVerification
					.slice(0, 3)
					.map((item) => `still required: ${item}`),
			]),
			suggestedCorrection:
				"Refresh verification state so completed work is no longer represented as still pending.",
		});
	}

	const activeFiles = new Set(
		snapshot.activeFiles.map((file) => normalizePath(file).toLowerCase()),
	);
	const offFocusEdits = snapshot.evidence.recentEditedFiles.filter(
		(file) => !activeFiles.has(normalizePath(file).toLowerCase()),
	);
	if (offFocusEdits.length > 0) {
		signals.push({
			kind: "state_staleness",
			severity: "medium",
			confidence: "medium",
			message: "Recent edits have drifted beyond the declared active file set.",
			evidence: toUniqueEvidence([
				...offFocusEdits.slice(0, 4).map((file) => `edited: ${file}`),
				...snapshot.activeFiles.slice(0, 4).map((file) => `active: ${file}`),
			]),
			suggestedCorrection:
				"Refresh active files so the declared focus matches recent execution.",
		});
	}

	return signals;
}

export function detectContradictions(
	snapshot: ContradictionInputSnapshot,
): ContradictionSignal[] {
	return [
		...detectVerificationGap(snapshot),
		...detectPlanEvidenceConflict(snapshot),
		...detectStateStaleness(snapshot),
	];
}
