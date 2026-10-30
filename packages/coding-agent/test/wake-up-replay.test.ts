import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxText } from "@twin-sparrow/ai";
import { Container } from "@twin-sparrow/tui";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	NO_MESSAGES_LABEL,
	SessionManager,
} from "../src/core/session-manager.js";
import { stripAnsiForHitTest } from "../src/modes/interactive/components/sgr-mouse.js";
import {
	InteractiveMode,
	StartupBannerComponent,
} from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

const dirs: string[] = [];
function sessionDir(): string {
	const dir = mkdtempSync(join(tmpdir(), "ts-wake-up-"));
	dirs.push(dir);
	return dir;
}
afterEach(() => {
	for (const dir of dirs.splice(0))
		rmSync(dir, { recursive: true, force: true });
});
beforeAll(() => initTheme("dark", true));

const plain = (lines: readonly string[]) =>
	lines.map(stripAnsiForHitTest).join("\n");

describe("a session opened by /wake-up", () => {
	it("is listed by the command that opened it, not as (no messages)", async () => {
		const dir = sessionDir();
		const wakeUp = SessionManager.create("/tmp/project", dir);
		wakeUp.appendCustomMessageEntry("wake-up", "You are waking up.", false);
		wakeUp.appendMessage(fauxAssistantMessage(fauxText("Reading SOUL.md")));
		const prompted = SessionManager.create("/tmp/project", dir);
		prompted.appendMessage({
			role: "user",
			content: [{ type: "text", text: "Hey" }],
			timestamp: Date.now(),
		});
		prompted.appendMessage(fauxAssistantMessage(fauxText("Hello")));

		const sessions = await SessionManager.list("/tmp/project", dir);
		const opened = sessions.find((info) => info.id === wakeUp.getSessionId());
		const asked = sessions.find((info) => info.id === prompted.getSessionId());
		expect(opened?.firstMessage).toBe(NO_MESSAGES_LABEL);
		expect(opened?.openingCustomType).toBe("wake-up");
		expect(asked?.firstMessage).toBe("Hey");
		expect(asked).not.toHaveProperty("openingCustomType");

		const banner = new StartupBannerComponent({
			cwd: "/tmp/project",
			version: "0",
		});
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			listProjectSessions: async () => sessions,
			runtimeHost: {
				session: { sessionManager: { getSessionId: () => "current" } },
			},
			startupBannerComponent: banner,
			ui: { requestRender: vi.fn() },
		}) as { loadRecentArcs(banner: StartupBannerComponent): Promise<void> };
		await mode.loadRecentArcs(banner);
		const screen = plain(banner.render(100));
		expect(screen).toContain("/wake-up");
		expect(screen).not.toContain(NO_MESSAGES_LABEL);
	});

	it("replays from its real beginning: the hidden opening leaves a marker", () => {
		const chatContainer = new Container();
		const addMessageToChat = vi.fn();
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			chatContainer,
			pendingTools: new Map(),
			syncOperationRail: () => {},
			addMessageToChat,
			ui: { requestRender: vi.fn() },
		}) as {
			renderSessionContext(context: { messages: unknown[] }): void;
		};
		const hidden = (customType: string) => ({
			role: "custom",
			customType,
			content: "context",
			display: false,
			timestamp: 0,
		});
		mode.renderSessionContext({
			messages: [hidden("wake-up-doctrine"), hidden("wake-up")],
		});
		const text = plain(chatContainer.render(100));
		expect(text).toContain("Woke up · /wake-up");
		expect(text.match(/Woke up/g)).toHaveLength(1);
		// Hidden messages still go through the normal path (which shows nothing).
		expect(addMessageToChat).toHaveBeenCalledTimes(2);
	});
});
