import {
	type Component,
	getKeybindings,
	truncateToWidth,
	visibleWidth,
} from "@twin-sparrow/tui";
import type { AgentSession } from "../../../core/agent-session.js";
import {
	DEFAULT_AUTONOMY_POSTURE,
	normalizeAutonomyPosture,
} from "../../../core/autonomy-posture.js";
import { getContextPressureLevel } from "../../../core/context-pressure.js";
import type { FocusMode } from "../../../core/focus-mode-context.js";
import type { ReadonlyFooterDataProvider } from "../../../core/footer-data-provider.js";
import { CATCHWORD_STATUS_KEY } from "../../../core/watches/watch-registry.js";
import { theme } from "../theme/theme.js";
import { bandInset } from "./composer-card.js";
import {
	type ContinuitySnapshot,
	emptyContinuitySnapshot,
} from "./continuity-ribbon.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";

/** A runtime line, not a second session panel. Metadata remains in /session. */
export class FooterComponent implements Component {
	private continuity: ContinuitySnapshot = emptyContinuitySnapshot();
	private composerSurface = false;
	/** Where the focus item was last drawn: its line and columns, for a click to find it. */
	private focusTarget:
		| { readonly line: string; readonly start: number; readonly end: number }
		| undefined;
	private focusSpan: { start: number; end: number } | undefined;
	/** Where the catchword was last drawn, for a click to open the ledger. */
	private catchwordTarget:
		| { readonly line: string; readonly start: number; readonly end: number }
		| undefined;
	private catchwordSpan: { start: number; end: number } | undefined;
	setComposerSurface(enabled: boolean): void {
		this.composerSurface = enabled;
	}

	constructor(
		private session: AgentSession,
		private readonly footerData: ReadonlyFooterDataProvider,
	) {}

	setSession(session: AgentSession): void {
		this.session = session;
	}

	setAutonomyPosture(posture: string): void {
		this.continuity = {
			...this.continuity,
			posture: normalizeAutonomyPosture(posture),
		};
	}

	setContinuity(snapshot: ContinuitySnapshot): void {
		this.continuity = { ...snapshot };
	}

	setAutoCompactEnabled(_enabled: boolean): void {}
	invalidate(): void {}
	dispose(): void {}

	render(width: number): string[] {
		// The line under the prompt band: the terminal's own background, text
		// on the band's left edge.
		const inset = this.composerSurface ? bandInset(width) : 0;
		const pad = " ".repeat(inset);
		const lines = this.renderSignals(Math.max(0, width - inset * 2)).map(
			(line) => pad + line,
		);
		const painted = stripAnsiForHitTest(lines[0] ?? "").trimEnd();
		const target = (span: { start: number; end: number } | undefined) =>
			span
				? { line: painted, start: span.start + inset, end: span.end + inset }
				: undefined;
		this.focusTarget = target(this.focusSpan);
		this.catchwordTarget = target(this.catchwordSpan);
		return lines;
	}

	/** True when `column` (0-based) of a painted line falls on the catchword. */
	isCatchwordAt(paintedLine: string | undefined, column: number): boolean {
		const target = this.catchwordTarget;
		if (!target || paintedLine === undefined) return false;
		return (
			stripAnsiForHitTest(paintedLine).trimEnd() === target.line &&
			column >= target.start &&
			column < target.end
		);
	}

	/**
	 * The nearest arrival (background run, Coms landing), published by the
	 * watch extension. Absent at rest: nothing watched, nothing drawn.
	 */
	private catchword(): string | undefined {
		const text = this.footerData
			?.getExtensionStatuses?.()
			.get(CATCHWORD_STATUS_KEY)
			?.replace(/[\r\n\t]/g, " ");
		return text && visibleWidth(text) > 0 ? text : undefined;
	}

	/**
	 * True when `column` (0-based) of a painted line falls on the focus item:
	 * the line must be the footer's own, as last rendered.
	 */
	isFocusItemAt(paintedLine: string | undefined, column: number): boolean {
		const target = this.focusTarget;
		if (!target || paintedLine === undefined) return false;
		return (
			stripAnsiForHitTest(paintedLine).trimEnd() === target.line &&
			column >= target.start &&
			column < target.end
		);
	}

	private renderSignals(width: number): string[] {
		this.focusSpan = undefined;
		this.catchwordSpan = undefined;
		const columns = Math.max(0, Math.floor(width));
		if (columns === 0) return [""];
		// At rest the line is identity and context only: model · level · ctx.
		// Anything that is not rest still speaks first — a live state, a stale
		// gate, a posture other than the default — so quiet never hides a signal.
		const state = this.continuity.liveness;
		const exceptional = this.session.isCompacting
			? "compacting"
			: this.session.isStreaming || state === "working"
				? "working"
				: state === "plan"
					? "review"
					: undefined;
		const signals: string[] = [];
		if (state === "error") signals.push(theme.fg("error", "error"));
		else if (exceptional) signals.push(theme.fg("muted", exceptional));
		// Never infer a global block from one artifact's gate. Its actionable
		// reason remains on the existing review surface; enforcement is untouched.
		if (this.continuity.artifactGate?.state === "stale") {
			signals.push(theme.fg("warning", "stale"));
		}
		const posture = normalizeAutonomyPosture(this.continuity.posture);
		if (posture !== DEFAULT_AUTONOMY_POSTURE) {
			signals.push(theme.fg("muted", posture));
		}
		const { model, thinkingLevel } = this.session.state;
		const clean = (text: string): string => text.replace(/[\r\n\t]/g, " ");
		// A level is configuration, not a claim that thinking is happening now.
		const modelLabel = clean(model?.id || "no-model");
		const level = model?.reasoning ? clean(thinkingLevel || "off") : undefined;
		const identity = [theme.fg("muted", modelLabel)];
		if (level) identity.push(theme.fg("muted", level));
		const percent = this.session.getContextUsage()?.percent;
		let context: string;
		if (typeof percent === "number" && Number.isFinite(percent)) {
			const pressure = getContextPressureLevel(percent);
			context = theme.fg(
				pressure === "critical"
					? "error"
					: pressure === "warning"
						? "warning"
						: "muted",
				`${Math.round(percent)}% ctx`,
			);
		} else {
			// Unknown usage is not a measured zero.
			context = theme.fg("muted", "? ctx");
		}
		const separator = theme.fg("muted", " · ");
		// Identity yields first on narrow terminals: signals and the context
		// percentage (which carries pressure colour) must survive truncation.
		const candidates = [
			[...signals, ...identity, context].join(separator),
			[...signals, context].join(separator),
			[...signals, context].join(" "),
		];
		// The catchword takes the lower-right corner, where a folio prints the
		// word that begins the next page; identity yields before it does.
		const catchword = this.catchword();
		const cornerGap = 3;
		const cornerReserve = catchword ? visibleWidth(catchword) + cornerGap : 0;
		const leftLine =
			candidates.find(
				(line) => visibleWidth(line) + cornerReserve <= columns,
			) ??
			candidates.find((line) => visibleWidth(line) <= columns) ??
			candidates[candidates.length - 1] ??
			"";
		const left = truncateToWidth(leftLine, columns, "…");
		// Hints yield one at a time, least specific first: the key list, then
		// the reference key, then the posture key; the focus item is the last
		// to go, since it says what the companion is working in.
		const free = columns - visibleWidth(left) - 2;
		// A live signal outlasts every hint: hints yield first; then the
		// catchword is shortened, never dropped while a column is left for it.
		const corner =
			catchword && free > 0
				? truncateToWidth(
						catchword,
						Math.min(visibleWidth(catchword), free),
						"…",
					)
				: undefined;
		const remaining = corner ? free - visibleWidth(corner) - cornerGap : free;
		const all = this.keyHints();
		const yieldOrder = [all.hotkeys, all.reference, all.autonomy, all.focus];
		let shown = [all.focus, all.reference, all.autonomy, all.hotkeys].filter(
			(hint): hint is string => Boolean(hint),
		);
		const join = (list: readonly string[]) => list.join(theme.fg("dim", " · "));
		for (const drop of yieldOrder) {
			if (visibleWidth(join(shown)) <= remaining) break;
			shown = shown.filter((hint) => hint !== drop);
		}
		let hints = join(shown);
		if (!hints || visibleWidth(hints) > remaining) hints = "";
		const right = corner
			? hints
				? `${hints}${" ".repeat(cornerGap)}${corner}`
				: corner
			: hints;
		if (!right) return [left];
		if (corner) {
			this.catchwordSpan = {
				start: columns - visibleWidth(corner),
				end: columns,
			};
		}
		if (hints && all.focus && shown[0] === all.focus) {
			const start = columns - visibleWidth(right);
			this.focusSpan = { start, end: start + visibleWidth(all.focus) };
		}
		return [
			`${left}${" ".repeat(Math.max(0, columns - visibleWidth(left) - visibleWidth(right)))}${right}`,
		];
	}

	/**
	 * Real bound keys only: the reference aperture, the posture (shortest
	 * form), then the key list.
	 */
	private keyHints(): {
		focus?: string;
		reference?: string;
		autonomy?: string;
		hotkeys: string;
	} {
		const hint = (key: string, label: string) =>
			`${theme.fg("text", key)}${theme.fg("dim", ` ${label}`)}`;
		const reference = getKeybindings().getKeys("app.context.open")[0];
		const keys = getKeybindings().getKeys("app.autonomy.cycle");
		const posture = keys.find((candidate) => candidate.length === 1) ?? keys[0];
		const focus = this.focusItem();
		return {
			...(focus && { focus }),
			...(reference && { reference: hint(reference, "reference") }),
			...(posture && { autonomy: hint(posture, "autonomy") }),
			// "?" on an empty prompt opens the key list (InteractiveMode).
			hotkeys: hint("?", "keys"),
		};
	}

	/**
	 * The current focus mode, which a click opens the picker on (plan 10):
	 * `ship focus`; `→ review focus` just after a change, until Chief's next
	 * prompt, so no change is silent; and `ship → review? ⏎` while a proposed
	 * next mode waits for an empty Enter. No companion ring: the transcript
	 * header carries identity, not the footer.
	 */
	private focusItem(): string | undefined {
		const { focus, focusChanged, proposal } = this.continuity;
		if (!focus) return undefined;
		if (proposal) return theme.fg("accent", `${focus} → ${proposal}? ⏎`);
		if (focusChanged)
			return `${theme.fg("accent", `→ ${focus}`)}${theme.fg("dim", " focus")}`;
		return `${theme.fg("text", focus)}${theme.fg("dim", " focus")}`;
	}
}

export type { FocusMode };
