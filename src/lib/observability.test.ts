import { describe, expect, it } from "vitest";
import {
  apiSettings,
  OBSERVABILITY,
  observabilityMismatches,
} from "./observability";

const WANT = apiSettings(OBSERVABILITY);

describe("observability settings", () => {
  it("speak the API's snake_case", () => {
    expect(WANT).toEqual({
      enabled: true,
      head_sampling_rate: 1,
      issues: { enabled: false },
      logs: { enabled: true, head_sampling_rate: 1, invocation_logs: true },
      traces: { enabled: true, head_sampling_rate: 0.1 },
    });
  });

  it("accept a read-back that matches, with Issues left out", () => {
    const readBack = {
      enabled: true,
      head_sampling_rate: 1,
      logs: { enabled: true, head_sampling_rate: 1, invocation_logs: true },
      traces: { enabled: true, head_sampling_rate: 0.1 },
    };
    expect(observabilityMismatches(WANT, readBack)).toEqual([]);
  });

  it("name every value Cloudflare changed or dropped", () => {
    const got = {
      enabled: true,
      head_sampling_rate: 1,
      logs: { enabled: true, head_sampling_rate: 1 },
      traces: { enabled: true, head_sampling_rate: 1 },
    };
    expect(observabilityMismatches(WANT, got)).toEqual([
      "observability.logs.invocation_logs is missing, want true",
      "observability.traces.head_sampling_rate is 1, want 0.1",
    ]);
  });
});
