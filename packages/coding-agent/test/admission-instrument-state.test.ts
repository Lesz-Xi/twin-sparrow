import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import stripAnsi from "strip-ansi";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import {
	ADMISSION_ARTIFACTS_CUSTOM_TYPE,
	ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE,
	ADMISSION_DELEGATION_CUSTOM_TYPE,
	ADMISSION_OPERATION_CUSTOM_TYPE,
	admitContextBundleItem,
	buildAdmissionInstrumentState,
	buildContextBundleModelInputHeader,
	buildContextBundleModelInputSection,
	canArtifactUnlockAction,
	createAdmissionArtifactSnapshot,
	createAdmissionContextBundle,
	createAdmissionCreativeLoopSnapshot,
	createAdmissionDelegationSnapshot,
	createAdmissionOperationSnapshot,
	createCommandArtifactReviewSummary,
	createContextBundleOperationRows,
	createCreativeLoopSummary,
	createCreativeLoopSummaryFromNotebookCandidate,
	createDelegationRunSummary,
	createOperationVerificationSummary,
	markArtifactReviewSectionApproval,
	markCommandArtifactBlocked,
	markCommandArtifactProduced,
	markContextBundleUsed,
	readAdmissionContextFileSnapshot,
	rejectContextBundlePath,
	removeContextBundleItem,
	restoreAdmissionArtifactSnapshot,
	restoreAdmissionCreativeLoopSnapshot,
	restoreAdmissionDelegationSnapshot,
	restoreAdmissionOperationSnapshot,
	updateCreativeLoopApproval,
} from "../src/core/admission/index.js";
import { createWorkingState } from "../src/core/working-state.js";
import { AdmissionInstrumentComponent } from "../src/modes/interactive/components/admission-instrument.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

describe("buildAdmissionInstrumentState", () => {
	test("maps working state into admission surfaces without collapsing ontology", () => {
		const workingState = createWorkingState(
			"Implement admission instrument",
			"implementation",
		);
		workingState.activeFiles.push({
			path: "/Users/lesz/Documents/Twin-Sparrow/packages/coding-agent/src/core/admission/types.ts",
			status: "editing",
			lastReadRegions: [{ start: 1, end: 60 }],
			lastChangeSummary: "Added admission contracts",
		});
		workingState.establishedFacts.push(
			"Context admission is distinct from memory promotion.",
		);
		workingState.pendingActions.push(
			"Wire the admission instrument into the context surface",
		);
		workingState.openQuestions.push(
			"Should subagent runs launch automatically?",
		);
		workingState.verification.required.push(
			"Run focused admission tests",
			"Run package check",
		);
		workingState.verification.completed.push("Run focused admission tests");
		workingState.artifacts.rawOutputs.push({
			source: "bash",
			location: "/tmp/admission.log",
			summary: "Focused admission test transcript",
		});

		const state = buildAdmissionInstrumentState({ workingState });

		expect(state.taskArc).toMatchObject({
			phase: "implementing",
			approvalState: "required",
			verificationState: "partial",
		});
		expect(state.contextShelf).toHaveLength(1);
		expect(state.contextShelf[0]).toMatchObject({
			label: "types.ts [editing]",
			claimStatus: "observed",
			decision: "admit_to_working_context",
			status: "admitted",
		});
		expect(state.memoryLedger[0]).toMatchObject({
			kind: "fact",
			scope: "session",
			status: "admitted",
		});
		expect(state.artifactReview.map((item) => item.status)).toEqual([
			"requires_approval",
			"requires_approval",
			"candidate",
		]);
		expect(state.operationDock.map((item) => item.status)).toEqual([
			"verified",
			"requires_approval",
		]);
		expect(state.delegationDock).toEqual([]);
		expect(state.creativeLoop).toEqual([]);
	});

	test("enforces per-surface caps", () => {
		const workingState = createWorkingState("Cap admission surfaces", "review");
		workingState.establishedFacts.push("fact one", "fact two");
		workingState.verification.required.push("check one", "check two");

		const state = buildAdmissionInstrumentState({
			workingState,
			maxItemsPerSurface: 1,
		});

		expect(state.memoryLedger.map((item) => item.label)).toEqual(["fact one"]);
		expect(state.operationDock.map((item) => item.label)).toEqual([
			"check one",
		]);
	});

	test("admits supplemental delegation, creative loop, and operation lifecycle rows", () => {
		const workingState = createWorkingState(
			"Feed lifecycle data into admission surfaces",
			"implementation",
		);

		const state = buildAdmissionInstrumentState({
			workingState,
			supplemental: {
				delegationDock: [
					{
						id: "subagent:reviewer:1",
						role: "reviewer",
						label: "Audit admission contracts",
						boundary: "admitted files only",
						outputContract: "finding artifact",
						status: "candidate",
					},
				],
				creativeLoop: [
					{
						id: "creative-loop:tui-format",
						intention: "Make the TUI feel like an admission instrument",
						critiqueSignal: "dashboard noise is too high",
						tasteCandidate:
							"show gates only when they improve operator judgment",
						status: "candidate",
					},
				],
				operationDock: [
					{
						id: "operation-verification:focused-tests:1",
						label: "focused tests",
						status: "verified",
						detail: "126 tests passed",
					},
				],
			},
		});

		expect(state.delegationDock).toEqual([
			{
				id: "subagent:reviewer:1",
				role: "reviewer",
				label: "Audit admission contracts",
				boundary: "admitted files only",
				outputContract: "finding artifact",
				status: "candidate",
			},
		]);
		expect(state.creativeLoop).toEqual([
			{
				id: "creative-loop:tui-format",
				intention: "Make the TUI feel like an admission instrument",
				critiqueSignal: "dashboard noise is too high",
				tasteCandidate: "show gates only when they improve operator judgment",
				status: "candidate",
			},
		]);
		expect(state.operationDock).toContainEqual({
			id: "operation-verification:focused-tests:1",
			label: "focused tests",
			status: "verified",
			detail: "126 tests passed",
		});
	});

	test("uses explicit context bundles so visible files are candidates until admitted", () => {
		const workingState = createWorkingState(
			"Mirror Aurelian context admission",
			"implementation",
		);
		workingState.activeFiles.push(
			{
				path: "/repo/Lean-Theorem.md",
				status: "reading",
				lastReadRegions: [],
				lastChangeSummary: "Visible in source rail",
			},
			{
				path: "/repo/tokens.json",
				status: "reading",
				lastReadRegions: [],
				lastChangeSummary: "Visible in source rail",
			},
		);
		const bundle = admitContextBundleItem(
			createAdmissionContextBundle({ bundleID: "aurelian-context" }),
			{
				path: "/repo/Lean-Theorem.md",
				displayName: "Lean-Theorem.md",
				text: "Lean theorem notes",
				admittedAt: 10,
			},
		);

		const state = buildAdmissionInstrumentState({
			workingState,
			contextBundle: bundle,
		});

		expect(
			state.contextShelf.map((item) => ({
				label: item.label,
				status: item.status,
				detail: item.detail,
			})),
		).toEqual([
			expect.objectContaining({
				label: "Lean-Theorem.md [admitted]",
				status: "admitted",
			}),
			expect.objectContaining({
				label: "tokens.json [visible]",
				status: "candidate",
				detail: "Visible in source rail",
			}),
		]);
		expect(state.operationDock.map((item) => item.label)).toEqual([
			"context_admitted Lean-Theorem.md",
			"context_bundle_revised",
		]);
	});
});

describe("AdmissionContextBundle", () => {
	const tempDirs: string[] = [];

	afterEach(() => {
		for (const tempDir of tempDirs.splice(0)) {
			fs.rmSync(tempDir, { recursive: true, force: true });
		}
	});

	function createTempWorkspace(): string {
		const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "twin-admission-"));
		tempDirs.push(tempDir);
		return tempDir;
	}

	test("safely reads bounded workspace file snapshots for admission", () => {
		const cwd = createTempWorkspace();
		fs.writeFileSync(path.join(cwd, "notes.md"), "hello admission", "utf8");

		const result = readAdmissionContextFileSnapshot({
			cwd,
			inputPath: "notes.md",
			maxBytes: 5,
		});

		expect(result).toMatchObject({
			ok: true,
			path: path.join(cwd, "notes.md"),
			displayName: "notes.md",
			text: "hello",
			byteLength: "hello admission".length,
			truncated: true,
		});
	});

	test("rejects outside-workspace and secret-like file admission reads", () => {
		const cwd = createTempWorkspace();
		const outside = createTempWorkspace();
		fs.writeFileSync(path.join(cwd, ".env.local"), "SECRET=1", "utf8");
		fs.writeFileSync(path.join(outside, "outside.md"), "outside", "utf8");

		expect(
			readAdmissionContextFileSnapshot({
				cwd,
				inputPath: path.join(outside, "outside.md"),
			}),
		).toMatchObject({
			ok: false,
			reason: "Context admission path is outside the active workspace.",
		});
		expect(
			readAdmissionContextFileSnapshot({ cwd, inputPath: ".env.local" }),
		).toMatchObject({
			ok: false,
			reason:
				"Context admission path looks like secrets or credentials and is blocked by default.",
		});
	});

	test("builds model input with admitted snapshots and visible path-only metadata", () => {
		const bundle = admitContextBundleItem(
			createAdmissionContextBundle({ bundleID: "bundle-test" }),
			{
				path: "/repo/admitted.md",
				text: "ADMITTED CONTENT",
				admittedAt: 100,
			},
		);

		const modelInput = buildContextBundleModelInputSection(bundle, [
			{
				path: "/repo/admitted.md",
				displayName: "admitted.md",
				detail: "already admitted",
			},
			{
				path: "/repo/visible-only.md",
				displayName: "visible-only.md",
				detail: "VISIBLE CONTENT MUST NOT ENTER MODEL INPUT",
			},
		]);

		expect(modelInput).toContain("ADMITTED CONTENT");
		expect(modelInput).toContain(
			"- visible: visible-only.md | /repo/visible-only.md | file",
		);
		expect(modelInput).not.toContain(
			"VISIBLE CONTENT MUST NOT ENTER MODEL INPUT",
		);
		expect(modelInput).toContain(
			"- invariant: visible sources are not admitted content unless listed below",
		);
	});

	test("records admission, model-input headers, usage, rejection, and removal as ledger events", () => {
		let bundle = createAdmissionContextBundle({ bundleID: "bundle-test" });
		bundle = admitContextBundleItem(bundle, {
			path: "/repo/Lean-Theorem.md",
			text: "abc",
			admittedAt: 100,
		});
		bundle = rejectContextBundlePath(bundle, {
			path: "/repo/.env.local",
			reason: "secret-like file blocked",
			rejectedAt: 101,
		});
		bundle = markContextBundleUsed(bundle, {
			usedAt: 102,
			detail: "sent with assistant request",
		});

		expect(bundle.revisionID).toBe("bundle-test:rev-000001");
		expect(bundle.items).toHaveLength(1);
		expect(bundle.rejectedPaths).toEqual([
			expect.objectContaining({
				path: "/repo/.env.local",
				reason: "secret-like file blocked",
			}),
		]);
		expect(bundle.ledger.map((event) => event.type)).toEqual([
			"context_admitted",
			"context_bundle_revised",
			"context_rejected",
			"context_bundle_used",
		]);
		expect(buildContextBundleModelInputHeader(bundle)).toContain(
			"- invariant: visible sources are not admitted content unless listed below",
		);
		expect(buildContextBundleModelInputHeader(bundle)).toContain(
			"- item: Lean-Theorem.md | /repo/Lean-Theorem.md | file | 3 bytes | fresh",
		);
		expect(
			createContextBundleOperationRows(bundle).map((row) => row.status),
		).toEqual(["verified", "verified", "blocked", "verified"]);

		bundle = removeContextBundleItem(bundle, {
			path: "/repo/Lean-Theorem.md",
			removedAt: 103,
		});

		expect(bundle.revisionID).toBe("bundle-test:rev-000002");
		expect(bundle.items).toEqual([]);
		expect(bundle.ledger.slice(-2).map((event) => event.type)).toEqual([
			"context_removed",
			"context_bundle_revised",
		]);
	});
});

describe("createCommandArtifactReviewSummary", () => {
	test("turns explicit command-family artifacts into approval-gated review rows", () => {
		const spec = createCommandArtifactReviewSummary({
			commandName: "spec",
			subject: "Admission instrument lifecycle",
			createdAt: 42,
		});
		const handoff = createCommandArtifactReviewSummary({
			commandName: "handoff",
			subject: "Current runtime slice",
			createdAt: 43,
		});
		const decide = createCommandArtifactReviewSummary({
			commandName: "decide",
			subject: "Choose the next implementation slice",
			createdAt: 44,
		});
		const cloneSite = createCommandArtifactReviewSummary({
			commandName: "clone-site",
			subject: "https://example.com",
			createdAt: 45,
		});

		expect(spec).toMatchObject({
			id: "command-artifact:spec:42",
			artifactType: "spec",
			label: "/spec Admission instrument lifecycle",
			source: "command-family.spec",
			approvalState: "required",
			status: "requires_approval",
			lifecycle: "requested",
			actionGate: "locked",
		});
		expect(spec.detail).toContain("approval required before execution");
		expect(handoff).toMatchObject({
			id: "command-artifact:handoff:43",
			artifactType: "review",
			label: "/handoff Current runtime slice",
			source: "command-family.handoff",
			approvalState: "required",
			status: "requires_approval",
			lifecycle: "requested",
		});
		expect(decide).toMatchObject({
			id: "command-artifact:decide:44",
			artifactType: "review",
			label: "/decide Choose the next implementation slice",
			source: "command-family.decide",
			approvalState: "required",
			status: "requires_approval",
			lifecycle: "requested",
			actionGate: "locked",
		});
		expect(decide.detail).toContain("decision artifact");
		expect(cloneSite).toMatchObject({
			id: "command-artifact:clone-site:45",
			artifactType: "plan",
			label: "/clone-site https://example.com",
			source: "command-family.clone-site",
			approvalState: "required",
			status: "requires_approval",
			lifecycle: "requested",
			actionGate: "locked",
		});
		expect(cloneSite.detail).toContain("external workflow execution");
	});

	test("marks command-family artifacts as produced or blocked after assistant response", () => {
		const artifact = createCommandArtifactReviewSummary({
			commandName: "spec",
			subject: "Admission instrument lifecycle",
			createdAt: 44,
		});

		const produced = markCommandArtifactProduced(
			artifact,
			[
				"## Goal",
				"Ship the admission instrument lifecycle.",
				"## Verification",
				"Run focused tests.",
			].join("\n"),
		);

		expect(produced).toMatchObject({
			id: artifact.id,
			approvalState: "required",
			status: "requires_approval",
			lifecycle: "produced",
			actionGate: "locked",
			preview:
				"## Goal · Ship the admission instrument lifecycle. · ## Verification",
			sections: [
				{
					heading: "Goal",
					preview: "Ship the admission instrument lifecycle.",
					approvalState: "required",
				},
				{
					heading: "Verification",
					preview: "Run focused tests.",
					approvalState: "required",
				},
			],
		});
		expect(produced.detail).toContain("awaiting approval");
		expect(canArtifactUnlockAction(produced)).toBe(false);
		expect(markCommandArtifactBlocked(artifact)).toMatchObject({
			id: artifact.id,
			approvalState: "blocked",
			status: "blocked",
			lifecycle: "blocked",
			actionGate: "locked",
		});
	});

	test("updates produced artifact approval section-by-section", () => {
		const produced = markCommandArtifactProduced(
			createCommandArtifactReviewSummary({
				commandName: "spec",
				subject: "Section approval controls",
				createdAt: 46,
			}),
			[
				"## Goal",
				"Ship scoped approval.",
				"## Verification",
				"Run focused tests.",
			].join("\n"),
		);

		const partiallyApproved = markArtifactReviewSectionApproval(produced, {
			heading: "Goal",
			approvalState: "approved",
		});
		const needsRevision = markArtifactReviewSectionApproval(partiallyApproved, {
			heading: "Verification",
			approvalState: "needs_revision",
			note: "Add full command output.",
		});
		const approved = markArtifactReviewSectionApproval(
			markArtifactReviewSectionApproval(produced, {
				heading: "Goal",
				approvalState: "approved",
			}),
			{ heading: "Verification", approvalState: "approved" },
		);

		expect(partiallyApproved).toMatchObject({
			approvalState: "required",
			status: "requires_approval",
			actionGate: "locked",
			sections: [
				{ heading: "Goal", approvalState: "approved" },
				{ heading: "Verification", approvalState: "required" },
			],
		});
		expect(needsRevision).toMatchObject({
			approvalState: "required",
			status: "requires_approval",
			actionGate: "locked",
			sections: [
				{ heading: "Goal", approvalState: "approved" },
				{
					heading: "Verification",
					approvalState: "needs_revision",
					note: "Add full command output.",
				},
			],
		});
		expect(canArtifactUnlockAction(partiallyApproved)).toBe(false);
		expect(canArtifactUnlockAction(needsRevision)).toBe(false);
		expect(approved).toMatchObject({
			approvalState: "approved",
			status: "admitted",
			lifecycle: "approved",
			actionGate: "unlocked",
			actionGateReason:
				"all artifact sections are approved for action; technical verification is separate",
		});
		expect(canArtifactUnlockAction(approved)).toBe(true);
	});

	test("persists and restores admission command artifact snapshots from session custom entries", () => {
		const produced = markCommandArtifactProduced(
			createCommandArtifactReviewSummary({
				commandName: "handoff",
				subject: "Persist artifact gates",
				createdAt: 47,
			}),
			[
				"## Goal",
				"Persist approval gates.",
				"## Verification",
				"Reload session.",
			].join("\n"),
		);
		const snapshot = createAdmissionArtifactSnapshot([produced], [produced.id]);
		const restored = restoreAdmissionArtifactSnapshot([
			{
				type: "custom",
				customType: ADMISSION_ARTIFACTS_CUSTOM_TYPE,
				data: createAdmissionArtifactSnapshot([], []),
			},
			{
				type: "custom",
				customType: ADMISSION_ARTIFACTS_CUSTOM_TYPE,
				data: snapshot,
			},
		]);

		expect(restored).toMatchObject({
			schemaVersion: 1,
			pendingArtifactIds: [produced.id],
			artifacts: [
				{
					id: produced.id,
					lifecycle: "produced",
					actionGate: "locked",
					sections: [
						{ heading: "Goal", approvalState: "required" },
						{ heading: "Verification", approvalState: "required" },
					],
				},
			],
		});
	});

	test("persists and restores bounded delegation dock snapshots from session custom entries", () => {
		const run = createDelegationRunSummary({
			role: "reviewer",
			label: "Audit admission gate wiring",
			boundary: "read-only admission files",
			outputContract: "finding artifact with risks",
			createdAt: 48,
			status: "candidate",
		});
		const restored = restoreAdmissionDelegationSnapshot([
			{
				type: "custom",
				customType: ADMISSION_DELEGATION_CUSTOM_TYPE,
				data: createAdmissionDelegationSnapshot([]),
			},
			{
				type: "custom",
				customType: ADMISSION_DELEGATION_CUSTOM_TYPE,
				data: createAdmissionDelegationSnapshot([run]),
			},
		]);

		expect(restored).toEqual({
			schemaVersion: 1,
			runs: [run],
		});
	});

	test("turns Creative Loop Notebook candidates into gated creative loop rows", () => {
		const loop = createCreativeLoopSummaryFromNotebookCandidate(
			{
				type: "Design Taste",
				confidence: "high",
				suggestedTarget:
					"Creative Loop Notebook/Loops/oravia-page-micro-loop.md",
				possibleDurableTasteRule:
					"Preserve quiet authored restraint over generic spectacle.",
				requiresApproval: true,
				reason: "taste signal: Chief approved the calmer page direction.",
			},
			49,
		);

		expect(loop).toMatchObject({
			id: "creative-loop:design-taste-candidate-creative-loop-noteb:49",
			intention:
				"Design Taste candidate → Creative Loop Notebook/Loops/oravia-page-micro-loop.md",
			critiqueSignal:
				"high confidence · taste signal: Chief approved the calmer page direction.",
			tasteCandidate:
				"Preserve quiet authored restraint over generic spectacle.",
			status: "requires_approval",
			approvalState: "required",
		});
	});

	test("updates Creative Loop candidate approval without mutating durable Notebook memory", () => {
		const loop = createCreativeLoopSummary({
			intention: "Keep the TUI causal and quiet",
			critiqueSignal: "dashboard mass is too high",
			tasteCandidate:
				"Prefer compact ledgers over full cards when judging gates.",
			createdAt: 50,
		});
		const approved = updateCreativeLoopApproval(loop, {
			approvalState: "approved_with_notes",
			note: "Approved for Notebook review queue, not direct memory mutation.",
		});
		const rejected = updateCreativeLoopApproval(loop, {
			approvalState: "rejected",
		});

		expect(approved).toMatchObject({
			approvalState: "approved_with_notes",
			status: "verified",
			note: "Approved for Notebook review queue, not direct memory mutation.",
		});
		expect(rejected).toMatchObject({
			approvalState: "rejected",
			status: "blocked",
		});
	});

	test("persists and restores Creative Loop admission snapshots from session custom entries", () => {
		const loop = createCreativeLoopSummary({
			intention: "Keep the TUI causal and quiet",
			critiqueSignal: "dashboard mass is too high",
			tasteCandidate:
				"Prefer compact ledgers over full cards when judging gates.",
			createdAt: 50,
		});
		const restored = restoreAdmissionCreativeLoopSnapshot([
			{
				type: "custom",
				customType: ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE,
				data: createAdmissionCreativeLoopSnapshot([]),
			},
			{
				type: "custom",
				customType: ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE,
				data: createAdmissionCreativeLoopSnapshot([loop]),
			},
		]);

		expect(restored).toEqual({
			schemaVersion: 1,
			loops: [loop],
		});
	});

	test("persists and restores Operation Verification snapshots from session custom entries", () => {
		const operation = createOperationVerificationSummary({
			label: "focused admission tests",
			status: "verified",
			detail: "126 tests passed",
			createdAt: 51,
		});
		const restored = restoreAdmissionOperationSnapshot([
			{
				type: "custom",
				customType: ADMISSION_OPERATION_CUSTOM_TYPE,
				data: createAdmissionOperationSnapshot([]),
			},
			{
				type: "custom",
				customType: ADMISSION_OPERATION_CUSTOM_TYPE,
				data: createAdmissionOperationSnapshot([operation]),
			},
		]);

		expect(operation).toMatchObject({
			id: "operation-verification:focused-admission-tests:51",
			label: "focused admission tests",
			status: "verified",
			detail: "126 tests passed",
		});
		expect(restored).toEqual({
			schemaVersion: 1,
			operations: [operation],
		});
	});
});

describe("AdmissionInstrumentComponent", () => {
	beforeAll(() => {
		initTheme("dark");
	});

	test("renders the ontology surfaces as an admission instrument", () => {
		const workingState = createWorkingState(
			"Redesign the TUI format layout",
			"implementation",
		);
		workingState.activeFiles.push({
			path: "/tmp/TUI_ONTOLOGY.md",
			status: "verifying",
			lastReadRegions: [],
		});
		workingState.establishedFacts.push(
			"The TUI is an admission instrument, not a dashboard.",
		);
		workingState.pendingActions.push("Implement runtime admission rows");
		workingState.verification.required.push("Run focused admission tests");

		const state = buildAdmissionInstrumentState({ workingState });
		const rendered = stripAnsi(
			new AdmissionInstrumentComponent({ state }).render(120).join("\n"),
		);

		expect(rendered).toContain("Context Sidebar · Admission Instrument");
		expect(rendered).toContain("TaskArc");
		expect(rendered).toContain("Context Shelf");
		expect(rendered).toContain("Memory Ledger");
		expect(rendered).toContain("Delegation Dock");
		expect(rendered).toContain("Artifact Review");
		expect(rendered).toContain("Creative Loop");
		expect(rendered).toContain("Verification Strip");
		expect(rendered).toContain("TUI_ONTOLOGY.md [verifying]");
		expect(rendered).toContain("gate  Implement runtime admission rows");
		expect(rendered).toContain("No active bounded runs.");
	});

	test("renders supplemental delegation, creative, and operation lifecycle rows", () => {
		const workingState = createWorkingState(
			"Show lifecycle rows",
			"implementation",
		);
		const state = buildAdmissionInstrumentState({
			workingState,
			supplemental: {
				delegationDock: [
					{
						id: "subagent:scout:1",
						role: "scout",
						label: "Map relevant files",
						boundary: "read-only",
						outputContract: "file map artifact",
						status: "candidate",
					},
				],
				creativeLoop: [
					{
						id: "loop:admission-taste",
						intention: "Keep the surface calm but causal",
						critiqueSignal: "too much panel mass",
						tasteCandidate: "prefer compact ledgers over full cards",
						status: "candidate",
					},
				],
				operationDock: [
					{
						id: "operation-verification:focused-tests:1",
						label: "focused tests",
						status: "verified",
						detail: "126 tests passed",
					},
				],
			},
		});

		const rendered = stripAnsi(
			new AdmissionInstrumentComponent({ state }).render(120).join("\n"),
		);

		expect(rendered).toContain("Map relevant files");
		expect(rendered).toContain("scout · read-only");
		expect(rendered).toContain("Keep the surface calm but causal");
		expect(rendered).toContain("prefer compact ledgers over full cards");
		expect(rendered).toContain("focused tests");
		expect(rendered).toContain("126 tests passed");
	});

	test("renders produced artifact previews inside Artifact Review", () => {
		const workingState = createWorkingState(
			"Show produced artifact preview",
			"implementation",
		);
		const artifact = markCommandArtifactProduced(
			createCommandArtifactReviewSummary({
				commandName: "spec",
				subject: "Admission artifact preview",
				createdAt: 45,
			}),
			"## Goal\nShow compact produced content.\n## Scope\nArtifact Review row only.",
		);
		const state = buildAdmissionInstrumentState({
			workingState,
			supplemental: { artifactReview: [artifact] },
		});

		const rendered = stripAnsi(
			new AdmissionInstrumentComponent({ state }).render(140).join("\n"),
		);

		expect(rendered).toContain("/spec Admission artifact preview");
		expect(rendered).toContain("approval required · produced · action locked");
		expect(rendered).toContain("action gate: locked");
		expect(rendered).toContain("sections: Goal=required, Scope=required");
		expect(rendered).toContain("preview: ## Goal");
	});
});
