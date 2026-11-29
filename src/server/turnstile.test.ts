import { describe, expect, it } from "vitest";
import { verifyTurnstile } from "./turnstile";

const CHECK = {
  token: "a-real-token",
  secret: "the-secret",
  remoteIp: "203.0.113.9",
  hostname: "leanmethodsmx.eddyhdzg.workers.dev",
  action: "lead",
};

/** A siteverify stand-in that answers `body` and records the request. */
function siteverify(body: unknown, status = 200) {
  const calls: URLSearchParams[] = [];
  const fetcher: typeof fetch = async (_input, init) => {
    calls.push(new URLSearchParams(String(init?.body ?? "")));
    return await Promise.resolve(Response.json(body, { status }));
  };
  return { calls, fetcher };
}

const PASS = {
  success: true,
  hostname: CHECK.hostname,
  action: "lead",
  "error-codes": [],
};

describe("verifyTurnstile", () => {
  it("passes a token siteverify accepts for this action and host", async () => {
    const { calls, fetcher } = siteverify(PASS);
    expect(await verifyTurnstile({ ...CHECK, fetcher })).toEqual({
      success: true,
    });
    expect(calls[0]?.get("secret")).toBe("the-secret");
    expect(calls[0]?.get("response")).toBe("a-real-token");
    expect(calls[0]?.get("remoteip")).toBe("203.0.113.9");
  });

  it("refuses a missing token without calling siteverify", async () => {
    const { calls, fetcher } = siteverify(PASS);
    const result = await verifyTurnstile({
      ...CHECK,
      token: undefined,
      fetcher,
    });
    expect(result.success).toBe(false);
    expect(calls).toEqual([]);
  });

  it("refuses what siteverify rejects", async () => {
    const { fetcher } = siteverify({
      success: false,
      "error-codes": ["timeout-or-duplicate"],
    });
    expect(await verifyTurnstile({ ...CHECK, fetcher })).toEqual({
      success: false,
      reason: "timeout-or-duplicate",
    });
  });

  it("refuses a token minted for another action or host", async () => {
    const other = siteverify({ ...PASS, action: "login" });
    expect(await verifyTurnstile({ ...CHECK, fetcher: other.fetcher })).toEqual(
      { success: false, reason: "action-mismatch" }
    );
    const elsewhere = siteverify({ ...PASS, hostname: "elsewhere.example" });
    expect(
      await verifyTurnstile({ ...CHECK, fetcher: elsewhere.fetcher })
    ).toEqual({ success: false, reason: "hostname-mismatch" });
    // Cloudflare's always-pass test secret answers like this.
    const dummy = siteverify({ success: true, hostname: "example.com" });
    expect(
      (await verifyTurnstile({ ...CHECK, fetcher: dummy.fetcher })).success
    ).toBe(false);
  });

  it("fails closed when siteverify errors or cannot be reached", async () => {
    const down = siteverify({ error: "down" }, 503);
    expect(
      (await verifyTurnstile({ ...CHECK, fetcher: down.fetcher })).success
    ).toBe(false);
    const unreachable: typeof fetch = () =>
      Promise.reject(new TypeError("network"));
    expect(
      (await verifyTurnstile({ ...CHECK, fetcher: unreachable })).success
    ).toBe(false);
  });
});
