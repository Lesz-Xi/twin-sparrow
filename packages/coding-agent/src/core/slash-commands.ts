import { COMMAND_FAMILY_METADATA } from "./commands/command-family-metadata.js";
import { formatFocusModeList } from "./focus-mode-context.js";
import type { SourceInfo } from "./source-info.js";

export type SlashCommandSource = "extension" | "prompt" | "skill";

export interface SlashCommandInfo {
	name: string;
	description?: string;
	source: SlashCommandSource;
	sourceInfo: SourceInfo;
}

export interface BuiltinSlashCommand {
	name: string;
	description: string;
	aliases?: string[];
}

const DISABLED_SLASH_COMMAND_PREFIXES = [
	"memory",
	"replay",
	"analytics",
] as const;

export function isDisabledSlashCommandName(name: string): boolean {
	const normalized = name.trim().toLowerCase();
	return DISABLED_SLASH_COMMAND_PREFIXES.some(
		(prefix) => normalized === prefix || normalized.startsWith(`${prefix}:`),
	);
}

export const BUILTIN_SLASH_COMMANDS: ReadonlyArray<BuiltinSlashCommand> = [
	{ name: "settings", description: "Open settings menu" },
	{ name: "model", description: "Select model (opens selector UI)" },
	{
		name: "scoped-models",
		description: "Enable/disable models for Ctrl+P cycling",
	},
	{
		name: "export",
		description: "Export session (HTML default, or specify path: .html/.jsonl)",
	},
	{
		name: "import",
		description: "Import and resume a session from a JSONL file",
	},
	{ name: "share", description: "Share session as a secret GitHub gist" },
	{ name: "copy", description: "Copy last agent message to clipboard" },
	{
		name: "name",
		description: "Set session display name",
		aliases: ["rename"],
	},
	{ name: "session", description: "Show session info and stats" },
	{
		name: "context-sidebar",
		description: "Show, hide, or inspect the built-in context sidebar surface",
	},
	{
		name: "context-admit",
		description:
			"Admit an explicit context snapshot into the interactive Context Bundle",
	},
	{
		name: "context-remove",
		description: "Remove an admitted item from the interactive Context Bundle",
	},
	{
		name: "context-reject",
		description: "Record a blocked/rejected visible context path",
	},
	{
		name: "context-use",
		description: "Record that the current Context Bundle revision was used",
	},
	{
		name: "artifact-section",
		description: "Approve, revise, or block a produced artifact section",
	},
	{
		name: "artifact-action",
		description:
			"Execute from an approved admission artifact only when its action gate is unlocked",
	},
	{
		name: "delegation-run",
		description:
			"Record a visible bounded twin-sparrow-subagents delegation lifecycle row",
	},
	{
		name: "verification-result",
		description:
			"Persist a verification or operation result into the Admission Instrument Verification Strip",
	},
	{
		name: "creative-loop",
		description:
			"Creative Loop step 1: record a gated Notebook taste candidate in the Admission Instrument",
	},
	{
		name: "creative-loop-approval",
		description:
			"Creative Loop step 2: approve, reject, or block a visible Notebook candidate row",
	},
	{
		name: "creative-loop-write",
		description:
			"Creative Loop step 3: explicitly append an approved candidate to a Notebook markdown file",
	},
	{
		name: "focus-mode",
		description: `Set the focus mode: who leads, the doctrine carried, transcript density (${formatFocusModeList(", ")})`,
	},
	{
		name: "voice",
		description:
			"Control interactive ElevenLabs voice playback (on/off/stop/replay/set/status)",
	},
	{ name: "changelog", description: "Show changelog entries" },
	{ name: "tree", description: "Navigate session tree (switch branches)" },
	{
		name: "help",
		description: "Show keyboard shortcuts and command use cases",
	},
	{ name: "login", description: "Login with OAuth provider" },
	{ name: "logout", description: "Logout from OAuth provider" },
	{
		name: "wake-up",
		description:
			"Run deterministic wake-up summary, optionally anchored by a code word",
	},
	{
		name: "save-checkpoint",
		description:
			"Save a project-scoped checkpoint capsule for the current task arc",
	},
	{
		name: "load-checkpoint",
		description: "Select and resume a checkpoint, or preview by id/query",
	},
	{
		name: "goal",
		description:
			"Set, inspect, pause, resume, continue, or arm a standing goal",
	},
	{
		name: "subgoal",
		description:
			"Add, remove, list, or clear criteria on the active standing goal",
	},
	{
		name: "browser-harness",
		description:
			"Enable, disable, or inspect the opt-in browser_harness_run tool",
	},
	{
		name: "kernel-shadow",
		description:
			"Inspect the latest passive Conversation Kernel shadow ledger for the current interactive session",
	},
	{
		name: "review",
		description: "Run the review route through the skill command layer",
	},
	{
		name: "audit",
		description: "Run the audit route through the skill command layer",
	},
	{
		name: "plan",
		description: "Run the planning route through the skill command layer",
	},
	{
		name: "ship",
		description: "Run the implementation route through the skill command layer",
	},
	{ name: "laminar", description: "Run the laminar doctrine-native route" },
	{
		name: "proof-first",
		description: "Run the proof-first doctrine-native route",
	},
	{ name: "ship-safe", description: "Run the ship-safe doctrine-native route" },
	{ name: "fpt", description: "Run the First-Principles Thinking skill route" },
	{
		name: "yt-transcript",
		description: "Run the YouTube transcript skill route",
	},
	{
		name: "represent",
		description: "Run the Pearl representation skill route",
	},
	{
		name: "sequential-thinking",
		description: "Run the sequential-thinking skill route",
	},
	{
		name: "design-engineer",
		description:
			"Run the design-engineer skill pairing modern micro/material layout doctrine with engineering discipline",
	},
	{
		name: "expert-engineer",
		description:
			"Run the multi-domain expert-engineer skill across debugging, full-stack, TypeScript, and architecture",
	},
	{
		name: "apple-design",
		description:
			"Blend Twin-Sparrow taste, design-engineer, and SwiftUI expertise for Ana/iOS surface work",
	},
	{
		name: "why-this",
		description: "Explain skill-command routing and recommend a nearby command",
	},
	{ name: "fuse", description: "Compose two public skill-command aliases" },
	{
		name: "skill-creator",
		description:
			"Create or update an Agent Skill through the skill-creator route",
	},
	{
		name: "literature-arxiv",
		description:
			"Run arXiv and journal literature research with source-grounded synthesis",
	},
	{
		name: "literature-search-openalex",
		description:
			"Query OpenAlex scholarly graph for papers, authors, citations, and bibliometrics",
	},
	{
		name: "string-database",
		description:
			"Query the STRING database for protein-protein interactions, functional enrichment, and homology",
	},
	{
		name: "quickgo-database",
		description:
			"Query QuickGO and ECO REST API for gene ontology annotations and hierarchy",
	},
	{
		name: "openfda-database",
		description:
			"Query openFDA API for drugs, devices, adverse events, recalls, and regulatory data",
	},
	{
		name: "uv",
		description:
			"Verify or install the uv Python package manager required for science CLI wrappers",
	},
	{
		name: "clone-site",
		description: COMMAND_FAMILY_METADATA["clone-site"].description,
	},
	{
		name: "apps",
		description: "Route Twin Sparrow work through Codex app connectors",
	},
	{
		name: "computer-use",
		description:
			"Show Computer Use helper status, or operate local Mac app UI when files, shell, and connectors are not enough",
	},
	{
		name: "record-browser-gif",
		description:
			"Record, verify, optimize, or prepare browser and local GIF UI demos",
	},
	{
		name: "update-journal",
		description:
			"Update durable daily, Creative Loop, Twin Notebook, or collaboration journal continuity",
	},
	{ name: "twin", description: COMMAND_FAMILY_METADATA.twin.description },
	{
		name: "brainstorm",
		description: COMMAND_FAMILY_METADATA.brainstorm.description,
	},
	{ name: "decide", description: COMMAND_FAMILY_METADATA.decide.description },
	{ name: "spec", description: COMMAND_FAMILY_METADATA.spec.description },
	{ name: "handoff", description: COMMAND_FAMILY_METADATA.handoff.description },
	{
		name: "auto-skill",
		description: "Auto-load the right skill for the current task",
	},
	{
		name: "learn-skill-from-session",
		description:
			"Dry-run or explicitly save a learned skill from the current session",
		aliases: ["learn-skill"],
	},
	{ name: "new", description: "Start a new session" },
	{ name: "compact", description: "Manually compact the session context" },
	{ name: "resume", description: "Resume a different session" },
	{
		name: "reload",
		description: "Reload keybindings, extensions, skills, prompts, and themes",
	},
	{
		name: "clear",
		description: "Clear the screen (session context preserved)",
	},
	{
		name: "reload-config",
		description:
			"Light reload: re-read settings.json and config files without restarting extensions",
	},
	{ name: "quit", description: "Quit Twin-Sparrow" },
];
