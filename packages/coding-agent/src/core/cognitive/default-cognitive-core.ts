import type { TaskMemory } from "../hardening/types.js";
import type { WorkingState } from "../working-state.js";
import type {
	CognitiveCore,
	CognitiveCoreInput,
	CognitiveRenderedResponse,
} from "./cognitive-core.js";
import type {
	CognitiveBelief,
	CognitiveConstraint,
	CognitiveEvidenceRef,
	CognitiveOption,
	CognitiveState,
	CognitiveUncertainty,
} from "./cognitive-types.js";
import { createEmptyCognitiveState } from "./cognitive-types.js";

function createEvidenceRef(
	ref: string,
	source: CognitiveEvidenceRef["source"],
	note?: string,
): CognitiveEvidenceRef {
	return note ? { ref, source, note } : { ref, source };
}

function normalizeLine(value: unknown): string {
	if (typeof value === "string") {
		return value.replace(/\s+/g, " ").trim();
	}
	if (value && typeof value === "object" && "fact" in value && typeof (value as { fact: unknown }).fact === "string") {
		return (value as { fact: string }).fact.replace(/\s+/g, " ").trim();
	}
	return typeof value === "number" || typeof value === "boolean" ? String(value) : "";
}

function addUniqueBelief(
	target: CognitiveBelief[],
	belief: CognitiveBelief,
): void {
	if (
		target.some(
			(existing) =>
				existing.statement === belief.statement &&
				existing.kind === belief.kind,
		)
	) {
		return;
	}
	target.push(belief);
}

function addUniqueConstraint(
	target: CognitiveConstraint[],
	constraint: CognitiveConstraint,
): void {
	if (
		target.some(
			(existing) =>
				existing.statement === constraint.statement &&
				existing.source === constraint.source,
		)
	) {
		return;
	}
	target.push(constraint);
}

function addUniqueUncertainty(
	target: CognitiveUncertainty[],
	uncertainty: CognitiveUncertainty,
): void {
	if (target.some((existing) => existing.statement === uncertainty.statement)) {
		return;
	}
	target.push(uncertainty);
}

function inferNextStepOptionKind(
	taskType: WorkingState["taskType"],
): CognitiveOption["kind"] {
	switch (taskType) {
		case "implementation":
		case "debug":
			return "act";
		case "review":
		case "analysis":
			return "plan";
		case "docs":
			return "clarify";
		default:
			return "plan";
	}
}

function preferredTaskMemoryObjective(taskMemory: TaskMemory | null): string {
	if (!taskMemory) {
		return "";
	}
	return normalizeLine(
		taskMemory.recentCheckpoints.at(-1)?.nextMove ||
			taskMemory.currentObjective,
	);
}

function buildCurrentObjective(
	workingState: WorkingState,
	taskMemory: TaskMemory | null,
	userPrompt: string,
): string {
	return normalizeLine(
		workingState.nextStep ||
			workingState.goal ||
			preferredTaskMemoryObjective(taskMemory) ||
			userPrompt,
	);
}

function buildBeliefs(
	workingState: WorkingState,
	taskMemory: TaskMemory | null,
): CognitiveBelief[] {
	const beliefs: CognitiveBelief[] = [];

	const goal = normalizeLine(workingState.goal || taskMemory?.originalGoal);
	if (goal) {
		addUniqueBelief(beliefs, {
			id: "belief-goal",
			statement: `Current goal: ${goal}`,
			kind: "fact",
			confidence: 1,
			evidence: [createEvidenceRef("working-state.goal", "working_state")],
		});
	}

	if (workingState.activeFiles && workingState.activeFiles.length > 0) {
		addUniqueBelief(beliefs, {
			id: "belief-active-files",
			statement: `${workingState.activeFiles.length} active file(s) are currently in focus.`,
			kind: "fact",
			confidence: 0.95,
			evidence: [
				createEvidenceRef("working-state.activeFiles", "working_state"),
			],
		});
	}

	for (const [index, fact] of (workingState.establishedFacts ?? []).entries()) {
		const statement = normalizeLine(fact);
		if (!statement) continue;
		addUniqueBelief(beliefs, {
			id: `belief-working-state-${index + 1}`,
			statement,
			kind: "fact",
			confidence: 0.95,
			evidence: [
				createEvidenceRef(
					`working-state.establishedFacts[${index}]`,
					"working_state",
				),
			],
		});
	}

	if (taskMemory) {
		const objective = preferredTaskMemoryObjective(taskMemory);
		if (objective) {
			const corroboratedByWorkingState =
				objective === normalizeLine(workingState.nextStep || workingState.goal);
			addUniqueBelief(beliefs, {
				id: "belief-task-memory-objective",
				statement: corroboratedByWorkingState
					? `Current objective corroborates working-state: ${objective}`
					: `Task-memory suggests current objective: ${objective}`,
				kind: corroboratedByWorkingState ? "fact" : "inference",
				confidence: corroboratedByWorkingState ? 0.9 : 0.6,
				evidence: [
					createEvidenceRef("task-memory.currentObjective", "task_memory"),
				],
			});
		}

		addUniqueBelief(beliefs, {
			id: "belief-task-phase",
			statement: `Task phase is ${taskMemory.taskPhase}.`,
			kind: "inference",
			confidence: 0.8,
			evidence: [createEvidenceRef("task-memory.taskPhase", "task_memory")],
		});

		for (const [index, fact] of taskMemory.establishedFacts.entries()) {
			const statement = normalizeLine(fact);
			if (!statement) continue;
			addUniqueBelief(beliefs, {
				id: `belief-task-memory-${index + 1}`,
				statement,
				kind: "fact",
				confidence: 0.9,
				evidence: [
					createEvidenceRef(
						`task-memory.establishedFacts[${index}]`,
						"task_memory",
					),
				],
			});
		}
	}

	return beliefs;
}

function buildConstraints(
	workingState: WorkingState,
	taskMemory: TaskMemory | null,
): CognitiveConstraint[] {
	const constraints: CognitiveConstraint[] = [];

	if (taskMemory?.activeSkill) {
		addUniqueConstraint(constraints, {
			id: "constraint-active-skill",
			statement: `Active skill protocol: ${taskMemory.activeSkill}.`,
			source: "runtime",
			evidence: [createEvidenceRef("task-memory.activeSkill", "task_memory")],
		});
	}

	if (
		taskMemory?.companionOrientation &&
		taskMemory.companionOrientation !== "blended"
	) {
		addUniqueConstraint(constraints, {
			id: "constraint-companion-orientation",
			statement: `Primary companion orientation is ${taskMemory.companionOrientation}.`,
			source: "continuity",
			evidence: [
				createEvidenceRef("task-memory.companionOrientation", "task_memory"),
			],
		});
	}

	if (workingState.verification?.required) {
		for (const [
			index,
			requirement,
		] of workingState.verification.required.entries()) {
			const statement = normalizeLine(requirement);
			if (!statement) continue;
			addUniqueConstraint(constraints, {
				id: `constraint-verification-${index + 1}`,
				statement: `Verification required: ${statement}`,
				source: "runtime",
				evidence: [
					createEvidenceRef(
						`working-state.verification.required[${index}]`,
						"working_state",
					),
				],
			});
		}
	}

	return constraints;
}

function buildUncertainties(
	workingState: WorkingState,
	beliefs: CognitiveBelief[],
): CognitiveUncertainty[] {
	const uncertainties: CognitiveUncertainty[] = [];

	for (const [index, question] of (workingState.openQuestions ?? []).entries()) {
		const statement = normalizeLine(question);
		if (!statement) continue;
		addUniqueUncertainty(uncertainties, {
			id: `uncertainty-open-question-${index + 1}`,
			statement,
			blocking: false,
			evidence: [
				createEvidenceRef(
					`working-state.openQuestions[${index}]`,
					"working_state",
				),
			],
		});
	}

	if (beliefs.length === 0) {
		addUniqueUncertainty(uncertainties, {
			id: "uncertainty-thin-evidence",
			statement:
				"The current state does not yet contain enough grounded beliefs.",
			blocking: true,
			evidence: [
				createEvidenceRef("working-state.establishedFacts", "working_state"),
			],
		});
	}

	if (
		!normalizeLine(workingState.nextStep) &&
		(workingState.pendingActions ?? []).length === 0
	) {
		addUniqueUncertainty(uncertainties, {
			id: "uncertainty-next-step",
			statement: "No explicit next step is currently locked.",
			blocking: true,
			evidence: [createEvidenceRef("working-state.nextStep", "working_state")],
		});
	}

	return uncertainties;
}

function buildOptions(
	workingState: WorkingState,
	taskMemory: TaskMemory | null,
	constraints: CognitiveConstraint[],
	uncertainties: CognitiveUncertainty[],
): CognitiveOption[] {
	const blockingStatements = uncertainties
		.filter((uncertainty) => uncertainty.blocking)
		.map((uncertainty) => uncertainty.statement);
	const options: CognitiveOption[] = [];

	if (
		constraints.some((constraint) =>
			constraint.id.startsWith("constraint-verification-"),
		)
	) {
		options.push({
			id: "option-complete-verification",
			kind: "act",
			title: "Complete required verification",
			rationale:
				"The runtime state already marks verification as required, so clearing that gate is the most defensible next move.",
			groundedBy: [
				createEvidenceRef(
					"working-state.verification.required",
					"working_state",
				),
			],
			blockedBy: [],
			actionCandidate: {
				kind: "complete_verification",
				payload: {
					required: workingState.verification?.required ?? [],
				},
			},
		});
	}

	const nextStep = normalizeLine(workingState.nextStep);
	if (nextStep) {
		const evidence: CognitiveEvidenceRef[] = [
			createEvidenceRef("working-state.nextStep", "working_state"),
		];
		if (taskMemory?.currentObjective) {
			evidence.push(
				createEvidenceRef("task-memory.currentObjective", "task_memory"),
			);
		}
		options.push({
			id: "option-follow-next-step",
			kind: inferNextStepOptionKind(workingState.taskType),
			title: nextStep,
			rationale:
				"The canonical next step is already present in working-state and should be carried forward unless stronger evidence blocks it.",
			groundedBy: evidence,
			blockedBy: blockingStatements.filter(
				(statement) =>
					statement !== "No explicit next step is currently locked.",
			),
			actionCandidate: {
				kind: "follow_next_step",
				payload: {
					nextStep,
					taskType: workingState.taskType,
				},
			},
		});
	}

	const firstQuestion = normalizeLine((workingState.openQuestions ?? [])[0]);
	if (firstQuestion) {
		options.push({
			id: "option-resolve-open-question",
			kind: "clarify",
			title: "Resolve the highest-salience open question",
			rationale:
				"Open questions are part of the active state and should be collapsed when they are the clearest source of uncertainty.",
			groundedBy: [
				createEvidenceRef("working-state.openQuestions[0]", "working_state"),
			],
			blockedBy: [],
			actionCandidate: {
				kind: "resolve_open_question",
				payload: {
					question: firstQuestion,
				},
			},
		});
	}

	if (
		blockingStatements.includes(
			"The current state does not yet contain enough grounded beliefs.",
		)
	) {
		options.push({
			id: "option-collect-evidence",
			kind: "observe",
			title: "Collect more grounded evidence before escalating complexity",
			rationale:
				"The evidence base is still thin, so the next move should gather more runtime truth before stronger planning claims are made.",
			groundedBy: [
				createEvidenceRef("working-state.establishedFacts", "working_state"),
			],
			blockedBy: [],
			actionCandidate: {
				kind: "collect_evidence",
				payload: {
					activeFiles: workingState.activeFiles.map((file) => file.path),
				},
			},
		});
	}

	if (options.length === 0) {
		options.push({
			id: "option-consolidate-state",
			kind: "plan",
			title: "Consolidate the current state into a sharper next step",
			rationale:
				"The current state has no clear executable move, so the minimal safe action is to sharpen the task frame rather than improvise execution.",
			groundedBy: [createEvidenceRef("working-state", "working_state")],
			blockedBy: blockingStatements,
			actionCandidate: {
				kind: "consolidate_state",
				payload: {
					taskType: workingState.taskType,
				},
			},
		});
	}

	return options;
}

function buildSelectedDecision(
	options: CognitiveOption[],
): CognitiveState["decision"] {
	const preferred =
		options.find((option) => option.id === "option-complete-verification") ??
		options.find((option) => option.id === "option-follow-next-step") ??
		options[0];

	if (!preferred) return undefined;
	return {
		selectedOptionId: preferred.id,
		reason: `Selected "${preferred.title}" because it is the strongest grounded next move in the current state.`,
	};
}

function buildFindings(state: CognitiveState): string[] {
	const findings: string[] = [];

	if (state.beliefs[0]) {
		findings.push(state.beliefs[0].statement);
	}
	const highlightedConstraint =
		state.constraints.find((constraint) =>
			constraint.statement.startsWith("Verification required:"),
		) ?? state.constraints[0];
	if (highlightedConstraint) {
		findings.push(highlightedConstraint.statement);
	}
	if (state.uncertainties[0]) {
		findings.push(state.uncertainties[0].statement);
	}
	if (state.decision?.selectedOptionId) {
		const selected = state.options.find(
			(option) => option.id === state.decision?.selectedOptionId,
		);
		if (selected) {
			findings.push(`Selected next move: ${selected.title}`);
		}
	}

	return findings;
}

export function createDefaultCognitiveCore(): CognitiveCore {
	return {
		buildState({
			userPrompt,
			workingState,
			taskMemory,
		}: CognitiveCoreInput): CognitiveState {
			const taskFrame = {
				goal: normalizeLine(
					workingState.goal || taskMemory?.originalGoal || userPrompt,
				),
				taskType: workingState.taskType,
				currentObjective: buildCurrentObjective(
					workingState,
					taskMemory,
					userPrompt,
				),
				nextStep: normalizeLine(workingState.nextStep),
			};
			const beliefs = buildBeliefs(workingState, taskMemory);
			const constraints = buildConstraints(workingState, taskMemory);
			const uncertainties = buildUncertainties(workingState, beliefs);
			const options = buildOptions(
				workingState,
				taskMemory,
				constraints,
				uncertainties,
			);
			const state = createEmptyCognitiveState(taskFrame);
			state.beliefs = beliefs;
			state.constraints = constraints;
			state.uncertainties = uncertainties;
			state.options = options;
			state.hypotheses = (taskMemory?.eliminatedHypotheses ?? [])
				.map((statement, index) => ({
					id: `hypothesis-${index + 1}`,
					statement: normalizeLine(statement),
					status: "rejected" as const,
					evidence: [
						createEvidenceRef(
							`task-memory.eliminatedHypotheses[${index}]`,
							"task_memory",
						),
					],
				}))
				.filter((hypothesis) => hypothesis.statement.length > 0);
			state.decision = buildSelectedDecision(options);
			state.updatedAt = new Date().toISOString();
			return state;
		},

		renderResponse(state): CognitiveRenderedResponse {
			const selected = state.decision?.selectedOptionId
				? state.options.find(
						(option) => option.id === state.decision?.selectedOptionId,
					)
				: undefined;
			const summary = [
				state.taskFrame.goal
					? `Goal: ${state.taskFrame.goal}.`
					: "Goal is still being reconstructed.",
				state.taskFrame.currentObjective
					? `Objective: ${state.taskFrame.currentObjective}.`
					: undefined,
				`${state.beliefs.length} belief(s), ${state.uncertainties.length} uncertainty(ies), ${state.options.length} option(s).`,
				selected ? `Selected next move: ${selected.title}.` : undefined,
			]
				.filter(Boolean)
				.join(" ");

			return {
				summary,
				findings: buildFindings(state),
				nextStep: selected?.title ?? state.taskFrame.nextStep,
				selectedOptionId: state.decision?.selectedOptionId,
			};
		},
	};
}
