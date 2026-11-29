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
- Tests apply the same files to a local D1 (`readD1Migrations`);
  `pnpm db:migrate:local` applies them to the local D1 of `pnpm dev` and
  `pnpm preview`.
- A preview binds this database but never migrates it: a PR's new table
  exists only once the release applies it.

| File | Adds |
| ---- | ---- |
| `0000_auth.sql` | Better Auth's `user`, `session`, `account`, `verification` (brief 05) |
| `0001_pageviews.sql` | `pageviews`, the first-party beacon (brief 05) |
| `0002_leads.sql` | `leads`, one row per contact form inquiry, and `rate_limits`, the strict counter behind `limitFirst` (brief 04) |
