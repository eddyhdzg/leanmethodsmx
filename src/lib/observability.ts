/**
 * Workers Observability, in cloudflare.config.ts shape. `cf deploy` applies it
 * from the config, but `cf workers versions create` sends none, so every
 * release PATCHes it again (scripts/apply-observability.mjs) and fails unless
 * Cloudflare reads every value back. Logs keep every request, traces keep 10%,
 * Issues stays off (it would bill).
 *
 * cloudflare.config.ts and the script load this file through Node's type
 * stripping, so it imports nothing.
 */
export const OBSERVABILITY = {
  enabled: true,
  headSamplingRate: 1,
  issues: { enabled: false },
  logs: { enabled: true, headSamplingRate: 1, invocationLogs: true },
  traces: { enabled: true, headSamplingRate: 0.1 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The same block with the API's snake_case keys. */
export function apiSettings(value: unknown): unknown {
  if (!isRecord(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key.replace(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`),
      apiSettings(inner),
    ])
  );
}

function mismatches(want: unknown, got: unknown, path: string): string[] {
  if (isRecord(want)) {
    return Object.entries(want).flatMap(([key, inner]) =>
      mismatches(inner, isRecord(got) ? got[key] : undefined, `${path}.${key}`)
    );
  }
  if (got === undefined) {
    return [`${path} is missing, want ${JSON.stringify(want)}`];
  }
  return JSON.stringify(got) === JSON.stringify(want)
    ? []
    : [`${path} is ${JSON.stringify(got)}, want ${JSON.stringify(want)}`];
}

/** Every wanted value the read-back lacks or contradicts. Cloudflare may
 * leave out an Issues setting that is off, so an absent one counts as off. */
export function observabilityMismatches(want: unknown, got: unknown): string[] {
  const issues = isRecord(got) ? got.issues : undefined;
  const readBack =
    isRecord(got) && issues === undefined
      ? { ...got, issues: { enabled: false } }
      : got;
  return mismatches(want, readBack, "observability");
}
