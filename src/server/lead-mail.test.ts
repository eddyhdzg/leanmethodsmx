import { describe, expect, it } from "vitest";
import { leadDelivery } from "./lead-mail";

const REAL = {
  LEAD_RECIPIENT: "leads@example.com",
  LEAD_BCC: "bcc@example.com",
};

describe("leadDelivery", () => {
  it("mails the real inbox with the backup copy in production", () => {
    expect(leadDelivery({ DEPLOY_ENV: "production", ...REAL })).toEqual({
      mode: "email",
      to: "leads@example.com",
      bcc: "bcc@example.com",
    });
  });

  it("only logs in production when no recipient is configured", () => {
    expect(leadDelivery({ DEPLOY_ENV: "production" }).mode).toBe("log");
  });

  it("sends a preview's lead to the test inbox, never the real ones", () => {
    const delivery = leadDelivery({
      DEPLOY_ENV: "preview",
      ...REAL,
      LEAD_TEST_RECIPIENT: "qa@example.com",
    });
    expect(delivery).toEqual({
      mode: "email",
      to: "qa@example.com",
      bcc: null,
    });
  });

  it("only logs a preview's lead when no test inbox is set", () => {
    // Even with the real inboxes present by mistake.
    expect(leadDelivery({ DEPLOY_ENV: "preview", ...REAL })).toEqual({
      mode: "log",
      reason: "preview without LEAD_TEST_RECIPIENT",
    });
  });
});
