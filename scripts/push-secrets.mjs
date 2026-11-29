#!/usr/bin/env node
// The Worker's secrets, from CI only (values come from the step env, which
// GitHub fills from repository secrets). Never run from a laptop.
//
//   node scripts/push-secrets.mjs leanmethodsmx-pr-<n>
//     PUTs each secret onto a PR preview, right after its deploy. A preview
//     declares no secrets, so a deploy drops them and this puts them back.
//
//   node scripts/push-secrets.mjs --file <path>
//     Writes them as JSON (mode 0600) for `--secrets-file`, so a production
//     version is uploaded WITH its secrets: the first deploy that declares one
//     already has it, and no PUT ever bypasses the canary.
//
// Empty values are skipped. A value never reaches argv (`ps`) or the log.

import { writeFileSync } from "node:fs";

// Every repository secret that belongs on the Worker. A production deploy
// uploads only the ones cloudflare.config.ts declares (`--secrets-file` drops
// the rest), so a brief that starts using one only declares it there.
const WORKER_SECRETS = [
  "TURNSTILE_SECRET_KEY",
  "BETTER_AUTH_SECRET",
  "CF_ANALYTICS_API_TOKEN",
  // The /admin allowlist: a secret so no address reaches the repo or a log.
  "ADMIN_EMAILS",
];

const present = WORKER_SECRETS.filter((name) => process.env[name]);
const skipped = WORKER_SECRETS.filter((name) => !process.env[name]);

const [target, path] = process.argv.slice(2);

if (target === "--file" && path) {
  const secrets = Object.fromEntries(
    present.map((name) => [name, process.env[name]])
  );
  writeFileSync(path, JSON.stringify(secrets), { mode: 0o600 });
  console.log(`wrote ${present.length} secret(s): ${present.join(", ")}`);
} else if (/^leanmethodsmx-pr-[1-9]\d*$/u.test(target ?? "")) {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  // The account cloudflare.config.ts pins: this calls the API directly, so
  // the CLI's own account check does not protect it.
  if (account !== "109e7b284e1891b3a16c1a649f5f3143") {
    console.error("CLOUDFLARE_ACCOUNT_ID is not the pinned account");
    process.exit(1);
  }
  if (!(token && account)) {
    console.error(
      "CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required"
    );
    process.exit(1);
  }
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${encodeURIComponent(target)}/secrets`;
  for (const name of present) {
    // One write at a time; the first rejection stops the rest.
    const res = await fetch(endpoint, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name,
        text: process.env[name],
        type: "secret_text",
      }),
    });
    if (!res.ok) {
      // The body names the error, never the value.
      console.error(`${name}: HTTP ${res.status} ${await res.text()}`);
      process.exit(1);
    }
  }
  console.log(`synced ${present.length} secret(s) to ${target}`);
} else {
  // Production is never a PUT target: a secret PUT deploys at 100%.
  console.error(
    "usage: push-secrets.mjs leanmethodsmx-pr-<n> | push-secrets.mjs --file <path>"
  );
  process.exit(1);
}
if (skipped.length > 0) {
  console.log(`skipped (empty): ${skipped.join(", ")}`);
}
