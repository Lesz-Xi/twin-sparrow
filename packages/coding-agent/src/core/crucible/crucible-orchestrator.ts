import { HindsightBuffer } from "../hindsight-buffer.js";
import { KinshipContextProvider } from "../kinship-context-provider.js";
import {
	type CausalReport,
	SandboxManager,
	type SandboxSession,
} from "../sandbox-manager.js";
import type { WorkingState } from "../working-state.js";
import { type Checkpoint, SCMManager } from "./scm-manager.js";

export type CrucibleState =
	| "ANALYZE"
	| "SIMULATE"
	| "VERIFY"
	| "REFINE"
	| "PROMOTE"
	| "IDLE"
	| "ERROR";

export interface CrucibleOptions {
	projectRoot: string;
	maxRefinementCycles?: number;
}

export interface CrucibleVerifierFailure {
	probe: {
		command: string;
		args: string[];
	};
	report: CausalReport;
	cycle: number;
	maxCycles: number;
	classification:
		| "typecheck"
		| "lint"
		| "test"
		| "build"
		| "missing-dependency"
		| "module-resolution"
		| "unknown";
}

export interface CrucibleResult {
	success: boolean;
	sandboxId?: string;
	checkpoint?: Checkpoint;
	error?: string;
	cycles: number;
}

export type CrucibleRuntimeStream = "stdout" | "stderr";

export type CrucibleRuntimeEvent =
	| {
			type: "run_started";
			runId: string;
			task: string;
			maxCycles: number;
	  }
	| {
			type: "phase_changed";
			runId: string;
			phase: CrucibleState;
			cycle: number;
			maxCycles: number;
			message: string;
	  }
	| {
			type: "sandbox_created";
			runId: string;
			sandboxId: string;
			sandboxRoot: string;
			activeFiles: string[];
	  }
	| {
			type: "cycle_started";
			runId: string;
			cycle: number;
			maxCycles: number;
	  }
	| {
			type: "command_started";
			runId: string;
			phase: CrucibleState;
			command: string;
			args: string[];
			cwd: string;
	  }
	| {
			type: "output";
			runId: string;
			stream: CrucibleRuntimeStream;
			text: string;
	  }
	| {
			type: "note";
			runId: string;
			level: "info" | "warning" | "error";
			message: string;
	  }
	| {
			type: "verifier_failed";
			runId: string;
			classification: CrucibleVerifierFailure["classification"];
			cycle: number;
			maxCycles: number;
			probe: {
				command: string;
				args: string[];
			};
	  }
	| {
			type: "completed";
			runId: string;
			result: CrucibleResult;
	  };

export type CrucibleRuntimeListener = (event: CrucibleRuntimeEvent) => void;

export type CrucibleRuntimeEventInput =
	| (Omit<Extract<CrucibleRuntimeEvent, { type: "run_started" }>, "runId"> & {
			runId?: string;
	  })
	| (Omit<Extract<CrucibleRuntimeEvent, { type: "phase_changed" }>, "runId"> & {
			runId?: string;
	  })
	| (Omit<
			Extract<CrucibleRuntimeEvent, { type: "sandbox_created" }>,
			"runId"
	  > & { runId?: string })
	| (Omit<Extract<CrucibleRuntimeEvent, { type: "cycle_started" }>, "runId"> & {
			runId?: string;
	  })
	| (Omit<
			Extract<CrucibleRuntimeEvent, { type: "command_started" }>,
			"runId"
	  > & { runId?: string })
	| (Omit<Extract<CrucibleRuntimeEvent, { type: "output" }>, "runId"> & {
			runId?: string;
	  })
	| (Omit<Extract<CrucibleRuntimeEvent, { type: "note" }>, "runId"> & {
			runId?: string;
	  })
	| (Omit<
			Extract<CrucibleRuntimeEvent, { type: "verifier_failed" }>,
			"runId"
	  > & { runId?: string })
	| (Omit<Extract<CrucibleRuntimeEvent, { type: "completed" }>, "runId"> & {
			runId?: string;
	  });

/**
 * CrucibleOrchestrator is the "System 2" state machine that manages the causal loop.
 * It coordinates kinship analysis, sandbox simulation, verification, and promotion.
 */
export class CrucibleOrchestrator {
	private state: CrucibleState = "IDLE";
	private kinship: KinshipContextProvider;
	private sandbox: SandboxManager;
	private hindsight: HindsightBuffer;
	private scm: SCMManager;
	private maxCycles: number;
	private runtimeListeners: CrucibleRuntimeListener[] = [];
	private activeRunId: string | undefined;

	constructor(
		options: CrucibleOptions,
		deps?: {
			kinship?: KinshipContextProvider;
			sandbox?: SandboxManager;
			hindsight?: HindsightBuffer;
			scm?: SCMManager;
		},
	) {
		this.maxCycles = options.maxRefinementCycles ?? 3;
		this.kinship =
			deps?.kinship ??
			new KinshipContextProvider({ projectRoot: options.projectRoot });
		this.sandbox = deps?.sandbox ?? new SandboxManager(options.projectRoot);
		this.hindsight = deps?.hindsight ?? new HindsightBuffer();
		this.scm = deps?.scm ?? new SCMManager(options.projectRoot);
	}

	getState(): CrucibleState {
		return this.state;
	}

	subscribe(listener: CrucibleRuntimeListener): () => void {
		this.runtimeListeners.push(listener);
		return () => {
			const index = this.runtimeListeners.indexOf(listener);
			if (index !== -1) {
				this.runtimeListeners.splice(index, 1);
			}
		};
	}

	getActiveRunId(): string | undefined {
		return this.activeRunId;
	}

	emitRuntimeEvent(event: CrucibleRuntimeEventInput): void {
		const runId = event.runId ?? this.activeRunId;
		if (!runId) {
			return;
		}
		const normalizedEvent = { ...event, runId } as CrucibleRuntimeEvent;
		for (const listener of this.runtimeListeners) {
			listener(normalizedEvent);
		}
	}

	private classifyVerifierFailure(
		report: CausalReport,
	): CrucibleVerifierFailure["classification"] {
		const text = `${report.stderr}\n${report.stdout}`;
		if (/TS\d+|Type '\S+' is not assignable|Cannot find name/i.test(text)) {
			return "typecheck";
		}
		if (/eslint|biome|lint/i.test(text)) {
			return "lint";
		}
		if (/vitest|jest|failing test|expected .* to/i.test(text)) {
			return "test";
		}
		if (
			/Cannot find module|module not found|ERR_MODULE_NOT_FOUND/i.test(text)
		) {
			return "module-resolution";
		}
		if (
			/npm error code ENOENT|missing script|No such file or directory/i.test(
				text,
			)
		) {
			return "missing-dependency";
		}
		if (/build failed|rollup|vite build|webpack|tsup/i.test(text)) {
			return "build";
		}
		return "unknown";
	}

	/**
	 * Executes the full Crucible loop for a given task.
	 * Note: Change generation is handled externally (via LLM),
	 * but the orchestrator manages the lifecycle and gates.
	 */
	async runRefinement(
		workingState: WorkingState,
		applyChanges: (input: {
			session: SandboxSession;
			cycle: number;
			maxCycles: number;
			verifierFailure?: CrucibleVerifierFailure;
			priorChangedFiles: string[];
		}) => Promise<{ changedFiles: string[] }>,
		probes: { command: string; args: string[] }[],
	): Promise<CrucibleResult> {
		let cycles = 0;
		let currentSession: SandboxSession | undefined;
		let verifierFailure: CrucibleVerifierFailure | undefined;
		let changedFiles: string[] = [];
		const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
		this.activeRunId = runId;
		this.emitRuntimeEvent({
			type: "run_started",
			runId,
			task: workingState.goal,
			maxCycles: this.maxCycles,
		});

		try {
			// 1. ANALYZE
			this.state = "ANALYZE";
			this.emitRuntimeEvent({
				type: "phase_changed",
				runId,
				phase: this.state,
				cycle: cycles,
				maxCycles: this.maxCycles,
				message: "Building Crucible context.",
			});
			await this.kinship.buildContext(workingState);

			// 2. SIMULATE (Initialization)
			this.state = "SIMULATE";
			this.emitRuntimeEvent({
				type: "phase_changed",
				runId,
				phase: this.state,
				cycle: cycles,
				maxCycles: this.maxCycles,
				message: "Creating isolated sandbox.",
			});
			const activeFiles = workingState.activeFiles
				.map((f) => f.path)
				.filter(Boolean);
			currentSession = await this.sandbox.createSession({
				files: activeFiles,
				excludePaths: [
					".git",
					"node_modules",
					"dist",
					"coverage",
					".twin-sparrow/sandbox",
				],
			});
			this.emitRuntimeEvent({
				type: "sandbox_created",
				runId,
				sandboxId: currentSession.id,
				sandboxRoot: currentSession.root,
				activeFiles,
			});

			while (cycles < this.maxCycles) {
				cycles++;
				this.emitRuntimeEvent({
					type: "cycle_started",
					runId,
					cycle: cycles,
					maxCycles: this.maxCycles,
				});

				// 3. APPLY CHANGES (Dreaming)
				const applyResult = await applyChanges({
					session: currentSession,
					cycle: cycles,
					maxCycles: this.maxCycles,
					verifierFailure,
					priorChangedFiles: [...changedFiles],
				});
				changedFiles = Array.from(new Set(applyResult.changedFiles)).sort();
				this.emitRuntimeEvent({
					type: "note",
					level: "info",
					message: `Cycle ${cycles}: ${changedFiles.length} changed file${changedFiles.length === 1 ? "" : "s"}.`,
				});

				// 4. VERIFY (Reasoning)
				this.state = "VERIFY";
				this.emitRuntimeEvent({
					type: "phase_changed",
					phase: this.state,
					cycle: cycles,
					maxCycles: this.maxCycles,
					message: "Running verification probes.",
				});
				let allPassed = true;
				const reports: CausalReport[] = [];

				for (const probe of probes) {
					this.emitRuntimeEvent({
						type: "command_started",
						phase: this.state,
						command: probe.command,
						args: probe.args,
						cwd: currentSession.root,
					});
					const report = await this.sandbox.runInSandbox(
						currentSession,
						probe.command,
						probe.args,
					);
					reports.push(report);
					if (report.stdout) {
						this.emitRuntimeEvent({
							type: "output",
							stream: "stdout",
							text: report.stdout,
						});
					}
					if (report.stderr) {
						this.emitRuntimeEvent({
							type: "output",
							stream: "stderr",
							text: report.stderr,
						});
					}
					if (!report.success) {
						allPassed = false;
						verifierFailure = {
							probe,
							report,
							cycle: cycles,
							maxCycles: this.maxCycles,
							classification: this.classifyVerifierFailure(report),
						};
						this.emitRuntimeEvent({
							type: "verifier_failed",
							classification: verifierFailure.classification,
							cycle: cycles,
							maxCycles: this.maxCycles,
							probe: {
								command: probe.command,
								args: probe.args,
							},
						});
						this.emitRuntimeEvent({
							type: "note",
							level: "warning",
							message: `Verifier failed during cycle ${cycles} (${verifierFailure.classification}).`,
						});
						break;
					}
				}

				if (allPassed) {
					verifierFailure = undefined;
					// 5. PROMOTE
					this.state = "PROMOTE";
					this.emitRuntimeEvent({
						type: "phase_changed",
						phase: this.state,
						cycle: cycles,
						maxCycles: this.maxCycles,
						message: "Promoting verified sandbox changes.",
					});
					await this.scm.promote({
						sandboxRoot: currentSession.root,
						originalFiles: activeFiles,
						filesToPromote: changedFiles,
						message: workingState.goal,
						trace: {
							sandboxId: currentSession.id,
							probesPassed: probes.map((p) => p.command),
						},
					});

					this.state = "IDLE";
					const result: CrucibleResult = {
						success: true,
						sandboxId: currentSession.id,
						cycles,
					};
					this.emitRuntimeEvent({ type: "completed", runId, result });
					return result;
				}

				// 6. REFINE (Learning / Non-Forcing)
				this.state = "REFINE";
				this.emitRuntimeEvent({
					type: "phase_changed",
					phase: this.state,
					cycle: cycles,
					maxCycles: this.maxCycles,
					message: "Preparing next refinement cycle.",
				});
				const lastFailure = reports.find((r) => !r.success);
				if (lastFailure && verifierFailure) {
					this.hindsight.addRecord({
						sessionId: currentSession.id,
						timestamp: Date.now(),
						proposedChanges:
							`Cycle ${cycles} Attempt via ${verifierFailure.probe.command} ${verifierFailure.probe.args.join(" ")}`.trim(),
						errorTrace: lastFailure.stderr || lastFailure.stdout,
						causalAnalysis: `Verification failed during cycle ${cycles} of ${this.maxCycles}.`,
					});
				}

				// Wu-Wei Check
				if (cycles >= this.maxCycles) {
					this.state = "ERROR";
					const result: CrucibleResult = {
						success: false,
						error: `Refinement limit reached (${this.maxCycles} cycles). Repetitive failure detected.`,
						cycles,
					};
					this.emitRuntimeEvent({ type: "completed", runId, result });
					return result;
				}
			}

			const result: CrucibleResult = {
				success: false,
				error: "Unexpected loop termination",
				cycles,
			};
			this.emitRuntimeEvent({ type: "completed", runId, result });
			return result;
		} catch (error: unknown) {
			this.state = "ERROR";
			const message = error instanceof Error ? error.message : String(error);
			this.emitRuntimeEvent({ type: "note", runId, level: "error", message });
			const result: CrucibleResult = { success: false, error: message, cycles };
			this.emitRuntimeEvent({ type: "completed", runId, result });
			return result;
		} finally {
			if (currentSession) {
				await this.sandbox.cleanupSession(currentSession);
			}
			if (this.activeRunId === runId) {
				this.activeRunId = undefined;
			}
		}
	}
}
