import { getKeybindings } from "@twin-sparrow/tui";
import {
	applyCrucibleRuntimeEvent,
	type CrucibleLiveViewState,
	CrucibleMainSurfaceComponent,
} from "../../modes/interactive/components/crucible-main-surface.js";
import {
	type CrucibleSemanticState,
	createCrucibleSemanticState,
} from "../../modes/interactive/components/index.js";
import { keyText } from "../../modes/interactive/components/keybinding-hints.js";
import type { ExtensionAPI } from "../extensions/types.js";
import type {
	CrucibleRuntimeEvent,
	CrucibleVerifierFailure,
} from "./crucible-orchestrator.js";

function toTitleCase(value: string): string {
	return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

function summarizeVerifierClassification(
	classification: CrucibleVerifierFailure["classification"],
): string {
	switch (classification) {
		case "typecheck":
			return "Typecheck blocked";
		case "lint":
			return "Lint blocked";
		case "test":
			return "Tests blocked";
		case "build":
			return "Build blocked";
		case "missing-dependency":
			return "Dependency blocked";
		case "module-resolution":
			return "Module blocked";
		case "unknown":
			return "Verification blocked";
	}
}

function inferFailureClassification(
	message: string,
): CrucibleVerifierFailure["classification"] | undefined {
	const normalized = message.toLowerCase();
	if (normalized.includes("typecheck")) return "typecheck";
	if (normalized.includes("lint")) return "lint";
	if (normalized.includes("test")) return "test";
	if (normalized.includes("build")) return "build";
	if (
		normalized.includes("missing-dependency") ||
		normalized.includes("dependency")
	)
		return "missing-dependency";
	if (normalized.includes("module-resolution") || normalized.includes("module"))
		return "module-resolution";
	if (normalized.includes("blocked") || normalized.includes("failed"))
		return "unknown";
	return undefined;
}

function resolveFailureSupportClassification(
	classification: CrucibleVerifierFailure["classification"],
): CrucibleSemanticState["supportClassification"] {
	switch (classification) {
		case "typecheck":
		case "lint":
		case "test":
		case "build":
			return "conflicted";
		case "missing-dependency":
		case "module-resolution":
			return "weak";
		case "unknown":
			return "conflicted";
	}
}

export function updateCrucibleSemanticState(
	liveState: CrucibleLiveViewState,
	event: CrucibleRuntimeEvent,
): void {
	const semanticState: CrucibleSemanticState =
		liveState.semanticState ??
		createCrucibleSemanticState({
			task: liveState.task,
			status: liveState.status,
			command: liveState.command,
			resultLine: liveState.resultLine,
		});

	switch (event.type) {
		case "run_started": {
			liveState.semanticState = createCrucibleSemanticState({
				task: event.task,
				status: "idle",
				resultLine: "pending",
			});
			return;
		}
		case "phase_changed": {
			semanticState.selectedObjectLabel = toTitleCase(event.phase);
			semanticState.summaryStatus =
				liveState.status === "failed" ? "blocked" : "live";
			if (
				!semanticState.resultLabel ||
				semanticState.resultLabel === "pending"
			) {
				semanticState.resultLabel = toTitleCase(event.phase);
			}
			liveState.semanticState = semanticState;
			return;
		}
		case "sandbox_created": {
			semanticState.selectedRelationLabel = event.sandboxId;
			semanticState.summaryStatus = "live";
			liveState.semanticState = semanticState;
			return;
		}
		case "cycle_started": {
			semanticState.resultLabel = `cycle ${event.cycle}`;
			semanticState.summaryStatus = "live";
			liveState.semanticState = semanticState;
			return;
		}
		case "command_started": {
			semanticState.selectedRelationLabel = [event.command, ...event.args]
				.join(" ")
				.trim();
			semanticState.supportClassification = "moderate";
			semanticState.summaryStatus = "live";
			semanticState.resultLabel = toTitleCase(event.phase);
			semanticState.failureClassification = undefined;
			liveState.semanticState = semanticState;
			return;
		}
		case "note": {
			const inferredClassification = inferFailureClassification(event.message);
			if (
				event.level === "error" ||
				(event.level === "warning" && inferredClassification)
			) {
				const classification = inferredClassification ?? "unknown";
				semanticState.supportClassification =
					resolveFailureSupportClassification(classification);
				semanticState.summaryStatus = "blocked";
				semanticState.resultLabel =
					summarizeVerifierClassification(classification);
				semanticState.failureClassification = classification;
			}
			liveState.semanticState = semanticState;
			return;
		}
		case "verifier_failed": {
			semanticState.selectedRelationLabel = [
				event.probe.command,
				...event.probe.args,
			]
				.join(" ")
				.trim();
			semanticState.supportClassification = resolveFailureSupportClassification(
				event.classification,
			);
			semanticState.summaryStatus = "blocked";
			semanticState.resultLabel = summarizeVerifierClassification(
				event.classification,
			);
			semanticState.failureClassification = event.classification;
			liveState.semanticState = semanticState;
			return;
		}
		case "completed": {
			if (event.result.success) {
				semanticState.supportClassification = "strong";
				semanticState.summaryStatus = "verified";
				semanticState.resultLabel = `verified ${event.result.cycles}`;
				semanticState.failureClassification = undefined;
				liveState.semanticState = semanticState;
				return;
			}

			const inferredClassification = inferFailureClassification(
				event.result.error ?? "",
			);
			if (inferredClassification) {
				semanticState.supportClassification =
					resolveFailureSupportClassification(inferredClassification);
				semanticState.summaryStatus = "blocked";
				semanticState.resultLabel = summarizeVerifierClassification(
					inferredClassification,
				);
				semanticState.failureClassification = inferredClassification;
				liveState.semanticState = semanticState;
				return;
			}

			semanticState.supportClassification ??= "conflicted";
			semanticState.summaryStatus = "blocked";
			semanticState.resultLabel =
				semanticState.resultLabel && semanticState.resultLabel !== "pending"
					? semanticState.resultLabel
					: event.result.error?.trim().length
						? event.result.error
						: "Verification blocked";
			semanticState.failureClassification ??= "unknown";
			liveState.semanticState = semanticState;
			return;
		}
		case "output":
			liveState.semanticState = semanticState;
			return;
	}
}

/**
 * CrucibleExtension provides the /crucible slash command to trigger
 * verified implementation passes using the Causal Agent Architecture.
 */
export default function crucibleExtension(pi: ExtensionAPI) {
	pi.registerCommand("crucible", {
		description:
			"Run a verified implementation pass (Analyze -> Simulate -> Verify -> Promote)",
		handler: async (args, ctx) => {
			const task = args.trim();
			if (!task) {
				ctx.ui.notify(
					"Chief, please provide a task for the Crucible pass.",
					"warning",
				);
				return;
			}

			const liveState: CrucibleLiveViewState = {
				task,
				status: "idle",
				phase: "Waiting",
				cycle: 0,
				maxCycles: 0,
				lines: [],
				semanticState: createCrucibleSemanticState({
					task,
					status: "idle",
					resultLine: "pending",
				}),
			};
			let surface: CrucibleMainSurfaceComponent | undefined;
			let surfaceTheme = ctx.ui.theme;
			const scrollKeyHint = `${keyText("tui.select.pageUp")}/${keyText("tui.select.pageDown")}`;
			const keybindings = getKeybindings();
			const render = () => {
				ctx.ui.setMainSurface("crucible-live", (_tui, theme) => {
					if (!surface || theme !== surfaceTheme) {
						surface = new CrucibleMainSurfaceComponent(
							liveState,
							theme,
							scrollKeyHint,
						);
						surfaceTheme = theme;
					}
					return surface;
				});
			};
			const terminalScrollUnsubscribe = ctx.ui.onTerminalInput((data) => {
				if (!surface) {
					return undefined;
				}
				if (keybindings.matches(data, "tui.select.pageUp")) {
					surface.scrollUp(6);
					render();
					return { consume: true };
				}
				if (keybindings.matches(data, "tui.select.pageDown")) {
					surface.scrollDown(6);
					render();
					return { consume: true };
				}
				return undefined;
			});
			const unsubscribe = ctx.getCrucible().subscribe((event) => {
				applyCrucibleRuntimeEvent(liveState, event);
				updateCrucibleSemanticState(liveState, event);
				surface?.resetToTail();
				ctx.ui.setStatus(
					"crucible",
					ctx.ui.theme.fg(
						liveState.status === "failed"
							? "error"
							: liveState.status === "success"
								? "success"
								: "accent",
						`Crucible ${liveState.status === "running" ? liveState.phase : toTitleCase(liveState.status)}`,
					),
				);
				render();
			});

			ctx.ui.notify(`Starting Crucible pass: ${task}`, "info");
			render();

			try {
				const result = await ctx.runCruciblePass(task);
				render();
				if (result.success) {
					ctx.ui.notify(
						`Crucible promotion successful! (Cycles: ${result.cycles})`,
						"info",
					);
				} else {
					ctx.ui.notify(`Crucible failed: ${result.error}`, "error");
				}
			} finally {
				terminalScrollUnsubscribe();
				unsubscribe();
				ctx.ui.setStatus("crucible", undefined);
				render();
			}
		},
	});
}
