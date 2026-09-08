import { describe, expect, it } from "vitest";
import {
	parseSkillCommandChain,
	resolveSkillCommand,
	resolveSkillCommandChain,
} from "../src/core/skill-command-resolver.js";

describe("skill command resolver", () => {
	it("widens /plan:max to oppus plus architect review", () => {
		const resolved = resolveSkillCommand("/plan:max");

		expect(resolved.kind).toBe("outcome");
		expect(resolved.primaryCommand).toBe("plan");
		expect(resolved.effectiveDepth).toBe("max");
		expect(resolved.skillSequence).toEqual([
			"oppus-reasoning-contract",
			"architect-review",
		]);
		expect(resolved.executionSteps).toEqual([
			{ kind: "skill", name: "oppus-reasoning-contract" },
			{ kind: "skill", name: "architect-review" },
		]);
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"organize implementation work into a phase TODO ledger with checkbox progress markers",
		);
		expect(resolved.constructorContract.verificationSignals).toContain(
			"phase TODO ledger marks completed phases with [x] and pending phases with [ ]",
		);
	});

	it("widens /audit:max to deep-audit", () => {
		const resolved = resolveSkillCommand("/audit:max");

		expect(resolved.skillSequence).toEqual(["deep-audit"]);
	});

	it("keeps doctrine-native commands first-class", () => {
		const resolved = resolveSkillCommand("/proof-first");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("proof-first");
		expect(resolved.skillSequence).toEqual([
			"oppus-reasoning-contract",
			"rigorous-audit",
		]);
	});

	it("composes fuse aliases in listed order", () => {
		const resolved = resolveSkillCommand("/fuse review+proof-first");

		expect(resolved.kind).toBe("composition");
		expect(resolved.primaryCommand).toBe("review");
		expect(resolved.fusedAliases).toEqual(["review", "proof-first"]);
		expect(resolved.skillSequence).toEqual([
			"expert-review",
			"oppus-reasoning-contract",
			"rigorous-audit",
		]);
		expect(resolved.outputStyle).toBe("verdict");
	});

	it("keeps crucible in the shared registry as a wrapper, not a fake skill", () => {
		const resolved = resolveSkillCommand("/crucible");

		expect(resolved.kind).toBe("preset");
		expect(resolved.skillSequence).toEqual([]);
		expect(resolved.executionSteps).toEqual([{ kind: "crucible-wrapper" }]);
		expect(resolved.outputStyle).toBe("stress-test");
	});

	it("routes /fpt to the first-principles-thinking skill", () => {
		const resolved = resolveSkillCommand("/fpt");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("fpt");
		expect(resolved.skillSequence).toEqual(["first-principles-thinking"]);
		expect(resolved.outputStyle).toBe("spec");
	});

	it("routes transcript fusions without warning on public aliases", () => {
		const twinFusion = resolveSkillCommand("/fuse yt-transcript+twin");
		const brainstormFusion = resolveSkillCommand(
			"/fuse yt-transcript+brainstorm",
		);

		expect(twinFusion.kind).toBe("composition");
		expect(twinFusion.primaryCommand).toBe("yt-transcript");
		expect(twinFusion.fusedAliases).toEqual(["yt-transcript", "twin"]);
		expect(twinFusion.skillSequence).toEqual(["youtube-transcript"]);
		expect(twinFusion.executionSteps).toEqual([
			{ kind: "skill", name: "youtube-transcript" },
			{ kind: "command-family", name: "twin" },
		]);
		expect(brainstormFusion.fusedAliases).toEqual([
			"yt-transcript",
			"brainstorm",
		]);
		expect(brainstormFusion.skillSequence).toEqual(["youtube-transcript"]);
		expect(brainstormFusion.executionSteps).toEqual([
			{ kind: "skill", name: "youtube-transcript" },
			{ kind: "command-family", name: "brainstorm" },
		]);
	});

	it("composes representation and planning aliases as Pearl plus Oppus", () => {
		const resolved = resolveSkillCommand("/fuse represent+plan");

		expect(resolved.kind).toBe("composition");
		expect(resolved.primaryCommand).toBe("represent");
		expect(resolved.skillSequence).toEqual([
			"pearl-representation",
			"oppus-reasoning-contract",
		]);
		expect(resolved.executionSteps).toEqual([
			{ kind: "skill", name: "pearl-representation" },
			{ kind: "skill", name: "oppus-reasoning-contract" },
		]);
		expect(resolved.outputStyle).toBe("representation");
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"re-encode the problem to expose invariants and reduce search",
		);
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"convert analysis into an implementation-grade plan",
		);
		expect(resolved.constructorContract.verificationSignals).toContain(
			"representation comparison exists",
		);
		expect(resolved.constructorContract.verificationSignals).toContain(
			"assumptions are classified",
		);
	});

	it("routes fused crucible commands through the wrapper step", () => {
		const resolved = resolveSkillCommand("/fuse ship-safe+crucible");

		expect(resolved.kind).toBe("composition");
		expect(resolved.skillSequence).toEqual([
			"expert-engineer",
			"code-quality-skill",
		]);
		expect(resolved.executionSteps).toEqual([
			{ kind: "skill", name: "expert-engineer" },
			{ kind: "skill", name: "code-quality-skill" },
			{ kind: "crucible-wrapper" },
		]);
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"mask behavior changes as refactors",
		);
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"treat a beautiful causal graph as validated evidence",
		);
	});

	it("routes /design-engineer through layout doctrine and engineering discipline", () => {
		const resolved = resolveSkillCommand("/design-engineer");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("design-engineer");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual([
			"design-engineer",
			"expert-engineer",
		]);
		expect(resolved.outputStyle).toBe("design");
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"treat decoration or heavy visual containers as modern layout",
		);
	});

	it("routes /expert-engineer through multi-domain engineering with depth scaling", () => {
		const quick = resolveSkillCommand("/expert-engineer:quick");
		const strict = resolveSkillCommand("/expert-engineer");
		const max = resolveSkillCommand("/expert-engineer:max");

		expect(quick.skillSequence).toEqual(["expert-engineer"]);
		expect(strict.skillSequence).toEqual([
			"expert-engineer",
			"code-quality-skill",
		]);
		expect(max.skillSequence).toEqual([
			"expert-engineer",
			"code-quality-skill",
			"oppus-reasoning-contract",
		]);
		expect(strict.outputStyle).toBe("implementation");
	});

	it("routes /apple-design through taste, design engineering, and SwiftUI expertise", () => {
		const resolved = resolveSkillCommand("/apple-design");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("apple-design");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual([
			"twin-sparrow-taste",
			"design-engineer",
			"swiftui-expert-skill",
		]);
		expect(resolved.outputStyle).toBe("design");
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"blend Twin-Sparrow product taste, production frontend discipline, and SwiftUI API correctness",
		);
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"treat Liquid Glass as generic glassmorphism or visual spectacle",
		);
	});

	it("widens /apple-design:max with reasoning pressure", () => {
		const resolved = resolveSkillCommand("/apple-design:max");

		expect(resolved.primaryCommand).toBe("apple-design");
		expect(resolved.effectiveDepth).toBe("max");
		expect(resolved.skillSequence).toEqual([
			"twin-sparrow-taste",
			"design-engineer",
			"swiftui-expert-skill",
			"oppus-reasoning-contract",
		]);
		expect(resolved.outputStyle).toBe("design");
	});

	it("routes /skill-creator to the skill-creator skill", () => {
		const resolved = resolveSkillCommand("/skill-creator");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("skill-creator");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual(["skill-creator"]);
		expect(resolved.outputStyle).toBe("implementation");
	});

	it("routes /literature-arxiv through scientific literature research skills", () => {
		const resolved = resolveSkillCommand("/literature-arxiv");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("literature-arxiv");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual([
			"literature-arxiv",
			"oppus-reasoning-contract",
		]);
		expect(resolved.outputStyle).toBe("spec");
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"turn a scientific research question into source-grounded arXiv and journal literature synthesis",
		);
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"present preprints, abstracts, or single benchmark results as scientific consensus",
		);
	});

	it("scales /literature-arxiv depth for quick and max research passes", () => {
		const quick = resolveSkillCommand("/literature-arxiv:quick");
		const max = resolveSkillCommand("/literature-arxiv:max");

		expect(quick.skillSequence).toEqual(["literature-arxiv"]);
		expect(max.skillSequence).toEqual([
			"literature-arxiv",
			"oppus-reasoning-contract",
			"first-principles-thinking",
		]);
	});

	it("routes science database commands through domain skills with depth scaling", () => {
		const openalex = resolveSkillCommand("/literature-search-openalex");
		expect(openalex.kind).toBe("preset");
		expect(openalex.primaryCommand).toBe("literature-search-openalex");
		expect(openalex.effectiveDepth).toBe("strict");
		expect(openalex.skillSequence).toEqual([
			"literature-search-openalex",
			"oppus-reasoning-contract",
		]);
		expect(openalex.outputStyle).toBe("spec");
		expect(openalex.constructorContract.refusedTransformations).toContain(
			"filter by entity name without prior ID resolution",
		);

		const stringDb = resolveSkillCommand("/string-database:quick");
		expect(stringDb.primaryCommand).toBe("string-database");
		expect(stringDb.skillSequence).toEqual(["string-database"]);
		expect(stringDb.constructorContract.refusedTransformations).toContain(
			"assume a species without explicit NCBI Taxon ID confirmation",
		);

		const quickGo = resolveSkillCommand("/quickgo-database:max");
		expect(quickGo.primaryCommand).toBe("quickgo-database");
		expect(quickGo.skillSequence).toEqual([
			"quickgo-database",
			"oppus-reasoning-contract",
			"first-principles-thinking",
		]);

		const openFda = resolveSkillCommand("/openfda-database");
		expect(openFda.primaryCommand).toBe("openfda-database");
		expect(openFda.constructorContract.refusedTransformations).toContain(
			"hallucinate FDA recall, clearance, or adverse event records",
		);

		const uv = resolveSkillCommand("/uv");
		expect(uv.primaryCommand).toBe("uv");
		expect(uv.skillSequence).toEqual(["uv"]);
		expect(uv.outputStyle).toBe("implementation");
	});

	it("routes /clone-site through the command-family prompt without requiring a loaded skill", () => {
		const resolved = resolveSkillCommand("/clone-site");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("clone-site");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual([]);
		expect(resolved.executionSteps).toEqual([
			{ kind: "command-family", name: "clone-site" },
		]);
		expect(resolved.outputStyle).toBe("implementation");
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"claim universal or pixel-perfect cloning without fidelity evidence",
		);
	});

	it("routes /apps to the Twin Sparrow Apps plugin skill", () => {
		const resolved = resolveSkillCommand("/apps");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("apps");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual(["twin-sparrow-apps"]);
		expect(resolved.outputStyle).toBe("implementation");
	});

	it("routes /computer-use to the Twin Sparrow Computer Use plugin skill", () => {
		const resolved = resolveSkillCommand("/computer-use");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("computer-use");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual(["twin-sparrow-computer-use"]);
		expect(resolved.outputStyle).toBe("implementation");
	});

	it("routes /record-browser-gif to the browser and local GIF preparation skill", () => {
		const resolved = resolveSkillCommand("/record-browser-gif");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("record-browser-gif");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual(["record-browser-gif"]);
		expect(resolved.outputStyle).toBe("implementation");
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"turn browser UI states or a user-supplied local GIF into a verified demonstration artifact",
		);
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"treat an uninspected GIF as evidence of live product behavior",
		);
	});

	it("routes /update-journal to the portable continuity capture skill", () => {
		const resolved = resolveSkillCommand("/update-journal");

		expect(resolved.kind).toBe("preset");
		expect(resolved.primaryCommand).toBe("update-journal");
		expect(resolved.effectiveDepth).toBe("strict");
		expect(resolved.skillSequence).toEqual(["update-journal"]);
		expect(resolved.outputStyle).toBe("implementation");
		expect(resolved.constructorContract.possibleTransformations).toContain(
			"turn recent work from any project directory into durable daily, creative, Twin, or collaboration journal continuity",
		);
		expect(resolved.constructorContract.refusedTransformations).toContain(
			"split companion journaling into a second skill before the operation is proven distinct",
		);
		expect(resolved.constructorContract.verificationSignals).toContain(
			"new notebook loop slugs are discoverable from indexes",
		);
	});

	describe("inline chaining", () => {
		it("parses /represent /fpt subject into aliases and subject", () => {
			const chain = parseSkillCommandChain(
				"/represent /fpt synthesize this video",
			);

			expect(chain.aliases).toEqual(["represent", "fpt"]);
			expect(chain.subject).toBe("synthesize this video");
			expect(chain.depth).toBeUndefined();
		});

		it("parses depth from the first chained command", () => {
			const chain = parseSkillCommandChain("/plan:max /ship build it");

			expect(chain.aliases).toEqual(["plan", "ship"]);
			expect(chain.depth).toBe("max");
			expect(chain.subject).toBe("build it");
		});

		it("stops chain at first unknown alias and treats remainder as subject", () => {
			const chain = parseSkillCommandChain("/represent /unknown /fpt task");

			expect(chain.aliases).toEqual(["represent"]);
			expect(chain.subject).toBe("/unknown /fpt task");
		});

		it("resolves chained aliases as a composition", () => {
			const resolved = resolveSkillCommandChain(
				["represent", "fpt"],
				undefined,
			);

			expect(resolved.kind).toBe("composition");
			expect(resolved.primaryCommand).toBe("represent");
			expect(resolved.chainedAliases).toEqual(["represent", "fpt"]);
			expect(resolved.skillSequence).toEqual([
				"pearl-representation",
				"first-principles-thinking",
			]);
			expect(resolved.outputStyle).toBe("representation");
		});

		it("applies first command's explicit depth to every route in chain", () => {
			const resolved = resolveSkillCommandChain(["plan", "ship"], "max");

			expect(resolved.effectiveDepth).toBe("max");
			expect(resolved.skillSequence).toEqual([
				"oppus-reasoning-contract",
				"architect-review",
				"expert-engineer",
			]);
		});

		it("deduplicates duplicate skills across chained routes", () => {
			const resolved = resolveSkillCommandChain(
				["proof-first", "plan"],
				"max",
			);

			expect(resolved.skillSequence).toEqual([
				"oppus-reasoning-contract",
				"rigorous-audit",
				"architect-review",
			]);
		});

		it("resolves a single alias chain as a native command", () => {
			const resolved = resolveSkillCommandChain(["fpt"], undefined);

			expect(resolved.kind).toBe("preset");
			expect(resolved.chainedAliases).toBeUndefined();
			expect(resolved.skillSequence).toEqual(["first-principles-thinking"]);
		});
	});
});
