#!/usr/bin/env node
/**
 * Post-deploy smoke: `node scripts/smoke.mjs <base-url>`.
 *
 * Only what a running Worker can answer belongs here; anything a unit test
 * can assert lives in a unit test. Green builds have shipped a Worker with no
 * compiled CSS and one that redirected forever (eddyhdzg, 2026-08/09), so
 * this asks the deployed thing.
 *
 * Env:
 *   SMOKE_VERSION_ID  pin every request to this Worker version (release canary)
 *   SMOKE_WORKER      Worker name the pin applies to (default leanmethodsmx)
 *   SMOKE_DEPLOY_ENV  expected DEPLOY_ENV: preview or production (optional)
 *   SMOKE_FEATURE_EN  "true" or "1" when the build has English on (as the
 *                     build reads FEATURE_EN, src/lib/build-env.ts)
 */

const base = (process.argv[2] ?? "").replace(/\/$/u, "");
const VERSION_ID = (process.env.SMOKE_VERSION_ID ?? "").trim();
const WORKER = (process.env.SMOKE_WORKER ?? "leanmethodsmx").trim();
const DEPLOY_ENV = (process.env.SMOKE_DEPLOY_ENV ?? "").trim();
const FEATURE_EN = ["1", "true"].includes(process.env.SMOKE_FEATURE_EN ?? "");

const TITLE = /<title[^>]*>(?<title>[^<]+)<\/title>/u;
const STYLESHEET = /href="(?<href>\/assets\/[^"]+\.css)"/gu;
const UTILITY = /\.text-wordmark\s*\{/u;
const FONT_FACE = /@font-face/u;
const SITEMAP_LINE = /^Sitemap: https?:\/\/\S+\/sitemap\.xml$/mu;
const DISALLOW_ALL = /^Disallow: \/$/mu;
const FONT_URL = /url\("?(?<url>\/assets\/[^")]+\.woff2)"?\)/u;

// A fresh deploy does not flip every isolate at once, and a new preview's
// workers.dev name can take a moment: retry before failing.
const ATTEMPTS = 8;
const SETTLE_MS = 5000;

const headers = {
  "user-agent": "leanmethodsmx-smoke",
  ...(VERSION_ID
    ? {
        "cloudflare-workers-version-overrides": `${WORKER}="${VERSION_ID}"`,
      }
    : {}),
};

async function get(path) {
  return await fetch(`${base}${path}`, {
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
}

async function checkHome(add) {
  const res = await get("/");
  const type = res.headers.get("content-type") ?? "none";
  const html = res.status === 200 ? await res.text() : "";
  add(
    "home is Spanish HTML",
    res.status === 200 &&
      type.startsWith("text/html") &&
      html.includes('<html lang="es-MX"'),
    `${res.status} ${type} bytes=${html.length}`
  );
  const title = TITLE.exec(html)?.groups?.title ?? "";
  add("home has a title", title.length > 0, JSON.stringify(title));
  return html;
}

// A build once shipped stylesheet URLs that held only tokens and zero
// compiled utilities. Assert on the content, and on the self-hosted fonts.
async function checkAssets(add, html) {
  const sheets = [...html.matchAll(STYLESHEET)].map((m) => m.groups?.href);
  add("home links a stylesheet", sheets.length > 0, `${sheets.length} sheets`);
  const css = sheets[0] ? await (await get(sheets[0])).text() : "";
  add(
    "stylesheet has compiled utilities",
    UTILITY.test(css) && FONT_FACE.test(css),
    `bytes=${css.length}`
  );
  const font = FONT_URL.exec(css)?.groups?.url;
  const fontRes = font ? await get(font) : null;
  add(
    "fonts are self-hosted",
    fontRes?.status === 200,
    `${font ?? "no woff2 url"} -> ${fontRes?.status ?? "none"}`
  );
}

async function checkHealth(add) {
  const res = await get("/api/health");
  const body = (await res.json().catch(() => null)) ?? {};
  add(
    "health reaches D1",
    res.status === 200 && body.status === "ok" && body.db === "ok",
    `${res.status} ${JSON.stringify(body)}`
  );
  checkHealthExpectations(add, body);
}

// What this deploy must report, beyond being up.
function checkHealthExpectations(add, body) {
  if (DEPLOY_ENV) {
    add(
      "health deploy env",
      body.deployEnv === DEPLOY_ENV,
      `${body.deployEnv} expected ${DEPLOY_ENV}`
    );
  }
  if (DEPLOY_ENV === "preview") {
    // A preview mails only LEAD_TEST_RECIPIENT, or logs. Never the inbox.
    add(
      "preview never routes leads to the real inbox",
      body.leads === "test-inbox" || body.leads === "log",
      `leads=${body.leads}`
    );
  }
  if (VERSION_ID) {
    add(
      "health answers from the pinned version",
      body.version?.id === VERSION_ID,
      `${body.version?.id} expected ${VERSION_ID}`
    );
  }
}

// The lead form is served, and its endpoint answers. An empty body is refused
// before Turnstile: no lead is stored or sent (the limiter counts the request
// first, in its own short-lived row). A smoke that retries past the limit
// gets 429, which proves the endpoint answers just as well.
async function checkLeads(add) {
  const contact = await get("/contacto");
  const html = contact.status === 200 ? await contact.text() : "";
  add(
    "/contacto serves the lead form",
    html.includes('action="/api/lead"'),
    `${contact.status} bytes=${html.length}`
  );
  const res = await fetch(`${base}/api/lead`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: "{}",
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => null)) ?? {};
  const refused =
    (res.status === 400 && body.error === "invalid") ||
    // The limiter's own 429 body (src/server/rate-limit.ts).
    (res.status === 429 && body.error === "rate-limited");
  add(
    "/api/lead refuses an empty body",
    refused,
    `${res.status} ${JSON.stringify(body)}`
  );
}

// /admin must answer per request (its gate reads the session): a static
// /admin.html would serve the page to anyone and skip the gate entirely.
async function checkAdmin(add) {
  const admin = await get("/admin");
  const location = admin.headers.get("location") ?? "";
  add(
    "signed out, /admin redirects to /admin/entrar",
    [302, 303, 307].includes(admin.status) &&
      location.endsWith("/admin/entrar"),
    `${admin.status} -> ${location || "no location"}`
  );
  const signIn = await get("/admin/entrar");
  const html = signIn.status === 200 ? await signIn.text() : "";
  add(
    "/admin/entrar is noindex",
    html.includes('name="robots" content="noindex, nofollow"'),
    `${signIn.status} bytes=${html.length}`
  );
}

// Production refuses sign-in with a 503 rate-limiter-unavailable when it has
// no AUTH_RATE_LIMITER to ask (limitFirst, src/server/rate-limit.ts): such a
// version locks the owners out, so it must not take traffic. A preview never
// refuses. No Turnstile token and an example.com address: nothing is stored
// or sent beyond the limiter's own short-lived count row.
async function checkAuthLimiter(add) {
  if (DEPLOY_ENV !== "production") {
    return;
  }
  const res = await fetch(`${base}/api/auth/sign-in/magic-link`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ email: "smoke@example.com" }),
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => null);
  add(
    "sign-in is not refused for lack of a rate limiter",
    body?.error !== "rate-limiter-unavailable",
    `${res.status} ${JSON.stringify(body)}`
  );
}

// /.well-known/search runs in the Worker (brief 03): Markdown results, and a
// Markdown 400 without a query. The palette's index is a static asset.
async function checkSearch(add) {
  const res = await get("/.well-known/search?q=belt");
  const type = res.headers.get("content-type") ?? "none";
  const body = res.status === 200 ? await res.text() : "";
  add(
    "/.well-known/search answers Markdown",
    type.startsWith("text/markdown") &&
      body.startsWith('# Search results for: "belt"'),
    `${res.status} ${type} bytes=${body.length}`
  );
  const missing = await get("/.well-known/search");
  add(
    "/.well-known/search without q is a 400",
    missing.status === 400,
    `${missing.status}`
  );
  const index = await get("/search/es.json");
  add("the search index is served", index.status === 200, `${index.status}`);
}

async function checkRouting(add) {
  const missing = await get("/no-existe-esta-pagina");
  add("unknown path is a 404", missing.status === 404, `${missing.status}`);
  const en = await get("/en");
  add(
    `/en is ${FEATURE_EN ? "on" : "off"}`,
    en.status === (FEATURE_EN ? 200 : 404),
    `${en.status}`
  );
}

// The Worker answers old WordPress URLs before the static files
// (runWorkerFirst): one page and the old robots.txt sitemap. The e2e checks
// every old URL on each preview.
async function checkRedirects(add) {
  for (const [from, to] of [
    ["/contacto-2/", "/contacto"],
    ["/?sitemap.xml", "/sitemap.xml"],
  ]) {
    const res = await get(from);
    const location = new URL(res.headers.get("location") ?? "", base);
    add(
      `${from} 301s to ${to}`,
      res.status === 301 && location.pathname === to,
      `${res.status} ${location.pathname}`
    );
  }
}

// Crawlers and agents: robots.txt, llms.txt and the markdown twins.
async function checkAgents(add) {
  const robots = await get("/robots.txt");
  const robotsTxt = robots.status === 200 ? await robots.text() : "";
  add(
    "robots.txt names an absolute sitemap",
    SITEMAP_LINE.test(robotsTxt),
    `${robots.status} bytes=${robotsTxt.length}`
  );
  const home = await get("/");
  checkIndexing(add, robotsTxt, home.headers.get("x-robots-tag") ?? "");
  await checkLlms(add);
}

// A preview must ask not to be indexed; production must not.
function checkIndexing(add, robotsTxt, robotsTag) {
  if (DEPLOY_ENV === "preview") {
    add("preview home is noindex", robotsTag.includes("noindex"), robotsTag);
    add(
      "preview robots.txt disallows all",
      DISALLOW_ALL.test(robotsTxt),
      "Disallow: /"
    );
  }
  if (DEPLOY_ENV === "production") {
    add(
      "production home is indexable",
      !robotsTag.includes("noindex"),
      robotsTag || "no X-Robots-Tag"
    );
  }
}

async function checkLlms(add) {
  const llms = await get("/llms.txt");
  const body = llms.status === 200 ? await llms.text() : "";
  add(
    "llms.txt links the markdown",
    body.includes("/index.md"),
    `${llms.status} bytes=${body.length}`
  );
  const md = await get("/index.md");
  const type = md.headers.get("content-type") ?? "none";
  add(
    "/index.md is markdown",
    md.status === 200 && type.startsWith("text/markdown"),
    `${md.status} ${type}`
  );
}

async function pass() {
  const failures = [];
  const add = (name, ok, detail) => {
    console.log(`  ${ok ? "ok  " : "FAIL"}  ${name}: ${detail}`);
    if (!ok) {
      failures.push(`${name}: ${detail}`);
    }
  };
  try {
    const html = await checkHome(add);
    await checkAssets(add, html);
    await checkHealth(add);
    await checkLeads(add);
    await checkAdmin(add);
    await checkAuthLimiter(add);
    await checkSearch(add);
    await checkRouting(add);
    await checkRedirects(add);
    await checkAgents(add);
  } catch (error) {
    failures.push(`threw: ${error}`);
  }
  return failures;
}

if (!base) {
  console.error("usage: smoke.mjs <base-url>");
  process.exit(1);
}
let failures = await pass();
for (let attempt = 1; attempt < ATTEMPTS && failures.length > 0; attempt += 1) {
  console.log(`  -- ${failures.length} failure(s), retrying in ${SETTLE_MS}ms`);
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  failures = await pass();
}
if (failures.length > 0) {
  console.error(`\nsmoke: ${failures.length} failure(s) against ${base}`);
  process.exit(1);
}
console.log(`\nsmoke: all checks passed against ${base}`);
