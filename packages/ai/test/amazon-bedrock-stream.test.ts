import {
	ConverseStreamCommand,
	type ConverseStreamCommandOutput,
} from "@aws-sdk/client-bedrock-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	streamBedrock,
	streamSimpleBedrock,
} from "../src/providers/amazon-bedrock.ts";
import type { AssistantMessageEvent, Model } from "../src/types.ts";

type ProviderEvent = NonNullable<
	ConverseStreamCommandOutput["stream"]
> extends AsyncIterable<infer Event>
	? Event
	: never;

const { sendMock } = vi.hoisted(() => ({
	sendMock:
		vi.fn<(...args: unknown[]) => Promise<ConverseStreamCommandOutput>>(),
}));

vi.mock("@aws-sdk/client-bedrock-runtime", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("@aws-sdk/client-bedrock-runtime")>();
	return {
		...actual,
		BedrockRuntimeClient: class {
			send = sendMock;
		},
	};
});

const model: Model<"bedrock-converse-stream"> = {
	id: "offline-bedrock-fixture",
	name: "Offline Bedrock fixture",
	api: "bedrock-converse-stream",
	provider: "amazon-bedrock",
	baseUrl: "https://example.invalid",
	reasoning: false,
	input: ["text"],
	contextWindow: 8192,
	maxTokens: 1024,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

async function run(events: readonly ProviderEvent[]) {
	sendMock.mockResolvedValue({
		$metadata: {},
		stream: (async function* () {
			yield* events;
		})(),
	});
	const stream = streamBedrock(
		model,
		{ messages: [] },
		{ region: "us-east-1" },
	);
	const collected: AssistantMessageEvent[] = [];
	for await (const event of stream) collected.push(event);
	expect(sendMock).toHaveBeenCalledTimes(1);
	return { events: collected, message: await stream.result() };
}

function missingIndexStop(): ProviderEvent {
	// Deliberately malformed wire data; the SDK's stream union requires an index.
	return { contentBlockStop: {} } as unknown as ProviderEvent;
}

function firstBlock(type: "text" | "thinking" | "toolCall"): ProviderEvent[] {
	if (type === "text")
		return [
			{ contentBlockDelta: { contentBlockIndex: 0, delta: { text: "first" } } },
		];
	if (type === "thinking")
		return [
			{
				contentBlockDelta: {
					contentBlockIndex: 0,
					delta: { reasoningContent: { text: "first" } },
				},
			},
			{
				contentBlockDelta: {
					contentBlockIndex: 0,
					delta: { reasoningContent: { signature: "fixture" } },
				},
			},
		];
	return [
		{
			contentBlockStart: {
				contentBlockIndex: 0,
				start: { toolUse: { toolUseId: "first", name: "fixture" } },
			},
		},
		{
			contentBlockDelta: {
				contentBlockIndex: 0,
				delta: { toolUse: { input: '{"value":1}' } },
			},
		},
	];
}

beforeEach(() => {
	sendMock.mockReset();
	// The SDK client itself is replaced: no credential resolution or transport.
	for (const key of [
		"HTTP_PROXY",
		"HTTPS_PROXY",
		"NO_PROXY",
		"http_proxy",
		"https_proxy",
		"no_proxy",
	])
		vi.stubEnv(key, "");
});
afterEach(() => vi.unstubAllEnvs());

describe("Bedrock content-block stop indices", () => {
	it.each(["text", "thinking", "toolCall"] as const)(
		"ignores a missing index after a finalized %s block without ending it twice",
		async (type) => {
			const result = await run([
				...firstBlock(type),
				{ contentBlockStop: { contentBlockIndex: 0 } },
				{
					contentBlockStart: {
						contentBlockIndex: 1,
						start: { toolUse: { toolUseId: "second", name: "fixture" } },
					},
				},
				{
					contentBlockDelta: {
						contentBlockIndex: 1,
						delta: { toolUse: { input: '{"value":' } },
					},
				},
				missingIndexStop(),
				{
					contentBlockDelta: {
						contentBlockIndex: 1,
						delta: { toolUse: { input: "2}" } },
					},
				},
				{ contentBlockStop: { contentBlockIndex: 1 } },
				{ messageStop: { stopReason: "tool_use" } },
			]);
			expect(result.message.stopReason).toBe("toolUse");
			expect(
				result.events.filter((event) => event.type === "error"),
			).toHaveLength(0);
			expect(
				result.events.filter((event) =>
					["text_end", "thinking_end", "toolcall_end"].includes(event.type),
				),
			).toHaveLength(2);
			expect(result.message.content[1]).toEqual({
				type: "toolCall",
				id: "second",
				name: "fixture",
				arguments: { value: 2 },
			});
			if (type === "toolCall")
				expect(result.message.content[0]).toEqual({
					type: "toolCall",
					id: "first",
					name: "fixture",
					arguments: { value: 1 },
				});
		},
	);

	it.each([undefined, 999])(
		"ignores an unaddressed stop %s while index zero's parser is still active",
		async (index) => {
			const result = await run([
				{
					contentBlockStart: {
						contentBlockIndex: 0,
						start: { toolUse: { toolUseId: "zero", name: "fixture" } },
					},
				},
				{
					contentBlockDelta: {
						contentBlockIndex: 0,
						delta: { toolUse: { input: '{"value":' } },
					},
				},
				{
					...(index === undefined
						? missingIndexStop()
						: { contentBlockStop: { contentBlockIndex: index } }),
				},
				{
					contentBlockDelta: {
						contentBlockIndex: 0,
						delta: { toolUse: { input: "3}" } },
					},
				},
				{ contentBlockStop: { contentBlockIndex: 0 } },
				{ contentBlockStop: { contentBlockIndex: 0 } },
				{ messageStop: { stopReason: "tool_use" } },
			]);
			expect(result.message.stopReason).toBe("toolUse");
			expect(
				result.events.filter((event) => event.type === "toolcall_end"),
			).toHaveLength(1);
			expect(result.message.content).toEqual([
				{
					type: "toolCall",
					id: "zero",
					name: "fixture",
					arguments: { value: 3 },
				},
			]);
		},
	);

	it.each(["text", "thinking", "toolCall"] as const)(
		"ignores missing start/delta indices after a finalized %s block",
		async (type) => {
			const result = await run([
				...firstBlock(type),
				{ contentBlockStop: { contentBlockIndex: 0 } },
				{
					contentBlockStart: {
						start: { toolUse: { toolUseId: "invalid", name: "fixture" } },
					},
				} as unknown as ProviderEvent,
				{
					contentBlockDelta: {
						delta: {
							text: "poison",
							reasoningContent: { text: "poison" },
							toolUse: { input: '{"poison":true}' },
						},
					},
				} as unknown as ProviderEvent,
				{ messageStop: { stopReason: "end_turn" } },
			]);
			expect(result.message.content).toHaveLength(1);
			expect(result.message.content[0]).toMatchObject(
				type === "text"
					? { type, text: "first" }
					: type === "thinking"
						? { type, thinking: "first" }
						: { type, id: "first", arguments: { value: 1 } },
			);
			expect(
				result.events.filter((event) => event.type === "error"),
			).toHaveLength(0);
		},
	);

	it("reports a missing response stream as an error event", async () => {
		sendMock.mockResolvedValue({ $metadata: {} });
		const stream = streamBedrock(
			model,
			{ messages: [] },
			{ region: "us-east-1" },
		);
		const events: AssistantMessageEvent[] = [];
		for await (const event of stream) events.push(event);
		expect(events.filter((event) => event.type === "error")).toHaveLength(1);
		expect(await stream.result()).toMatchObject({
			stopReason: "error",
			errorMessage: "Bedrock response has no content stream.",
		});
	});

	it.each(["low", "xhigh"] as const)(
		"preserves valid %s thinking budgets",
		async (reasoning) => {
			sendMock.mockResolvedValue({
				$metadata: {},
				stream: (async function* () {
					yield { messageStop: { stopReason: "end_turn" } };
				})(),
			});
			const stream = streamSimpleBedrock(
				{
					...model,
					id: "anthropic.claude-3-7-sonnet",
					reasoning: true,
					maxTokens: 64000,
				},
				{ messages: [] },
				{
					reasoning,
					maxTokens: 3000,
					thinkingBudgets: { low: 2000, high: 2000 },
				},
			);
			for await (const _event of stream) {
				/* drain the offline fixture */
			}
			const command = sendMock.mock.calls[0]?.[0];
			if (!(command instanceof ConverseStreamCommand))
				throw new Error("Expected the Bedrock stream command");
			expect(command.input.additionalModelRequestFields).toEqual({
				thinking: { type: "enabled", budget_tokens: 2000 },
				anthropic_beta: ["interleaved-thinking-2025-05-14"],
			});
			expect((await stream.result()).stopReason).toBe("stop");
		},
	);
});
