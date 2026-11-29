import { z } from "zod";
import type { SearchHit, SearchIndex } from "@/lib/search/score";
import { search } from "@/lib/search/score";
import { localizeHref } from "@/paraglide/runtime.js";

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
 * QUERY's body. JSON is read as JSON whatever the content type says: a bare
 * `curl --data '{"q": "..."}'` sends it as a form.
 */
async function readBody(request: Request): Promise<Read> {
  const text = await readCapped(request);
  if (text === null) {
    return { status: 413, message: `The body is over ${MAX_BODY} bytes.` };
  }
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("json") || text.trimStart().startsWith("{")) {
    return fromJson(text);
  }
  if (type.startsWith("application/x-www-form-urlencoded")) {
    return { q: new URLSearchParams(text).get("q") ?? "" };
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

/** `/` is `/index.md`, `/en/` is `/en/index.md`, `/contacto` is `/contacto.md`. */
function markdownPath(href: string): string {
  return href.endsWith("/") ? `${href}index.md` : `${href}.md`;
}

/** The best hit per page (a page, its program and cohorts share one `.md`). */
function sections(hits: SearchHit[], index: SearchIndex): string[] {
  const shown = new Map<string, string>();
  for (const { doc, score } of hits) {
    const path = markdownPath(localizeHref(doc.path, { locale: index.locale }));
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
