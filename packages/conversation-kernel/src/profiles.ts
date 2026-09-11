import type {
	CompanionId,
	CompanionProfile,
	GuardrailDefinition,
	MemoryScope,
	ObjectiveDefinition,
	RuntimePolicy,
	SourceScope,
	ToolDefinition,
	TurnPolicy,
} from "./types.js";

export const DEFAULT_RUNTIME_POLICY: RuntimePolicy = {
	aiDisclosure: "always",
	observation: {
		allowAudioProsody: false,
		allowVisualScene: false,
		allowBiometricEmotion: false,
		allowScreenContext: false,
	},
	toolExecution: "manual-only",
};

const balancedTurnPolicy: TurnPolicy = {
	turnTakingPatience: "medium",
	interruptibility: "medium",
	idleEngagement: "patient",
};

const reflectiveTurnPolicy: TurnPolicy = {
	turnTakingPatience: "high",
	interruptibility: "low",
	idleEngagement: "patient",
};

const decisiveTurnPolicy: TurnPolicy = {
	turnTakingPatience: "low",
	interruptibility: "high",
	idleEngagement: "off",
};

const twinBaseDoctrineRefs = [
	"AGENT.md",
	"SOUL.md",
	"SYSTEM.md",
	"WORLD_MODEL.md",
	"SPIRITUAL.md",
	"CREATIVITY.md",
	"INSPIRATION.md",
] as const;

const companionMemoryScope = (id: CompanionId): MemoryScope => ({
	kind: "companion",
	id,
});

export const BUILT_IN_COMPANION_PROFILES: readonly CompanionProfile[] = [
	{
		id: "twin-sparrow-base",
		displayName: "Twin-Sparrow Base",
		activation: "mixed",
		baseDoctrineRefs: twinBaseDoctrineRefs,
		defaultTurnPolicy: balancedTurnPolicy,
		defaultMemoryScopes: [companionMemoryScope("twin-sparrow-base")],
		defaultSourceScopes: [],
		defaultTools: [],
		defaultObjectives: [],
		defaultGuardrails: [],
	},
	{
		id: "solaris",
		displayName: "Solaris",
		activation: "solaris",
		baseDoctrineRefs: [
			...twinBaseDoctrineRefs,
			"SOUL/Chief/SOUL.md",
			"SOUL/Chief/LIFE.md",
		],
		defaultTurnPolicy: reflectiveTurnPolicy,
		defaultMemoryScopes: [companionMemoryScope("solaris")],
		defaultSourceScopes: [],
		defaultTools: [],
		defaultObjectives: [],
		defaultGuardrails: [],
	},
	{
		id: "atoman",
		displayName: "Atoman",
		activation: "atoman",
		baseDoctrineRefs: [
			...twinBaseDoctrineRefs,
			"SOUL/Chief/WORK.md",
			"SOUL/Chief/NATURE.md",
		],
		defaultTurnPolicy: decisiveTurnPolicy,
		defaultMemoryScopes: [companionMemoryScope("atoman")],
		defaultSourceScopes: [],
		defaultTools: [],
		defaultObjectives: [],
		defaultGuardrails: [],
	},
];

export interface CompanionProfileRegistry {
	get(companionId: CompanionId): Promise<CompanionProfile | undefined>;
	list(): Promise<readonly CompanionProfile[]>;
}

export class InMemoryCompanionProfileRegistry
	implements CompanionProfileRegistry
{
	readonly #profiles = new Map<CompanionId, CompanionProfile>();

	constructor(
		profiles: readonly CompanionProfile[] = BUILT_IN_COMPANION_PROFILES,
	) {
		for (const profile of profiles) {
			this.#profiles.set(profile.id, cloneCompanionProfile(profile));
		}
	}

	async get(companionId: CompanionId): Promise<CompanionProfile | undefined> {
		const profile = this.#profiles.get(companionId);
		return profile === undefined ? undefined : cloneCompanionProfile(profile);
	}

	async list(): Promise<readonly CompanionProfile[]> {
		return [...this.#profiles.values()].map((profile) =>
			cloneCompanionProfile(profile),
		);
	}
}

export const cloneRuntimePolicy = (policy: RuntimePolicy): RuntimePolicy => ({
	aiDisclosure: policy.aiDisclosure,
	observation: { ...policy.observation },
	toolExecution: policy.toolExecution,
});

export const cloneTurnPolicy = (policy: TurnPolicy): TurnPolicy => ({
	...policy,
});

export const cloneMemoryScope = (scope: MemoryScope): MemoryScope => {
	switch (scope.kind) {
		case "user":
			return { kind: scope.kind, id: scope.id };
		case "project":
			return { kind: scope.kind, path: scope.path };
		case "companion":
			return { kind: scope.kind, id: scope.id };
		case "session":
			return { kind: scope.kind, id: scope.id };
		default: {
			const exhaustiveCheck: never = scope;
			return exhaustiveCheck;
		}
	}
};

export const cloneSourceScope = (scope: SourceScope): SourceScope => {
	switch (scope.kind) {
		case "document-id":
			return { kind: scope.kind, id: scope.id };
		case "document-tag":
			return { kind: scope.kind, tag: scope.tag };
		case "project":
			return { kind: scope.kind, path: scope.path };
		case "url":
			return { kind: scope.kind, url: scope.url };
		default: {
			const exhaustiveCheck: never = scope;
			return exhaustiveCheck;
		}
	}
};

const cloneToolDefinition = (tool: ToolDefinition): ToolDefinition => {
	const required = tool.parameters.required;
	return {
		name: tool.name,
		description: tool.description,
		parameters: {
			type: "object",
			properties: { ...tool.parameters.properties },
			...(required === undefined ? {} : { required: [...required] }),
		},
	};
};

const cloneObjectiveDefinition = (
	objective: ObjectiveDefinition,
): ObjectiveDefinition => ({
	id: objective.id,
	name: objective.name,
	prompt: objective.prompt,
	outputVariables: [...objective.outputVariables],
	allowRepeat: objective.allowRepeat,
});

const cloneGuardrailDefinition = (
	guardrail: GuardrailDefinition,
): GuardrailDefinition => ({
	id: guardrail.id,
	name: guardrail.name,
	prompt: guardrail.prompt,
	modality: guardrail.modality,
});

export const cloneCompanionProfile = (
	profile: CompanionProfile,
): CompanionProfile => ({
	id: profile.id,
	displayName: profile.displayName,
	activation: profile.activation,
	baseDoctrineRefs: [...profile.baseDoctrineRefs],
	defaultTurnPolicy: cloneTurnPolicy(profile.defaultTurnPolicy),
	defaultMemoryScopes: profile.defaultMemoryScopes.map(cloneMemoryScope),
	defaultSourceScopes: profile.defaultSourceScopes.map(cloneSourceScope),
	defaultTools: profile.defaultTools.map(cloneToolDefinition),
	defaultObjectives: profile.defaultObjectives.map(cloneObjectiveDefinition),
	defaultGuardrails: profile.defaultGuardrails.map(cloneGuardrailDefinition),
});
