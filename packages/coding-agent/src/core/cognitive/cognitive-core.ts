import type { TaskMemory } from "../hardening/types.js";
import type { WorkingState } from "../working-state.js";
import type { CognitiveState } from "./cognitive-types.js";

export interface CognitiveCoreInput {
	userPrompt: string;
	workingState: WorkingState;
	taskMemory: TaskMemory | null;
}

export interface CognitiveRenderedResponse {
	summary: string;
	findings: string[];
	nextStep?: string;
	selectedOptionId?: string;
}

export interface CognitiveCore {
	buildState(input: CognitiveCoreInput): CognitiveState;
	renderResponse(state: CognitiveState): CognitiveRenderedResponse;
}
