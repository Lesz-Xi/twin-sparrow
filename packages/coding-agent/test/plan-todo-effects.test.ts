import type { TUI } from "@twin-sparrow/tui";
import { visibleWidth } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PlanStepSnapshot } from "../src/core/plan-steps/plan-steps.js";
import type { StepEffects } from "../src/core/plan-steps/step-effects.js";
import {
	PlanTodoComponent,
	planTodoApplies,
} from "../src/modes/interactive/components/plan-todo.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("graphite"));
const SNAPSHOT: PlanStepSnapshot = {
	source: "own",
	listId: "own:1",
	planLabel: "Import into Artifacts",
	steps: [
		{ id: "1", label: "Read the skills", status: "done" },
		{ id: "2", label: "Add the adapter", status: "active" },
		{ id: "3", label: "Report what worked", status: "open" },
	],
};
const EFFECTS: StepEffects = {
	changed: [
		{
			toolCallId: "edit",
			target: "artifacts-import.ts",
			written: false,
			added: 86,
			removed: 0,
		},
		{ toolCallId: "write", target: "cli.ts", written: true },
	],
	checked: [
		{
			toolCallId: "typecheck",
			command: "tsgo --noEmit",
			target: "tsgo --noEmit",
			label: "typecheck",
			passed: false,
		},
		{
			toolCallId: "vitest",
			command: "vitest run",
			target: "vitest run",
			label: "test run",
			passed: true,
		},
	],
	read: [],
	ran: [
		{
			toolCallId: "git",
			target: "git status --short",
			label: "worktree status",
			failed: false,
		},
	],
};
function fixture(
	options: {
		snapshot?: () => PlanStepSnapshot;
		effects?: () => ReadonlyMap<string, StepEffects>;
		onOpenResult?: (id: string) => boolean;
	} = {},
) {
	const onReturnToComposer = vi.fn();
	const onClose = vi.fn();
	const ui = {
		terminal: { rows: 24 },
		requestRender: vi.fn(),
		scrollViewport: vi.fn(),
		scrollViewportToBottom: vi.fn(),
	};
	const component = new PlanTodoComponent({
		ui: ui as unknown as TUI,
		getSnapshot: options.snapshot ?? (() => SNAPSHOT),
		getEffects: options.effects ?? (() => new Map([["2", EFFECTS]])),
		isLive: () => true,
		onReturnToComposer,
		onClose,
		onOpenResult: options.onOpenResult,
	});
	component.setExpanded(true);
	component.focused = true;
	return { component, ui, onReturnToComposer, onClose };
}
const plain = (component: PlanTodoComponent, width = 120) =>
	component.render(width).map((line) => stripAnsi(line));

describe("⌃O effects beneath steps", () => {
	it("leads with bare steps and a failed-check marker; evidence opens only on Enter", () => {
		const { component } = fixture();
		const closed = plain(component);
		expect(closed).toContain("  own list");
		expect(closed.join("\n")).toContain("check failed");
		expect(closed.join("\n")).not.toMatch(
			/Changed|Checked|changed 2|checked 1 of 2|ran 1/,
		);
		expect(closed.at(-1)).toBe("  ↑↓ select · Enter details · Esc");
		component.handleInput("\r");
		const lines = plain(component);
		expect(lines.join("\n")).toContain(
			"Changed  2 files  artifacts-import.ts  +86 −0",
		);
		expect(lines.join("\n")).toContain("cli.ts  written");
		expect(lines.join("\n")).toContain("Checked  1 of 2  × typecheck");
		expect(lines.join("\n")).toContain("✓ test run");
		expect(lines.join("\n")).toContain("worktree status");
		expect(lines.join("\n")).not.toContain("git status --short");
		expect(lines.find((line) => line.includes("Report what worked"))).toBe(
			"    [ ] 3  Report what worked",
		);
		component.setExpanded(false);
		expect(plain(component).join("\n")).toContain(
			"Todo  Add the adapter · 1/3 · check failed",
		);
	});

	it("Enter toggles a step; arrows select receipts; Enter opens only its existing captured result", () => {
		const onOpenResult = vi.fn(() => true);
		const { component, onReturnToComposer, ui } = fixture({ onOpenResult });
		plain(component);
		component.handleInput("\r");
		expect(plain(component).join("\n")).toContain("Changed  2 files");
		component.handleInput("\r");
		expect(plain(component).join("\n")).not.toContain("Changed  2 files");
		component.handleInput("\r");
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		expect(onOpenResult).toHaveBeenCalledExactlyOnceWith("edit");
		expect(component.isInspectingResult()).toBe(true);
		component.handleInput("\r");
		expect(onReturnToComposer).not.toHaveBeenCalled();
		component.handleInput("\x1b[B");
		expect(ui.scrollViewport).toHaveBeenCalledWith(1);
		component.handleInput("\x0f");
		expect(component.isInspectingResult()).toBe(false);
		component.handleInput("\x1b");
		expect(onReturnToComposer).toHaveBeenCalledExactlyOnceWith();
	});

	it("missing captured results fail visibly without submitting or guessing a target", () => {
		const { component, onReturnToComposer } = fixture({
			onOpenResult: () => false,
		});
		plain(component);
		component.handleInput("\r");
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		expect(component.isInspectingResult()).toBe(false);
		expect(plain(component).join("\n")).toContain(
			"Captured result unavailable",
		);
		expect(onReturnToComposer).not.toHaveBeenCalled();
	});

	it("before the list is shown only for nonempty unassigned effects", () => {
		const { component } = fixture({
			effects: () =>
				new Map([
					[
						"before",
						{
							changed: [],
							checked: [],
							ran: [],
							read: [{ target: "SOUL.md", toolCallId: "read" }],
						},
					],
				]),
		});
		expect(plain(component).join("\n")).toContain("before the list");
		expect(plain(component).join("\n")).not.toContain("read 1");
		component.handleInput("\x1b[H");
		component.handleInput("\r");
		expect(plain(component).join("\n")).toContain("Read  1  SOUL.md");
		expect(plain(fixture().component).join("\n")).not.toContain(
			"before the list",
		);
	});

	it("resets open/result selection when list authority changes", () => {
		let snapshot: PlanStepSnapshot = SNAPSHOT;
		const { component } = fixture({
			snapshot: () => snapshot,
			onOpenResult: () => true,
		});
		plain(component);
		component.handleInput("\r");
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		expect(component.isInspectingResult()).toBe(true);
		snapshot = {
			source: "ledger",
			planDigest: "human-approved",
			planArtifactId: "plan:a",
			planLabel: "Approved work",
			steps: [{ id: "P1", label: "New step", status: "open" }],
		};
		expect(plain(component)).toContain("  approved plan");
		expect(plain(component)).not.toContain("  own list");
		expect(plain(component).join("\n")).not.toContain("Changed  2 files");
		expect(component.isInspectingResult()).toBe(false);
	});

	it("width-safe at 24/40/60/80/100/120/160 and vertically bounded for long lists", () => {
		const { component } = fixture({
			snapshot: () => ({
				...SNAPSHOT,
				steps: Array.from({ length: 30 }, (_, index) => ({
					id: String(index + 1),
					label: `Unicode 界界界 ${"long ".repeat(30)}`,
					status: index === 1 ? "active" : "open",
				})),
			}),
		});
		for (const width of [24, 40, 60, 80, 100, 120, 160]) {
			for (const expanded of [true, false]) {
				component.setExpanded(expanded);
				const lines = component.render(width);
				expect(lines.length).toBeLessThanOrEqual(24);
				for (const line of lines)
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
			}
		}
		component.setExpanded(true);
		component.handleInput("\x1b[F");
		expect(plain(component).join("\n")).toContain("[ ] 30");
	});

	it("tool targets and labels cannot inject terminal controls or extra rows", () => {
		const dirty: StepEffects = {
			changed: [],
			checked: [],
			ran: [],
			read: [{ target: "safe\n\x1b[31mred\rname", toolCallId: "read" }],
		};
		const { component } = fixture({ effects: () => new Map([["2", dirty]]) });
		component.handleInput("\r");
		const lines = plain(component);
		expect(lines.join("\n")).toContain("safe red name");
		for (const line of lines) expect(line).not.toMatch(/[\r\n]/);
	});

	it("changing the active step never opens receipts without Enter", () => {
		let snapshot = SNAPSHOT;
		const { component } = fixture({
			snapshot: () => snapshot,
			effects: () =>
				new Map([
					["2", EFFECTS],
					["3", EFFECTS],
				]),
		});
		expect(plain(component).join("\n")).not.toContain("Changed  2 files");
		snapshot = {
			...SNAPSHOT,
			steps: SNAPSHOT.steps.map((step) => ({
				...step,
				status: step.id === "3" ? ("active" as const) : ("done" as const),
			})),
		};
		expect(plain(component).join("\n")).not.toContain("Changed  2 files");
	});

	it("a completed step's failed check stays visible at narrow widths and in the live line", () => {
		const { component } = fixture({
			snapshot: () => ({
				...SNAPSHOT,
				planLabel: "Long title ".repeat(20),
				steps: SNAPSHOT.steps.map((step) => ({
					...step,
					label: "Long label ".repeat(20),
					status: step.id === "3" ? ("active" as const) : ("done" as const),
				})),
			}),
		});
		for (const width of [24, 40, 60]) {
			component.setExpanded(true);
			const lines = plain(component, width);
			expect(lines[0]).toContain("2 of 3");
			expect(lines.find((line) => line.includes("[x] 2"))).toContain("failed");
			component.setExpanded(false);
			expect(plain(component, width).join("\n")).toContain("failed");
		}
	});

	it("a latest passing check clears its failure marker, without presenting a step as verified", () => {
		let effects = EFFECTS;
		const { component } = fixture({ effects: () => new Map([["2", effects]]) });
		expect(plain(component).join("\n")).toContain("check failed");
		effects = {
			...EFFECTS,
			checked: EFFECTS.checked.map((check) => ({ ...check, passed: true })),
		};
		const text = plain(component).join("\n");
		expect(text).not.toMatch(/check failed|verified|✓|Checked/);
	});

	it("failed unassigned commands cannot be concealed by the active step", () => {
		const { component } = fixture({
			effects: () =>
				new Map([
					[
						"before",
						{
							changed: [],
							checked: [],
							read: [],
							ran: [
								{
									toolCallId: "failed-command",
									target: "command",
									label: "command",
									failed: true,
								},
							],
						},
					],
				]),
		});
		expect(plain(component).join("\n")).toMatch(
			/before the list\s+command failed/,
		);
		component.setExpanded(false);
		expect(plain(component).join("\n")).toContain("command failed");
	});

	it("off-screen failures stay in the header until the affected row is visible", () => {
		const { component } = fixture({
			snapshot: () => ({
				...SNAPSHOT,
				steps: Array.from({ length: 30 }, (_, i) => ({
					id: String(i + 1),
					label: `Step ${i + 1}`,
					status: i === 29 ? ("active" as const) : ("done" as const),
				})),
			}),
		});
		const lines = plain(component, 60);
		expect(lines.join("\n")).not.toContain("[x] 2 ");
		expect(lines[0]).toContain("check failed");
		expect(lines.join("\n")).not.toContain("Showing");
		component.handleInput("\x1b[H");
		expect(
			plain(component, 60).find((line) => line.includes("[x] 2 ")),
		).toContain("check failed");
		component.handleInput("\x1b[B");
		component.handleInput("\r");
		expect(plain(component, 60).join("\n")).toContain("Changed  2 files");
	});

	it("an unassigned failure is visible even at 24 columns", () => {
		const { component } = fixture({
			effects: () => new Map([["before", EFFECTS]]),
		});
		expect(plain(component, 24).join("\n")).toContain("failed");
	});

	it("completed lists retain the existing dock-release lifecycle", () => {
		const steps = SNAPSHOT.steps.map((step) => ({
			...step,
			status: "done" as const,
		}));
		expect(planTodoApplies({ ...SNAPSHOT, steps })).toBe(false);
		expect(
			planTodoApplies({
				source: "ledger",
				planDigest: "d",
				planArtifactId: "a",
				planLabel: "Approved",
				steps,
			}),
		).toBe(false);
	});
});
