import type { AssistantMessageEvent, Context, Model } from "@twin-sparrow/ai";
import { parseStreamingJson } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ProxyAssistantMessageEvent, streamProxy } from "../src/proxy.js";

const model = {
	id: "proxy-model",
	name: "Proxy Model",
	api: "openai-completions",
	provider: "proxy",
	baseUrl: "https://proxy.example.com",
	reasoning: false,
	input: ["text"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 128000,
	maxTokens: 8192,
} as Model<any>;

const context: Context = { messages: [] };

const usage = {
	input: 1,
	output: 1,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 2,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

/**
 * Run streamProxy over a fetch mock serving the given proxy events as SSE.
 * Lines are fed one per macrotask so the consumer observes each delta's
 * partial state before the producer processes the next line.
 */
async function runProxyStream(events: ProxyAssistantMessageEvent[]): Promise<{
	collected: AssistantMessageEvent[];
	/** Per toolcall_delta snapshots, captured while that delta was current. */
	deltaContents: unknown[];
	deltaArgs: unknown[];
}> {
	const lines = events.map((e) => `data: ${JSON.stringify(e)}\n`);
	const encoder = new TextEncoder();
	const body = new ReadableStream<Uint8Array>({
		async start(controller) {
			for (const line of lines) {
				controller.enqueue(encoder.encode(line));
				await new Promise((resolve) => setTimeout(resolve, 0));
			}
			controller.close();
		},
	});
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => ({ ok: true, body }) as unknown as Response),
	);

	const stream = streamProxy(model, context, {
		proxyUrl: "https://proxy.example.com",
		authToken: "token",
	});
	const collected: AssistantMessageEvent[] = [];
	const deltaContents: unknown[] = [];
	const deltaArgs: unknown[] = [];
	for await (const event of stream) {
		collected.push(event);
		if (event.type === "toolcall_delta") {
			const content = event.partial.content[event.contentIndex];
			deltaContents.push(content);
			deltaArgs.push(
				content?.type === "toolCall" ? content.arguments : undefined,
			);
		}
	}
	return { collected, deltaContents, deltaArgs };
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("streamProxy tool-call argument streaming", () => {
	it("emits every delta and finalizes arguments identical to a full parse", async () => {
		const payload = {
			file_path: "src/index.ts",
			content: 'const x = "hello";\n'.repeat(500),
			nested: { list: [1, 2, { deep: true }] },
		};
		const json = JSON.stringify(payload);
		const chunks = json.match(/.{1,64}/g)!;

		const events: ProxyAssistantMessageEvent[] = [
			{ type: "start" },
			{
				type: "toolcall_start",
				contentIndex: 0,
				id: "call-1",
				toolName: "write",
			},
			...chunks.map(
				(delta): ProxyAssistantMessageEvent => ({
					type: "toolcall_delta",
					contentIndex: 0,
					delta,
				}),
			),
			{ type: "toolcall_end", contentIndex: 0 },
			{ type: "done", reason: "toolUse", usage },
		];

		const { collected, deltaContents, deltaArgs } =
			await runProxyStream(events);

		const deltas = collected.filter((e) => e.type === "toolcall_delta");
		// Every delta event is still emitted, in order, with its raw chunk
		expect(deltas.length).toBe(chunks.length);
		expect(deltas.map((d) => d.delta)).toEqual(chunks);

		// The first delta parses immediately, so mid-stream arguments are coherent
		expect(deltaArgs[0]).toEqual(parseStreamingJson(chunks[0]));
		expect(deltaArgs[0]).toHaveProperty("file_path", payload.file_path);

		// The per-delta re-spread for reactivity is preserved
		for (let i = 1; i < deltaContents.length; i++) {
			expect(deltaContents[i]).not.toBe(deltaContents[i - 1]);
		}

		const end = collected.find((e) => e.type === "toolcall_end");
		expect(
			end && end.type === "toolcall_end" && end.toolCall.arguments,
		).toEqual(JSON.parse(json));
		expect(
			end && end.type === "toolcall_end" && "partialJson" in end.toolCall,
		).toBe(false);
	});

	it("finalizes correctly when arguments never parse mid-stream", async () => {
		const payload = { a: [1, 2, 3], b: "x".repeat(2000) };
		const json = JSON.stringify(payload);
		const chunks = json.match(/.{1,7}/g)!;

		const events: ProxyAssistantMessageEvent[] = [
			{ type: "start" },
			{
				type: "toolcall_start",
				contentIndex: 0,
				id: "call-2",
				toolName: "edit",
			},
			...chunks.map(
				(delta): ProxyAssistantMessageEvent => ({
					type: "toolcall_delta",
					contentIndex: 0,
					delta,
				}),
			),
			{ type: "toolcall_end", contentIndex: 0 },
			{ type: "done", reason: "toolUse", usage },
		];

		const { collected } = await runProxyStream(events);
		const end = collected.find((e) => e.type === "toolcall_end");
		expect(
			end && end.type === "toolcall_end" && end.toolCall.arguments,
		).toEqual(payload);
	});

	it("handles a tool call with no argument deltas", async () => {
		const { collected } = await runProxyStream([
			{ type: "start" },
			{
				type: "toolcall_start",
				contentIndex: 0,
				id: "call-3",
				toolName: "noop",
			},
			{ type: "toolcall_end", contentIndex: 0 },
			{ type: "done", reason: "toolUse", usage },
		]);

		const end = collected.find((e) => e.type === "toolcall_end");
		expect(
			end && end.type === "toolcall_end" && end.toolCall.arguments,
		).toEqual({});
	});
});
