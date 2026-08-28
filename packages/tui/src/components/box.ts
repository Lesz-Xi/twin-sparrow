import type { Component } from "../tui.js";
import { applyBackgroundToLine, visibleWidth } from "../utils.js";

type RenderCache = {
	childLines: string[];
	width: number;
	bgSample: string | undefined;
	lines: string[];
};

/**
 * Box component - a container that applies padding and background to all children
 */
export class Box implements Component {
	children: Component[] = [];
	private paddingX: number;
	private paddingY: number;
	private bgFn?: (text: string) => string;
	private border = false;
	private borderFn?: (text: string) => string;
	private title?: string;

	// Cache for rendered output
	private cache?: RenderCache;
	private childRenderCache: (readonly string[])[] | undefined;

	constructor(paddingX = 1, paddingY = 1, bgFn?: (text: string) => string) {
		this.paddingX = paddingX;
		this.paddingY = paddingY;
		this.bgFn = bgFn;
	}

	addChild(component: Component): void {
		this.children.push(component);
		this.invalidateCache();
	}

	removeChild(component: Component): void {
		const index = this.children.indexOf(component);
		if (index !== -1) {
			this.children.splice(index, 1);
			this.invalidateCache();
		}
	}

	clear(): void {
		this.children = [];
		this.invalidateCache();
	}

	setBgFn(bgFn?: (text: string) => string): void {
		this.bgFn = bgFn;
		// Don't invalidate here - we'll detect bgFn changes by sampling output
	}

	setBorder(enabled: boolean, borderFn?: (text: string) => string): void {
		this.border = enabled;
		this.borderFn = borderFn;
		this.invalidateCache();
	}

	setTitle(title?: string): void {
		this.title = title;
		this.invalidateCache();
	}

	private invalidateCache(): void {
		this.cache = undefined;
		this.childRenderCache = undefined;
	}

	invalidate(): void {
		this.invalidateCache();
		for (const child of this.children) {
			child.invalidate?.();
		}
	}

	render(width: number): string[] {
		if (this.children.length === 0) {
			return [];
		}

		// Calculate content width considering border and padding
		const horizontalOverhead = (this.border ? 2 : 0) + this.paddingX * 2;
		const contentWidth = Math.max(1, width - horizontalOverhead);
		const leftPad = " ".repeat(this.paddingX);

		// Render children first. Same array identity + width means the padded
		// frame cannot have changed — skip left-pad / bg / border work.
		const childArrays: string[][] = [];
		let childrenUnchanged =
			this.childRenderCache !== undefined &&
			this.childRenderCache.length === this.children.length;
		for (let i = 0; i < this.children.length; i++) {
			const lines = this.children[i]!.render(contentWidth);
			childArrays.push(lines);
			if (childrenUnchanged && lines !== this.childRenderCache![i]) {
				childrenUnchanged = false;
			}
		}

		const bgSample = this.bgFn ? this.bgFn("test") : undefined;
		if (
			childrenUnchanged &&
			this.cache &&
			this.cache.width === width &&
			this.cache.bgSample === bgSample
		) {
			return this.cache.lines;
		}

		const childLines: string[] = [];
		for (const lines of childArrays) {
			for (const line of lines) {
				childLines.push(leftPad + line);
			}
		}

		if (childLines.length === 0) {
			this.childRenderCache = childArrays;
			return [];
		}

		// Apply background and padding
		const result: string[] = [];
		const b = (s: string) => (this.borderFn ? this.borderFn(s) : s);

		if (this.border) {
			// Top border with title
			let topBorder = "─".repeat(width - 2);
			if (this.title) {
				const titleText = ` ${this.title} `;
				const titleLen = visibleWidth(titleText);
				if (titleLen < width - 4) {
					topBorder = `─${titleText}${"─".repeat(width - 3 - titleLen)}`;
				}
			}
			result.push(b(`╭${topBorder}╮`));
		}

		// Top padding
		for (let i = 0; i < this.paddingY; i++) {
			result.push(this.renderLine("", width));
		}

		// Content
		for (const line of childLines) {
			result.push(this.renderLine(line, width));
		}

		// Bottom padding
		for (let i = 0; i < this.paddingY; i++) {
			result.push(this.renderLine("", width));
		}

		if (this.border) {
			// Bottom border
			result.push(b(`╰${"─".repeat(width - 2)}╯`));
		}

		// Update cache
		this.cache = { childLines, width, bgSample, lines: result };
		this.childRenderCache = childArrays;

		return result;
	}

	private renderLine(line: string, width: number): string {
		const b = (s: string) => (this.borderFn ? this.borderFn(s) : s);
		const contentWidth = this.border ? width - 2 : width;
		const visLen = visibleWidth(line);
		const padNeeded = Math.max(0, contentWidth - visLen);
		const padded = line + " ".repeat(padNeeded);

		let content = padded;
		if (this.bgFn) {
			content = applyBackgroundToLine(padded, contentWidth, this.bgFn);
		}

		if (this.border) {
			return b("│") + content + b("│");
		}
		return content;
	}
}
