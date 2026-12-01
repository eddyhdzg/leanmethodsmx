#!/usr/bin/env bash
# The SOP as a script. Run it before saying anything is done: `pnpm sop`.
#
# It asserts COUNTS, not only exit codes. A suite that silently stops
# collecting (a bad glob, a project that vanished) still exits 0, and "all
# green" then means "nothing ran". The floors below were measured; move them
# in the same commit that adds tests or pages.
set -uo pipefail
cd "$(dirname "$0")/.."

WANT_WORKER=164 # vitest project "worker": workerd + local D1
WANT_UNIT=396   # vitest project "unit", in EACH of the three time zones
WANT_PAGES=30   # the public pages (content/sources.json), Spanish and English

# The build is production's: English on (FEATURE_EN), unless the caller sets
# FEATURE_EN itself (empty: the Spanish site alone, 15 pages). The tests
# compile Paraglide with English off, as vitest.config.ts defines it.
BUILD_EN="${FEATURE_EN-true}"
if [[ "$BUILD_EN" != "1" && "$BUILD_EN" != "true" ]]; then
  WANT_PAGES=15
fi

PASS=0
FAIL=0
ok() { printf '  \033[32m✓\033[0m %s\n' "$1"; PASS=$((PASS + 1)); }
bad() { printf '  \033[31m✗\033[0m %s\n' "$1"; FAIL=$((FAIL + 1)); }
head_() { printf '\n\033[1m%s\033[0m\n' "$1"; }
strip() { sed -E $'s/\033\\[[0-9;]*m//g'; }

gate() {
  local name="$1"
  shift
  if "$@" >/dev/null 2>&1; then ok "$name"; else bad "$name: \`$*\` failed"; fi
}

head_ "1. Types and lint"
gate "typecheck" pnpm typecheck
gate "lint (Biome + Ultracite)" pnpm lint
gate "lint:ox (oxlint + @shadcn/lint)" pnpm lint:ox
gate "knip" pnpm knip
gate "react-doctor" pnpm react-doctor

head_ "2. Tests, counted"
FEATURE_EN= pnpm i18n >/dev/null 2>&1
WORKER_OUT=$(pnpm exec vitest run --project worker 2>&1 | strip)
WORKER_N=$(grep -oE 'Tests +[0-9]+ passed' <<<"$WORKER_OUT" | grep -oE '[0-9]+' | head -1)
# Only vitest's summary lines: the RUN line prints the project path.
FAILED='(Test Files|Tests) +([0-9]+ passed \| )?[0-9]+ failed'
if grep -qE "$FAILED" <<<"$WORKER_OUT"; then
  bad "worker tests failed"
elif [[ "${WORKER_N:-0}" -ge "$WANT_WORKER" ]]; then
  ok "worker: $WORKER_N tests (workerd, local D1)"
else
  bad "worker: ${WORKER_N:-none}, expected >= $WANT_WORKER"
fi

for tz in UTC America/Chicago Australia/Sydney; do
  UNIT_OUT=$(TZ=$tz pnpm exec vitest run --project unit 2>&1 | strip)
  UNIT_N=$(grep -oE 'Tests +[0-9]+ passed' <<<"$UNIT_OUT" | grep -oE '[0-9]+' | head -1)
  if grep -qE "$FAILED" <<<"$UNIT_OUT"; then
    bad "unit ($tz): tests failed"
  elif [[ "${UNIT_N:-0}" -ge "$WANT_UNIT" ]]; then
    ok "unit ($tz): $UNIT_N tests"
  else
    bad "unit ($tz): ${UNIT_N:-none}, expected >= $WANT_UNIT"
  fi
done

head_ "3. Build and prerender"
if FEATURE_EN="$BUILD_EN" pnpm build >/dev/null 2>&1; then
  ok "build"
  PAGES=$(find .cloudflare/output/v1/workers/default/assets -name '*.html' | wc -l | tr -d ' ')
  if [[ "$PAGES" -ge "$WANT_PAGES" ]]; then
    ok "prerendered: $PAGES page(s)"
  else
    bad "prerendered: $PAGES page(s), expected >= $WANT_PAGES"
  fi
  # Titles, canonicals, OG cards, sitemap, robots, llms.txt and the JS budget.
  gate "SEO and agent files (check-seo)" env FEATURE_EN="$BUILD_EN" node scripts/check-seo.ts
else
  bad "build failed"
fi

head_ "4. Hygiene"
if diff <(sed -E 's/=.*/=/' .env.local 2>/dev/null) .env.example >/dev/null 2>&1; then
  ok ".env.local and .env.example match line for line"
elif [[ ! -f .env.local ]]; then
  printf '  \033[33m-\033[0m no .env.local (cp .env.example .env.local)\n'
else
  # Line numbers only: a .env.local value never prints.
  bad ".env.local and .env.example differ beyond values (lines: $(diff <(sed -E 's/=.*/=/' .env.local) .env.example | grep -oE '^[0-9,]+[acd][0-9,]+' | tr '\n' ' '))"
fi
if git ls-files --error-unmatch .env.local >/dev/null 2>&1; then
  bad ".env.local is tracked"
else
  ok ".env.local is not tracked"
fi

printf '\n'
if [[ "$FAIL" -eq 0 ]]; then
  printf '\033[32mSOP PASSED: %s checks\033[0m\n' "$PASS"
  exit 0
fi
printf '\033[31mSOP FAILED: %s of %s checks\033[0m\n' "$FAIL" "$((PASS + FAIL))"
exit 1
