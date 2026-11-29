import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { burst } from "../../test/auth-helpers";
import { limitFirst } from "./rate-limit";

/** A POST from `ip`, as Cloudflare hands it to the Worker. */
const from = (ip: string) =>
  new Request("http://localhost:4173/api/test", {
    method: "POST",
    headers: { "cf-connecting-ip": ip },
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("limitFirst", () => {
  it("answers the 11th call in a minute from one IP with 429, per route", async () => {
    // The real local binding, 10 a minute; routes no other test uses.
    const ip = "198.51.100.10";
    const statuses = await burst(11, () =>
      limitFirst(env.AUTH_RATE_LIMITER, from(ip), "limit-first", "production")
    );
    expect(statuses).toEqual([...Array.from({ length: 10 }, () => null), 429]);
    // The same IP on another route has a budget of its own.
    const other = await limitFirst(
      env.AUTH_RATE_LIMITER,
      from(ip),
      "limit-first-other",
      "production"
    );
    expect(other).toBeNull();
  });

  it("fails closed on production without the binding; a preview and pnpm dev go on", async () => {
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const ip = "198.51.100.11";
    // A deployed build: `pnpm dev` also runs as DEPLOY_ENV=production.
    vi.stubEnv("DEV", false);
    const missing = await limitFirst(undefined, from(ip), "x", "production");
    expect(missing?.status).toBe(503);
    expect(await missing?.json()).toEqual({
      error: "rate-limiter-unavailable",
    });
    expect(await limitFirst(undefined, from(ip), "x", "preview")).toBeNull();
    vi.stubEnv("DEV", true);
    expect(await limitFirst(undefined, from(ip), "x", "production")).toBeNull();
    // Loud every time, never silent.
    expect(logged).toHaveBeenCalledTimes(3);
    expect(logged).toHaveBeenCalledWith("rate limiter missing", "x");
  });

  it("logs a limiter that throws and lets the request on", async () => {
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const throwing = { limit: () => Promise.reject(new Error("down")) };
    vi.stubEnv("DEV", false);
    const answer = await limitFirst(
      throwing,
      from("198.51.100.12"),
      "x",
      "production"
    );
    expect(answer).toBeNull();
    expect(logged).toHaveBeenCalledWith(
      "rate limiter failed",
      "x",
      "Error: down"
    );
  });
});
