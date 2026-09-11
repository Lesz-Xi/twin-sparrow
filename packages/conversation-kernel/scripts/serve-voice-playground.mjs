import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(scriptDir, "..");
const defaultPort = 4177;
const requestedPort = Number.parseInt(
	process.env.PORT ?? String(defaultPort),
	10,
);
const port = Number.isFinite(requestedPort) ? requestedPort : defaultPort;

const mimeByExtension = new Map([
	[".html", "text/html; charset=utf-8"],
	[".css", "text/css; charset=utf-8"],
	[".js", "text/javascript; charset=utf-8"],
	[".json", "application/json; charset=utf-8"],
	[".map", "application/json; charset=utf-8"],
]);

const isInsidePackage = (targetPath) => {
	const normalizedRoot = packageRoot.endsWith(sep)
		? packageRoot
		: `${packageRoot}${sep}`;
	return targetPath === packageRoot || targetPath.startsWith(normalizedRoot);
};

const resolveRequestPath = (requestUrl) => {
	const url = new URL(requestUrl ?? "/", `http://127.0.0.1:${port}`);
	const pathname = decodeURIComponent(url.pathname);
	const relativePath =
		pathname === "/"
			? "playground/voice-presence/index.html"
			: pathname.replace(/^\/+/, "");
	const targetPath = resolve(packageRoot, relativePath);
	if (!isInsidePackage(targetPath)) {
		return undefined;
	}
	if (existsSync(targetPath) && statSync(targetPath).isDirectory()) {
		return join(targetPath, "index.html");
	}
	return targetPath;
};

const server = createServer((request, response) => {
	const targetPath = resolveRequestPath(request.url);
	if (targetPath === undefined) {
		response.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
		response.end("Forbidden");
		return;
	}
	if (!existsSync(targetPath) || !statSync(targetPath).isFile()) {
		response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
		response.end("Not found");
		return;
	}

	const contentType =
		mimeByExtension.get(extname(targetPath)) ?? "application/octet-stream";
	response.writeHead(200, { "content-type": contentType });
	createReadStream(targetPath).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
	const url = `http://127.0.0.1:${port}/playground/voice-presence/`;
	console.log(`Twin-Sparrow voice presence playground: ${url}`);
	console.log(
		"Build output is served from ./dist; run this through npm so build runs first.",
	);
});
