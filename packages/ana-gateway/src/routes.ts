import {
	ANA_MOBILE_API_BASE,
	type AnaId,
	anaMobileApi,
} from "@twin-sparrow/agent";

export type AnaHttpMethod = "GET" | "POST";

export type AnaGatewayRouteName =
	| "registerDevice"
	| "revokeDevice"
	| "createCommand"
	| "getCommand"
	| "createContext"
	| "getContext"
	| "readContext"
	| "createSynthesis"
	| "getSynthesis"
	| "createTask"
	| "listTasks"
	| "getTask"
	| "executeTask"
	| "getApproval"
	| "decideApproval"
	| "listEvents"
	| "listNotifications";

export interface AnaGatewayRoute {
	readonly name: AnaGatewayRouteName;
	readonly method: AnaHttpMethod;
	readonly path: string;
}

export const anaGatewayRoutes = [
	{ name: "registerDevice", method: "POST", path: anaMobileApi.registerDevice },
	{
		name: "revokeDevice",
		method: "POST",
		path: `${ANA_MOBILE_API_BASE}/devices/:id/revoke`,
	},
	{ name: "createCommand", method: "POST", path: anaMobileApi.commands },
	{
		name: "getCommand",
		method: "GET",
		path: `${ANA_MOBILE_API_BASE}/commands/:id`,
	},
	{ name: "createContext", method: "POST", path: anaMobileApi.context },
	{
		name: "getContext",
		method: "GET",
		path: `${ANA_MOBILE_API_BASE}/context/:id`,
	},
	{
		name: "readContext",
		method: "POST",
		path: `${ANA_MOBILE_API_BASE}/context/:id/read`,
	},
	{ name: "createSynthesis", method: "POST", path: anaMobileApi.synthesis },
	{
		name: "getSynthesis",
		method: "GET",
		path: `${ANA_MOBILE_API_BASE}/synthesis/:id`,
	},
	{ name: "createTask", method: "POST", path: anaMobileApi.tasks },
	{ name: "listTasks", method: "GET", path: anaMobileApi.tasks },
	{ name: "getTask", method: "GET", path: `${ANA_MOBILE_API_BASE}/tasks/:id` },
	{
		name: "executeTask",
		method: "POST",
		path: `${ANA_MOBILE_API_BASE}/tasks/:id/execute`,
	},
	{
		name: "getApproval",
		method: "GET",
		path: `${ANA_MOBILE_API_BASE}/approvals/:id`,
	},
	{
		name: "decideApproval",
		method: "POST",
		path: `${ANA_MOBILE_API_BASE}/approvals/:id/decision`,
	},
	{ name: "listEvents", method: "GET", path: anaMobileApi.events },
	{
		name: "listNotifications",
		method: "GET",
		path: anaMobileApi.notifications,
	},
] as const satisfies readonly AnaGatewayRoute[];

export function routePathWithId(
	route: (id: AnaId) => string,
	id: AnaId,
): string {
	return route(id);
}
