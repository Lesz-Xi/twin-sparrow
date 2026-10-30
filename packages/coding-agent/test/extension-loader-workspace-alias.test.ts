import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test, vi } from "vitest";

const captured = vi.hoisted(() => ({
	aliases: [] as Readonly<Record<string, string>>[],
}));
vi.mock("@mariozechner/jiti", async (importOriginal) => {
	const original = await importOriginal<typeof import("@mariozechner/jiti")>();
	return {
		...original,
		createJiti: (...args: Parameters<typeof original.createJiti>) => {
			if (args[1]?.alias) captured.aliases.push(args[1].alias);
			return original.createJiti(...args);
		},
	};
});

import { CONFIG_DIR_NAME, getPackageDir } from "../src/config.js";
import { discoverAndLoadExtensions } from "../src/core/extensions/loader.js";

test("project extension loading resolves emitted workspace files or source-only aliases", async () => {
	const root = mkdtempSync(join(tmpdir(), "twin-workspace-alias-"));
	try {
		const dir = join(root, CONFIG_DIR_NAME, "extensions");
		mkdirSync(dir, { recursive: true });
		writeFileSync(
			join(dir, "probe.ts"),
			'export default function (pi) { pi.registerCommand("workspace-alias-probe", { handler: async () => {} }); }',
		);
		const result = await discoverAndLoadExtensions([], root, root);
		expect(result.errors).toEqual([]);
		expect(
			result.extensions.some((extension) =>
				extension.commands.has("workspace-alias-probe"),
			),
		).toBe(true);
		const aliases = captured.aliases.at(-1);
		if (!aliases)
			throw new Error("Extension loader did not construct Jiti aliases");
		const packages = resolve(getPackageDir(), "..");
		for (const [specifier, packageName, entry] of [
			["@twin-sparrow/agent", "agent", "index"],
			["@twin-sparrow/tui", "tui", "index"],
			["@twin-sparrow/ai", "ai", "index"],
			["@twin-sparrow/ai/oauth", "ai", "oauth"],
		] as const) {
			const emitted = join(packages, packageName, "dist", `${entry}.js`);
			const source = join(packages, packageName, "src", `${entry}.ts`);
			expect(aliases[specifier]).toBe(existsSync(emitted) ? emitted : source);
			expect(existsSync(aliases[specifier])).toBe(true);
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
