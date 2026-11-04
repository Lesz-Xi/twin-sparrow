/**
 * Map a terminal click to an expandable tool row.
 *
 * Identity is taken from the *painted* frame (what the user sees), not from a
 * structural y-walk of the live component tree. Structural walks drift under
 * loaders / streaming / width gutter and open the wrong › row (e.g. 2nd → 6th).
 *
 * Body lines under a peek resolve by scanning upward to the nearest › header.
 */

import { Box, type Component, Container } from "@twin-sparrow/tui";
import { BashExecutionComponent } from "./bash-execution.js";
import { stripAnsiForHitTest } from "./sgr-mouse.js";
import { ThoughtRowComponent } from "./thought-row.js";
import { ToolExecutionComponent } from "./tool-execution.js";
import { ToolTraceCardComponent } from "./tool-trace-card.js";

export type ExpandableToolRow = {
	setExpanded(expanded: boolean): void;
	isExpanded?: () => boolean;
	toggleExpanded?: () => void;
	handleBodyAction?: (localRow: number, paintedLine: string) => boolean;
	render(width: number): string[];
	getOperationDockItem?: () =>
		| {
				readonly summary: string;
				readonly headerLabel?: string;
				readonly toolName: string;
				readonly id: string;
		  }
		| undefined;
};

export type ToolRowHit = {
	readonly tool: ExpandableToolRow & Component;
	/** 0 = header line (› …); >0 = expanded body */
	readonly localRow: number;
	readonly paintedLine?: string;
	readonly card?: ToolTraceCardComponent;
};

function getChildren(component: Component): Component[] | undefined {
	if (component instanceof Container) {
		return component.children;
	}
	if (component instanceof Box) {
		return component.children;
	}
	const record = component as { children?: unknown };
	if (Array.isArray(record.children)) {
		return record.children as Component[];
	}
	return undefined;
}

function isToolRow(
	component: Component,
): component is ExpandableToolRow & Component {
	return (
		component instanceof ToolExecutionComponent ||
		component instanceof BashExecutionComponent ||
		(component instanceof ThoughtRowComponent && component.isExpandable())
	);
}

/**
 * A thought row with nothing behind its heading is narration: never a click
 * target, and never the body of the row above it.
 */
function isQuietThoughtLine(root: Component, plain: string): boolean {
	const stack: Component[] = [root];
	while (stack.length > 0) {
		const component = stack.pop();
		if (!component) {
			continue;
		}
		if (component instanceof ThoughtRowComponent) {
			if (component.isQuietHeading(plain)) {
				return true;
			}
			continue;
		}
		stack.push(...(getChildren(component) ?? []));
	}
	return false;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * ▸ path tool — operation row header (not prose). ⬡ admits thought rows.
 * Not ⏵: Chief's prompt mark, which no row draws.
 */
export function looksLikeToolHeaderLine(plain: string): boolean {
	const t = plain.trim();
	// Allow common chevron / ascii fallback glyphs used across themes, plus the
	// ⬡ thought-aperture header and ▾/⌄ (the expanded ▸ disclosure) so an open
	// row's header still resolves as a clickable header (to collapse).
	return /^[›>▸▾•⌄⬡]\s+\S/.test(t);
}

/**
 * Distinctive path token so many …/SKILL.md rows do not collapse to the same basename.
 * e.g. architect-review/SKILL.md, packages/tui/src/index.ts → tui/src/index.ts depth-2.
 */
export function distinctivePathToken(summary: string): string {
	const cleaned = summary
		.replace(/^\$\s+/, "")
		.replace(/…/g, "")
		.trim();
	const parts = cleaned.split(/[/\\]/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
	}
	return parts.at(-1) ?? cleaned;
}

/**
 * Global accordion helper: collapse every expandable tool under root except `except`.
 * Multi-card turns need this — card-local toggle only collapses siblings on one card.
 */
export function collapseAllExpandableToolsExcept(
	root: Component,
	except: ExpandableToolRow & Component,
): void {
	for (const { tool } of collectExpandableTools(root)) {
		if (tool === except) {
			continue;
		}
		if (typeof tool.isExpanded === "function") {
			if (tool.isExpanded()) {
				tool.setExpanded(false);
			}
		} else {
			tool.setExpanded(false);
		}
	}
}

/** Collect every expandable tool under root (preorder). */
export function collectExpandableTools(root: Component): Array<{
	tool: ExpandableToolRow & Component;
	card?: ToolTraceCardComponent;
}> {
	const out: Array<{
		tool: ExpandableToolRow & Component;
		card?: ToolTraceCardComponent;
	}> = [];
	const visit = (component: Component, card?: ToolTraceCardComponent): void => {
		if (isToolRow(component)) {
			out.push({ tool: component, card });
			return;
		}
		if (component instanceof ToolTraceCardComponent) {
			for (const tool of component.getToolsForHitTest()) {
				if (isToolRow(tool)) {
					out.push({ tool, card: component });
				}
			}
			return;
		}
		const children = getChildren(component);
		if (!children) return;
		const nextCard =
			component instanceof ToolTraceCardComponent ? component : card;
		for (const child of children) {
			visit(child, nextCard);
		}
	};
	visit(root);
	return out;
}

type ToolHeaderCandidate = {
	readonly tool: ExpandableToolRow & Component;
	readonly card?: ToolTraceCardComponent;
	readonly score: number;
	readonly order: number;
};

function rankToolsForHeaderLine(
	root: Component,
	paintedLine: string,
): ToolHeaderCandidate[] {
	const plain = stripAnsiForHitTest(paintedLine).trim();
	if (!plain || !looksLikeToolHeaderLine(plain)) {
		return [];
	}

	const candidates: ToolHeaderCandidate[] = [];
	for (const [order, { tool, card }] of collectExpandableTools(
		root,
	).entries()) {
		const item =
			typeof tool.getOperationDockItem === "function"
				? tool.getOperationDockItem()
				: undefined;
		if (!item) continue;

		const summary = item.summary.trim();
		const toolName = item.toolName.trim();
		if (!summary && !toolName) continue;

		let score = 0;
		const visibleLabel = plain.replace(/^[›>▸▾•⌄⬡]\s+/, "").trim();
		if (item.headerLabel) {
			if (visibleLabel === item.headerLabel) {
				score += 2000 + item.headerLabel.length;
			} else {
				const prefix = visibleLabel.replace(/(?:…|\.\.\.)\s*$/, "");
				if (
					prefix !== visibleLabel &&
					prefix.length >= 4 &&
					item.headerLabel.startsWith(prefix)
				)
					score += 1600 + prefix.length;
			}
		}
		if (score >= 1600) {
			candidates.push({ tool, card, score, order });
			continue;
		}

		// Full summary in the painted line (paths after ~ expansion already match dock).
		if (summary.length >= 3 && plain.includes(summary)) {
			// Prefer longer (more specific) path when one path is a suffix of another.
			score += 1000 + summary.length;
		} else if (summary.length >= 3) {
			const distinctive = distinctivePathToken(summary);
			if (distinctive.length >= 3 && plain.includes(distinctive)) {
				score += 800 + distinctive.length;
			} else {
				// Truncated labels: "…/parent/file" or "prefix…suffix" — prefer end tokens.
				const afterChevron = plain.replace(/^[›>▸▾•⌄⬡]\s+/, "");
				const pathSpan = afterChevron.replace(/\s+\S+\s*$/, "").trim(); // drop trailing tool name
				const ellipsisIdx = pathSpan.indexOf("…");
				if (ellipsisIdx >= 0) {
					const suffix = pathSpan
						.slice(ellipsisIdx + 1)
						.replace(/^\//, "")
						.trim();
					const prefix = pathSpan.slice(0, ellipsisIdx).trim();
					// End of path is most distinctive under width truncate (…/foo/bar).
					if (
						suffix.length >= 3 &&
						(summary.endsWith(suffix) || summary.includes(suffix))
					) {
						score += 700 + suffix.length;
					} else if (
						prefix.length >= 8 &&
						(summary.includes(prefix) ||
							summary.startsWith(
								prefix.slice(0, Math.min(prefix.length, summary.length)),
							))
					) {
						score += 400 + prefix.length;
					}
				}
			}
		}

		// Tool name as trailing column (…  read / …  bash)
		if (toolName) {
			if (new RegExp(`\\s${escapeRegExp(toolName)}\\s*$`).test(plain)) {
				score += 20;
			} else if (plain.includes(toolName)) {
				score += 5;
			}
		}

		// Weak basename alone is not enough to win — needs distinctive/full path above.
		if (score > 0) {
			candidates.push({ tool, card, score, order });
		}
	}

	return candidates.sort((a, b) => b.score - a.score || a.order - b.order);
}

/**
 * Match a painted header line to exactly one tool.
 * Longer / more specific path wins; ties refuse to guess without frame position.
 */
export function matchToolFromHeaderLine(
	root: Component,
	paintedLine: string,
): ToolRowHit | undefined {
	const candidates = rankToolsForHeaderLine(root, paintedLine);
	const best = candidates[0];
	if (!best || best.score < 400) {
		return undefined;
	}
	const second = candidates[1];
	if (second && second.score === best.score) {
		return undefined;
	}
	return { tool: best.tool, localRow: 0, card: best.card };
}

function normalizedPaintedHeaderIdentity(line: string): string {
	return stripAnsiForHitTest(line)
		.trim()
		.replace(/^[›>▸▾•⌄⬡]\s+/, "")
		.trim();
}

/**
 * Resolve equal visible labels by their occurrence in the complete painted
 * frame. The nth identical row maps to the nth equal-score operation in
 * component order; this keeps repeated `search code` / `diff snapshot` rows
 * clickable without guessing from a single ambiguous line.
 */
function matchToolFromPaintedHeader(
	root: Component,
	paintedLines: readonly string[],
	headerLine: number,
): ToolRowHit | undefined {
	const paintedLine = paintedLines[headerLine];
	if (paintedLine === undefined) {
		return undefined;
	}
	const unique = matchToolFromHeaderLine(root, paintedLine);
	if (unique) {
		return unique;
	}

	const ranked = rankToolsForHeaderLine(root, paintedLine);
	const best = ranked[0];
	if (!best || best.score < 400) {
		return undefined;
	}
	const tied = ranked.filter((candidate) => candidate.score === best.score);
	if (tied.length < 2) {
		return undefined;
	}

	const identity = normalizedPaintedHeaderIdentity(paintedLine);
	let occurrence = -1;
	for (let index = 0; index <= headerLine; index += 1) {
		const line = paintedLines[index] ?? "";
		if (
			looksLikeToolHeaderLine(stripAnsiForHitTest(line).trim()) &&
			normalizedPaintedHeaderIdentity(line) === identity
		) {
			occurrence += 1;
		}
	}
	const resolved = tied[occurrence];
	return resolved
		? { tool: resolved.tool, localRow: 0, card: resolved.card }
		: undefined;
}

/** Peek body under an expanded row — indented, not a phase/prose line. */
function looksLikeToolPeekBodyLine(rawLine: string, plain: string): boolean {
	if (!plain) {
		return false;
	}
	// Phase marks, status and Chief's prompt (⏵) — never body.
	if (
		/^[⬡◆●⏵]/.test(plain) ||
		plain.startsWith("Thinking") ||
		plain.startsWith("Working")
	) {
		return false;
	}
	// Must be indented in the painted line. Strip ANSI first: selection-fill
	// (bg on expanded cards) and the boundary rail prefix leading escapes
	// before the literal indent spaces.
	if (!/^\s+/.test(stripAnsiForHitTest(rawLine))) {
		return false;
	}
	// Another tool header is not body.
	if (looksLikeToolHeaderLine(plain)) {
		return false;
	}
	return true;
}

/**
 * Resolve from the painted frame.
 * Strict target: the clicked line must be a › header, or a continuous indented
 * peek body under a header. Blank / footer / prose must NOT steal the last tool.
 */
export function findToolFromPaintedFrame(
	root: Component,
	paintedLines: readonly string[],
	contentLine: number,
): ToolRowHit | undefined {
	if (contentLine < 0 || contentLine >= paintedLines.length) {
		return undefined;
	}

	const rawAtClick = paintedLines[contentLine] ?? "";
	const plainAtClick = stripAnsiForHitTest(rawAtClick).trim();

	// 1) Exact header click — only this line identity-matches.
	if (looksLikeToolHeaderLine(plainAtClick)) {
		const hit = matchToolFromPaintedHeader(root, paintedLines, contentLine);
		return hit ? { ...hit, localRow: 0, paintedLine: rawAtClick } : undefined;
	}

	// 2) Blank / empty under the ledger — never promote the last › upward.
	if (!plainAtClick) {
		return undefined;
	}

	// 3) Peek body only: continuous indented lines up to a header (no blank gaps).
	if (
		!looksLikeToolPeekBodyLine(rawAtClick, plainAtClick) ||
		isQuietThoughtLine(root, plainAtClick)
	) {
		return undefined;
	}

	// Expanded peeks put one quiet blank between header and payload — allow a
	// single blank while scanning up. Multiple blanks = left the peek (footer).
	// Reading controls can sit well beyond the old twelve-line peek. Stop at
	// a real content boundary, not an arbitrary distance from the header.
	const scanFloor = 0;
	let blankRun = 0;
	for (let i = contentLine - 1; i >= scanFloor; i--) {
		const raw = paintedLines[i] ?? "";
		const plain = stripAnsiForHitTest(raw).trim();
		if (!plain) {
			blankRun += 1;
			if (blankRun > 1) {
				return undefined;
			}
			continue;
		}
		blankRun = 0;
		if (looksLikeToolHeaderLine(plain)) {
			const hit = matchToolFromPaintedHeader(root, paintedLines, i);
			return hit
				? { ...hit, localRow: contentLine - i, paintedLine: rawAtClick }
				: undefined;
		}
		if (!looksLikeToolPeekBodyLine(raw, plain)) {
			return undefined;
		}
	}
	return undefined;
}

/**
 * Structural walk fallback (last resort when no painted frame).
 * Prefer painted identity — this path is known to drift.
 */
export function findExpandableToolAtContentLine(
	root: Component,
	width: number,
	contentLine: number,
): ToolRowHit | undefined {
	if (contentLine < 0 || width < 1) {
		return undefined;
	}
	let hit: ToolRowHit | undefined;
	const visit = (component: Component, y0: number): number => {
		if (isToolRow(component)) {
			const height = Math.max(0, component.render(width).length);
			if (contentLine >= y0 && contentLine < y0 + height) {
				hit = {
					tool: component,
					localRow: contentLine - y0,
				};
			}
			return y0 + height;
		}

		if (component instanceof ToolTraceCardComponent) {
			const height = Math.max(0, component.render(width).length);
			if (contentLine >= y0 && contentLine < y0 + height) {
				const local = component.hitTestLocalLine(width, contentLine - y0);
				if (local) {
					hit = { ...local, card: component };
				}
			}
			return y0 + height;
		}

		const children = getChildren(component);
		if (!children || children.length === 0) {
			return y0 + Math.max(0, component.render(width).length);
		}

		if (component instanceof Box) {
			const fullH = component.render(width).length;
			let childY = y0;
			for (const child of children) {
				childY = visit(child, childY);
			}
			return y0 + fullH;
		}

		let y = y0;
		for (const child of children) {
			y = visit(child, y);
		}
		return y;
	};

	visit(root, 0);
	return hit;
}

/** @deprecated Prefer matchToolFromHeaderLine — kept for tests calling old name. */
export function findExpandableToolByPaintedLine(
	root: Component,
	paintedLine: string,
): ToolRowHit | undefined {
	return matchToolFromHeaderLine(root, paintedLine);
}

/**
 * Resolve click: painted frame is authoritative when present.
 * Structural walk only when there is no painted frame (avoids bottom/footer
 * clicks latching onto the last › via y-drift).
 */
export function resolveToolRowClick(options: {
	root: Component;
	contentWidth: number;
	contentLine: number;
	paintedLine?: string;
	paintedLines?: readonly string[];
}): ToolRowHit | undefined {
	const { root, contentWidth, contentLine, paintedLine, paintedLines } =
		options;

	if (paintedLines && paintedLines.length > 0) {
		// Painted path is complete: miss means "not on a tool", not "try structural".
		return findToolFromPaintedFrame(root, paintedLines, contentLine);
	}

	if (paintedLine) {
		const fromLine = matchToolFromHeaderLine(root, paintedLine);
		if (fromLine) {
			return fromLine;
		}
		// Single line provided and not a header — do not structural-guess.
		return undefined;
	}

	// No paint snapshot at all (force-clear gap) — structural last resort.
	return findExpandableToolAtContentLine(root, contentWidth, contentLine);
}
