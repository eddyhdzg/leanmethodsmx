import { describe, expect, it } from "vitest";
import { leadDelivery, leadMessage, sendLead } from "./lead-mail";
import type { Lead } from "./schema";

const OPTIONAL_LABELS = /Teléfono|Empresa|Puesto|Ciudad|Mensaje|País/u;
const DASHES = /[–—]/u;

const REAL = {
  LEAD_RECIPIENT: "leads@example.com",
  LEAD_BCC: "bcc@example.com",
};

/** An EMAIL binding that keeps what it was asked to send. */
function fakeMailer(fail = false) {
  const sent: EmailMessageBuilder[] = [];
  const mailer: SendEmail = {
    send(message: EmailMessage | EmailMessageBuilder) {
      if (fail) {
        return Promise.reject(
          Object.assign(new Error("delivery failed"), {
            code: "E_DELIVERY_FAILED",
          })
        );
      }
      if ("subject" in message) {
        sent.push(message);
      }
      return Promise.resolve({ messageId: `test-${sent.length}` });
    },
  };
  return { mailer, sent };
}

const LEAD: Lead = {
  id: "lead-1",
  ts: "2026-11-29T16:00:00.000Z",
  name: "Ana López",
  email: "ana@example.com",
  phone: "+52 81 5555 0100",
  company: "Acme <Norte>",
  role: "Gerente de calidad",
  city: "Monterrey",
  program: "black-belt",
  message: "Hola,\nnos interesa un grupo de 12 personas.",
  page: "https://leanmethodsmx.eddyhdzg.workers.dev/contacto",
  locale: "es",
  country: "MX",
  deployEnv: "production",
  ipHash: "abc",
  notified: false,
  attempts: 0,
};

describe("leadDelivery", () => {
  const { mailer } = fakeMailer();

  it("mails the real inbox with the backup copy in production", () => {
    expect(
      leadDelivery({ DEPLOY_ENV: "production", EMAIL: mailer, ...REAL })
    ).toEqual({
      mode: "email",
      to: "leads@example.com",
      bcc: "bcc@example.com",
      mailer,
    });
  });

  it("only logs in production when no recipient is configured", () => {
    expect(leadDelivery({ DEPLOY_ENV: "production", EMAIL: mailer }).mode).toBe(
      "log"
    );
  });

  it("only logs when the EMAIL binding is off", () => {
    expect(leadDelivery({ DEPLOY_ENV: "production", ...REAL })).toEqual({
      mode: "log",
      reason: "EMAIL binding is off (CF_SEND_EMAIL)",
    });
  });

  it("sends a preview's lead to the test inbox, never the real ones", () => {
    const delivery = leadDelivery({
      DEPLOY_ENV: "preview",
      EMAIL: mailer,
      ...REAL,
      LEAD_TEST_RECIPIENT: "qa@example.com",
    });
    expect(delivery).toEqual({
      mode: "email",
      to: "qa@example.com",
      bcc: null,
      mailer,
    });
  });

  it("only logs a preview's lead when no test inbox is set", () => {
    // Even with the real inboxes present by mistake.
    expect(
      leadDelivery({ DEPLOY_ENV: "preview", EMAIL: mailer, ...REAL })
    ).toEqual({
      mode: "log",
      reason: "preview without LEAD_TEST_RECIPIENT",
    });
  });
});

describe("leadMessage", () => {
  const message = leadMessage(LEAD);

  it("names the program and the person in the subject", () => {
    expect(message.subject).toBe("Nuevo contacto: Black Belt · Ana López");
  });

  it("holds every field the visitor filled and the page", () => {
    for (const value of [
      "Nombre: Ana López",
      "Correo: ana@example.com",
      "Teléfono: +52 81 5555 0100",
      "Empresa: Acme <Norte>",
      "Puesto: Gerente de calidad",
      "Ciudad: Monterrey",
      "Programa: Black Belt",
      "Mensaje:\nHola,\nnos interesa un grupo de 12 personas.",
      "Página: https://leanmethodsmx.eddyhdzg.workers.dev/contacto",
      "País: MX",
    ]) {
      expect(message.text).toContain(value);
    }
  });

  it("escapes the visitor's text in the HTML copy", () => {
    expect(message.html).toContain("Acme &lt;Norte&gt;");
    expect(message.html).not.toContain("<Norte>");
  });

  it("leaves out the fields the visitor left empty", () => {
    const bare = leadMessage({
      ...LEAD,
      phone: null,
      company: null,
      role: null,
      city: null,
      message: null,
      country: null,
    });
    expect(bare.text).not.toMatch(OPTIONAL_LABELS);
    expect(bare.text).toContain("Programa: Black Belt");
  });

  it("keeps a program slug the form no longer lists", () => {
    expect(leadMessage({ ...LEAD, program: "retired" }).subject).toBe(
      "Nuevo contacto: retired · Ana López"
    );
  });

  it("ships no em or en dashes", () => {
    expect(`${message.subject}${message.text}${message.html}`).not.toMatch(
      DASHES
    );
  });
});

describe("sendLead", () => {
  it("sends from leads@, to the inbox, BCC the backup, Reply-To the visitor", async () => {
    const { mailer, sent } = fakeMailer();
    const outcome = await sendLead(
      { DEPLOY_ENV: "production", EMAIL: mailer, ...REAL },
      LEAD
    );
    expect(outcome).toBe("sent");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      from: { email: "leads@eddyhdzg.com", name: "Lean Methods México" },
      to: "leads@example.com",
      bcc: "bcc@example.com",
      replyTo: "ana@example.com",
      subject: "Nuevo contacto: Black Belt · Ana López",
    });
  });

  it("sends a preview's test lead without the backup copy", async () => {
    const { mailer, sent } = fakeMailer();
    await sendLead(
      {
        DEPLOY_ENV: "preview",
        EMAIL: mailer,
        ...REAL,
        LEAD_TEST_RECIPIENT: "qa@example.com",
      },
      LEAD
    );
    expect(sent[0]?.to).toBe("qa@example.com");
    expect(sent[0]).not.toHaveProperty("bcc");
  });

  it("reports a failed send instead of throwing", async () => {
    const { mailer } = fakeMailer(true);
    const outcome = await sendLead(
      { DEPLOY_ENV: "production", EMAIL: mailer, ...REAL },
      LEAD
    );
    expect(outcome).toBe("failed");
  });

  it("never sends from a preview without a test inbox", async () => {
    const { mailer, sent } = fakeMailer();
    const outcome = await sendLead(
      { DEPLOY_ENV: "preview", EMAIL: mailer, ...REAL },
      LEAD
    );
    expect(outcome).toBe("logged");
    expect(sent).toEqual([]);
  });
});
