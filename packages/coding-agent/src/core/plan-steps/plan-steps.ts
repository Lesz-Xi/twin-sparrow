/**
 * Steps for ⌃O: a human-approved plan or the companion's own list.
 *
 * The newest approval/declaration wins (approval wins ties). Plan progress
 * remains digest-bound; own-list progress has a separate identity and never
 * implies approval. An approved plan with work left cannot be replaced by an
 * own declaration. Plans without a ledger still accept one legacy declaration.
 *
 * Steps are explicit, never guessed from headings or tool calls. Status moves
 * through persisted events, replayed in branch order. At most one step is
 * active; `done` is the companion's claim, not verification.
 *
 * Pure module: no session, TUI or tool dependencies.
 */

import type {
	ArtifactApprovalDecision,
	ArtifactLedgerProjection,
} from "../reviewable-artifacts/types.js";

export const PLAN_STEP_EVENT_CUSTOM_TYPE = "plan-step.event";
export const MAX_PLAN_STEPS = 30;
export const MAX_PLAN_STEP_LABEL_LENGTH = 120;

export type PlanStepStatus = "open" | "active" | "done";
export type PlanStepSource = "ledger" | "declared" | "own";

export interface PlanStepDefinition {
	readonly id: string;
	readonly label: string;
	/** `[x]` in the approved plan's ledger block. */
	readonly initiallyDone: boolean;
}

export interface PlanStep {
	readonly id: string;
	readonly label: string;
	readonly status: PlanStepStatus;
}

export interface ApprovedPlanRef {
	readonly artifactId: string;
	readonly digest: string;
	readonly label: string;
	readonly body: string;
	readonly approvedAt: string;
}

export type PlanStepSnapshot = {
	readonly planLabel: string;
	readonly steps: readonly PlanStep[];
} & (
	| {
			readonly source: "ledger" | "declared";
			readonly planArtifactId: string;
			readonly planDigest: string;
	  }
	| {
			readonly source: "own";
			readonly listId: string;
	  }
);

export type PlanStepEvent =
	| {
			readonly schemaVersion: 1;
			readonly type: "plan_step.declared";
			readonly planDigest: string;
			readonly steps: readonly {
				readonly id: string;
				readonly label: string;
			}[];
			readonly at: string;
	  }
	| {
			readonly schemaVersion: 1;
			readonly type: "plan_step.status";
			readonly planDigest: string;
			readonly stepId: string;
			readonly status: Exclude<PlanStepStatus, "open">;
			readonly at: string;
	  }
	| {
			readonly schemaVersion: 1;
			readonly type: "plan_step.list_declared";
			readonly listId: string;
			readonly steps: readonly {
				readonly id: string;
				readonly label: string;
			}[];
			readonly at: string;
	  }
	| {
			readonly schemaVersion: 1;
			readonly type: "plan_step.list_status";
			readonly listId: string;
			readonly stepId: string;
			readonly status: Exclude<PlanStepStatus, "open">;
			readonly at: string;
	  };

export type PlanStepCommand =
	| { readonly action: "declare"; readonly steps: readonly string[] }
	| { readonly action: "start" | "done"; readonly step: string };

export type PlanStepCommandResult =
	| { readonly ok: true; readonly event: PlanStepEvent | undefined }
	| { readonly ok: false; readonly error: string };

const APPROVED: ReadonlySet<ArtifactApprovalDecision> = new Set([
	"approved",
	"approved_with_notes",
]);

// ---------------------------------------------------------------------------
// Explicit ledger block
// ---------------------------------------------------------------------------

const LEDGER_HEADER = /^#{1,3}\s*Phase\s+TODO\s+Ledger\b/i;
const ANY_HEADING = /^#{1,6}\s+\S/;
const LEDGER_ROW =
	/^\s*[-*]\s*\[([ xX])\]\s*(?:(?:Phase\s*|P(?=\d))(\d+))?\s*[—–:.-]?\s*(.+?)\s*$/i;

function cleanLabel(value: string): string {
	return value
		.replace(/\s+status:.*$/i, "")
		.replace(/\*\*|__|`/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, MAX_PLAN_STEP_LABEL_LENGTH);
}

/**
 * Steps from the plan's `Phase TODO Ledger` block only. Returns [] when the
 * block is absent: callers must not fall back to headings.
 */
export function parsePhaseTodoLedger(body: string): PlanStepDefinition[] {
	const lines = body.replace(/\r\n/g, "\n").split("\n");
	const rows: { index?: number; label: string; done: boolean }[] = [];
	let inLedger = false;
	for (const line of lines) {
		if (LEDGER_HEADER.test(line)) {
			inLedger = true;
			continue;
		}
		if (!inLedger) continue;
		if (ANY_HEADING.test(line)) break;
		const match = line.match(LEDGER_ROW);
		if (!match) continue;
		const label = cleanLabel(match[3] ?? "");
		if (!label) continue;
		const index = match[2] === undefined ? undefined : Number(match[2]);
		rows.push({ index, label, done: match[1]?.toLowerCase() === "x" });
		if (rows.length >= MAX_PLAN_STEPS) break;
	}
	const numbered = rows.map((row) =>
		row.index === undefined ? undefined : `P${row.index}`,
	);
	const unique =
		numbered.every((id) => id !== undefined) &&
		new Set(numbered).size === numbered.length;
	return rows.map((row, position) => ({
		id: unique ? (numbered[position] as string) : String(position + 1),
		label: row.label,
		initiallyDone: row.done,
	}));
}

// ---------------------------------------------------------------------------
// Approved plan
// ---------------------------------------------------------------------------

/**
 * The most recently human-approved plan version in the ledger. A later
 * non-approving human decision on the same artifact withdraws it.
 */
export function findLatestApprovedPlan(
	projection: ArtifactLedgerProjection,
): ApprovedPlanRef | undefined {
	let latest: ApprovedPlanRef | undefined;
	for (const state of projection.artifacts) {
		const human = state.approvals.filter(
			(approval) => approval.actor.kind === "human",
		);
		const decision = human.at(-1);
		if (!decision || !APPROVED.has(decision.decision)) continue;
		const version = state.versions.find(
			(candidate) => candidate.digest === decision.artifactDigest,
		);
		if (!version || version.kind !== "plan") continue;
		if (version.payloadRef.kind !== "inline") continue;
		if (latest && latest.approvedAt > decision.createdAt) continue;
		latest = {
			artifactId: version.artifactId,
			digest: version.digest,
			label: version.label,
			body: version.payloadRef.content,
			approvedAt: decision.createdAt,
		};
	}
	return latest;
}

// ---------------------------------------------------------------------------
// Projection
// ---------------------------------------------------------------------------

function baseSteps(
	plan: ApprovedPlanRef,
	events: readonly PlanStepEvent[],
):
	| {
			source: Exclude<PlanStepSource, "own">;
			steps: readonly PlanStepDefinition[];
	  }
	| undefined {
	const ledger = parsePhaseTodoLedger(plan.body);
	if (ledger.length > 0) return { source: "ledger", steps: ledger };
	const declared = events.find(
		(event) =>
			event.type === "plan_step.declared" && event.planDigest === plan.digest,
	);
	if (declared?.type !== "plan_step.declared") return undefined;
	return {
		source: "declared",
		steps: declared.steps.map((step) => ({ ...step, initiallyDone: false })),
	};
}

/** The plan's own `# Title`, else its artifact label. */
export function planTitle(plan: ApprovedPlanRef): string {
	for (const line of plan.body.replace(/\r\n/g, "\n").split("\n")) {
		const match = line.match(/^#\s+(.+?)\s*#*\s*$/);
		if (match?.[1]) return cleanLabel(match[1]) || plan.label;
	}
	return plan.label;
}

function projectApprovedPlanSteps(
	plan: ApprovedPlanRef | undefined,
	events: readonly PlanStepEvent[],
): PlanStepSnapshot | undefined {
	if (!plan) return undefined;
	const base = baseSteps(plan, events);
	if (!base) return undefined;
	const status = new Map<string, PlanStepStatus>(
		base.steps.map((step) => [step.id, step.initiallyDone ? "done" : "open"]),
	);
	for (const event of events) {
		if (event.type !== "plan_step.status") continue;
		if (event.planDigest !== plan.digest || !status.has(event.stepId)) continue;
		for (const [id, current] of status) {
			if (current === "active") status.set(id, "open");
		}
		status.set(event.stepId, event.status);
	}
	return {
		planArtifactId: plan.artifactId,
		planDigest: plan.digest,
		planLabel: planTitle(plan),
		source: base.source,
		steps: base.steps.map((step) => ({
			id: step.id,
			label: step.label,
			status: status.get(step.id) ?? "open",
		})),
	};
}

/** Newest authority wins, including an approval whose plan has no list yet. */
export function projectPlanSteps(
	plan: ApprovedPlanRef | undefined,
	events: readonly PlanStepEvent[],
): PlanStepSnapshot | undefined {
	let declared:
		| Extract<PlanStepEvent, { type: "plan_step.list_declared" }>
		| undefined;
	let declarationIndex = -1;
	for (const [index, event] of events.entries()) {
		if (event.type !== "plan_step.list_declared") continue;
		if (declared && event.at < declared.at) continue;
		declared = event;
		declarationIndex = index;
	}
	if (!declared || (plan && plan.approvedAt >= declared.at)) {
		return projectApprovedPlanSteps(plan, events);
	}
	const steps: PlanStep[] = declared.steps.map((step) => ({
		...step,
		status: "open",
	}));
	for (const event of events.slice(declarationIndex + 1)) {
		if (
			event.type !== "plan_step.list_status" ||
			event.listId !== declared.listId
		)
			continue;
		const target = steps.find((step) => step.id === event.stepId);
		if (!target) continue;
		for (const [index, step] of steps.entries()) {
			if (step.id === target.id)
				steps[index] = { ...step, status: event.status };
			else if (step.status === "active")
				steps[index] = { ...step, status: "open" };
		}
	}
	return { source: "own", listId: declared.listId, planLabel: "Work", steps };
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

const DECLARED_PHASE = /^(?:Phase\s*|P)(\d+)\s*[—–:.·-]?\s+(\S.*)$/i;

/**
 * Plans that name their phases (P0, Phase 1) keep those ids when every
 * declared label carries a distinct one; otherwise steps are numbered 1..n.
 */
function declaredSteps(
	labels: readonly string[],
): { id: string; label: string }[] {
	const named = labels.map((label) => label.match(DECLARED_PHASE));
	const ids = named.map((match) => (match ? `P${Number(match[1])}` : ""));
	if (named.every(Boolean) && new Set(ids).size === ids.length) {
		return named.map((match, index) => ({
			id: ids[index] as string,
			label: (match as RegExpMatchArray)[2] as string,
		}));
	}
	return labels.map((label, index) => ({ id: String(index + 1), label }));
}

function resolveStepId(
	snapshot: PlanStepSnapshot,
	raw: string,
): string | undefined {
	const wanted = raw
		.trim()
		.toUpperCase()
		.replace(/^PHASE\s*/, "P");
	const exact = snapshot.steps.find((step) => step.id.toUpperCase() === wanted);
	if (exact) return exact.id;
	const bare = wanted.replace(/^P(?=\d)/, "");
	return snapshot.steps.find((step) => step.id.replace(/^P/, "") === bare)?.id;
}

export function applyPlanStepCommand(
	plan: ApprovedPlanRef | undefined,
	events: readonly PlanStepEvent[],
	command: PlanStepCommand,
	at: string,
): PlanStepCommandResult {
	const snapshot = projectPlanSteps(plan, events);
	if (command.action === "declare") {
		const approved = projectApprovedPlanSteps(plan, events);
		if (approved?.steps.some((step) => step.status !== "done")) {
			return {
				ok: false,
				error:
					approved.source === "ledger"
						? "The approved plan already lists its steps in its Phase TODO Ledger and has steps left; use start and done."
						: "Steps were already declared for this approved plan and it has steps left; use start and done.",
			};
		}
		const labels = command.steps.map(cleanLabel).filter(Boolean);
		if (labels.length === 0) {
			return { ok: false, error: "Declare at least one step." };
		}
		if (labels.length > MAX_PLAN_STEPS) {
			return {
				ok: false,
				error: `Declare at most ${MAX_PLAN_STEPS} steps.`,
			};
		}
		const steps = declaredSteps(labels);
		return {
			ok: true,
			event:
				plan && !approved && snapshot?.source !== "own"
					? {
							schemaVersion: 1,
							type: "plan_step.declared",
							planDigest: plan.digest,
							steps,
							at,
						}
					: {
							schemaVersion: 1,
							type: "plan_step.list_declared",
							// Pure, branch-local identity, unique even for equal clock ticks.
							listId: `own:${at}:${events.length}`,
							steps,
							at,
						},
		};
	}
	if (!snapshot) {
		return {
			ok: false,
			error: plan
				? "The approved plan has no step list yet. Declare its steps first (action: declare)."
				: "No step list in this session. Declare a list first (action: declare).",
		};
	}
	const stepId = resolveStepId(snapshot, command.step);
	if (!stepId) {
		const ids = snapshot.steps.map((step) => step.id).join(", ");
		return {
			ok: false,
			error: `Unknown step "${command.step}". Steps: ${ids}.`,
		};
	}
	const target = command.action === "start" ? "active" : "done";
	const current = snapshot.steps.find((step) => step.id === stepId)?.status;
	if (
		current === target &&
		(target === "active" ||
			!snapshot.steps.some((step) => step.status === "active"))
	)
		return { ok: true, event: undefined };
	return {
		ok: true,
		event:
			snapshot.source === "own"
				? {
						schemaVersion: 1,
						type: "plan_step.list_status",
						listId: snapshot.listId,
						stepId,
						status: target,
						at,
					}
				: {
						schemaVersion: 1,
						type: "plan_step.status",
						planDigest: snapshot.planDigest,
						stepId,
						status: target,
						at,
					},
	};
}

// ---------------------------------------------------------------------------
// Persistence (session custom entries)
// ---------------------------------------------------------------------------

export interface PlanStepSessionEntry {
	readonly type: string;
	readonly customType?: string;
	readonly data?: unknown;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

export function isPlanStepEvent(value: unknown): value is PlanStepEvent {
	if (!isRecord(value) || value.schemaVersion !== 1) return false;
	if (!isNonEmptyString(value.at)) return false;
	const own =
		value.type === "plan_step.list_status" ||
		value.type === "plan_step.list_declared";
	if (!isNonEmptyString(own ? value.listId : value.planDigest)) return false;
	if (
		value.type === "plan_step.status" ||
		value.type === "plan_step.list_status"
	) {
		return (
			isNonEmptyString(value.stepId) &&
			(value.status === "active" || value.status === "done")
		);
	}
	if (
		value.type === "plan_step.declared" ||
		value.type === "plan_step.list_declared"
	) {
		return (
			Array.isArray(value.steps) &&
			value.steps.length > 0 &&
			value.steps.length <= MAX_PLAN_STEPS &&
			value.steps.every(
				(step) =>
					isRecord(step) &&
					isNonEmptyString(step.id) &&
					isNonEmptyString(step.label),
			) &&
			(!own ||
				new Set(value.steps.map((step) => step.id)).size === value.steps.length)
		);
	}
	return false;
}

/** Valid plan-step events in branch order; malformed entries are skipped. */
export function restorePlanStepEvents(
	entries: readonly PlanStepSessionEntry[],
): PlanStepEvent[] {
	return entries.flatMap((entry) =>
		entry.type === "custom" &&
		entry.customType === PLAN_STEP_EVENT_CUSTOM_TYPE &&
		isPlanStepEvent(entry.data)
			? [entry.data]
			: [],
	);
}

// ---------------------------------------------------------------------------
// Text form (tool results)
// ---------------------------------------------------------------------------

export function formatPlanStepsText(snapshot: PlanStepSnapshot): string {
	const done = snapshot.steps.filter((step) => step.status === "done").length;
	const lines = [
		`${snapshot.planLabel} · ${done} of ${snapshot.steps.length} done`,
	];
	if (snapshot.source === "own")
		lines.push("its own list · not an approved plan");
	for (const step of snapshot.steps) {
		const mark = step.status === "done" ? "[x]" : "[ ]";
		const now = step.status === "active" ? "  ← now" : "";
		lines.push(`${mark} ${step.id}  ${step.label}${now}`);
	}
	return lines.join("\n");
}
