import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

/** Paths travel as argv, never interpolated into a shell or executable script. */
export const CONTEXT_PICKER_SCRIPT = `
ObjC.import('AppKit');
function run(argv) {
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  const panel = $.NSOpenPanel.openPanel;
  panel.title = 'Add reference';
  panel.message = 'Choose a file or folder to preview. Nothing is attached until you confirm in Twin-Sparrow.';
  panel.prompt = 'Preview';
  panel.canChooseFiles = true;
  panel.canChooseDirectories = true;
  panel.allowsMultipleSelection = true;
  panel.canCreateDirectories = false;
  panel.resolvesAliases = false;
  panel.treatsFilePackagesAsDirectories = false;
  if (argv[0]) panel.directoryURL = $.NSURL.fileURLWithPath(argv[0]);
  app.activateIgnoringOtherApps(true);
  const response = panel.runModal;
  const paths = [];
  if (response === $.NSModalResponseOK) {
    for (let i = 0; i < panel.URLs.count; i++) paths.push(ObjC.unwrap(panel.URLs.objectAtIndex(i).path));
  }
  return JSON.stringify(paths);
}
`;

export type ContextPickerResult =
	| {
			readonly kind: "selected";
			readonly path: string;
			readonly paths?: readonly string[];
	  }
	| { readonly kind: "cancelled" }
	| { readonly kind: "unavailable"; readonly reason: string };

export function parseContextPickerResult(output: string): ContextPickerResult {
	const parsed: unknown = JSON.parse(output);
	if (!Array.isArray(parsed)) throw new Error("Invalid chooser response");
	if (parsed.length === 0) return { kind: "cancelled" };
	if (
		parsed.length > 64 ||
		!parsed.every(
			(value: unknown): value is string =>
				typeof value === "string" && path.isAbsolute(value),
		)
	)
		throw new Error("Invalid chooser path");
	return parsed.length === 1
		? { kind: "selected", path: parsed[0] }
		: { kind: "selected", path: parsed[0], paths: parsed };
}

/** Native macOS chooser; unsupported/remote terminals retain the in-card path input. */
export async function chooseContextPath(
	cwd: string,
	signal?: AbortSignal,
): Promise<ContextPickerResult> {
	if (
		process.platform !== "darwin" ||
		process.env.SSH_CONNECTION ||
		process.env.SSH_TTY
	) {
		return {
			kind: "unavailable",
			reason:
				"Native chooser unavailable in this terminal. Enter a local path instead.",
		};
	}
	try {
		const { stdout } = await execute(
			"/usr/bin/osascript",
			["-l", "JavaScript", "-e", CONTEXT_PICKER_SCRIPT, cwd],
			{
				signal,
				timeout: 120_000,
				maxBuffer: 32 * 1024,
				encoding: "utf8",
			},
		);
		if (signal?.aborted) return { kind: "cancelled" };
		return parseContextPickerResult(stdout.trim());
	} catch {
		if (signal?.aborted) return { kind: "cancelled" };
		return {
			kind: "unavailable",
			reason:
				"Native chooser did not complete. Enter a path instead, or close and try again.",
		};
	}
}
