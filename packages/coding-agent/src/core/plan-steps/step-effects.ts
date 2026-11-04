/** Persisted effects in assistant tool-call order, never result-arrival order. */
import { ReviewableArtifactLedger } from "../reviewable-artifacts/artifact-ledger.js";
import { restoreReviewableArtifactEvents } from "../reviewable-artifacts/persistence.js";
import {
	bashPurpose,
	getToolStringArg,
	getTraceSection,
	normalizeEffectCommand,
} from "../tool-effects.js";
import {
	applyPlanStepCommand,
	findLatestApprovedPlan,
	isPlanStepEvent,
	PLAN_STEP_EVENT_CUSTOM_TYPE,
	type PlanStepCommand,
	type PlanStepEvent,
	type PlanStepSnapshot,
	projectPlanSteps,
} from "./plan-steps.js";

export interface EffectTarget {
	readonly toolCallId: string;
	readonly target: string;
}
export interface ChangedEffect extends EffectTarget {
	readonly written: boolean;
	/** Absent when the tool omitted its diff. Never guess counts from file size. */
	readonly added?: number;
	readonly removed?: number;
}
export interface CheckedEffect extends EffectTarget {
	readonly label: string;
	readonly command: string;
	readonly passed: boolean;
}
export interface RanEffect extends EffectTarget {
	readonly label: string;
	readonly failed: boolean;
}
export interface StepEffects {
	readonly changed: readonly ChangedEffect[];
	readonly checked: readonly CheckedEffect[];
	readonly read: readonly EffectTarget[];
	readonly ran: readonly RanEffect[];
}
export interface StepEffectsEntry {
	readonly type: string;
	readonly message?: unknown;
	readonly customType?: string;
	readonly data?: unknown;
}
interface Call {
	readonly id: string;
	readonly name: string;
	readonly arguments: unknown;
}
interface Result {
	readonly details: unknown;
	readonly failed: boolean;
}
/** Derived cursor state for a successful idempotent call, not a persisted event. */
type CursorTransition = {
	readonly stepId: string;
	readonly status: "active" | "done";
} & (
	| { readonly type: "plan_step.status"; readonly planDigest: string }
	| { readonly type: "plan_step.list_status"; readonly listId: string }
);
type EffectTransition = PlanStepEvent | CursorTransition;
interface EffectsBuilder {
	readonly changed: Map<string, ChangedEffect>;
	readonly checked: Map<string, CheckedEffect>;
	readonly read: Map<string, EffectTarget>;
	readonly ran: RanEffect[];
}
function record(value: unknown): Readonly<Record<string, unknown>> | undefined {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Readonly<Record<string, unknown>>)
		: undefined;
}
function calls(entry: StepEffectsEntry): readonly Call[] {
	const message = record(entry.message);
	if (
		entry.type !== "message" ||
		message?.role !== "assistant" ||
		!Array.isArray(message.content)
	)
		return [];
	return message.content.flatMap((part: unknown) => {
		const item = record(part);
		return item?.type === "toolCall" &&
			typeof item.id === "string" &&
			typeof item.name === "string"
			? [{ id: item.id, name: item.name, arguments: item.arguments }]
			: [];
	});
}
function eventMatchesCall(event: EffectTransition, call: Call): boolean {
	const action = getToolStringArg(call.arguments, "action");
	if (action === "declare")
		return (
			event.type === "plan_step.declared" ||
			event.type === "plan_step.list_declared"
		);
	if (
		event.type !== "plan_step.status" &&
		event.type !== "plan_step.list_status"
	)
		return false;
	const id = (getToolStringArg(call.arguments, "step") ?? "")
		.trim()
		.toUpperCase()
		.replace(/^PHASE\s*/, "P")
		.replace(/^P(?=\d)/, "");
	return (
		event.stepId.replace(/^P/, "") === id &&
		event.status ===
			(action === "start" ? "active" : action === "done" ? "done" : "")
	);
}
function belongs(event: EffectTransition, snapshot: PlanStepSnapshot): boolean {
	return snapshot.source === "own"
		? (event.type === "plan_step.list_declared" ||
				event.type === "plan_step.list_status") &&
				event.listId === snapshot.listId
		: (event.type === "plan_step.declared" ||
				event.type === "plan_step.status") &&
				event.planDigest === snapshot.planDigest;
}
function builder(): EffectsBuilder {
	return { changed: new Map(), checked: new Map(), read: new Map(), ran: [] };
}
function diffCounts(
	details: unknown,
): { added: number; removed: number } | undefined {
	const diff = getToolStringArg(details, "diff");
	if (diff === undefined || diff.includes("diff omitted for large file"))
		return undefined;
	let added = 0;
	let removed = 0;
	for (const line of diff.split("\n")) {
		if (line.startsWith("+") && !line.startsWith("+++")) added++;
		if (line.startsWith("-") && !line.startsWith("---")) removed++;
	}
	return { added, removed };
}
function target(call: Call, result: Result): string | undefined {
	return (
		getToolStringArg(result.details, "path") ??
		getToolStringArg(call.arguments, "path") ??
		getToolStringArg(call.arguments, "file_path") ??
		getToolStringArg(call.arguments, "url") ??
		getToolStringArg(call.arguments, "query") ??
		getToolStringArg(call.arguments, "pattern")
	);
}
function addEffect(effects: EffectsBuilder, call: Call, result: Result): void {
	const section = getTraceSection(call.name, call.arguments);
	const path = target(call, result);
	if (section === "modify" && !result.failed && path) {
		const previous = effects.changed.get(path);
		const counts =
			call.name === "edit" ? diffCounts(result.details) : undefined;
		const complete =
			counts &&
			(!previous || previous.added !== undefined) &&
			!previous?.written;
		effects.changed.set(path, {
			toolCallId: call.id,
			target: path,
			written: call.name === "write" || previous?.written === true,
			...(complete && {
				added: (previous?.added ?? 0) + counts.added,
				removed: (previous?.removed ?? 0) + counts.removed,
			}),
		});
	} else if (section === "inspect" && !result.failed) {
		const urls = record(call.arguments)?.urls;
		const targets =
			Array.isArray(urls) &&
			urls.every((url: unknown) => typeof url === "string")
				? urls
				: [path ?? call.name];
		for (const identity of targets) {
			effects.read.set(
				`${call.name === "read" ? "read" : call.name}:${identity}`,
				{ toolCallId: call.id, target: identity },
			);
		}
	} else if (call.name === "bash") {
		const command = getToolStringArg(call.arguments, "command");
		if (!command) return;
		if (section === "verify") {
			effects.checked.set(normalizeEffectCommand(command), {
				toolCallId: call.id,
				target: command,
				command,
				label: bashPurpose(command) ?? "check",
				passed: !result.failed,
			});
		} else
			effects.ran.push({
				toolCallId: call.id,
				target: command,
				label: bashPurpose(command) ?? "command",
				failed: result.failed,
			});
	}
}

function stepCommand(call: Call): PlanStepCommand | undefined {
	const action = getToolStringArg(call.arguments, "action");
	const step = getToolStringArg(call.arguments, "step");
	if ((action === "start" || action === "done") && step)
		return { action, step };
	const steps: unknown = record(call.arguments)?.steps;
	if (
		action === "declare" &&
		Array.isArray(steps) &&
		steps.every((value: unknown) => typeof value === "string")
	)
		return { action, steps };
	return undefined;
}

/**
 * Index results by id, then replay successful step calls in assistant order.
 * Custom events emitted by that assistant's tools are matched in their persisted
 * order, not in result order. Replaying the command model distinguishes a real
 * transition from an eventless idempotent command. No prose participates.
 */
export function projectStepEffects(
	entries: readonly StepEffectsEntry[],
	snapshot: PlanStepSnapshot,
): Map<string, StepEffects> {
	const results = new Map<string, Result>();
	const stepEvents = new Map<number, PlanStepEvent>();
	let declarationPosition = -1;
	for (const [index, entry] of entries.entries()) {
		if (
			entry.type === "custom" &&
			entry.customType === PLAN_STEP_EVENT_CUSTOM_TYPE &&
			isPlanStepEvent(entry.data)
		) {
			stepEvents.set(index, entry.data);
			if (
				entry.data.type === "plan_step.list_declared" &&
				belongs(entry.data, snapshot)
			)
				declarationPosition = index;
		}
		const message = record(entry.message);
		if (
			entry.type === "message" &&
			message?.role === "toolResult" &&
			typeof message.toolCallId === "string"
		) {
			results.set(message.toolCallId, {
				details: message.details,
				failed: message.isError !== false,
			});
		}
	}
	const transitions = new Map<string, EffectTransition>();
	const ledger = new ReviewableArtifactLedger();
	const replayed: PlanStepEvent[] = [];
	const consumed = new Set<PlanStepEvent>();
	for (const [index, entry] of entries.entries()) {
		for (const event of restoreReviewableArtifactEvents([entry]))
			ledger.apply(event);
		const persisted = stepEvents.get(index);
		if (persisted && !consumed.has(persisted)) replayed.push(persisted);
		const message = record(entry.message);
		if (message?.role !== "assistant") continue;
		const pending: PlanStepEvent[] = [];
		for (let next = index + 1; next < entries.length; next++) {
			if (record(entries[next]?.message)?.role === "assistant") break;
			const event = stepEvents.get(next);
			if (event) pending.push(event);
		}
		for (const call of calls(entry)) {
			if (call.name !== "plan_step" || results.get(call.id)?.failed !== false)
				continue;
			const command = stepCommand(call);
			if (!command) continue;
			const simulated = applyPlanStepCommand(
				findLatestApprovedPlan(ledger.project()),
				replayed,
				command,
				pending[0]?.at ?? "",
			);
			if (simulated.ok && !simulated.event) {
				// A successful idempotent start/done still controls subsequent calls;
				// it simply has no new custom entry. Its call/result remain persisted.
				const current = projectPlanSteps(
					findLatestApprovedPlan(ledger.project()),
					replayed,
				);
				if (current && command.action !== "declare") {
					for (const step of current.steps) {
						const event: CursorTransition =
							current.source === "own"
								? {
										type: "plan_step.list_status",
										listId: current.listId,
										stepId: step.id,
										status: command.action === "start" ? "active" : "done",
									}
								: {
										type: "plan_step.status",
										planDigest: current.planDigest,
										stepId: step.id,
										status: command.action === "start" ? "active" : "done",
									};
						if (eventMatchesCall(event, call)) {
							transitions.set(call.id, event);
							break;
						}
					}
				}
				continue;
			}
			const event = pending[0];
			if (!event || !eventMatchesCall(event, call)) continue;
			pending.shift();
			consumed.add(event);
			replayed.push(event);
			transitions.set(call.id, event);
		}
	}
	// A replaced own list must not inherit the preceding request's effects.
	// Keep reads before declaration in this request as the quiet "before" row.
	let from = 0;
	if (snapshot.source === "own" && declarationPosition >= 0) {
		for (let index = declarationPosition; index >= 0; index--) {
			const message = record(entries[index]?.message);
			if (message?.role === "user") {
				from = index;
				break;
			}
		}
	}
	const planVersions = new Set(
		ledger
			.project()
			.artifacts.flatMap((state) =>
				state.versions
					.filter((version) => version.kind === "plan")
					.map((version) => `${version.artifactId}:${version.digest}`),
			),
	);
	const groups = new Map<string, EffectsBuilder>();
	let active:
		| Extract<
				EffectTransition,
				{ type: "plan_step.status" | "plan_step.list_status" }
		  >
		| undefined;
	for (const [index, entry] of entries.entries()) {
		for (const event of restoreReviewableArtifactEvents([entry])) {
			if (
				event.type === "artifact.approval_recorded" &&
				event.approval.actor.kind === "human" &&
				planVersions.has(
					`${event.approval.artifactId}:${event.approval.artifactDigest}`,
				)
			)
				active = undefined;
		}
		for (const call of calls(entry)) {
			if (call.name === "plan_step") {
				const event = transitions.get(call.id);
				if (!event) continue;
				active =
					(event.type === "plan_step.status" ||
						event.type === "plan_step.list_status") &&
					event.status === "active"
						? event
						: undefined;
				continue;
			}
			if (index < from) continue;
			// Work owned by another list is not unassigned work in this list.
			if (
				active &&
				(!belongs(active, snapshot) ||
					!snapshot.steps.some((step) => step.id === active?.stepId))
			)
				continue;
			const result = results.get(call.id);
			if (!result) continue;
			const id = active?.stepId ?? "before";
			let effects = groups.get(id);
			if (!effects) {
				effects = builder();
				groups.set(id, effects);
			}
			addEffect(effects, call, result);
		}
	}
	return new Map(
		[...groups].map(([id, group]) => [
			id,
			{
				changed: [...group.changed.values()],
				checked: [...group.checked.values()].sort(
					(a, b) => Number(a.passed) - Number(b.passed),
				),
				read: [...group.read.values()],
				ran: group.ran,
			},
		]),
	);
}

export function hasStepEffects(
	effects: StepEffects | undefined,
): effects is StepEffects {
	return Boolean(
		effects &&
			(effects.changed.length ||
				effects.checked.length ||
				effects.read.length ||
				effects.ran.length),
	);
}
export function summarizeStepEffects(effects: StepEffects | undefined): string {
	if (!effects) return "";
	return [
		effects.changed.length ? `changed ${effects.changed.length}` : "",
		effects.checked.length
			? `checked ${effects.checked.filter((check) => check.passed).length} of ${effects.checked.length}`
			: "",
		effects.read.length ? `read ${effects.read.length}` : "",
		effects.ran.length ? `ran ${effects.ran.length}` : "",
	]
		.filter(Boolean)
		.join(" · ");
}
