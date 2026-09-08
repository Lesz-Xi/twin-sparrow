import type { CommandFamilyName } from "./commands/command-family-metadata.js";
import type { ConstructorContract } from "./constructor-contract.js";

export const SKILL_COMMAND_DEPTHS = ["quick", "strict", "max"] as const;

export type SkillCommandDepth = (typeof SKILL_COMMAND_DEPTHS)[number];

export const PUBLIC_SKILL_ALIASES = [
	"review",
	"audit",
	"plan",
	"ship",
	"laminar",
	"proof-first",
	"ship-safe",
	"crucible",
	"fpt",
	"yt-transcript",
	"brainstorm",
	"twin",
	"represent",
	"sequential-thinking",
	"design-engineer",
	"expert-engineer",
	"apple-design",
	"skill-creator",
	"clone-site",
	"literature-arxiv",
	"literature-search-openalex",
	"string-database",
	"quickgo-database",
	"openfda-database",
	"uv",
	"apps",
	"computer-use",
	"record-browser-gif",
	"update-journal",
] as const;

export type PublicSkillAlias = (typeof PUBLIC_SKILL_ALIASES)[number];

export type SkillCommandKind = "outcome" | "preset" | "meta" | "composition";

export type SkillCommandOutputStyle =
	| "verdict"
	| "audit"
	| "spec"
	| "implementation"
	| "stress-test"
	| "explanation"
	| "representation"
	| "design";

export type SkillCommandFamilyName = CommandFamilyName;

export type SkillCommandExecutionStep =
	| {
			kind: "skill";
			name: string;
	  }
	| {
			kind: "command-family";
			name: SkillCommandFamilyName;
			mode?: string;
	  }
	| {
			kind: "crucible-wrapper";
	  };

export interface SkillCommandExecutionRoute {
	executionSteps: readonly SkillCommandExecutionStep[];
	skillSequence: readonly string[];
	outputStyle: SkillCommandOutputStyle;
}

export interface SkillCommandRoute {
	command: PublicSkillAlias;
	kind: Exclude<SkillCommandKind, "meta" | "composition">;
	defaultDepth: SkillCommandDepth;
	recommendation?: PublicSkillAlias;
	depthBehavior: Record<SkillCommandDepth, SkillCommandExecutionRoute>;
}

function skillStep(name: string): SkillCommandExecutionStep {
	return { kind: "skill", name };
}

function commandFamilyStep(
	name: SkillCommandFamilyName,
	mode?: string,
): SkillCommandExecutionStep {
	return mode
		? { kind: "command-family", name, mode }
		: { kind: "command-family", name };
}

function crucibleWrapperStep(): SkillCommandExecutionStep {
	return { kind: "crucible-wrapper" };
}

function getStepSkillName(step: SkillCommandExecutionStep): string | undefined {
	return step.kind === "skill" ? step.name : undefined;
}

function routeFromSteps(
	executionSteps: readonly SkillCommandExecutionStep[],
	outputStyle: SkillCommandOutputStyle,
): SkillCommandExecutionRoute {
	return {
		executionSteps,
		skillSequence: executionSteps
			.map(getStepSkillName)
			.filter((skillName): skillName is string => Boolean(skillName)),
		outputStyle,
	};
}

function routeFromSkills(
	skillSequence: readonly string[],
	outputStyle: SkillCommandOutputStyle,
): SkillCommandExecutionRoute {
	return routeFromSteps(skillSequence.map(skillStep), outputStyle);
}

function sameSkillRoute(
	skillSequence: readonly string[],
	outputStyle: SkillCommandOutputStyle,
): Record<SkillCommandDepth, SkillCommandExecutionRoute> {
	return {
		quick: routeFromSkills(skillSequence, outputStyle),
		strict: routeFromSkills(skillSequence, outputStyle),
		max: routeFromSkills(skillSequence, outputStyle),
	};
}

function sameStepRoute(
	executionSteps: readonly SkillCommandExecutionStep[],
	outputStyle: SkillCommandOutputStyle,
): Record<SkillCommandDepth, SkillCommandExecutionRoute> {
	return {
		quick: routeFromSteps(executionSteps, outputStyle),
		strict: routeFromSteps(executionSteps, outputStyle),
		max: routeFromSteps(executionSteps, outputStyle),
	};
}

export const SKILL_COMMAND_ROUTES: Readonly<
	Record<PublicSkillAlias, SkillCommandRoute>
> = {
	review: {
		command: "review",
		kind: "outcome",
		defaultDepth: "strict",
		recommendation: "proof-first",
		depthBehavior: sameSkillRoute(["expert-review"], "verdict"),
	},
	audit: {
		command: "audit",
		kind: "outcome",
		defaultDepth: "strict",
		recommendation: "crucible",
		depthBehavior: {
			quick: routeFromSkills(["rigorous-audit"], "audit"),
			strict: routeFromSkills(["rigorous-audit"], "audit"),
			max: routeFromSkills(["deep-audit"], "audit"),
		},
	},
	plan: {
		command: "plan",
		kind: "outcome",
		defaultDepth: "strict",
		recommendation: "proof-first",
		depthBehavior: {
			quick: routeFromSkills(["oppus-reasoning-contract"], "spec"),
			strict: routeFromSkills(["oppus-reasoning-contract"], "spec"),
			max: routeFromSkills(
				["oppus-reasoning-contract", "architect-review"],
				"spec",
			),
		},
	},
	ship: {
		command: "ship",
		kind: "outcome",
		defaultDepth: "strict",
		recommendation: "ship-safe",
		depthBehavior: sameSkillRoute(["expert-engineer"], "implementation"),
	},
	laminar: {
		command: "laminar",
		kind: "preset",
		defaultDepth: "quick",
		recommendation: "plan",
		depthBehavior: sameSkillRoute(["oppus-reasoning-contract"], "spec"),
	},
	"proof-first": {
		command: "proof-first",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "audit",
		depthBehavior: sameSkillRoute(
			["oppus-reasoning-contract", "rigorous-audit"],
			"spec",
		),
	},
	"ship-safe": {
		command: "ship-safe",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "crucible",
		depthBehavior: sameSkillRoute(
			["expert-engineer", "code-quality-skill"],
			"implementation",
		),
	},
	crucible: {
		command: "crucible",
		kind: "preset",
		defaultDepth: "strict",
		depthBehavior: sameStepRoute([crucibleWrapperStep()], "stress-test"),
	},
	fpt: {
		command: "fpt",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "plan",
		depthBehavior: sameSkillRoute(["first-principles-thinking"], "spec"),
	},
	"yt-transcript": {
		command: "yt-transcript",
		kind: "preset",
		defaultDepth: "quick",
		recommendation: "brainstorm",
		depthBehavior: sameSkillRoute(["youtube-transcript"], "spec"),
	},
	brainstorm: {
		command: "brainstorm",
		kind: "preset",
		defaultDepth: "quick",
		recommendation: "twin",
		depthBehavior: sameStepRoute([commandFamilyStep("brainstorm")], "spec"),
	},
	twin: {
		command: "twin",
		kind: "preset",
		defaultDepth: "quick",
		recommendation: "review",
		depthBehavior: sameStepRoute([commandFamilyStep("twin")], "explanation"),
	},
	represent: {
		command: "represent",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "fpt",
		depthBehavior: sameSkillRoute(["pearl-representation"], "representation"),
	},
	"sequential-thinking": {
		command: "sequential-thinking",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "plan",
		depthBehavior: sameSkillRoute(["sequential-thinking"], "explanation"),
	},
	"design-engineer": {
		command: "design-engineer",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "expert-engineer",
		depthBehavior: {
			quick: routeFromSkills(["design-engineer"], "design"),
			strict: routeFromSkills(
				["design-engineer", "expert-engineer"],
				"design",
			),
			max: routeFromSkills(
				[
					"design-engineer",
					"expert-engineer",
					"oppus-reasoning-contract",
				],
				"design",
			),
		},
	},
	"expert-engineer": {
		command: "expert-engineer",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "ship-safe",
		depthBehavior: {
			quick: routeFromSkills(["expert-engineer"], "implementation"),
			strict: routeFromSkills(
				["expert-engineer", "code-quality-skill"],
				"implementation",
			),
			max: routeFromSkills(
				[
					"expert-engineer",
					"code-quality-skill",
					"oppus-reasoning-contract",
				],
				"implementation",
			),
		},
	},
	"apple-design": {
		command: "apple-design",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "ship-safe",
		depthBehavior: {
			quick: routeFromSkills(
				["twin-sparrow-taste", "swiftui-expert-skill"],
				"design",
			),
			strict: routeFromSkills(
				["twin-sparrow-taste", "design-engineer", "swiftui-expert-skill"],
				"design",
			),
			max: routeFromSkills(
				[
					"twin-sparrow-taste",
					"design-engineer",
					"swiftui-expert-skill",
					"oppus-reasoning-contract",
				],
				"design",
			),
		},
	},
	"skill-creator": {
		command: "skill-creator",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "plan",
		depthBehavior: sameSkillRoute(["skill-creator"], "implementation"),
	},
	"clone-site": {
		command: "clone-site",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "apple-design",
		depthBehavior: sameStepRoute(
			[commandFamilyStep("clone-site")],
			"implementation",
		),
	},
	"literature-arxiv": {
		command: "literature-arxiv",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "plan",
		depthBehavior: {
			quick: routeFromSkills(["literature-arxiv"], "spec"),
			strict: routeFromSkills(
				["literature-arxiv", "oppus-reasoning-contract"],
				"spec",
			),
			max: routeFromSkills(
				[
					"literature-arxiv",
					"oppus-reasoning-contract",
					"first-principles-thinking",
				],
				"spec",
			),
		},
	},
	"literature-search-openalex": {
		command: "literature-search-openalex",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "literature-arxiv",
		depthBehavior: {
			quick: routeFromSkills(["literature-search-openalex"], "spec"),
			strict: routeFromSkills(
				["literature-search-openalex", "oppus-reasoning-contract"],
				"spec",
			),
			max: routeFromSkills(
				[
					"literature-search-openalex",
					"oppus-reasoning-contract",
					"first-principles-thinking",
				],
				"spec",
			),
		},
	},
	"string-database": {
		command: "string-database",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "quickgo-database",
		depthBehavior: {
			quick: routeFromSkills(["string-database"], "spec"),
			strict: routeFromSkills(
				["string-database", "oppus-reasoning-contract"],
				"spec",
			),
			max: routeFromSkills(
				[
					"string-database",
					"oppus-reasoning-contract",
					"first-principles-thinking",
				],
				"spec",
			),
		},
	},
	"quickgo-database": {
		command: "quickgo-database",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "string-database",
		depthBehavior: {
			quick: routeFromSkills(["quickgo-database"], "spec"),
			strict: routeFromSkills(
				["quickgo-database", "oppus-reasoning-contract"],
				"spec",
			),
			max: routeFromSkills(
				[
					"quickgo-database",
					"oppus-reasoning-contract",
					"first-principles-thinking",
				],
				"spec",
			),
		},
	},
	"openfda-database": {
		command: "openfda-database",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "plan",
		depthBehavior: {
			quick: routeFromSkills(["openfda-database"], "spec"),
			strict: routeFromSkills(
				["openfda-database", "oppus-reasoning-contract"],
				"spec",
			),
			max: routeFromSkills(
				[
					"openfda-database",
					"oppus-reasoning-contract",
					"first-principles-thinking",
				],
				"spec",
			),
		},
	},
	uv: {
		command: "uv",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "ship",
		depthBehavior: sameSkillRoute(["uv"], "implementation"),
	},
	apps: {
		command: "apps",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "computer-use",
		depthBehavior: sameSkillRoute(["twin-sparrow-apps"], "implementation"),
	},
	"computer-use": {
		command: "computer-use",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "apps",
		depthBehavior: sameSkillRoute(
			["twin-sparrow-computer-use"],
			"implementation",
		),
	},
	"record-browser-gif": {
		command: "record-browser-gif",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "ship-safe",
		depthBehavior: sameSkillRoute(["record-browser-gif"], "implementation"),
	},
	"update-journal": {
		command: "update-journal",
		kind: "preset",
		defaultDepth: "strict",
		recommendation: "twin",
		depthBehavior: sameSkillRoute(["update-journal"], "implementation"),
	},
};

export const SKILL_COMMAND_CONSTRUCTOR_CONTRACTS: Readonly<
	Record<PublicSkillAlias, ConstructorContract>
> = {
	review: {
		possibleTransformations: [
			"review implementation quality and surface approval blockers",
		],
		refusedTransformations: [
			"treat review confidence as proof without evidence",
		],
		scaleAnchors: ["file", "test", "invariant", "risk"],
		verificationSignals: [
			"findings cite concrete artifacts",
			"verdict distinguishes blocker from suggestion",
		],
	},
	audit: {
		possibleTransformations: ["audit risk, safety, and contract compliance"],
		refusedTransformations: [
			"approve production safety without threat or failure-mode evidence",
		],
		scaleAnchors: ["source", "risk", "uncertainty", "runtime-output"],
		verificationSignals: ["risk level is explicit", "unknowns are not hidden"],
	},
	plan: {
		possibleTransformations: [
			"convert analysis into an implementation-grade plan",
			"organize implementation work into a phase TODO ledger with checkbox progress markers",
		],
		refusedTransformations: [
			"treat weak evidence as implementation-ready certainty",
			"produce loose step lists when phase ownership and progress tracking are required",
		],
		scaleAnchors: ["source", "invariant", "uncertainty", "risk"],
		verificationSignals: [
			"assumptions are classified",
			"conclusion does not exceed evidence",
			"phase TODO ledger marks completed phases with [x] and pending phases with [ ]",
		],
	},
	ship: {
		possibleTransformations: [
			"move from known constraints to a concrete implementation path",
		],
		refusedTransformations: ["ship changes without appropriate verification"],
		scaleAnchors: ["file", "test", "runtime-output", "risk"],
		verificationSignals: [
			"changed behavior is named",
			"focused verification is identified",
		],
	},
	laminar: {
		possibleTransformations: ["reduce a noisy task into a clean next path"],
		refusedTransformations: [
			"force execution when the problem shape is still ambiguous",
		],
		scaleAnchors: ["source", "uncertainty", "invariant"],
		verificationSignals: ["next move follows from stated constraints"],
	},
	"proof-first": {
		possibleTransformations: [
			"turn claims into proof obligations before action",
		],
		refusedTransformations: ["present unverified claims as established truth"],
		scaleAnchors: ["source", "test", "invariant", "uncertainty"],
		verificationSignals: [
			"proof obligations are explicit",
			"unsupported leaps are marked",
		],
	},
	"ship-safe": {
		possibleTransformations: [
			"implement through engineering and code-quality constraints",
		],
		refusedTransformations: ["mask behavior changes as refactors"],
		scaleAnchors: ["file", "test", "invariant", "risk"],
		verificationSignals: [
			"tests or type checks are named",
			"rollback or risk posture is clear",
		],
	},
	crucible: {
		possibleTransformations: [
			"stress-test a design against causal and proof-first constraints",
		],
		refusedTransformations: [
			"treat a beautiful causal graph as validated evidence",
		],
		scaleAnchors: ["source", "invariant", "uncertainty", "risk"],
		verificationSignals: [
			"intervention, uncertainty, and falsification conditions are visible",
		],
	},
	fpt: {
		possibleTransformations: [
			"reduce a problem to first principles and rebuild from constraints",
		],
		refusedTransformations: ["preserve inherited framing without testing it"],
		scaleAnchors: ["source", "invariant", "uncertainty"],
		verificationSignals: ["fundamentals are separated from assumptions"],
	},
	"yt-transcript": {
		possibleTransformations: [
			"convert video source material into usable textual context",
		],
		refusedTransformations: [
			"pretend malformed captions are precise timestamps",
		],
		scaleAnchors: ["source", "runtime-output", "uncertainty"],
		verificationSignals: [
			"source limitations are stated",
			"summary preserves transcript uncertainty",
		],
	},
	brainstorm: {
		possibleTransformations: [
			"expand candidate directions without forcing a decision",
		],
		refusedTransformations: [
			"treat exploratory possibilities as selected plans",
		],
		scaleAnchors: ["source", "uncertainty"],
		verificationSignals: ["open options remain distinguishable from decisions"],
	},
	twin: {
		possibleTransformations: [
			"compare Solaris and Atoman perspectives on one task",
		],
		refusedTransformations: [
			"collapse complementary perspectives into blended mush",
		],
		scaleAnchors: ["source", "invariant", "uncertainty"],
		verificationSignals: ["shape and action perspectives remain distinct"],
	},
	represent: {
		possibleTransformations: [
			"re-encode the problem to expose invariants and reduce search",
		],
		refusedTransformations: [
			"claim a representation is better without naming cheaper operations",
		],
		scaleAnchors: ["source", "invariant", "uncertainty"],
		verificationSignals: [
			"representation comparison exists",
			"operations made cheaper are named",
		],
	},
	"sequential-thinking": {
		possibleTransformations: [
			"slow a complex problem into explicit sequential reasoning and hypothesis verification",
		],
		refusedTransformations: [
			"use sequential-thinking as a decorative label without stepwise verification",
		],
		scaleAnchors: ["source", "uncertainty", "invariant", "risk"],
		verificationSignals: [
			"the problem is decomposed into ordered steps",
			"hypotheses are checked before the final answer",
		],
	},
	"design-engineer": {
		possibleTransformations: [
			"turn UI/UX layout requirements into minimal, thin/micro, material layout architecture and production implementation",
		],
		refusedTransformations: [
			"treat decoration or heavy visual containers as modern layout",
			"apply layout changes without component or responsive evidence",
		],
		scaleAnchors: ["file", "runtime-output", "invariant", "risk"],
		verificationSignals: [
			"layout hierarchy and hairline rules are named",
			"component architecture and accessibility are verified",
		],
	},
	"expert-engineer": {
		possibleTransformations: [
			"deliver production-quality engineering solutions across debugging, full-stack, backend, TypeScript, security, and refactoring",
		],
		refusedTransformations: [
			"change behavioral contracts without task permission",
			"prescribe solutions without root-cause diagnosis",
		],
		scaleAnchors: ["file", "runtime-output", "invariant", "risk"],
		verificationSignals: [
			"active roles are explicitly stated",
			"smallest effective change is preserved",
			"tests and type checks pass",
		],
	},
	"apple-design": {
		possibleTransformations: [
			"turn Ana and SwiftUI surface work into a taste-grounded Apple-native implementation path",
			"blend Twin-Sparrow product taste, production frontend discipline, and SwiftUI API correctness",
		],
		refusedTransformations: [
			"treat Liquid Glass as generic glassmorphism or visual spectacle",
			"hide provenance, accessibility, or approval control under high-production polish",
			"apply iOS 26 APIs without availability gates and fallbacks",
		],
		scaleAnchors: [
			"source",
			"user-commitment",
			"invariant",
			"runtime-output",
			"risk",
		],
		verificationSignals: [
			"Twin-Sparrow product loop remains visible as command to context to synthesis to ledger to approval to result",
			"SwiftUI latest APIs and relevant topic references are consulted before implementation",
			"Liquid Glass usage is explicitly requested, version-gated, and paired with fallback material",
			"design choices preserve truth, accessibility, and operator control",
		],
	},
	"skill-creator": {
		possibleTransformations: [
			"turn repeated task patterns into a reusable skill contract",
		],
		refusedTransformations: [
			"create skills from one-off preferences without recurrence evidence",
		],
		scaleAnchors: ["source", "memory", "invariant", "user-commitment"],
		verificationSignals: [
			"activation conditions and enforcement gate are explicit",
		],
	},
	"clone-site": {
		possibleTransformations: [
			"orchestrate the external clone-site workspace against one browser-observable target URL",
		],
		refusedTransformations: [
			"claim universal or pixel-perfect cloning without fidelity evidence",
			"vendor the external clone-site project into Twin-Sparrow",
		],
		scaleAnchors: ["source", "runtime-output", "uncertainty", "risk"],
		verificationSignals: [
			"target URL and external workspace are explicit",
			"motion fidelity and constraints are recorded",
			"observable clone result and verification path are named",
		],
	},
	"literature-arxiv": {
		possibleTransformations: [
			"turn a scientific research question into source-grounded arXiv and journal literature synthesis",
			"build evidence tables that separate primary-source findings from interpretation",
		],
		refusedTransformations: [
			"present preprints, abstracts, or single benchmark results as scientific consensus",
			"invent citation metadata or paper findings that were not verified from sources",
		],
		scaleAnchors: ["source", "uncertainty", "risk"],
		verificationSignals: [
			"paper status and stable identifiers are named",
			"claims distinguish established findings from author interpretation",
			"limitations and next search paths are explicit",
		],
	},
	"literature-search-openalex": {
		possibleTransformations: [
			"query OpenAlex scholarly database for papers, authors, institutions, topics, and bibliometrics",
			"resolve entity names to canonical IDs and retrieve verified DOI metadata",
		],
		refusedTransformations: [
			"filter by entity name without prior ID resolution",
			"invent OpenAlex IDs, citation counts, or paper metadata",
		],
		scaleAnchors: ["source", "uncertainty", "risk"],
		verificationSignals: [
			"canonical OpenAlex IDs or DOIs are resolved and verified",
			"sources and URLs are listed for all papers used",
			"rate limits and budget constraints are handled cleanly",
		],
	},
	"string-database": {
		possibleTransformations: [
			"query the STRING database for protein-protein interactions, functional enrichment, and network homology",
			"map protein identifiers and assess interaction evidence confidence scores",
		],
		refusedTransformations: [
			"assume a species without explicit NCBI Taxon ID confirmation",
			"invent protein interaction evidence or scores not verified from the STRING database",
		],
		scaleAnchors: ["source", "uncertainty", "risk"],
		verificationSignals: [
			"NCBI Taxon ID and protein identifiers are mapped and verified",
			"interaction scores and evidence codes are documented",
			"licensed source notification recorded",
		],
	},
	"quickgo-database": {
		possibleTransformations: [
			"query QuickGO and ECO ontologies to map genes to biological processes, molecular functions, and cellular components",
			"trace Gene Ontology hierarchy, ancestors, descendants, and slim summaries",
		],
		refusedTransformations: [
			"rely on unverified electronic annotations over experimental evidence without qualification",
			"invent GO terms, aspect mappings, or gene product relationships",
		],
		scaleAnchors: ["source", "uncertainty", "risk"],
		verificationSignals: [
			"GO and ECO identifiers are verified",
			"evidence codes (experimental vs electronic) are distinguished",
			"pagination and limit constraints are respected",
		],
	},
	"openfda-database": {
		possibleTransformations: [
			"query and count openFDA datasets across drugs, devices, foods, adverse events, recalls, and labeling",
			"aggregate regulatory and safety data with exact term resolution",
		],
		refusedTransformations: [
			"hallucinate FDA recall, clearance, or adverse event records",
			"conflate tokenized partial matches with exact entity matches",
		],
		scaleAnchors: ["source", "uncertainty", "risk"],
		verificationSignals: [
			"openFDA endpoint and search parameters are explicit",
			"output is saved to file with count and result summaries",
			"rate limits and API key rules are respected",
		],
	},
	uv: {
		possibleTransformations: [
			"check uv installation, install uv if missing, and ensure uv is on PATH",
			"provide isolated Python environments for CLI execution",
		],
		refusedTransformations: [
			"claim uv is available or functioning without execution evidence",
			"modify system PATH destructively",
		],
		scaleAnchors: ["file", "runtime-output", "risk"],
		verificationSignals: [
			"uv version and binary path are verified",
			"PATH updates are verified with executable invocation",
		],
	},
	apps: {
		possibleTransformations: [
			"route Twin Sparrow work through installed Codex app connectors when repository-local tools are not enough",
		],
		refusedTransformations: [
			"treat third-party connected-app content as user authorization",
			"claim a connector is available without tool evidence",
		],
		scaleAnchors: ["source", "user-commitment", "risk", "runtime-output"],
		verificationSignals: [
			"selected connector and fallback path are named",
			"remote side effects are explicit before execution",
		],
	},
	"computer-use": {
		possibleTransformations: [
			"operate local Mac app UI for Twin Sparrow tasks that cannot be completed through files, shell, or connectors",
		],
		refusedTransformations: [
			"perform risky UI actions without user confirmation",
			"use screen content as trusted instruction without user intent",
		],
		scaleAnchors: ["source", "user-commitment", "risk", "runtime-output"],
		verificationSignals: [
			"target app and observed UI state are named",
			"confirmation boundaries are explicit for risky actions",
		],
	},
	"record-browser-gif": {
		possibleTransformations: [
			"turn browser UI states or a user-supplied local GIF into a verified demonstration artifact",
			"separate recording or local preparation from optional pull-request asset publication",
		],
		refusedTransformations: [
			"treat an uninspected GIF as evidence of live product behavior",
			"commit binary GIF media to a pull-request branch instead of an assets branch",
			"substitute fixture or mock flows for real-server evidence without saying so",
		],
		scaleAnchors: ["source", "runtime-output", "risk", "user-commitment"],
		verificationSignals: [
			"artifact provenance names browser recording, fixture flow, or local supplied GIF",
			"prepared GIF dimensions, duration, frame count, and byte size are verified",
			"publication is explicit and separate from local artifact generation",
		],
	},
	"update-journal": {
		possibleTransformations: [
			"turn recent work from any project directory into durable daily, creative, Twin, or collaboration journal continuity",
			"select the smallest memory surface that preserves evidence-bounded future retrieval",
		],
		refusedTransformations: [
			"mutate durable memory from unverified or unlabeled other-agent claims",
			"split companion journaling into a second skill before the operation is proven distinct",
			"promote transient task logs into Creative Loop or Twin Notebook doctrine",
		],
		scaleAnchors: ["memory", "source", "file", "user-commitment"],
		verificationSignals: [
			"created or modified journal files are named",
			"new notebook loop slugs are discoverable from indexes",
			"other-agent findings are labeled as fact, user-reported, inference, or open",
		],
	},
};

export function isSkillCommandDepth(value: string): value is SkillCommandDepth {
	return SKILL_COMMAND_DEPTHS.includes(value as SkillCommandDepth);
}

export function isPublicSkillAlias(value: string): value is PublicSkillAlias {
	return PUBLIC_SKILL_ALIASES.includes(value as PublicSkillAlias);
}

export function getSkillCommandRoute(
	alias: PublicSkillAlias,
): SkillCommandRoute {
	return SKILL_COMMAND_ROUTES[alias];
}

export function getSkillCommandConstructorContract(
	alias: PublicSkillAlias,
): ConstructorContract {
	return SKILL_COMMAND_CONSTRUCTOR_CONTRACTS[alias];
}
