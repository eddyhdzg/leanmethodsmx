#!/usr/bin/env node
/**
 * Delete every `leanmethodsmx-pr-<n>` Worker whose PR is closed or merged.
 *
 * The teardown job only knows the PR that just closed. A preview orphaned any
 * other way (a cancelled run, a teardown that never started) would sit on the
 * account forever, so every close re-checks the whole set.
 *
 * Only names matching `leanmethodsmx-pr-<digits>` are ever touched: the
 * production Worker and every other script on the account cannot match.
 * A PR whose state cannot be read is KEPT (eddyhdzg deleted two open PRs'
 * previews when a missing permission made every lookup fail, 2026-09-23).
 */

import { execFileSync } from "node:child_process";

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const PREVIEW_NAME = /^leanmethodsmx-pr-(?<number>\d+)$/u;

// The account cloudflare.config.ts pins: this calls the API directly, so the
// CLI's own account check does not protect it.
if (ACCOUNT_ID !== "109e7b284e1891b3a16c1a649f5f3143") {
  console.error("CLOUDFLARE_ACCOUNT_ID is not the pinned account");
  process.exit(1);
}
if (!(ACCOUNT_ID && API_TOKEN)) {
  console.error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required");
  process.exit(1);
}

const SCRIPTS_URL = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/workers/scripts`;
const AUTH = { authorization: `Bearer ${API_TOKEN}` };

function prState(number) {
  try {
    return execFileSync(
      "gh",
      ["pr", "view", number, "--json", "state", "--jq", ".state"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    ).trim();
  } catch (error) {
    console.log(
      `::warning::could not read PR ${number}: ${error instanceof Error ? error.message : error}`
    );
    return "UNKNOWN";
  }
}

const res = await fetch(SCRIPTS_URL, { headers: AUTH });
const body = await res.json();
if (!body.success) {
  console.error(`listing Workers failed: ${JSON.stringify(body.errors)}`);
  process.exit(1);
}

let removed = 0;
for (const { id: name } of body.result) {
  const number = PREVIEW_NAME.exec(name)?.groups?.number;
  if (!number) {
    continue;
  }
  const state = prState(number);
  if (state !== "CLOSED" && state !== "MERGED") {
    console.log(`keep   ${name} (PR ${state})`);
    continue;
  }
  const del = await fetch(`${SCRIPTS_URL}/${name}?force=true`, {
    method: "DELETE",
    headers: AUTH,
  });
  // Report rather than throw: one stubborn Worker must not stop the rest.
  console.log(
    `${del.ok ? "delete" : "FAILED"} ${name} (PR ${state}, HTTP ${del.status})`
  );
  removed += del.ok ? 1 : 0;
}
console.log(`${removed} orphaned preview Worker(s) removed`);
