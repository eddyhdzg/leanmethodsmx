/**
 * The built Worker for CI's local Lighthouse pass (lighthouserc.mjs), sent
 * compressed the way Cloudflare sends it in production. `vite preview` sends
 * text as it is, and Lighthouse then simulates a slow phone network over it:
 * 420 KB of JavaScript where production sends 140 KB, all of it on the
 * critical path of a page whose LCP is a photo. So `pnpm preview` runs on the
 * next port and this answers on PORT, gzipping text at zlib's default level,
 * as Cloudflare's gzip does (138.8 KB for the app chunk from both).
 * Measurement only: the e2e and `pnpm preview` stay as they are.
 *
 *   node scripts/preview-compressed.ts --port 4173
 */

import { spawn } from "node:child_process";
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  OutgoingHttpHeaders,
  ServerResponse,
} from "node:http";
import { createServer, get, request } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { gzipSync } from "node:zlib";

/** What Cloudflare compresses: pages, styles, scripts, JSON, XML, SVG, text. */
const COMPRESSIBLE =
  /^(?:text\/|application\/(?:javascript|json|manifest\+json|xml)|image\/svg\+xml)/u;
const GZIP = /\bgzip\b/u;
const READY_MS = 60_000;
const DEFAULT_PORT = 4173;

const flag = process.argv.indexOf("--port");
const port = flag === -1 ? DEFAULT_PORT : Number(process.argv[flag + 1]);
if (!Number.isInteger(port)) {
  throw new Error("usage: node scripts/preview-compressed.ts --port <port>");
}
const upstream = port + 1;

// Its output is kept, and shown only if it fails to start: LHCI waits for
// /Local/i on stdout and stderr both, so vite's own "Local:" line must not
// reach them before this proxy listens.
const preview = spawn(
  "pnpm",
  ["preview", "--port", String(upstream), "--strictPort"],
  { stdio: ["ignore", "pipe", "pipe"] }
);
const logs: Buffer[] = [];
preview.stdout.on("data", (chunk: Buffer) => logs.push(chunk));
preview.stderr.on("data", (chunk: Buffer) => logs.push(chunk));
let listening = false;
preview.on("exit", (code) => {
  if (!listening) {
    process.stderr.write(Buffer.concat(logs));
  }
  process.exit(code ?? 1);
});
process.on("SIGINT", () => preview.kill("SIGINT"));
process.on("SIGTERM", () => preview.kill("SIGTERM"));

/** Whether `pnpm preview` answers yet. */
function answers(): Promise<boolean> {
  return new Promise((resolve) => {
    get({ host: "localhost", port: upstream, path: "/" }, (response) => {
      response.resume();
      resolve(true);
    }).on("error", () => resolve(false));
  });
}

async function waitForPreview(deadline: number): Promise<boolean> {
  if (await answers()) {
    return true;
  }
  if (Date.now() > deadline) {
    return false;
  }
  await sleep(250);
  return await waitForPreview(deadline);
}

/** Built assets are fingerprinted: each is compressed once per run. */
const zipped = new Map<string, Buffer>();

function gzipOnce(path: string, body: Buffer): Buffer {
  const known = zipped.get(path);
  if (known) {
    return known;
  }
  const gzipped = gzipSync(body);
  if (path.startsWith("/assets/")) {
    zipped.set(path, gzipped);
  }
  return gzipped;
}

/** The answer's headers for its gzipped body. */
function gzipHeaders(
  headers: IncomingHttpHeaders,
  length: number
): OutgoingHttpHeaders {
  const {
    "content-length": _length,
    "transfer-encoding": _encoding,
    ...rest
  } = headers;
  return {
    ...rest,
    "content-encoding": "gzip",
    "content-length": length,
    vary: "accept-encoding",
  };
}

function compressible(incoming: IncomingMessage, answer: IncomingMessage) {
  return (
    incoming.method === "GET" &&
    answer.statusCode === 200 &&
    !answer.headers["content-encoding"] &&
    COMPRESSIBLE.test(answer.headers["content-type"] ?? "") &&
    GZIP.test(incoming.headers["accept-encoding"] ?? "")
  );
}

function proxy(incoming: IncomingMessage, response: ServerResponse) {
  const outgoing = request(
    {
      host: "localhost",
      port: upstream,
      path: incoming.url,
      method: incoming.method,
      headers: { ...incoming.headers, "accept-encoding": "identity" },
    },
    (answer) => {
      if (!compressible(incoming, answer)) {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
        return;
      }
      const chunks: Buffer[] = [];
      answer.on("data", (chunk: Buffer) => chunks.push(chunk));
      answer.on("end", () => {
        const body = gzipOnce(incoming.url ?? "/", Buffer.concat(chunks));
        response.writeHead(200, gzipHeaders(answer.headers, body.length));
        response.end(body);
      });
    }
  );
  outgoing.on("error", () => {
    response.writeHead(502);
    response.end();
  });
  incoming.pipe(outgoing);
}

if (!(await waitForPreview(Date.now() + READY_MS))) {
  preview.kill("SIGTERM");
  throw new Error(`pnpm preview did not answer on port ${upstream}`);
}
createServer(proxy).listen(port, () => {
  listening = true;
  process.stdout.write(
    `Local: http://localhost:${port}/ (gzip, as Cloudflare serves it)\n`
  );
});
