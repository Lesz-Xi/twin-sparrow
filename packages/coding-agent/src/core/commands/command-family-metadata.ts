import type { AssistantCompanion } from "@twin-sparrow/ai";
import type { ConstructorContract } from "../constructor-contract.js";
import {
	buildBrainstormCommandPrompt,
	type ParsedBrainstormCommand,
	parseBrainstormCommand,
} from "./brainstorm-command.js";
import {
	buildCloneSiteCommandPrompt,
	type ParsedCloneSiteCommand,
	parseCloneSiteCommand,
} from "./clone-site-command.js";
import {
	buildDecideCommandPrompt,
	type ParsedDecideCommand,
	parseDecideCommand,
} from "./decide-command.js";
import {
	buildHandoffCommandPrompt,
	type ParsedHandoffCommand,
	parseHandoffCommand,
} from "./handoff-command.js";
import {
	buildSpecCommandPrompt,
	type ParsedSpecCommand,
	parseSpecCommand,
} from "./spec-command.js";
import {
	buildTwinCommandPrompt,
	type ParsedTwinCommand,
	parseTwinCommand,
	type TwinCommandMode,
} from "./twin-command.js";

export type CommandFamilyLifecycleRole =
	| "diverge"
	| "inspect"
	| "converge"
	| "formalize"
	| "transfer";

export type CommandFamilyName =
	| "brainstorm"
	| "twin"
	| "decide"
	| "spec"
	| "handoff"
	| "clone-site";

export type ParsedCommandFamilyInput =
	| ParsedBrainstormCommand
	| ParsedTwinCommand
	| ParsedDecideCommand
	| ParsedSpecCommand
	| ParsedHandoffCommand
	| ParsedCloneSiteCommand;

export type ParsedCommandFamilyResult =
	| ParsedCommandFamilyInput
	| { error: string }
	| null;

export type CommandPromptInputMap = {
	brainstorm: { subject: string };
	twin: { mode: TwinCommandMode; subject: string };
	decide: { subject: string };
	spec: { subject: string };
	handoff: { subject: string };
	"clone-site": { subject: string };
};

export interface CommandFamilyMetadata<
	Name extends CommandFamilyName = CommandFamilyName,
> {
	name: Name;
	description: string;
	lifecycleRole: CommandFamilyLifecycleRole;
	defaultCompanion: AssistantCompanion;
	responseCompanion: AssistantCompanion | "active-or-default";
	missingSubjectWarning: string;
	compactionWarning: string;
	errorPrefix: string;
	constructorContract?: ConstructorContract;
	parse: (text: string) => ParsedCommandFamilyResult;
	buildPrompt: (input: CommandPromptInputMap[Name]) => string;
}

export const COMMAND_FAMILY_METADATA: {
	[Name in CommandFamilyName]: CommandFamilyMetadata<Name>;
} = {
	brainstorm: {
		name: "brainstorm",
		description:
			"Generate structured directions, tensions, and next probes without forcing a decision",
		lifecycleRole: "diverge",
		defaultCompanion: "solaris",
		responseCompanion: "active-or-default",
		missingSubjectWarning: "Chief, what do you want me to brainstorm?",
		compactionWarning:
			"Wait for compaction to finish before running /brainstorm.",
		errorPrefix: "Brainstorm command failed",
		parse: parseBrainstormCommand,
		buildPrompt: buildBrainstormCommandPrompt,
	},
	twin: {
		name: "twin",
		description:
			"Run dual-perspective reasoning through Solaris and Atoman (variants: /twin:explore, /twin:act)",
		lifecycleRole: "inspect",
		defaultCompanion: "blended",
		responseCompanion: "blended",
		missingSubjectWarning: "Chief, what do you want us to run through /twin?",
		compactionWarning: "Wait for compaction to finish before running /twin.",
		errorPrefix: "Twin command failed",
		parse: parseTwinCommand,
		buildPrompt: buildTwinCommandPrompt,
	},
	decide: {
		name: "decide",
		description: "Choose one path, explain why it wins, and name the next move",
		lifecycleRole: "converge",
		defaultCompanion: "atoman",
		responseCompanion: "active-or-default",
		missingSubjectWarning: "Chief, what do you want me to decide?",
		compactionWarning: "Wait for compaction to finish before running /decide.",
		errorPrefix: "Decide command failed",
		parse: parseDecideCommand,
		buildPrompt: buildDecideCommandPrompt,
	},
	spec: {
		name: "spec",
		description:
			"Turn a chosen direction into a compact implementation-grade artifact",
		lifecycleRole: "formalize",
		defaultCompanion: "atoman",
		responseCompanion: "active-or-default",
		missingSubjectWarning: "Chief, what do you want me to spec?",
		compactionWarning: "Wait for compaction to finish before running /spec.",
		errorPrefix: "Spec command failed",
		constructorContract: {
			possibleTransformations: [
				"turn a chosen direction into an implementation-grade artifact",
			],
			refusedTransformations: [
				"reopen broad exploration when the selected direction is already clear",
			],
			scaleAnchors: ["source", "file", "invariant", "uncertainty", "risk"],
			verificationSignals: [
				"scope is explicit",
				"implementation plan names files and tests when inferable",
			],
		},
		parse: parseSpecCommand,
		buildPrompt: buildSpecCommandPrompt,
	},
	handoff: {
		name: "handoff",
		description:
			"Package current work into a compact transfer artifact for the next executor",
		lifecycleRole: "transfer",
		defaultCompanion: "atoman",
		responseCompanion: "active-or-default",
		missingSubjectWarning: "Chief, what do you want me to hand off?",
		compactionWarning: "Wait for compaction to finish before running /handoff.",
		errorPrefix: "Handoff command failed",
		parse: parseHandoffCommand,
		buildPrompt: buildHandoffCommandPrompt,
	},
	"clone-site": {
		name: "clone-site",
		description:
			"Run the external clone-site workflow against a target URL with motion and fidelity constraints",
		lifecycleRole: "formalize",
		defaultCompanion: "atoman",
		responseCompanion: "active-or-default",
		missingSubjectWarning: "Chief, which URL should I run through /clone-site?",
		compactionWarning:
			"Wait for compaction to finish before running /clone-site.",
		errorPrefix: "Clone-site command failed",
		parse: parseCloneSiteCommand,
		buildPrompt: buildCloneSiteCommandPrompt,
	},
};

export const COMMAND_FAMILY_ORDER: CommandFamilyName[] = [
	"brainstorm",
	"twin",
	"decide",
	"spec",
	"handoff",
	"clone-site",
];
