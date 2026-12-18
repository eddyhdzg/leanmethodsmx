#!/usr/bin/env bash
# Runs Lean Methods Mexico's unit tests for CI (.github/workflows/ci.yml, job "unit tests").
#
# A pull request runs only the test files its change can affect (scripts/ci-affected-tests.mjs, compared with the
# base branch: HEAD^1 of the PR's merge commit): the Worker project and the Node project under three time zones,
# as `pnpm test` does. A push to main runs every unit test, and so does a pull request for which the selector
# answers ALL (no base, or a change to dependencies, config, migrations or setup files). Playwright e2e specs are
# not unit tests and are left out of the selection.
set -euo pipefail
pnpm i18n

full() { pnpm exec vitest run --project worker && bash scripts/tz-test.sh; }
if [ "${GITHUB_EVENT_NAME:-}" != pull_request ]; then full; exit; fi
# Fail closed: if the selector fails or prints nothing, run every unit test.
if ! out=$(node scripts/ci-affected-tests.mjs "${AFFECTED_BASE:-HEAD^1}" --exclude '^e2e/') || [ -z "${out//[[:space:]]/}" ]; then
  echo "The affected-test selector failed or printed nothing, so every unit test runs."
  full
  exit
fi
mapfile -t picked <<< "$out"
if [ "${picked[0]:-}" = ALL ]; then full; exit; fi
files=()
for f in "${picked[@]}"; do [ -n "$f" ] && files+=("$f"); done
if [ "${#files[@]}" -eq 0 ]; then
  echo "No unit test file is affected by this pull request."
  exit 0
fi
echo "Running ${#files[@]} affected unit test file(s):"
printf '  %s\n' "${files[@]}"
pnpm exec vitest run --project worker --passWithNoTests "${files[@]}"
bash scripts/tz-test.sh --passWithNoTests "${files[@]}"
