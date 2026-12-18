#!/usr/bin/env node
// Affected-only tests for pull requests. Prints the test files a change since <base> can affect, one per line,
// or the single word ALL when the whole suite must run (no usable base, or a change to something every test
// depends on: dependencies, runner/build config, migrations, setup files).
//
//   node scripts/ci-affected-tests.mjs <base> [--root <dir>] [--exclude <regex>]
//
// A test is affected when it reaches a changed file through imports (static, dynamic, require, re-exports,
// vi.mock/jest.mock paths), or when it or a module it imports names the changed file: its path or its file
// name (tests that read sources, docs, fixtures or config from disk).
// Changed files that nothing reaches and nothing names (images, new untested modules) select nothing.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const QUERY_OR_HASH = /[?#].*$/u;
const LINE_COMMENT = /\/\/.*$/gmu;
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//gu;
const JS_EXTENSION = /\.[cm]?js$/u;
const TRAILING_STAR = /\*$/u;
const CODE = /\.(?:[cm]?[jt]sx?)$/u;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;
const TSCONFIG = /(?:^|\/)tsconfig[^/]*\.json$/u;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/gu;
const MAX_BUFFER = 64 * 1024 * 1024;

const GLOBAL = [
  /(?:^|\/)package\.json$/u,
  /(?:^|\/)(?:pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$/u,
  /(?:^|\/)pnpm-workspace\.yaml$/u,
  /(?:^|\/)(?:tsconfig[^/]*\.json|turbo\.jsonc?)$/u,
  /(?:^|\/)(?:vitest|vite|playwright|next|drizzle|wrangler|cloudflare|open-next|paraglide)\.(?:config\.)?(?:ts|mts|js|mjs|cjs|json|jsonc)$/u,
  /^\.github\//u,
  /^scripts\//u,
  /^scripts\/ci-affected-tests\.mjs$/u,
  /^scripts\/(?:ci-affected|ci-test|tz-test)\.sh$/u,
  /(?:^|\/)migrations\//u,
  /(?:^|\/)(?:setup|test-setup|apply-migrations|global-setup)[\w.-]*\.[cm]?[jt]s$/u,
  /(?:^|\/)\.env/u,
  /(?:^|\/)project\.inlang\//u,
];
const GENERIC = new Set([
  "README.md",
  "index.md",
  "index.html",
  "LICENSE",
  "CHANGELOG.md",
]);
const EXTS = [
  "",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.mts",
];

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const base = args.find(
  (a, i) =>
    !a.startsWith("--") &&
    args[i - 1] !== "--root" &&
    args[i - 1] !== "--exclude"
);
const root = path.resolve(option("--root") ?? ".");
const excludeOption = option("--exclude");
const exclude = excludeOption ? new RegExp(excludeOption, "u") : null;

const all = (why) => {
  console.log("ALL");
  console.error(`affected: running every test: ${why}`);
  process.exit(0);
};

if (!base) {
  all("no base given");
}
const git = (...a) =>
  execFileSync("git", a, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: MAX_BUFFER,
  });
const revParse = (ref) => {
  try {
    return git("rev-parse", ref).trim();
  } catch {
    return null;
  }
};
try {
  git("cat-file", "-e", `${base}^{commit}`);
} catch {
  all(`base ${base} is not available`);
}

// On a pull request, HEAD is the merge commit and its first parent is the base branch tip.
const from = revParse("HEAD^1") === revParse(base) ? "HEAD^1" : base;
const changed = git("diff", "--name-only", "--no-renames", "-z", from, "HEAD")
  .split("\0")
  .filter(Boolean);
if (changed.length === 0) {
  all(`no changed files found against ${base}`);
}
const globalChange = changed.find((f) => GLOBAL.some((re) => re.test(f)));
if (globalChange) {
  all(`${globalChange} changed`);
}

const tracked = git("ls-files", "-z").split("\0").filter(Boolean);
const files = new Set(tracked.filter((f) => existsSync(path.join(root, f))));
const codeFiles = [...files].filter((f) => CODE.test(f));

const BTICK = String.fromCharCode(96);
const QUOTE = `["'${BTICK}]`;
const SPEC = new RegExp(
  `(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\brequire\\s*\\(\\s*|\\bimport\\s+|^\\s*\\/\\/\\/\\s*<reference\\s+path\\s*=\\s*|\\b(?:vi|jest)\\.(?:mock|doMock|importActual|importMock)\\s*\\(\\s*)${QUOTE}(?<spec>[^"'${BTICK}\\n]+)${QUOTE}`,
  "gmu"
);

const aliases = [];
const readAliases = (tj) => {
  try {
    const txt = readFileSync(path.join(root, tj), "utf8")
      .replace(LINE_COMMENT, "")
      .replace(BLOCK_COMMENT, "");
    const paths = JSON.parse(txt)?.compilerOptions?.paths ?? {};
    const dir = path.dirname(tj);
    for (const [k, targets] of Object.entries(paths)) {
      for (const t of targets) {
        aliases.push([
          k,
          path.posix.normalize(path.posix.join(dir === "." ? "" : dir, t)),
        ]);
      }
    }
  } catch {
    // A tsconfig that does not parse as JSON adds no aliases.
  }
};
for (const tj of tracked.filter((f) => TSCONFIG.test(f))) {
  readAliases(tj);
}
aliases.push(["@/", "src/"]);

// Workspace packages: "@scope/pkg" and "@scope/pkg/sub" resolve through the target package's
// package.json (exports map, then main/module, then src/index or index), so a change in one
// package reaches the tests of another package that import it.
const PACKAGE_JSON = /(?:^|\/)package\.json$/u;
const packages = new Map();
for (const pj of tracked.filter((f) => PACKAGE_JSON.test(f))) {
  try {
    const pkg = JSON.parse(readFileSync(path.join(root, pj), "utf8"));
    const dir = path.posix.dirname(pj);
    if (pkg.name) {
      packages.set(pkg.name, { dir: dir === "." ? "" : dir, pkg });
    }
  } catch {
    // A package.json that does not parse adds no package.
  }
}
const isRecord = (v) => Boolean(v) && typeof v === "object";

const firstTarget = (values) => {
  for (const x of values) {
    const t = exportTarget(x);
    if (t) {
      return t;
    }
  }
  return null;
};

const conditionTarget = (v) => {
  const keys = [
    "source",
    "import",
    "default",
    "require",
    "node",
    "browser",
    "types",
  ];
  const known = keys.filter((k) => k in v).map((k) => v[k]);
  return firstTarget([...known, ...Object.values(v)]);
};

const exportTarget = (v) => {
  if (typeof v === "string") {
    return v;
  }
  if (Array.isArray(v)) {
    return firstTarget(v);
  }
  return isRecord(v) ? conditionTarget(v) : null;
};

const findPackage = (spec) => {
  let hit = null;
  for (const name of packages.keys()) {
    const matches = spec === name || spec.startsWith(`${name}/`);
    if (matches && (!hit || name.length > hit.length)) {
      hit = name;
    }
  }
  return hit;
};

const wildcardTarget = (key, value, sub) => {
  const star = key.indexOf("*");
  if (star < 0) {
    return null;
  }
  const pre = key.slice(0, star);
  const post = key.slice(star + 1);
  const fits =
    sub.startsWith(pre) &&
    sub.endsWith(post) &&
    sub.length >= pre.length + post.length;
  if (!fits) {
    return null;
  }
  const t = exportTarget(value);
  return t
    ? t.replace("*", sub.slice(pre.length, sub.length - post.length))
    : null;
};

const wildcardTargets = (ex, sub) => {
  const out = [];
  for (const [k, v] of Object.entries(ex)) {
    const t = wildcardTarget(k, v, sub);
    if (t) {
      out.push(t);
    }
  }
  return out;
};

const exportsTargets = (ex, sub) => {
  const isObject = isRecord(ex) && !Array.isArray(ex);
  const subpathKeys =
    isObject && Object.keys(ex).some((k) => k.startsWith("."));
  if (subpathKeys && sub in ex) {
    const t = exportTarget(ex[sub]);
    return t ? [t] : [];
  }
  if (subpathKeys) {
    return wildcardTargets(ex, sub);
  }
  const t = sub === "." && ex ? exportTarget(ex) : null;
  return t ? [t] : [];
};

const fallbackTargets = (pkg, sub) => {
  if (sub !== ".") {
    return [sub, `src/${sub.slice(2)}`];
  }
  const fallbacks = [
    pkg.module,
    pkg.main,
    "src/index.ts",
    "index.ts",
    "src/index.js",
    "index.js",
  ];
  return fallbacks.filter((t) => typeof t === "string");
};

const workspaceTargets = (spec) => {
  const hit = findPackage(spec);
  if (!hit) {
    return [];
  }
  const { dir, pkg } = packages.get(hit);
  const sub = spec === hit ? "." : `./${spec.slice(hit.length + 1)}`;
  const targets = [
    ...exportsTargets(pkg.exports, sub),
    ...fallbackTargets(pkg, sub),
  ];
  return targets.map((t) => path.posix.normalize(path.posix.join(dir, t)));
};

const isFile = (p) =>
  files.has(p) && !statSync(path.join(root, p)).isDirectory();

const candidatesFor = (fromFile, spec) => {
  if (spec.startsWith(".")) {
    return [
      path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec)),
    ];
  }
  const cands = spec.startsWith("#") ? [] : workspaceTargets(spec);
  for (const [k, t] of aliases) {
    if (k.endsWith("/*") && spec.startsWith(k.slice(0, -1))) {
      cands.push(
        path.posix.join(t.replace(TRAILING_STAR, ""), spec.slice(k.length - 1))
      );
    } else if (k === spec) {
      cands.push(t.replace(TRAILING_STAR, ""));
    }
  }
  return cands;
};

const resolve = (fromFile, rawSpec) => {
  const spec = rawSpec.replace(QUERY_OR_HASH, "");
  for (const c of candidatesFor(fromFile, spec)) {
    for (const e of EXTS) {
      if (isFile(c + e)) {
        return c + e;
      }
    }
    const sw = c.replace(JS_EXTENSION, "");
    if (sw !== c) {
      for (const e of [".ts", ".tsx", ".mts"]) {
        if (files.has(sw + e)) {
          return sw + e;
        }
      }
    }
  }
  return null;
};

// reverse imports: module -> files that import it
const importers = new Map();
const importsOf = new Map();
const text = new Map();
const link = (map, key, value) => {
  if (!map.has(key)) {
    map.set(key, new Set());
  }
  map.get(key).add(value);
};
for (const f of codeFiles) {
  const src = readFileSync(path.join(root, f), "utf8");
  text.set(f, src);
  for (const m of src.matchAll(SPEC)) {
    const dep = resolve(f, m.groups.spec);
    if (dep && dep !== f) {
      link(importers, dep, f);
      link(importsOf, f, dep);
    }
  }
}

// Everything reachable from start by following edges.
const closure = (start, edges) => {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length > 0) {
    const x = stack.pop();
    for (const next of edges.get(x) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen;
};

const tests = codeFiles.filter((f) => TEST.test(f) && !exclude?.test(f));
const reaches = new Map(tests.map((t) => [t, closure(t, importsOf)]));

const escapeRegex = (s) => s.replace(REGEX_SPECIAL, "\\$&");
const BOUNDARY_BEFORE = `[\\s"'${BTICK}/(=,]`;
const BOUNDARY_AFTER = `[\\s"'${BTICK})?#:]`;
const named = (name) =>
  new RegExp(
    `(?:^|${BOUNDARY_BEFORE})(?:[\\w.@-]+/)*${escapeRegex(name)}(?:$|${BOUNDARY_AFTER})`,
    "mu"
  );

const selected = new Set();
for (const c of changed) {
  const dependents = closure(c, importers);
  for (const t of tests) {
    if (dependents.has(t)) {
      selected.add(t);
    }
  }
  const bn = path.posix.basename(c);
  const patterns = [named(c)];
  if (CODE.test(c) || (bn.length >= 4 && !GENERIC.has(bn))) {
    patterns.push(named(bn));
  }
  for (const t of tests) {
    if (selected.has(t)) {
      continue;
    }
    for (const m of reaches.get(t)) {
      const s = text.get(m) ?? "";
      if (patterns.some((re) => re.test(s))) {
        selected.add(t);
        break;
      }
    }
  }
}
// Tests that find their inputs by scanning directories (readdir, glob, a walk) never name the
// files they check, so a changed or new file there would not select them. Always run them on
// pull requests, including tests that reach a scanner through an imported helper.
const SCAN =
  /\b(?:readdirSync|readdir|opendirSync|opendir|globSync)\s*\(|\bimport\.meta\.glob\b|\bglob(?:Sync)?\s*\(\s*["'`]|from\s*["'](?:fast-glob|glob|tinyglobby|globby)["']|\bfs\.promises\.readdir\s*\(/u;
const scans = (t) =>
  [...reaches.get(t)].some((m) => SCAN.test(text.get(m) ?? ""));
for (const t of tests) {
  if (scans(t)) {
    selected.add(t);
  }
}
console.error(
  `affected: ${changed.length} changed file(s), ${selected.size} of ${tests.length} test file(s)`
);
for (const t of [...selected].sort((a, b) => a.localeCompare(b))) {
  console.log(t);
}
