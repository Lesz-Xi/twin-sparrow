/**
 * HardeningLogger — structured per-turn JSON instrumentation.
 *
 * Writes one JSON line per turn to the active Twin-Sparrow agent config directory.
 *
 * Design constraints:
 * - Never throws. Logging failures are silently swallowed so they cannot
 *   break the agent pipeline.
 * - Synchronous writes to avoid adding async latency to the turn pipeline.
 * - Log directory is created lazily on first write.
 * - One logger instance per session; session ID is embedded in every entry.
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "../../config.js";
import type { MemoryDelta, StepType, TurnLogEntry } from "./types.js";

// ============================================================================
// HardeningLogger
// ============================================================================

export class HardeningLogger {
	private readonly _logPath: string;
	private readonly _sessionId: string;
	private _enabled: boolean;
	private _dirCreated = false;

	constructor(sessionId: string, enabled = true) {
		this._sessionId = sessionId;
		this._enabled = enabled;
		this._logPath = HardeningLogger.makeLogPath();
	}

	// ── Static helpers ──────────────────────────────────────────────────────

	static logDir(): string {
		return getAgentDir();
	}

	static makeLogPath(date?: string): string {
		const d = date ?? new Date().toISOString().slice(0, 10);
		return join(HardeningLogger.logDir(), `hardening-log-${d}.jsonl`);
	}

	// ── Public API ──────────────────────────────────────────────────────────

	get logPath(): string {
		return this._logPath;
	}

	get sessionId(): string {
		return this._sessionId;
	}

	setEnabled(enabled: boolean): void {
		this._enabled = enabled;
	}

	/**
	 * Write a fully-formed TurnLogEntry to the log file.
	 * Silently swallows all errors.
	 */
	log(entry: TurnLogEntry): void {
		if (!this._enabled) return;
		this._ensureDir();
		try {
			appendFileSync(this._logPath, `${JSON.stringify(entry)}\n`, "utf8");
		} catch {
			// Swallow — logging must never break the agent
		}
	}

	/**
	 * Convenience wrapper: build and write a turn log entry.
	 *
	 * @param options - Per-turn fields to record.
	 */
	logTurn(options: {
		turn: number;
		stepType: StepType;
		sliceSection: string | null;
		injectedTokens: number;
		preflightMs?: number;
		memoryDelta: MemoryDelta | null;
		hierarchyHeaderEnabled: boolean;
		sliceEnabled: boolean;
		memoryEnabled: boolean;
	}): void {
		this.log({
			timestamp: new Date().toISOString(),
			sessionId: this._sessionId,
			...options,
		});
	}

	// ── Private ─────────────────────────────────────────────────────────────

	private _ensureDir(): void {
		if (this._dirCreated) return;
		try {
			mkdirSync(HardeningLogger.logDir(), { recursive: true });
			this._dirCreated = true;
		} catch {
			// Swallow
		}
	}
}

// ============================================================================
// Null logger — used when logLevel is "off"
// ============================================================================

/**
 * A no-op logger that satisfies the HardeningLogger interface without writing
 * any output. Returned when logLevel === "off" to avoid branching in the extension.
 */
export class NullLogger extends HardeningLogger {
	constructor() {
		super("null", false);
	}

	override log(_entry: TurnLogEntry): void {
		// No-op
	}
}
