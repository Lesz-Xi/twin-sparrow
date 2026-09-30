import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ToolReadingView } from "../src/modes/interactive/components/tool-reading-view.ts";
import { setTheme } from "../src/modes/interactive/theme/theme.js";

/** Representative fixtures; Swift reflects the screenshot, JSON/Python are samples. */
export function renderToolCodePreview(columns = 90): readonly string[] {
	if (!Number.isInteger(columns) || columns < 32 || columns > 160) {
		throw new Error("Columns must be an integer between 32 and 160.");
	}
	const fixtures = [
		{
			header: "Write main.swift",
			language: "swift",
			prefix:
				"Tool response\nSuccessfully wrote sample content.\n\nSubmitted content\n",
			content:
				'// Synthetic scheduler/memory probe\nimport Foundation\n\nprivate enum ProbeError: Error { case arguments, memory }\nprivate struct Fixture: Decodable {\n    let projects: [UUID]\n    let label: String = "read scheduler"\n}',
		},
		{
			header: "Read read-scheduling-contract.json",
			language: "json",
			prefix: "",
			content:
				'{\n    "schema": "read-scheduling",\n    "version": 1,\n    "enabled": true,\n    "limits": { "active": 4, "queued": 16 }\n}',
		},
		{
			header: "Read characterize_read_scheduling.py",
			language: "python",
			prefix: "",
			content:
				'from pathlib import Path\nimport json\n\n# Representative verification sample\ndef read_contract(root: Path) -> dict:\n    path = root / "contract.json"\n    return json.loads(path.read_text())\n',
		},
		{
			header: "Edit ContextAuthoredWork.swift",
			language: "swift",
			prefix: "Successfully replaced 1 block.\n\nApplied diff\n",
			content:
				"  41 // A decoded alias alone is not an admission proof.\n  42 protocol ObservationChecking: AnyObject {\n- 43     func check() -> Bool\n+ 43     func check(alias: String) -> Bool\n  44 }",
			diff: true,
		},
	];
	return fixtures.flatMap(({ header, language, prefix, content, diff }) => {
		const source = prefix + content;
		return new ToolReadingView({
			header,
			source,
			expanded: true,
			diff,
			code: {
				start: prefix.length,
				end: source.length,
				language,
				kind: diff ? "diff" : "code",
			},
		}).render(columns);
	});
}

function main(): void {
	const { values } = parseArgs({
		options: {
			theme: { type: "string", default: "tungsten" },
			columns: { type: "string", default: "90" },
		},
		strict: true,
		allowPositionals: false,
	});
	process.env.COLORTERM = "truecolor";
	const result = setTheme(values.theme ?? "tungsten");
	if (!result.success) throw new Error(result.error ?? "Unable to load theme.");
	process.stdout.write(
		`${renderToolCodePreview(Number(values.columns)).join("\n")}\n`,
	);
}

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	try {
		main();
	} catch (error) {
		process.stderr.write(
			`${error instanceof Error ? error.message : "Preview failed."}\n`,
		);
		process.exitCode = 1;
	}
}
