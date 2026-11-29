#!/usr/bin/env node
/**
 * Content sync: `node scripts/sync-content.ts`, from the repo root.
 *
 * Reads one Google Doc per page and the "Programas y fechas" Sheet with the
 * service account in GOOGLE_SERVICE_ACCOUNT_JSON, maps them onto content/
 * (src/content/sync.ts), validates the result exactly like the build
 * (src/content/load.ts) and writes only the files that changed. Any problem
 * is printed (and added to the GitHub job summary) with the Doc and heading,
 * or the Sheet tab, row and column, and the run fails before writing.
 *
 * Without the secret it logs exactly `skipped: no GOOGLE_SERVICE_ACCOUNT_JSON`,
 * adds a note to the job summary and exits 0, writing nothing.
 * .github/workflows/sync-content.yml runs it and, when the step output
 * `synced` is true, opens the pull request (src/content/sync.test.ts runs
 * both paths).
 */
import { createHash, createSign } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { z } from "zod";
import { calendarDate } from "../src/content/cohort.ts";
import type { ContentFiles } from "../src/content/load.ts";
import { ContentError, loadContent } from "../src/content/load.ts";
import { slugify } from "../src/content/markdown.ts";
import { readContentFiles } from "../src/content/read-content.ts";
import type { Sources, Testimonial } from "../src/content/schema.ts";
import type { GoogleDoc, SheetTestimonial } from "../src/content/sync.ts";
import {
  cohortsFromSheet,
  docToPage,
  pageFile,
  programsFromSheet,
  testimonialsFromSheet,
} from "../src/content/sync.ts";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DOCS = "https://docs.googleapis.com/v1/documents";
const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://www.googleapis.com/auth/documents.readonly",
].join(" ");
const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_PHOTO_BYTES = 1_500_000;
const PHOTOS = "public/testimonios";
const UPDATED = /^updated: (?<day>\S+)$/mu;
const FILE_END = /[: ]/u;

const ServiceAccount = z.object({
  client_email: z.email(),
  private_key: z.string().min(1),
});

const ValueRanges = z.object({
  valueRanges: z.array(
    z.object({ values: z.array(z.array(z.unknown())).default([]) })
  ),
});

const DocSchema = z.custom<GoogleDoc>(
  (value) => typeof value === "object" && value !== null,
  "not a Google Doc"
);

/** A short-lived OAuth token for the service account (JWT bearer grant). */
async function accessToken(key: string): Promise<string> {
  const account = ServiceAccount.parse(JSON.parse(key));
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: account.client_email,
    scope: SCOPES,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(unsigned)
    .sign(account.private_key, "base64url");
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const body = z
    .object({ access_token: z.string() })
    .safeParse(await response.json());
  if (!body.success) {
    throw new Error(`Google refused the service account (${response.status})`);
  }
  return body.data.access_token;
}

async function google(token: string, url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const hint =
      response.status === 403 || response.status === 404
        ? " (is it shared with the service account?)"
        : "";
    throw new Error(`${response.status} from ${url}${hint}`);
  }
  return await response.json();
}

/** The three tabs' rows, header first. */
async function readSheet(token: string, sheetId: string) {
  const query = new URLSearchParams([
    ["ranges", "Programas"],
    ["ranges", "Fechas"],
    ["ranges", "Testimonios"],
    ["valueRenderOption", "UNFORMATTED_VALUE"],
    ["dateTimeRenderOption", "SERIAL_NUMBER"],
  ]);
  const ranges = ValueRanges.parse(
    await google(token, `${SHEETS}/${sheetId}/values:batchGet?${query}`)
  ).valueRanges.map((range) => range.values);
  return {
    programas: ranges[0] ?? [],
    fechas: ranges[1] ?? [],
    testimonios: ranges[2] ?? [],
  };
}

/**
 * `ana-lopez-1a2b3c4d.jpg`: the name for people, plus a hash of the URL so
 * two people with one name never share a file.
 */
function photoName(testimonial: SheetTestimonial, extension: string): string {
  const hash = createHash("sha256")
    .update(testimonial.photoUrl ?? "")
    .digest("hex")
    .slice(0, 8);
  return `${slugify(testimonial.name)}-${hash}.${extension}`;
}

/** Stores a testimonial photo in public/testimonios; `null` if it cannot. */
async function storePhoto(testimonial: SheetTestimonial, warnings: string[]) {
  if (!testimonial.photoUrl) {
    return null;
  }
  try {
    const response = await fetch(testimonial.photoUrl, {
      signal: AbortSignal.timeout(30_000),
    });
    const [type] = (response.headers.get("content-type") ?? "").split(";");
    const extension = PHOTO_TYPES[type ?? ""];
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!(response.ok && extension) || bytes.length > MAX_PHOTO_BYTES) {
      throw new Error("not a direct link to a JPEG, PNG or WebP under 1.5 MB");
    }
    const path = `/testimonios/${photoName(testimonial, extension)}`;
    mkdirSync(PHOTOS, { recursive: true });
    writeFileSync(`public${path}`, bytes);
    return path;
  } catch (error) {
    warnings.push(
      `Testimonios, ${testimonial.name}: foto_url skipped (${String(error)}); the initials show instead`
    );
    return null;
  }
}

/**
 * Deletes every stored photo that no approved testimonial shows any more:
 * a withdrawn permission or a changed foto_url takes the file off the site.
 */
function prunePhotos(stored: Testimonial[]): string[] {
  if (!existsSync(PHOTOS)) {
    return [];
  }
  const kept = new Set(
    stored.flatMap((testimonial) =>
      testimonial.photo ? [`public${testimonial.photo}`] : []
    )
  );
  const removed = readdirSync(PHOTOS)
    .map((file) => `${PHOTOS}/${file}`)
    .filter((file) => !kept.has(file));
  for (const file of removed) {
    rmSync(file);
  }
  return removed;
}

const docUrl = (id: string) => `https://docs.google.com/document/d/${id}/edit`;

/**
 * Every page with a Doc, as its new content/es/<id>.md text, and the Doc's
 * name for each file, so a problem names the Doc rather than the file.
 */
async function readDocs(
  token: string,
  sources: Sources,
  files: ContentFiles,
  problems: string[]
) {
  const today = calendarDate(new Date());
  const pages: ContentFiles = {};
  const labels: Record<string, string> = {};
  for (const source of sources.pages) {
    const id = sources.docs[source.id];
    if (!id) {
      continue;
    }
    const doc = DocSchema.parse(await google(token, `${DOCS}/${id}`));
    const file = `content/es/${source.id}.md`;
    labels[file] = `Doc "${doc.title ?? source.id}" (${docUrl(id)})`;
    const page = docToPage(doc);
    problems.push(
      ...page.problems.map((problem) => `${labels[file]}: ${problem}`)
    );
    const current = files[file] ?? "";
    const kept = UPDATED.exec(current)?.groups?.day ?? today;
    const unchanged = pageFile(page, kept) === current;
    pages[file] = pageFile(page, unchanged ? kept : today);
  }
  return { pages, labels };
}

/** `content/es/inicio.md: missing ...` → `Doc "Inicio" (url): missing ...`. */
function byDoc(problem: string, labels: Record<string, string>): string {
  const file = problem.split(FILE_END, 1)[0] ?? "";
  const label = labels[file];
  return label ? `${label}${problem.slice(file.length)}` : problem;
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** Appends to a file GitHub Actions names in `variable`, when there is one. */
function appendTo(
  variable: "GITHUB_OUTPUT" | "GITHUB_STEP_SUMMARY",
  text: string
) {
  const file = process.env[variable];
  if (file) {
    appendFileSync(file, text);
  }
}

function report(lines: string[], title: string) {
  console.error(`\n${title}\n${lines.map((line) => `  - ${line}`).join("\n")}`);
  appendTo(
    "GITHUB_STEP_SUMMARY",
    `### ${title}\n\n${lines.map((line) => `- ${line}`).join("\n")}\n\n`
  );
}

async function sync(serviceAccount: string) {
  const files = readContentFiles();
  const { sources } = loadContent(files);
  const token = await accessToken(serviceAccount);
  const sheet = await readSheet(token, sources.sheetId);
  const problems: string[] = [];
  const warnings: string[] = [];

  const programs = programsFromSheet(sheet.programas);
  const cohorts = cohortsFromSheet(sheet.fechas, programs.data);
  const testimonials = testimonialsFromSheet(sheet.testimonios);
  problems.push(
    ...programs.problems,
    ...cohorts.problems,
    ...testimonials.problems
  );
  const { pages, labels } = await readDocs(token, sources, files, problems);

  const stored: Testimonial[] = [];
  for (const { photoUrl, ...testimonial } of testimonials.data) {
    stored.push({
      ...testimonial,
      photo: await storePhoto({ ...testimonial, photoUrl }, warnings),
    });
  }
  const next: ContentFiles = {
    ...files,
    ...pages,
    "content/programs.json": json(programs.data),
    "content/cohorts.json": json(cohorts.data),
    "content/testimonials.json": json(stored),
  };
  try {
    loadContent(next);
  } catch (error) {
    if (!(error instanceof ContentError)) {
      throw error;
    }
    problems.push(...error.problems.map((problem) => byDoc(problem, labels)));
  }
  if (warnings.length > 0) {
    report(warnings, "Warnings");
  }
  if (problems.length > 0) {
    report(problems, "Content sync failed: fix these in the Docs or the Sheet");
    process.exit(1);
  }
  const removed = prunePhotos(stored);
  const changed = Object.keys(next).filter(
    (file) => next[file] !== files[file]
  );
  for (const file of changed) {
    writeFileSync(file, next[file] ?? "");
  }
  const touched = [...changed, ...removed];
  console.log(
    touched.length > 0
      ? `Updated: ${touched.join(", ")}`
      : "content/ already matches the Docs and the Sheet"
  );
}

const SKIPPED = "skipped: no GOOGLE_SERVICE_ACCOUNT_JSON";

// An unset Actions secret arrives as "": green, by design, until it exists.
const credentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "";
if (credentials.trim()) {
  try {
    await sync(credentials);
    appendTo("GITHUB_OUTPUT", "synced=true\n");
  } catch (error) {
    report([String(error)], "Content sync failed");
    process.exit(1);
  }
} else {
  console.log(SKIPPED);
  appendTo(
    "GITHUB_STEP_SUMMARY",
    `> [!NOTE]\n> ${SKIPPED}. Nothing was synced. Setup: CONTRIBUTING.md#setup\n`
  );
  appendTo("GITHUB_OUTPUT", "synced=false\n");
}
