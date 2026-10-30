import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const rootConfig = fileURLToPath(
	new URL("../../../tsconfig.json", import.meta.url),
);

function compilerOptions(configPath: string): ts.CompilerOptions {
	const loaded = ts.readConfigFile(configPath, ts.sys.readFile);
	if (loaded.error)
		throw new Error(
			ts.flattenDiagnosticMessageText(loaded.error.messageText, "\n"),
		);
	const config = ts.parseJsonConfigFileContent(
		loaded.config,
		ts.sys,
		dirname(configPath),
		undefined,
		configPath,
	);
	if (config.errors.length > 0)
		throw new Error(
			ts.formatDiagnostics(config.errors, {
				getCanonicalFileName: (name) => name,
				getCurrentDirectory: ts.sys.getCurrentDirectory,
				getNewLine: () => "\n",
			}),
		);
	return config.options;
}

describe("root source-check compiler contract", () => {
	it("checks explicit TypeScript source imports and Draw JSX without emitting files", () => {
		const options = compilerOptions(rootConfig);
		expect(options.noEmit).toBe(true);
		expect(options.allowImportingTsExtensions).toBe(true);
		expect(options.jsx).toBe(ts.JsxEmit.ReactJSX);
		expect(options.target).toBe(ts.ScriptTarget.ES2022);
	});

	it.each(["ai", "agent", "coding-agent", "tui"])(
		"does not leak source-only import permission into the %s emit configuration",
		(name) => {
			const path = fileURLToPath(
				new URL(`../../${name}/tsconfig.build.json`, import.meta.url),
			);
			const options = compilerOptions(path);
			expect(options.allowImportingTsExtensions).not.toBe(true);
			expect(options.noEmit).not.toBe(true);
			expect(options.target).toBe(ts.ScriptTarget.ES2022);
		},
	);
});
