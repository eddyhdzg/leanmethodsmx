#!/usr/bin/env node
// Affected-only tests for pull requests. Prints the test files a change since <base> can affect, one per line,
// or the single word ALL when the whole suite must run (no usable base, or a change to something every test
// depends on: dependencies, runner/build config, CI scripts and workflows, migrations, setup files).
//
//   node scripts/ci-affected-tests.mjs <base> [--root <dir>] [--exclude <regex>]
//
// A test is affected when it reaches a changed file through imports (static, dynamic, require, re-exports,
// vi.mock/jest.mock paths), or when it or a module it imports names the changed file: its path, its path
// without extension, or its file name (tests that read sources, docs, fixtures or config from disk).
// Changed files that nothing reaches and nothing names (images, new untested modules) select nothing.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const base = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--root" && args[i - 1] !== "--exclude");
const root = path.resolve(opt("--root") ?? ".");
const exclude = opt("--exclude") ? new RegExp(opt("--exclude")) : null;
const all = (why) => { console.log("ALL"); console.error("affected: running every test: " + why); process.exit(0); };

if (!base) all("no base given");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
try { git("cat-file", "-e", base + "^{commit}"); } catch { all("base " + base + " is not available"); }

// On a pull request, HEAD is the merge commit and its first parent is the base branch tip.
let from = base;
try { if (git("rev-parse", "HEAD^1").trim() === git("rev-parse", base).trim()) from = "HEAD^1"; } catch {}
const changed = git("diff", "--name-only", "--no-renames", "-z", from, "HEAD").split("\0").filter(Boolean);
if (!changed.length) all("no changed files found against " + base);

const GLOBAL = [
  /(^|\/)package\.json$/, /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$/, /(^|\/)pnpm-workspace\.yaml$/,
  /(^|\/)(tsconfig[^/]*\.json|turbo\.jsonc?)$/, /(^|\/)(?:vitest|vite|playwright|next|drizzle|wrangler|cloudflare|open-next|paraglide)\.(?:config\.)?(ts|mts|js|mjs|cjs|json|jsonc)$/,
  /^scripts\/ci-affected-tests\.mjs$/, /(^|\/)migrations\//, /(^|\/)(setup|test-setup|apply-migrations|global-setup)[\w.-]*\.[cm]?[jt]s$/,
  /(^|\/)\.env/, /(^|\/)project\.inlang\//,
];
const g = changed.find((f) => GLOBAL.some((re) => re.test(f)));
if (g) all(g + " changed");

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const tracked = git("ls-files", "-z").split("\0").filter(Boolean);
const files = new Set(tracked.filter((f) => existsSync(path.join(root, f))));
const codeFiles = [...files].filter((f) => CODE.test(f));

const BT = String.fromCharCode(96);
const Q = "[\"'" + BT + "]";
const SPEC = new RegExp("(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\brequire\\s*\\(\\s*|\\bimport\\s+|^\\s*\\/\\/\\/\\s*<reference\\s+path\\s*=\\s*|\\b(?:vi|jest)\\.(?:mock|doMock|importActual|importMock)\\s*\\(\\s*)" + Q + "([^\"'" + BT + "\\n]+)" + Q, "gm");
const EXTS = ["", ".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs", ".jsx", "/index.ts", "/index.tsx", "/index.js", "/index.mts"];
const aliases = [];
for (const tj of tracked.filter((f) => /(^|\/)tsconfig[^/]*\.json$/.test(f))) {
  try {
    const txt = readFileSync(path.join(root, tj), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    const paths = JSON.parse(txt)?.compilerOptions?.paths ?? {};
    const dir = path.dirname(tj);
    for (const [k, v] of Object.entries(paths)) for (const t of v) aliases.push([k, path.posix.normalize(path.posix.join(dir === "." ? "" : dir, t))]);
  } catch {}
}
aliases.push(["@/", "src/"]);
function resolve(fromFile, spec) {
  spec = spec.replace(/[?#].*$/, "");
  const cands = [];
  if (spec.startsWith(".")) cands.push(path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec)));
  else for (const [k, t] of aliases) {
    if (k.endsWith("/*") && spec.startsWith(k.slice(0, -1))) cands.push(path.posix.join(t.replace(/\*$/, ""), spec.slice(k.length - 1)));
    else if (k === spec) cands.push(t.replace(/\*$/, ""));
  }
  for (const c of cands) {
    for (const e of EXTS) if (files.has(c + e) && !statSync(path.join(root, c + e)).isDirectory()) return c + e;
    const sw = c.replace(/\.[cm]?js$/, "");
    if (sw !== c) for (const e of [".ts", ".tsx", ".mts"]) if (files.has(sw + e)) return sw + e;
  }
  return null;
}

// reverse imports: module -> files that import it
const importers = new Map();
const text = new Map();
for (const f of codeFiles) {
  const src = readFileSync(path.join(root, f), "utf8");
  text.set(f, src);
  for (const m of src.matchAll(SPEC)) {
    const dep = resolve(f, m[1]);
    if (!dep || dep === f) continue;
    if (!importers.has(dep)) importers.set(dep, new Set());
    importers.get(dep).add(f);
  }
}

const tests = codeFiles.filter((f) => TEST.test(f) && !(exclude && exclude.test(f)));
const importsOf = new Map();
for (const [dep, set] of importers) for (const f of set) { if (!importsOf.has(f)) importsOf.set(f, new Set()); importsOf.get(f).add(dep); }
const reaches = new Map();
for (const t of tests) {
  const seen = new Set([t]); const stack = [t];
  while (stack.length) { const x = stack.pop(); for (const d of importsOf.get(x) ?? []) if (!seen.has(d)) { seen.add(d); stack.push(d); } }
  reaches.set(t, seen);
}

const GENERIC = new Set(["README.md", "index.md", "index.html", "LICENSE", "CHANGELOG.md"]);
const selected = new Set();
const escape = (s) => s.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
const B = "[\\s\"'" + BT + "/(=,]";
const E = "[\\s\"'" + BT + ")?#:]";
for (const c of changed) {
  const stack = [c]; const dep = new Set([c]);
  while (stack.length) { const x = stack.pop(); for (const i of importers.get(x) ?? []) if (!dep.has(i)) { dep.add(i); stack.push(i); } }
  for (const t of tests) if (dep.has(t)) selected.add(t);
  const bn = path.posix.basename(c);
  const noext = c.replace(/\.[^./]+$/, "");
  const res = [new RegExp("(^|" + B + ")" + escape(c) + "($|" + E + ")", "m")];
  if (CODE.test(c)) res.push(new RegExp("(^|" + B + ")(?:[\\w.@-]+/)*" + escape(bn) + "($|" + E + ")", "m"));
  else if (bn.length >= 4 && !GENERIC.has(bn)) res.push(new RegExp("(^|" + B + ")(?:[\\w.@-]+/)*" + escape(bn) + "($|" + E + ")", "m"));
  for (const t of tests) {
    if (selected.has(t)) continue;
    for (const m of reaches.get(t)) { const s = text.get(m) ?? ""; if (res.some((re) => re.test(s))) { selected.add(t); break; } }
  }
}
console.error("affected: " + changed.length + " changed file(s), " + selected.size + " of " + tests.length + " test file(s)");
for (const t of [...selected].sort()) console.log(t);
