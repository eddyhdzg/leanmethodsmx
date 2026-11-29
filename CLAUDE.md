@AGENTS.md

## Claude Code

- Before saying a task is done, run `pnpm sop` and read its verdict; a gate
  that did not run is not a pass.
- Local checks are targeted and wrapped in `timeout`. The full suite runs in
  GitHub CI.
- Peer review before a PR: a second Claude Code session reviews the diff, and
  its findings are fixed before `gh pr create`.
