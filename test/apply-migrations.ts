import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { z } from "zod";

// Runs inside workerd before each worker test file: the local D1 gets every
// migration in migrations/. `applyD1Migrations` skips ones already applied.
const migrations = z
  .array(z.object({ name: z.string(), queries: z.array(z.string()) }))
  .parse(Reflect.get(env, "TEST_MIGRATIONS"));

await applyD1Migrations(env.DB, migrations);
