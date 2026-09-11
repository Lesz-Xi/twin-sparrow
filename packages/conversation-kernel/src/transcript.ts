import type {
	AnyConversationEvent,
	SessionId,
	SessionSummary,
	Transcript,
	TranscriptTurn,
} from "./types.js";

type MutableTranscriptTurn = {
	readonly turnIdx: number;
	readonly startedAt: string;
	readonly eventSeq: number[];
	userText?: string;
	assistantText?: string;
};

const getOrCreateTurn = (
	turnsByIndex: Map<number, MutableTranscriptTurn>,
	turnIdx: number,
	event: AnyConversationEvent,
): MutableTranscriptTurn => {
	const existing = turnsByIndex.get(turnIdx);
	if (existing !== undefined) {
		return existing;
	}

	const created: MutableTranscriptTurn = {
		turnIdx,
		startedAt: event.timestamp,
		eventSeq: [],
	};
	turnsByIndex.set(turnIdx, created);
	return created;
};

const toTranscriptTurn = (turn: MutableTranscriptTurn): TranscriptTurn => ({
	turnIdx: turn.turnIdx,
	...(turn.userText === undefined ? {} : { userText: turn.userText }),
	...(turn.assistantText === undefined
		? {}
		: { assistantText: turn.assistantText }),
	startedAt: turn.startedAt,
	eventSeq: [...turn.eventSeq],
});

export const buildTranscript = (
	sessionId: SessionId,
	events: readonly AnyConversationEvent[],
): Transcript => {
	const turnsByIndex = new Map<number, MutableTranscriptTurn>();

	for (const event of events) {
		if (event.turnIdx === undefined) {
			continue;
		}

		switch (event.eventType) {
			case "user.input.text": {
				const turn = getOrCreateTurn(turnsByIndex, event.turnIdx, event);
				turn.userText = event.properties.text;
				turn.eventSeq.push(event.seq);
				break;
			}
			case "assistant.utterance": {
				const turn = getOrCreateTurn(turnsByIndex, event.turnIdx, event);
				turn.assistantText = event.properties.text;
				turn.eventSeq.push(event.seq);
				break;
			}
			case "tool.call":
			case "tool.result":
			case "tool.error":
			case "objective.completed":
			case "guardrail.triggered":
			case "memory.candidate": {
				const turn = getOrCreateTurn(turnsByIndex, event.turnIdx, event);
				turn.eventSeq.push(event.seq);
				break;
			}
			case "context.appended":
			case "context.overwritten":
			case "memory.promoted":
			case "session.created":
			case "session.ended":
			case "session.ending":
			case "session.started":
			case "summary.ready":
			case "transcript.ready":
				break;
			default: {
				const exhaustiveCheck: never = event;
				return exhaustiveCheck;
			}
		}
	}

	const turns = [...turnsByIndex.values()]
		.sort((left, right) => left.turnIdx - right.turnIdx)
		.map(toTranscriptTurn);

	return { sessionId, turns };
};

const sourceEventSeq = (transcript: Transcript): readonly number[] => [
	...new Set(transcript.turns.flatMap((turn) => turn.eventSeq)),
];

const shorten = (text: string): string =>
	text.length <= 120 ? text : `${text.slice(0, 117)}...`;

export const buildDeterministicSummary = (
	transcript: Transcript,
): SessionSummary => {
	const lastTurn = transcript.turns.at(-1);
	const lastUserText = lastTurn?.userText;
	const text =
		lastUserText === undefined
			? `Deterministic M1 summary: ${transcript.turns.length} text turn(s) recorded.`
			: `Deterministic M1 summary: ${transcript.turns.length} text turn(s) recorded. Last user input: "${shorten(lastUserText)}".`;

	return {
		sessionId: transcript.sessionId,
		text,
		generatedBy: "deterministic-m1",
		sourceEventSeq: sourceEventSeq(transcript),
	};
};
