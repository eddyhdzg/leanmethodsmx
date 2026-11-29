#!/usr/bin/env bash
# Run the unit tests (plain Node, not workerd) under three host zones: UTC (the
# Worker and CI), America/Chicago (Eddy) and Australia/Sydney (east of UTC,
# with its own DST). Date code that reads the host's day passes in one zone and
# fails in another. Extra args go to vitest (`bash scripts/tz-test.sh -t cohort`).
# Workers always run in UTC, so only the Node "unit" project is looped.
set -euo pipefail
for tz in UTC America/Chicago Australia/Sydney; do
  echo "TZ=$tz"
  TZ=$tz pnpm exec vitest run --project unit "$@"
done
