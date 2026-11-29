import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";
import { checkHealth } from "./health";

const MISSING_DB = /DB must be a D1 binding/u;

describe("server env", () => {
  it("parses the bindings cloudflare.config.ts declares", () => {
    const parsed = parseServerEnv(env);
    expect(["production", "preview"]).toContain(parsed.DEPLOY_ENV);
    expect(typeof parsed.DB.prepare).toBe("function");
  });

  it("refuses an env without the D1 binding", () => {
    expect(() => parseServerEnv({ DEPLOY_ENV: "preview" })).toThrow(MISSING_DB);
  });

  it("refuses an unknown deploy environment", () => {
    expect(() =>
      parseServerEnv({ DEPLOY_ENV: "staging", DB: env.DB })
    ).toThrow();
  });
});

describe("checkHealth", () => {
  it("reaches D1 through Drizzle", async () => {
    const health = await checkHealth(parseServerEnv(env));
    expect(health.status).toBe("ok");
    expect(health.db).toBe("ok");
  });
});
