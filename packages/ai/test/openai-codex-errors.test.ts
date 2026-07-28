import { describe, expect, it } from "vitest";
import { __testing as codexTesting } from "../src/providers/openai-codex-responses.ts";

const { extractCodexErrorInfo, isRetryableCodexCode, parseRetryAfterMs } =
	codexTesting;

describe("codex stream error extraction", () => {
	it("reads the nested error envelope Codex actually sends", () => {
		// Exact payload observed in the TUI when ChatGPT-subscription auth is used.
		const event = {
			type: "error",
			error: {
				type: "service_unavailable_error",
				code: "server_is_overloaded",
				message:
					"Our servers are currently overloaded. Please try again later.",
				param: null,
			},
			sequence_number: 2,
		};

		const info = extractCodexErrorInfo(event);

		expect(info.message).toBe(
			"Our servers are currently overloaded. Please try again later.",
		);
		expect(info.code).toBe("server_is_overloaded");
		expect(info.errorType).toBe("service_unavailable_error");
	});

	it("never leaks raw JSON when the envelope is nested", () => {
		const event = {
			type: "error",
			error: { code: "server_is_overloaded", message: "Overloaded." },
		};

		expect(extractCodexErrorInfo(event).message).not.toContain("{");
	});

	it("still reads the legacy flat envelope", () => {
		const event = { type: "error", code: "server_error", message: "Boom." };

		const info = extractCodexErrorInfo(event);

		expect(info.message).toBe("Boom.");
		expect(info.code).toBe("server_error");
	});

	it("falls back to the code when no message is present", () => {
		const info = extractCodexErrorInfo({
			type: "error",
			error: { code: "server_is_overloaded" },
		});

		expect(info.message).toBe("server_is_overloaded");
	});

	it("degrades to a readable string on a fully unknown shape", () => {
		const info = extractCodexErrorInfo({ type: "error", weird: 1 });

		expect(info.message).toBe("Codex stream error");
		expect(info.code).toBeUndefined();
	});
});

describe("codex retry classification", () => {
	it("treats overload as retryable from the structured code alone", () => {
		expect(isRetryableCodexCode("server_is_overloaded")).toBe(true);
	});

	it("classifies transient codes without depending on message wording", () => {
		for (const code of [
			"service_unavailable_error",
			"rate_limit_exceeded",
			"resource_exhausted",
			"capacity_exceeded",
			"internal_error",
			"gateway_timeout",
		]) {
			expect(isRetryableCodexCode(code), code).toBe(true);
		}
	});

	it("does not retry exhausted quota even though it reads transient", () => {
		expect(isRetryableCodexCode("usage_limit_reached")).toBe(false);
		expect(
			isRetryableCodexCode(
				undefined,
				undefined,
				"You have hit your ChatGPT usage limit (plus plan).",
			),
		).toBe(false);
	});

	it("prefers a terminal code over retryable prose", () => {
		expect(
			isRetryableCodexCode(
				"usage_limit_reached",
				undefined,
				"Please try again later.",
			),
		).toBe(false);
	});

	it("does not retry ordinary client errors", () => {
		expect(isRetryableCodexCode("invalid_request_error")).toBe(false);
		expect(isRetryableCodexCode("model_not_found")).toBe(false);
	});
});

describe("retry-after handling", () => {
	const withHeader = (value: string) =>
		new Response("", { headers: { "retry-after": value } });

	it("honors a delay-seconds header", () => {
		expect(parseRetryAfterMs(withHeader("12"))).toBe(12_000);
	});

	it("clamps an absurd server-supplied delay", () => {
		expect(parseRetryAfterMs(withHeader("99999"))).toBe(30_000);
	});

	it("handles an HTTP-date header", () => {
		const future = new Date(Date.now() + 5_000).toUTCString();
		const parsed = parseRetryAfterMs(withHeader(future));

		expect(parsed).toBeGreaterThan(0);
		expect(parsed).toBeLessThanOrEqual(6_000);
	});

	it("returns undefined when absent or unparseable", () => {
		expect(parseRetryAfterMs(new Response(""))).toBeUndefined();
		expect(parseRetryAfterMs(withHeader("soon"))).toBeUndefined();
		expect(parseRetryAfterMs(undefined)).toBeUndefined();
	});
});
