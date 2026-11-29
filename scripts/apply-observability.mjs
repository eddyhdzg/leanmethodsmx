#!/usr/bin/env node
// Re-apply the Worker's observability settings after a release, then fail
// unless Cloudflare reads every value back. `cf workers versions create`
// sends none, so without this a release keeps whatever the Worker last had.
// CI only: `node scripts/apply-observability.mjs leanmethodsmx`.

import {
  apiSettings,
  OBSERVABILITY,
  observabilityMismatches,
} from "../src/lib/observability.ts";

// The account cloudflare.config.ts pins. The API is called directly here, so
// the CLI's own account check does not protect it.
const PINNED_ACCOUNT = "109e7b284e1891b3a16c1a649f5f3143";

const [worker] = process.argv.slice(2);
const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (worker !== "leanmethodsmx" || !token || account !== PINNED_ACCOUNT) {
  console.error(
    "usage: apply-observability.mjs leanmethodsmx, with CLOUDFLARE_API_TOKEN and the pinned CLOUDFLARE_ACCOUNT_ID"
  );
  process.exit(1);
}

const url = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${worker}/script-settings`;

async function settings(method, body) {
  const res = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success !== true) {
    // Status and API errors only: never the token.
    console.error(
      `script-settings ${method}: HTTP ${res.status} ${JSON.stringify(json?.errors ?? null)}`
    );
    process.exit(1);
  }
  return json.result?.observability;
}

const want = apiSettings(OBSERVABILITY);
await settings("PATCH", { observability: want });
const got = await settings("GET");
const problems = observabilityMismatches(want, got);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`observability applied and read back: ${JSON.stringify(got)}`);
