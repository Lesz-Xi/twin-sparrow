import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import {
	appendDrawingAttachmentToEditor,
	DrawingServer,
} from "../src/core/draw/draw-extension.js";
import {
	buildInventory,
	encodeInventoryHeader,
} from "../src/core/draw/inventory.js";
import { resolveInteractiveImageReferences } from "../src/modes/interactive/image-reference-resolver.js";

const PNG_1X1_BASE64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=";

describe("draw extension", () => {
	test("keeps the existing draft and turns a session-owned sketch into model image input", async () => {
		const root = mkdtempSync(join(tmpdir(), "twin-draw-"));
		try {
			const drawingPath = join(
				root,
				"attachments",
				"session-1",
				"draw-1",
				"sketch.png",
			);
			mkdirSync(join(root, "attachments", "session-1", "draw-1"), {
				recursive: true,
			});
			writeFileSync(drawingPath, Buffer.from(PNG_1X1_BASE64, "base64"));
			const text = appendDrawingAttachmentToEditor("explain this causal loop", {
				readablePath: drawingPath,
				size: 68,
				capturedAt: "2026-07-15T14:32:00.000Z",
				label: "Sketch — 14:32",
			});

			expect(text).toContain("explain this causal loop");
			expect(text).toContain("[Sketch — 14:32]");
			expect(text).toContain("source: drawing");
			expect(text).toContain(`readable_path: ${drawingPath}`);

			const resolution = await resolveInteractiveImageReferences(text, {
				cwd: root,
				autoResizeImages: false,
				sessionId: "session-1",
			});
			expect(resolution.unresolved).toEqual([]);
			expect(resolution.images).toHaveLength(1);
			expect(resolution.resolved[0]?.readablePath).toBe(drawingPath);
		} finally {
			rmSync(root, { force: true, recursive: true });
		}
	});

	test("appends the components block and keeps exactly one readable_path line", async () => {
		const root = mkdtempSync(join(tmpdir(), "twin-draw-"));
		try {
			const drawingPath = join(root, "attachments", "session-1", "d", "sketch.png");
			mkdirSync(join(root, "attachments", "session-1", "d"), { recursive: true });
			writeFileSync(drawingPath, Buffer.from(PNG_1X1_BASE64, "base64"));
			const text = appendDrawingAttachmentToEditor("mock up the dialog", {
				readablePath: drawingPath,
				size: 68,
				capturedAt: "2026-07-15T14:32:00.000Z",
				label: "Sketch — 14:32",
				componentsBlock:
					'components: Button "Admit" (primary), Button "Cancel" (ghost)',
			});

			expect(text).toContain('components: Button "Admit" (primary)');
			// The load-bearing contract: exactly one readable_path: line.
			expect(text.match(/^\s*readable_path:/gim)).toHaveLength(1);

			const resolution = await resolveInteractiveImageReferences(text, {
				cwd: root,
				autoResizeImages: false,
				sessionId: "session-1",
			});
			// Components text is inert to the resolver: still one image, and the
			// text (block included) is passed through unmodified to the model.
			expect(resolution.unresolved).toEqual([]);
			expect(resolution.images).toHaveLength(1);
			expect(resolution.text).toContain('components: Button "Admit" (primary)');
		} finally {
			rmSync(root, { force: true, recursive: true });
		}
	});
});

describe("DrawingServer /submit route", () => {
	let agentRoot: string;
	let previousAgentDir: string | undefined;

	beforeEach(() => {
		agentRoot = mkdtempSync(join(tmpdir(), "twin-draw-agent-"));
		previousAgentDir = process.env[ENV_AGENT_DIR];
		process.env[ENV_AGENT_DIR] = agentRoot;
	});

	afterEach(() => {
		if (previousAgentDir === undefined) delete process.env[ENV_AGENT_DIR];
		else process.env[ENV_AGENT_DIR] = previousAgentDir;
		rmSync(agentRoot, { force: true, recursive: true });
	});

	test("authorizes, validates the PNG, writes the file, and injects the components block", async () => {
		let editorText = "";
		let launchedUrl: string | undefined;
		const server = new DrawingServer(async (url) => {
			launchedUrl = url;
		});
		const ctx = {
			hasUI: true,
			sessionManager: { getSessionId: () => "session-route" },
			ui: {
				getEditorText: () => editorText,
				setEditorText: (value: string) => {
					editorText = value;
				},
				setStatus: () => {},
				notify: () => {},
			},
		} as unknown as Parameters<DrawingServer["open"]>[0];

		try {
			await server.open(ctx);
			expect(launchedUrl).toBeDefined();
			const base = new URL(launchedUrl as string);
			const token = base.searchParams.get("token");
			const origin = `${base.protocol}//${base.host}`;

			// Wrong token is rejected.
			const forbidden = await fetch(`${origin}/submit?token=wrong`, {
				method: "POST",
				headers: { "Content-Type": "image/png" },
				body: Buffer.from(PNG_1X1_BASE64, "base64"),
			});
			expect(forbidden.status).toBe(403);

			const inventoryHeader = encodeInventoryHeader(
				buildInventory([
					{ type: "ui-button", x: 0, y: 0, props: { label: "Admit", variant: "primary" } },
				]),
			);
			const ok = await fetch(
				`${origin}/submit?token=${encodeURIComponent(token as string)}`,
				{
					method: "POST",
					headers: {
						"Content-Type": "image/png",
						"X-Twin-Draw-Inventory": inventoryHeader as string,
					},
					body: Buffer.from(PNG_1X1_BASE64, "base64"),
				},
			);
			expect(ok.status).toBe(200);

			// The marker landed in the composer with the components block.
			expect(editorText).toContain("readable_path:");
			expect(editorText).toContain('components: Button "Admit" (primary)');

			// And the PNG was actually written under the redirected agent dir.
			const written = editorText.match(/readable_path:\s*(.+)/)?.[1]?.trim();
			expect(written).toBeDefined();
			expect(existsSync(written as string)).toBe(true);
			expect(readFileSync(written as string).subarray(0, 8)).toEqual(
				Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			);
		} finally {
			await server.close();
		}
	});

	test("rejects a non-PNG body with 415 and leaves the composer untouched", async () => {
		let editorText = "existing draft";
		let launchedUrl: string | undefined;
		const server = new DrawingServer(async (url) => {
			launchedUrl = url;
		});
		const ctx = {
			hasUI: true,
			sessionManager: { getSessionId: () => "session-route" },
			ui: {
				getEditorText: () => editorText,
				setEditorText: (value: string) => {
					editorText = value;
				},
				setStatus: () => {},
				notify: () => {},
			},
		} as unknown as Parameters<DrawingServer["open"]>[0];

		try {
			await server.open(ctx);
			const base = new URL(launchedUrl as string);
			const token = base.searchParams.get("token");
			const origin = `${base.protocol}//${base.host}`;
			const res = await fetch(
				`${origin}/submit?token=${encodeURIComponent(token as string)}`,
				{
					method: "POST",
					headers: { "Content-Type": "image/png" },
					body: Buffer.from("this is not a png"),
				},
			);
			expect(res.status).toBe(415);
			expect(editorText).toBe("existing draft");
		} finally {
			await server.close();
		}
	});
});
