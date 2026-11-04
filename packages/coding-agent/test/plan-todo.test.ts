import { Container, type TUI, visibleWidth } from "@twin-sparrow/tui";
import stripAnsi from "strip-ansi";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PlanStepSnapshot } from "../src/core/plan-steps/plan-steps.js";
import type { StepEffects } from "../src/core/plan-steps/step-effects.js";
import {
	PlanTodoComponent,
	planTodoApplies,
} from "../src/modes/interactive/components/plan-todo.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

beforeAll(() => initTheme("graphite"));

const SNAPSHOT: PlanStepSnapshot = {
	planArtifactId: "plan:a",
	planDigest: "d1",
	planLabel: "Native artifacts",
	source: "ledger",
	steps: [
		{ id: "P0", label: "Freeze the native contract", status: "done" },
		{ id: "P1", label: "Create and keep a real object", status: "active" },
		{ id: "P2", label: "Preview a saved revision", status: "open" },
		{ id: "P3", label: "Bring it back truthfully", status: "open" },
		{ id: "P4", label: "Retrieve in our language", status: "open" },
		{ id: "P5", label: "Prove the whole loop", status: "open" },
	],
};

const ui = { requestRender: vi.fn() } as unknown as TUI;

function todo(options?: {
	snapshot?: PlanStepSnapshot;
	live?: boolean;
	onClose?: () => void;
	onReturnToComposer?: (input?: string) => void;
	effects?: ReadonlyMap<string, StepEffects>;
	onOpenResult?: (id: string) => boolean;
}) {
	const component = new PlanTodoComponent({
		ui,
		getSnapshot: () => options?.snapshot ?? SNAPSHOT,
		getEffects: () => options?.effects ?? new Map(),
		onOpenResult: options?.onOpenResult,
		isLive: () => options?.live ?? true,
		onClose: options?.onClose,
		onReturnToComposer: options?.onReturnToComposer,
		toggleHint: () => "ctrl+o",
	});
	return component;
}

const plain = (lines: string[]) => lines.map((line) => stripAnsi(line));

describe("PlanTodoComponent (T3)", () => {
	it("expanded: quiet header, explicit provenance, two marks and one lit row", () => {
		const component = todo();
		component.setExpanded(true);
		const lines = plain(component.render(120));
		expect(lines[0]).toMatch(/^ {2}Todo · Native artifacts\s+1 of 6$/);
		expect(lines[1]).toBe("  approved plan");
		expect(lines[2]).toBe("");
		expect(lines[3]).toBe("    [x] P0  Freeze the native contract");
		expect(lines[4]).toMatch(
			/^ {2}› \[ \] P1 {2}Create and keep a real object\s+now$/,
		);
		expect(lines[5]).toBe("    [ ] P2  Preview a saved revision");
		expect(lines.at(-1)).toBe("  ↑↓ select · Enter details · Esc");
		// No tool calls, no gates: only steps, provenance, spacing and one key line.
		expect(lines).toHaveLength(SNAPSHOT.steps.length + 5);
	});

	it("keeps own-list provenance distinct from approved plans at narrow widths", () => {
		const component = todo({
			snapshot: {
				source: "own",
				listId: "own:1",
				planLabel: "Work",
				steps: SNAPSHOT.steps,
			},
		});
		component.setExpanded(true);
		expect(plain(component.render(120))).toContain("  own list");
		for (const width of [24, 40, 80, 120]) {
			for (const line of component.render(width))
				expect(visibleWidth(line)).toBeLessThanOrEqual(width);
		}
	});

	it("never paints wider than the terminal", () => {
		const component = todo();
		for (const expanded of [true, false]) {
			component.setExpanded(expanded);
			for (const width of [24, 40, 80, 120]) {
				for (const line of component.render(width)) {
					expect(visibleWidth(line)).toBeLessThanOrEqual(width);
				}
			}
		}
	});

	it("collapsed: one line while work is live, nothing at rest", () => {
		expect(plain(todo({ live: true }).render(120))).toEqual([
			"  Todo  Create and keep a real object · 1/6  ctrl+o",
		]);
		expect(todo({ live: false }).render(120)).toEqual([]);
	});

	it("Enter never submits; typing goes to the composer once; Esc and ctrl+o leave", () => {
		const onReturnToComposer = vi.fn();
		const onClose = vi.fn();
		const component = todo({ onReturnToComposer, onClose });
		component.setExpanded(true);
		component.focused = true;
		component.handleInput("\r");
		expect(onReturnToComposer).not.toHaveBeenCalled();
		component.handleInput("a");
		expect(onReturnToComposer).toHaveBeenCalledWith("a");
		component.handleInput("\x1b");
		expect(onReturnToComposer).toHaveBeenLastCalledWith();
		component.handleInput("\x0f");
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("applies only while a step is left to do", () => {
		expect(planTodoApplies(undefined)).toBe(false);
		expect(planTodoApplies(SNAPSHOT)).toBe(true);
		const finished = {
			...SNAPSHOT,
			steps: SNAPSHOT.steps.map((step) => ({
				...step,
				status: "done" as const,
			})),
		};
		expect(planTodoApplies(finished)).toBe(false);
	});
});

describe("⌃O chooses the todo over the operations index", () => {
	function call(h: object, key: string, ...args: unknown[]): unknown {
		const fn: unknown = Reflect.get(InteractiveMode.prototype, key);
		if (typeof fn !== "function") throw new Error(`Missing ${key}`);
		return Reflect.apply(fn, h, args);
	}

	function mode(snapshot: PlanStepSnapshot | undefined) {
		const setFocus = vi.fn();
		const h = Object.create(InteractiveMode.prototype) as Record<
			string,
			unknown
		>;
		Object.assign(h, {
			ui: {
				requestRender: vi.fn(),
				setFocus,
				scrollViewportToBottom: vi.fn(),
			},
			editor: {},
			runtimeHost: {
				session: {
					isStreaming: false,
					getPlanStepSnapshot: () => snapshot,
					getPlanStepEffects: () => new Map(),
				},
			},
			keybindings: { matches: () => false },
			operationDockContainer: new Container(),
			operationRailExpanded: false,
			activeToolTraceCard: undefined,
			previousTurnToolTraceCard: undefined,
			chatContainer: new Container(),
			cancelOperationRailReveal: vi.fn(),
			returnFromOperationRail: vi.fn(),
			showStatus: vi.fn(),
		});
		return { h, setFocus };
	}

	it("opens and focuses the todo when the approved plan has steps left", () => {
		const { h, setFocus } = mode(SNAPSHOT);
		call(h, "toggleOperationRail");
		const dock = h.operationDockContainer as Container;
		expect(dock.children).toHaveLength(1);
		expect(dock.children[0]).toBeInstanceOf(PlanTodoComponent);
		expect(setFocus).toHaveBeenCalledWith(dock.children[0]);
		expect((dock.children[0] as PlanTodoComponent).isExpanded()).toBe(true);
	});

	it("with no approved plan, ⌃O keeps today's behaviour", () => {
		const { h } = mode(undefined);
		call(h, "toggleOperationRail");
		expect((h.operationDockContainer as Container).children).toHaveLength(0);
		expect(h.showStatus).toHaveBeenCalledWith(
			"No operations in this session yet.",
		);
	});

	it("opens an own list without implying a human approval", () => {
		const { h, setFocus } = mode({
			source: "own",
			listId: "own:1",
			planLabel: "Work",
			steps: SNAPSHOT.steps,
		});
		call(h, "toggleOperationRail");
		const dock = (h.operationDockContainer as Container).children[0];
		expect(dock).toBeInstanceOf(PlanTodoComponent);
		expect(setFocus).toHaveBeenCalledWith(dock);
		expect(plain(dock?.render(120) ?? [])).toContain("  own list");
	});

	it("closing unmounts it at rest", () => {
		const { h } = mode(SNAPSHOT);
		call(h, "toggleOperationRail");
		call(h, "toggleOperationRail");
		expect((h.operationDockContainer as Container).children).toHaveLength(0);
		expect(h.planTodo).toBeUndefined();
	});
});
