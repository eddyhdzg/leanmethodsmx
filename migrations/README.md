# D1 migrations

SQL for the `leanmethodsmx` D1 database (`588df4bb-5601-4580-9945-24190dc24e39`).

- Generate from `src/server/schema.ts` with `pnpm db:generate`. Never edit an
  applied file.
- The production release applies pending files on every push to `main`, after
  a Time Travel bookmark and before traffic moves ([deploy.md](../docs/sop/deploy.md#migrations)).
  Never apply them by hand from a laptop.
- Production and every PR preview share this database, so a rename or a
  removal ships in its own later PR, after the code that stops reading the old
  shape is live.
- Tests apply the same files to a local D1 (`readD1Migrations`).

Brief 05 adds Better Auth's tables (`0000_auth`) and `pageviews`
(`0001_pageviews`); brief 04 adds `leads`.
