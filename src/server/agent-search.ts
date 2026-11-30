import { z } from "zod";
import type { SearchHit, SearchIndex } from "@/lib/search/score";
import { search } from "@/lib/search/score";
import { localizedPath, markdownPath } from "@/lib/seo/site";

/**
 * /.well-known/search: the site's search for agents, in Markdown and shaped
 * like Cloudflare's Search for Agents, so the zone feature can replace this
 * route at the domain move (docs/search.md). GET takes `?q=`; HTTP QUERY
 * takes the query as the body: JSON `{"q": "..."}`, a form, or plain text.
 * Same index and ranking as the palette (src/lib/search).
 */

const RESULTS = 10;
const MAX_QUERY = 200;
const MAX_BODY = 2048;
const ALLOW = "GET, HEAD, QUERY";
const USAGE =
  'Ask with GET /.well-known/search?q=<text>, or QUERY /.well-known/search with the text as the body (JSON {"q": "<text>"}, a form, or plain text).';
// Whitespace and control characters, newlines included: an echoed query
// never starts a Markdown line of its own.
const SPACE = /[\s\p{Cc}]+/gu;
const JsonQuery = z.object({ q: z.string() });

type Read = { q: string } | { status: number; message: string };

function markdown(
  status: number,
  body: string,
  headers: Record<string, string>
): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/markdown; charset=utf-8", ...headers },
  });
}

function refuse({ status, message }: { status: number; message: string }) {
  return markdown(status, `# Search error\n\n${message}\n`, {
    "cache-control": "no-store",
    ...(status === 405 ? { allow: ALLOW } : {}),
  });
}

/** The body as text, or `null` past MAX_BODY bytes. Streamed, never held whole. */
async function readCapped(request: Request): Promise<string | null> {
  if (!request.body) {
    return "";
  }
  let size = 0;
  const capped = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > MAX_BODY) {
          controller.error(new RangeError("body too large"));
        } else {
          controller.enqueue(chunk);
        }
      },
    })
  );
  try {
    return await new Response(capped).text();
  } catch {
    return null;
  }
}

function fromJson(text: string): Read {
  try {
    const parsed = JsonQuery.safeParse(JSON.parse(text));
    if (parsed.success) {
      return { q: parsed.data.q };
    }
  } catch {
    // Not JSON at all: answered like JSON without a string `q`.
  }
  return {
    status: 400,
    message: `The body must be JSON with a string q. ${USAGE}`,
  };
}

/**
 * QUERY's body. A bare `curl --data` sends a form whatever it holds, so a
 * form, or a body with no type, is JSON when it looks like JSON, a real form
 * when it has an `=`, and plain text otherwise (`curl --data 'black belt'`).
 * A `text/plain` body is always the query.
 */
async function readBody(request: Request): Promise<Read> {
  const text = await readCapped(request);
  if (text === null) {
    return { status: 413, message: `The body is over ${MAX_BODY} bytes.` };
  }
  // Media types ignore case.
  const type = (request.headers.get("content-type") ?? "").toLowerCase();
  const form = type.startsWith("application/x-www-form-urlencoded");
  if (
    type.includes("json") ||
    ((form || !type) && text.trimStart().startsWith("{"))
  ) {
    return fromJson(text);
  }
  if (form) {
    const params = new URLSearchParams(text);
    return {
      q: text.includes("=")
        ? (params.get("q") ?? "")
        : [...params.keys()].join(" "),
    };
  }
  return { q: text };
}

async function readRequest(request: Request): Promise<Read> {
  if (request.method === "GET" || request.method === "HEAD") {
    return { q: new URL(request.url).searchParams.get("q") ?? "" };
  }
  if (request.method === "QUERY") {
    return await readBody(request);
  }
  return { status: 405, message: `Use ${ALLOW}.` };
}

/** The best hit per page (a program and its cohorts share one `.md`). */
function sections(hits: SearchHit[], index: SearchIndex): string[] {
  const shown = new Map<string, string>();
  for (const { doc, score } of hits) {
    const path = markdownPath(localizedPath(doc.path, index.locale));
    if (!shown.has(path)) {
      shown.set(
        path,
        `## ${path} (score: ${score.toFixed(3)})\n\n**${doc.title}**\n\n${doc.snippet}\n`
      );
    }
    if (shown.size === RESULTS) {
      break;
    }
  }
  return [...shown.values()];
}

/** GET, HEAD or QUERY /.well-known/search, answered from `index`. */
export async function answerSearch(
  request: Request,
  index: SearchIndex,
  now: Date = new Date()
): Promise<Response> {
  const read = await readRequest(request);
  if ("status" in read) {
    return refuse(read);
  }
  const q = read.q.replace(SPACE, " ").trim();
  if (!q) {
    return refuse({ status: 400, message: `Missing query. ${USAGE}` });
  }
  if (q.length > MAX_QUERY) {
    return refuse({
      status: 400,
      message: `The query is over ${MAX_QUERY} characters.`,
    });
  }
  const found = sections(search(index, q, now), index);
  const body = [
    `# Search results for: "${q}"\n`,
    ...(found.length > 0 ? found : ["No results.\n"]),
  ].join("\n");
  return markdown(200, body, { "cache-control": "public, max-age=300" });
}
