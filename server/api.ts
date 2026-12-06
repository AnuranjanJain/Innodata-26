import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse, RequestListener } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { parseInput } from "../shared/contracts.ts";
import type { Run } from "../shared/contracts.ts";
import { adapter, root } from "./adapter.ts";
import { exportArchive } from "./export.ts";
import { configuredModel } from "./generator.ts";
import { execute, newRun } from "./runner.ts";
import { get, list, save, shape } from "./store.ts";

const active = new Set<string>();
let queue = Promise.resolve();
const send = (response: ServerResponse, code: number, body: unknown) => {
  response.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

function launch(run: Run, source?: Run) {
  active.add(run.id);
  queue = queue.then(async () => {
    try { await execute(run, save, source); }
    catch (error) { console.error("Could not persist run", run.id, error); }
    finally { active.delete(run.id); }
  });
}

async function reconcile(run: Run) {
  if (run.stage === "failed" || run.stage === "validated" || active.has(run.id)) return run;
  if (run.runnerPid && run.runnerPid !== process.pid) {
    try {
      process.kill(run.runnerPid, 0);
      return run;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") return run;
    }
  }
  const stage = run.stage;
  run.stage = "failed";
  run.updatedAt = new Date().toISOString();
  if (!run.attempts.length) run.attempts.push({ number: 1, results: {}, usage: [] });
  run.attempts.at(-1)!.failure ??= { stage, kind: "infrastructure", message: "The local process stopped before this run finished." };
  delete run.runnerPid;
  await save(run);
  return run;
}

async function body(request: IncomingMessage) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") throw new Error("Use application/json.");
  let data = "";
  for await (const chunk of request) {
    data += chunk;
    if (data.length > 8192) throw new Error("Request is too large.");
  }
  return JSON.parse(data);
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (url.pathname === "/api/config" && request.method === "GET") {
    return send(response, 200, { repository: adapter.repository, commit: adapter.commit, model: configuredModel ?? null, execution: "local" });
  }
  if (url.pathname === "/api/runs" && request.method === "GET") {
    return send(response, 200, (await Promise.all((await list()).map(reconcile))).map(shape));
  }
  if (url.pathname === "/api/runs" && request.method === "POST") {
    const origin = request.headers.origin;
    if (origin && origin !== `http://${request.headers.host}`) return send(response, 403, { error: "Use the local workspace origin." });
    if (active.size >= 5) return send(response, 429, { error: "The local queue is full." });
    let input;
    let source: Run | undefined;
    try {
      const data = await body(request);
      if (typeof data?.replayId === "string") {
        source = await get(data.replayId);
        if (source?.stage !== "validated") return send(response, 409, { error: "Choose a validated run to replay." });
      }
      input = source?.input ?? parseInput(data);
    } catch (error) {
      return send(response, 400, { error: error instanceof Error ? error.message : String(error) });
    }
    const run = newRun(input, source ? "replay" : undefined);
    if (source) {
      run.sourceId = source.id;
      run.model = source.model;
    }
    active.add(run.id);
    try { await save(run); }
    catch (error) { active.delete(run.id); throw error; }
    launch(run, source);
    return send(response, 202, run);
  }
  const match = /^\/api\/runs\/([a-z0-9-]{1,80})(\/export)?$/.exec(url.pathname);
  if (request.method === "GET" && match) {
    const stored = await get(match[1]);
    if (!stored) return send(response, 404, { error: "Run not found." });
    const run = await reconcile(stored);
    if (!match[2]) return send(response, 200, run);
    if (run.stage !== "validated") return send(response, 409, { error: "Only validated runs can be exported." });
    const archive = await exportArchive(run);
    response.writeHead(200, { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${archive.filename}"` });
    response.end(archive.data);
    return;
  }
  return send(response, 404, { error: "Endpoint not found." });
}

function clientFile(request: IncomingMessage, response: ServerResponse) {
  const dist = join(root, "dist");
  let path: string;
  try { path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname); }
  catch { return send(response, 400, { error: "Invalid request path." }); }
  const file = path === "/" ? join(dist, "index.html") : resolve(dist, "." + path);
  if (!file.startsWith(dist + sep)) return send(response, 404, { error: "File not found." });
  const contentTypes: Record<string, string> = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
    ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".woff2": "font/woff2", ".woff": "font/woff",
  };
  void stat(file).then((entry) => {
    if (!entry.isFile()) return send(response, 404, { error: "File not found." });
    response.writeHead(200, { "Content-Type": contentTypes[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).on("error", () => response.destroy()).pipe(response);
  }).catch(() => send(response, 404, { error: "Build the workspace with npm run build." }));
}

export function serve(frontend: RequestListener = clientFile) {
  const server = createServer((request, response) => {
    const host = request.headers.host?.replace(/:\d+$/, "");
    if (!host || !["127.0.0.1", "localhost", "[::1]"].includes(host)) return send(response, 403, { error: "Use a loopback host." });
    if (!(request.url ?? "").startsWith("/api/")) return frontend(request, response);
    void handle(request, response).catch((error) => {
      console.error(error);
      if (!response.headersSent) send(response, 500, { error: "The local API could not complete the request." });
    });
  });
  const port = Number(process.env.PORT ?? 5173);
  server.listen(port, "127.0.0.1", () => console.log(`Task Foundry at http://127.0.0.1:${port}`));
  return server;
}

if (import.meta.main) serve();
