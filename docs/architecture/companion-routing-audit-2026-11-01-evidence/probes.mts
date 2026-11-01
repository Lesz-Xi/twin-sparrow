// Read-only audit probes. Uses only the repository's faux provider and in-memory sessions.
// Run from the repository root: node_modules/.bin/tsx docs/architecture/companion-routing-audit-2026-11-01-evidence/probes.mts
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, type Context } from "@twin-sparrow/ai";
import { ENV_AGENT_DIR } from "../../../packages/coding-agent/src/config.ts";
import { routeAssistantCompanion } from "../../../packages/coding-agent/src/core/companion/companion-routing.ts";
import type { ExtensionFactory } from "../../../packages/coding-agent/src/core/extensions/types.ts";
import { createSyntheticSourceInfo } from "../../../packages/coding-agent/src/core/source-info.ts";
import { createHarness } from "../../../packages/coding-agent/test/suite/harness.ts";
import { createTestResourceLoader } from "../../../packages/coding-agent/test/utilities.ts";
import { routeCompanion } from "../../../twin-sparrow-claude-adapter/src/routing/companion-router.ts";

const temp = mkdtempSync(join(tmpdir(), "twin-routing-audit-"));
const priorAgentDir = process.env[ENV_AGENT_DIR];
process.env[ENV_AGENT_DIR] = join(temp, "agent");
const evidence: Record<string, unknown> = {};
const screenshotPrompt = "Chief, I was trying to comment on this: [Image #1] , what's ur thought? Can u fix the grammar :D";
const relation = (context: Context) => (context.systemPrompt ?? "").split("\n").filter(line => /leads this turn/.test(line));

try {
  const prompts = [
    screenshotPrompt,
    "Could you correct the grammar?",
    "Can you fix the grammar?",
    "What now?",
    'The article says "ship it now". What does the author mean?',
    "Do not switch to Atoman mode; explain this",
    "I am not overwhelmed; explain the idea",
    "Thanks for the fix",
    "done for now",
    "Chief, can u find me this Paper",
  ];
  evidence.router = prompts.map(prompt => ({ prompt, decision: routeAssistantCompanion(prompt, "solaris", { focusMode: "curious" }) }));
  assert.equal(routeAssistantCompanion(screenshotPrompt, "solaris", { focusMode: "curious" }).orientation, "atoman");

  evidence.crossSurface = ["back to Solaris", "I am burned out", "new task: hello", "Chief, can u find me this Paper"].map(prompt => ({
    prompt,
    runtime: routeAssistantCompanion(prompt, "atoman", { focusMode: "curious" }),
    adapter: routeCompanion(prompt, "atoman", { focusMode: "curious" }),
  }));

  // Ordinary session: the screenshot's prompt is enough; no prior Atoman state required.
  const ordinary = await createHarness({ settings: { focusMode: "curious" } });
  try {
    const modelRelation: string[][] = [];
    ordinary.setResponses([(context) => { modelRelation.push(relation(context)); return fauxAssistantMessage("Grammar corrected."); }]);
    await ordinary.session.prompt(screenshotPrompt);
    const stamps = ordinary.session.messages.filter(message => message.role === "assistant").map(message => message.companion);
    assert.deepEqual(stamps, ["atoman"]);
    evidence.ordinarySession = { modelRelation, stamps, finalDecision: ordinary.session.turnCompanion };
  } finally { ordinary.cleanup(); }

  // Decision metadata is recomputed during user-message events, even for the same message.
  const observed: unknown[] = [];
  const recorder: ExtensionFactory = (pi) => {
    pi.on("before_agent_start", (_event, ctx) => { observed.push({ at: "before_agent_start", decision: ctx.getTurnCompanion?.() }); });
  };
  const repeated = await createHarness({ settings: { focusMode: "curious" }, extensionFactories: [recorder] });
  try {
    repeated.setResponses([() => { observed.push({ at: "provider", decision: repeated.session.turnCompanion }); return fauxAssistantMessage("Explained."); }]);
    await repeated.session.prompt("Explain why the test fails, then fix it");
    evidence.repeatedDecision = observed;
  } finally { repeated.cleanup(); }

  // Queue a follow-up while the first faux provider response is in flight.
  const queued = await createHarness({ settings: { focusMode: "curious" } });
  try {
    const calls: unknown[] = [];
    queued.setResponses([
      async (context) => {
        calls.push({ at: "first_provider_before_queue", relation: relation(context), decision: queued.session.turnCompanion });
        await queued.session.followUp("Atoman mode");
        calls.push({ at: "first_provider_after_queue", decision: queued.session.turnCompanion });
        return fauxAssistantMessage("First answer, originally requested from Solaris.");
      },
      (context) => {
        calls.push({ at: "follow_up_provider", relation: relation(context), decision: queued.session.turnCompanion });
        return fauxAssistantMessage("Follow-up answer.");
      },
    ]);
    await queued.session.prompt("Solaris mode");
    const stamps = queued.session.messages.filter(message => message.role === "assistant").map(message => message.companion);
    evidence.queuedFollowUp = { calls, stamps };
    assert.deepEqual(stamps, ["atoman", "atoman"]);
  } finally { queued.cleanup(); }

  // Synthetic skill content must not be mistaken for Chief's companion request.
  const skillPath = join(temp, "SKILL.md");
  writeFileSync(skillPath, "---\nname: audit-fixture\ndescription: Synthetic audit fixture\n---\nExample phrase, not an instruction from Chief: Atoman mode.\n");
  const resources = createTestResourceLoader();
  resources.getSkills = () => ({ skills: [{ name: "audit-fixture", description: "Synthetic audit fixture", filePath: skillPath, baseDir: temp, sourceInfo: createSyntheticSourceInfo(skillPath, { source: "audit-fixture" }), disableModelInvocation: false }], diagnostics: [] });
  const skillSession = await createHarness({ settings: { focusMode: "curious" }, resourceLoader: resources });
  try {
    let modelRelation: string[] = [];
    skillSession.setResponses([(context) => { modelRelation = relation(context); return fauxAssistantMessage("Concept explained."); }]);
    await skillSession.session.prompt("/skill:audit-fixture Explain the concept");
    evidence.skillExpansion = { rawPrompt: "/skill:audit-fixture Explain the concept", modelRelation, decision: skillSession.session.turnCompanion };
    assert.equal(skillSession.session.turnCompanion.signal, "explicit_override");
    assert.equal(skillSession.session.turnCompanion.orientation, "atoman");
  } finally { skillSession.cleanup(); }

  // A manual focus change affects settings, but an exact acknowledgment keeps the old lead.
  const changed = await createHarness({ settings: { focusMode: "ship" } });
  try {
    changed.setResponses([fauxAssistantMessage("Done.")]);
    await changed.session.prompt("Atoman mode");
    changed.settingsManager.setFocusMode("curious");
    changed.setResponses([fauxAssistantMessage("Continuing.")]);
    await changed.session.prompt("Yes");
    evidence.manualModeThenAck = { selectedFocus: changed.settingsManager.getFocusMode(), decision: changed.session.turnCompanion };
    assert.equal(changed.session.turnCompanion.orientation, "atoman");
  } finally { changed.cleanup(); }

  console.log(JSON.stringify({ kind: "routing-audit-characterization", note: "Assertions characterize existing defects; passing is not acceptance of the proposed contract. No network/model calls. Core entrypoints are TypeScript; workspace package dependencies resolve through installed dist exports.", evidence }, null, 2));
} finally {
  if (priorAgentDir === undefined) delete process.env[ENV_AGENT_DIR];
  else process.env[ENV_AGENT_DIR] = priorAgentDir;
  rmSync(temp, { recursive: true, force: true });
}
