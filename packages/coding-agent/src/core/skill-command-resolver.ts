import {
	type ConstructorContract,
	EMPTY_CONSTRUCTOR_CONTRACT,
	mergeConstructorContracts,
} from "./constructor-contract.js";
import {
	getSkillCommandConstructorContract,
	getSkillCommandRoute,
	isPublicSkillAlias,
	isSkillCommandDepth,
	type PublicSkillAlias,
	type SkillCommandDepth,
	type SkillCommandExecutionRoute,
	type SkillCommandExecutionStep,
	type SkillCommandKind,
	type SkillCommandOutputStyle,
} from "./skill-command-routes.js";

export type ParsedSkillExecutionInvocation =
	| {
			kind: "command";
			command: PublicSkillAlias;
			depth?: SkillCommandDepth;
	  }
	| {
			kind: "fuse";
			aliases: [PublicSkillAlias, PublicSkillAlias];
			depth?: SkillCommandDepth;
	  };

export type ParsedSkillCommandInvocation =
	| ParsedSkillExecutionInvocation
	| {
			kind: "why-this";
			subject?: ParsedSkillExecutionInvocation;
	  };

export interface SkillCommandResolution {
	kind: SkillCommandKind;
	mode: "execute" | "explain";
	primaryCommand: PublicSkillAlias;
	effectiveDepth: SkillCommandDepth;
	executionSteps: SkillCommandExecutionStep[];
	skillSequence: string[];
	outputStyle: SkillCommandOutputStyle;
	constructorContract: ConstructorContract;
	recommendedNearbyCommand?: PublicSkillAlias;
	fusedAliases?: [PublicSkillAlias, PublicSkillAlias];
	explanationTarget?: SkillCommandResolution;
}

export function parseSkillCommandInvocation(
	input: string,
): ParsedSkillCommandInvocation {
	const normalized = input.trim();
	if (!normalized) {
		throw new Error("Skill command cannot be empty");
	}

	const withoutSlash = normalized.startsWith("/")
		? normalized.slice(1)
		: normalized;
	const [head, ...tailParts] = withoutSlash.split(/\s+/);
	const tail = tailParts.join(" ").trim();

	if (head === "why-this") {
		return {
			kind: "why-this",
			subject: tail ? parseExecutionInvocation(tail) : undefined,
		};
	}

	return parseExecutionInvocation(withoutSlash);
}

function parseExecutionInvocation(
	input: string,
): ParsedSkillExecutionInvocation {
	const trimmed = input.trim();
	if (!trimmed) {
		throw new Error("Missing skill command target");
	}

	const withoutSlash = trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;
	const [head, ...tailParts] = withoutSlash.split(/\s+/);
	const tail = tailParts.join(" ").trim();

	if (head === "fuse") {
		if (!tail) {
			throw new Error("Usage: /fuse <alias>+<alias>[:depth]");
		}
		return parseFuseInvocation(tail);
	}

	return parseAliasInvocation(head);
}

function parseAliasInvocation(head: string): ParsedSkillExecutionInvocation {
	const { aliasPart, depth } = splitAliasAndDepth(head);
	if (!isPublicSkillAlias(aliasPart)) {
		throw new Error(`Unknown public skill alias: ${aliasPart}`);
	}
	return {
		kind: "command",
		command: aliasPart,
		depth,
	};
}

function parseFuseInvocation(text: string): ParsedSkillExecutionInvocation {
	const { aliasPart, depth } = splitAliasAndDepth(text);
	const parts = aliasPart
		.split("+")
		.map((part) => part.trim())
		.filter(Boolean);
	if (parts.length !== 2) {
		throw new Error("/fuse requires exactly two public aliases");
	}

	const aliases = parts.map((part) => {
		if (!isPublicSkillAlias(part)) {
			throw new Error(`Unknown public skill alias: ${part}`);
		}
		return part;
	}) as [PublicSkillAlias, PublicSkillAlias];

	return {
		kind: "fuse",
		aliases,
		depth,
	};
}

function splitAliasAndDepth(text: string): {
	aliasPart: string;
	depth?: SkillCommandDepth;
} {
	const trimmed = text.trim();
	const colonIndex = trimmed.lastIndexOf(":");
	if (colonIndex === -1) {
		return { aliasPart: trimmed };
	}

	const aliasPart = trimmed.slice(0, colonIndex).trim();
	const depthPart = trimmed.slice(colonIndex + 1).trim();
	if (!depthPart) {
		throw new Error("Missing depth suffix after ':'");
	}
	if (!isSkillCommandDepth(depthPart)) {
		throw new Error(`Unknown depth suffix: ${depthPart}`);
	}
	return { aliasPart, depth: depthPart };
}

export function resolveSkillCommand(
	input: string | ParsedSkillCommandInvocation,
): SkillCommandResolution {
	const parsed =
		typeof input === "string" ? parseSkillCommandInvocation(input) : input;

	if (parsed.kind === "why-this") {
		const target = parsed.subject
			? resolveExecutionInvocation(parsed.subject)
			: undefined;
		return {
			kind: "meta",
			mode: "explain",
			primaryCommand: target?.primaryCommand ?? "review",
			effectiveDepth: target?.effectiveDepth ?? "strict",
			executionSteps: [],
			skillSequence: [],
			outputStyle: "explanation",
			constructorContract:
				target?.constructorContract ?? EMPTY_CONSTRUCTOR_CONTRACT,
			recommendedNearbyCommand: target?.recommendedNearbyCommand,
			explanationTarget: target,
		};
	}

	return resolveExecutionInvocation(parsed);
}

function resolveExecutionInvocation(
	parsed: ParsedSkillExecutionInvocation,
): SkillCommandResolution {
	if (parsed.kind === "command") {
		const route = getSkillCommandRoute(parsed.command);
		const effectiveDepth = parsed.depth ?? route.defaultDepth;
		const resolved = route.depthBehavior[effectiveDepth];
		return {
			kind: route.kind,
			mode: "execute",
			primaryCommand: parsed.command,
			effectiveDepth,
			executionSteps: [...resolved.executionSteps],
			skillSequence: [...resolved.skillSequence],
			outputStyle: resolved.outputStyle,
			constructorContract: getSkillCommandConstructorContract(parsed.command),
			recommendedNearbyCommand: route.recommendation,
		};
	}

	const [primaryAlias, secondaryAlias] = parsed.aliases;
	const primaryRoute = getSkillCommandRoute(primaryAlias);
	const effectiveDepth = parsed.depth ?? primaryRoute.defaultDepth;
	const primaryResolved = primaryRoute.depthBehavior[effectiveDepth];
	const secondaryResolved = resolveSecondaryRoute(
		secondaryAlias,
		effectiveDepth,
	);
	const constructorContract = mergeConstructorContracts([
		getSkillCommandConstructorContract(primaryAlias),
		getSkillCommandConstructorContract(secondaryAlias),
	]);

	const executionSteps = mergeExecutionSteps(
		primaryResolved,
		secondaryResolved,
	);

	return {
		kind: "composition",
		mode: "execute",
		primaryCommand: primaryAlias,
		effectiveDepth,
		executionSteps,
		skillSequence: getSkillSequenceFromSteps(executionSteps),
		outputStyle: primaryResolved.outputStyle,
		constructorContract,
		recommendedNearbyCommand: primaryRoute.recommendation,
		fusedAliases: parsed.aliases,
	};
}

function resolveSecondaryRoute(
	alias: PublicSkillAlias,
	requestedDepth: SkillCommandDepth,
): SkillCommandExecutionRoute {
	const route = getSkillCommandRoute(alias);
	const effectiveDepth =
		requestedDepth in route.depthBehavior ? requestedDepth : route.defaultDepth;
	return route.depthBehavior[effectiveDepth];
}

function getExecutionStepKey(step: SkillCommandExecutionStep): string {
	switch (step.kind) {
		case "skill":
			return `skill:${step.name}`;
		case "command-family":
			return `command-family:${step.name}:${step.mode ?? "default"}`;
		case "crucible-wrapper":
			return "crucible-wrapper";
	}
}

function mergeExecutionSteps(
	primary: SkillCommandExecutionRoute,
	secondary: SkillCommandExecutionRoute,
): SkillCommandExecutionStep[] {
	const seen = new Set<string>();
	const merged: SkillCommandExecutionStep[] = [];
	for (const step of [...primary.executionSteps, ...secondary.executionSteps]) {
		const key = getExecutionStepKey(step);
		if (seen.has(key)) continue;
		seen.add(key);
		merged.push(step);
	}
	return merged;
}

function getSkillSequenceFromSteps(
	executionSteps: readonly SkillCommandExecutionStep[],
): string[] {
	return executionSteps
		.map((step) => (step.kind === "skill" ? step.name : undefined))
		.filter((skillName): skillName is string => Boolean(skillName));
}
