import {
	type CompanionId,
	ConversationKernel,
	ConversationKernelError,
	type CreateSessionResult,
	type EndSessionResult,
	type ProcessTextTurnResult,
	type SessionId,
	type SurfaceKind,
	validateGhostState,
} from "@twin-sparrow/conversation-kernel";

export type AgentConversationKernelProbeInput = {
	readonly text: string;
	readonly companionId?: CompanionId;
	readonly sessionId?: SessionId;
	readonly sessionContext?: string;
	readonly surface?: SurfaceKind;
	readonly endSession?: boolean;
	readonly kernel?: ConversationKernel;
};

export type AgentConversationKernelProbeResult = {
	readonly created: CreateSessionResult;
	readonly turn: ProcessTextTurnResult;
	readonly ended?: EndSessionResult;
	readonly ghostStateValid: boolean;
	readonly ghostStateIssues: ReturnType<typeof validateGhostState>;
};

const defaultSurface: SurfaceKind = "test";

/**
 * Controlled agent-side caller for the M1 conversation kernel.
 *
 * This is intentionally a probe boundary, not the live Agent loop integration.
 * It proves that the agent package can create a companion-profile session,
 * process one text turn, optionally finalize it, and validate hidden runtime
 * witnesses without importing Tavus/media/provider concerns.
 */
export const runAgentConversationKernelProbe = async (
	input: AgentConversationKernelProbeInput,
): Promise<AgentConversationKernelProbeResult> => {
	const kernel = input.kernel ?? new ConversationKernel();
	const created = await kernel.createSession({
		...(input.companionId === undefined
			? {}
			: { companionId: input.companionId }),
		...(input.sessionId === undefined ? {} : { sessionId: input.sessionId }),
		...(input.sessionContext === undefined
			? {}
			: { sessionContext: input.sessionContext }),
		surface: input.surface ?? defaultSurface,
	});

	const turn = await kernel.processTextTurn({
		sessionId: created.session.id,
		text: input.text,
	});

	const ended =
		input.endSession === true
			? await kernel.endSession(created.session.id)
			: undefined;
	const ghostStateIssues = validateGhostState(
		await kernel.listEvents(created.session.id),
	);

	return {
		created,
		turn,
		...(ended === undefined ? {} : { ended }),
		ghostStateValid: ghostStateIssues.length === 0,
		ghostStateIssues,
	};
};

export const isConversationKernelRuntimeError = (
	error: unknown,
): error is ConversationKernelError => error instanceof ConversationKernelError;
