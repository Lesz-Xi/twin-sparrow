import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);
/** Text fallback only for a forwarded macOS Command-V, never clipboard polling. */
export async function readMacClipboardText(): Promise<string | null> {
	if (
		process.platform !== "darwin" ||
		process.env.SSH_CONNECTION ||
		process.env.SSH_TTY
	)
		return null;
	try {
		const { stdout } = await execute("/usr/bin/pbpaste", [], {
			timeout: 3000,
			maxBuffer: 1024 * 1024,
			encoding: "utf8",
		});
		return stdout;
	} catch {
		return null;
	}
}
