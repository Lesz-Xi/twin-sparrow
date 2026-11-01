// Audit characterization: passing tests demonstrate existing defects, not repaired behavior.
// Real InteractiveMode methods + real PlanApertureComponent, mocked terminal/session dependencies.
import { fauxAssistantMessage } from '@twin-sparrow/ai';
import type { TUI } from '@twin-sparrow/tui';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AgentSession } from '../../../packages/coding-agent/src/core/agent-session.js';
import { ReviewableArtifactLedger } from '../../../packages/coding-agent/src/core/reviewable-artifacts/artifact-ledger.js';
import { InteractiveMode } from '../../../packages/coding-agent/src/modes/interactive/interactive-mode.js';
import { PlanApertureComponent } from '../../../packages/coding-agent/src/modes/interactive/components/plan-aperture.js';
import { initTheme } from '../../../packages/coding-agent/src/modes/interactive/theme/theme.js';

const PLAN = '# Plan\n\n## Approach\nImplement the lifecycle guard and verify all transitions before execution.';
const cards: PlanApertureComponent[] = [];
const noop = () => {};
function call(h: object, key: string, ...args: unknown[]): unknown {
  const fn: unknown = Reflect.get(InteractiveMode.prototype, key);
  if (typeof fn !== 'function') throw new Error(`Missing production method ${key}`);
  return Reflect.apply(fn, h, args);
}
function fixture() {
  const session = { isStreaming: true, retryAttempt: 0, abort: vi.fn(), recordPlanArtifactApproval: vi.fn(), getWorkingState: () => ({ nextStep: '' }) };
  const ui = { terminal: { rows: 40 }, requestRender: noop, reassertMouseReporting: noop, setFocus: noop } as unknown as TUI;
  const h = Object.create(InteractiveMode.prototype) as Record<string, unknown>;
  const card = new PlanApertureComponent({ ui, body: '', onAction: action => { call(h, 'handlePlanApertureAction', action); }, onBodyChange: body => { h.lastPlanBody = body; } });
  cards.push(card); card.setFrameRows(40); card.updateStreamingBody(PLAN);
  Object.assign(h, {
    isInitialized: true, ui, runtimeHost: { session }, editor: {}, footer: { invalidate: noop },
    planAperture: card, planApertureHandle: { focus: noop, hide: noop }, lastPlanBody: PLAN,
    planApertureStreaming: true, planApertureSessionActive: true, planApertureDismissedThisTurn: false,
    pendingTools: new Map(), streamingComponent: { updateContent: noop, setThinkingShimmerActive: noop },
    shouldBufferViewportLiveUpdates: () => false, addAssistantThinkingTraceToLedger: noop,
    reconcilePendingAdmissionCommandArtifacts: noop, offerFocusModeProposal: noop,
    shouldRouteTurnToPlanAperture: () => true, ensurePlanApertureChatMarker: noop,
    refreshContinuityRibbon: noop, requestPlanAperturePaint: noop, updateBuiltInHeader: vi.fn(),
    showStatus: vi.fn(), showWarning: vi.fn(), replacePlanApertureChatMarker: noop,
    reportAgentEndToAurelian: noop, libraryLink: { turnEnded: noop }, clearDeferredViewportUpdates: noop,
    syncOperationRail: noop, playAudioForLatestAssistant: async () => {},
    handleStandingGoalObserveOnly: async () => {}, checkShutdownRequested: async () => {}, updateArtifactGateSignal: noop,
  });
  return { h, card, session };
}
function screen(card: PlanApertureComponent) { return card.render(140).join('\n').replace(/\x1b\[[0-9;]*m/g, ''); }
async function messageEnd(h: object, stopReason: 'toolUse' | 'stop' | 'aborted' | 'error' = 'toolUse', text = PLAN) {
  await call(h, 'handleEvent', { type: 'message_end', message: fauxAssistantMessage(text, { stopReason }) });
}
beforeAll(() => initTheme('tungsten', true));
afterEach(() => { cards.splice(0).forEach(card => card.dispose()); vi.restoreAllMocks(); });

describe('Plan audit — existing behavior, NOT acceptance tests', () => {
  it('control: a genuinely writing card hides keys and blocks edit/approval', () => {
    const { card, session } = fixture();
    for (const key of ['a', 'e', 's', 'c']) card.handleInput(key);
    expect(screen(card)).not.toContain('a approve');
    expect(screen(card)).not.toContain('editing ·');
    expect(session.recordPlanArtifactApproval).not.toHaveBeenCalled();
  });
  it('reproduces screenshot: message_end exposes keys while approval reports still writing', async () => {
    const { h, card, session } = fixture();
    await messageEnd(h);
    expect(session.isStreaming).toBe(true);
    expect(screen(card)).toContain('a approve');
    card.handleInput('a');
    expect(screen(card)).toContain('still writing · approve when plan finishes');
    expect(screen(card)).toContain('a approve');
    expect(session.recordPlanArtifactApproval).not.toHaveBeenCalled();
  });
  it('allows mid-run editing and ignores incoming text while editing', async () => {
    const { h, card, session } = fixture();
    await messageEnd(h); card.handleInput('e');
    expect(session.isStreaming).toBe(true);
    expect(screen(card)).toContain('editing ·');
    card.updateStreamingBody(PLAN + '\nA later streamed addition.');
    expect(card.getBody()).not.toContain('later streamed addition');
  });
  it('next settled message destroys an unsaved edit', async () => {
    const { h, card } = fixture();
    await messageEnd(h); card.handleInput('e'); card.handleInput('X');
    expect(screen(card)).toContain('X▌# Plan');
    h.streamingComponent = { updateContent: noop, setThinkingShimmerActive: noop };
    await messageEnd(h, 'stop', PLAN + '\nAnother final section.');
    expect(screen(card)).not.toContain('editing ·');
    expect(card.getBody()).not.toContain('X# Plan');
  });
  it.each(['aborted', 'error'] as const)('settles a retained %s draft into ordinary review controls at agent_end', async stopReason => {
    const { h, card, session } = fixture();
    await messageEnd(h, stopReason);
    await call(h, 'handleEvent', { type: 'agent_end', messages: [fauxAssistantMessage(PLAN, { stopReason })] });
    session.isStreaming = false;
    expect(screen(card)).toContain('a approve');
    expect(screen(card)).not.toContain('interrupted');
    expect(screen(card)).not.toContain('failed');
  });
  it('close aborts generation and reopening makes the partial body reviewable', () => {
    const { h, card, session } = fixture();
    card.handleInput('q'); expect(session.abort).toHaveBeenCalledOnce();
    session.isStreaming = false;
    h.ui = { terminal: { rows: 40 }, requestRender: noop, reassertMouseReporting: noop, showOverlay: () => ({ focus: noop, hide: noop }) };
    expect(call(h, 'reopenPlanAperture')).toBe(true);
    const reopened = h.planAperture;
    expect(reopened).toBeInstanceOf(PlanApertureComponent);
    if (!(reopened instanceof PlanApertureComponent)) throw new Error('No reopened card');
    cards.push(reopened);
    expect(screen(reopened)).toContain('a approve');
  });
  it.each(['', 'Unfinished draft: implement the first step, then'])('core approval accepts incomplete/empty body %j without a completion predicate', body => {
    const h = {
      _currentArtifactTaskRef: () => 'audit-fixture',
      _reviewableArtifactLedger: new ReviewableArtifactLedger(),
      sessionManager: { getLeafId: () => 'fixture-leaf', getSessionId: () => 'fixture-session' },
      _currentArtifactProducer: () => ({ id: 'fixture-agent', kind: 'agent' }),
      _appendReviewableArtifactEvent: vi.fn(),
    };
    const fn: unknown = Reflect.get(AgentSession.prototype, 'recordPlanArtifactApproval');
    if (typeof fn !== 'function') throw new Error('No approval method');
    const result: unknown = Reflect.apply(fn, h, [{ body }]);
    expect(result).toMatchObject({ gate: { state: 'ready' } });
  });
  it('a later substantive message replaces the document, it does not append', () => {
    const { h, card } = fixture();
    call(h, 'feedPlanApertureStreamingText', 'Phase 5 — Findings and plan assembled. The actual plan is now on disk.');
    expect(card.getBody()).not.toContain('## Approach');
    expect(card.getBody()).toContain('Phase 5');
  });
});
