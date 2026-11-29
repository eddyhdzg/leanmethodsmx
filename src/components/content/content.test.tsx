import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@/content/markdown";
import type { Cohort, Program, Testimonial } from "@/content/schema";
import { initials } from "@/lib/format";
import { UpcomingCohorts } from "./cohorts";
import { ContactDetails } from "./contact-details";
import { Markdown } from "./markdown";
import { ProgramFacts } from "./program-facts";
import { Testimonials } from "./testimonials";

// Rendered as the build prerenders them: Spanish, no PUBLIC_CONTACT
// (vitest.config.ts), so no WhatsApp link beside the call to action.
const html = (node: React.ReactNode) => renderToStaticMarkup(node);

const greenBelt: Program = {
  slug: "green-belt",
  name: "Green Belt",
  hours: 54,
  modalities: ["online"],
  modules: 4,
  summary: "Proyectos de mejora.",
};

const cohort: Cohort = {
  program: "green-belt",
  start: "2027-01-15",
  end: "2027-05-14",
  city: null,
  modality: "online",
  hours: null,
  format: null,
  status: "abierta",
};

const testimonial: Testimonial = {
  name: "Ana María López",
  role: "Gerente de calidad",
  company: "Empresa Ejemplo",
  text: "El proyecto nos ahorró meses.",
  photo: null,
};

describe("UpcomingCohorts", () => {
  it("with no upcoming dates, sends the visitor to /contacto", () => {
    const out = html(<UpcomingCohorts cohorts={[]} />);
    expect(out).toContain('href="/contacto"');
    expect(out).toContain("Próximas fechas: contáctanos");
  });

  it("lists a cohort's dates and modality instead", () => {
    const out = html(
      <UpcomingCohorts cohorts={[cohort]} programs={[greenBelt]} />
    );
    expect(out).toContain("Del 15 de enero de 2027 al 14 de mayo de 2027");
    expect(out).toContain("En línea");
    expect(out).toContain('href="/entrenamiento/green-belt"');
    expect(out).not.toContain("contáctanos");
  });
});

describe("ProgramFacts", () => {
  it("shows the hours and the modality from the Sheet", () => {
    const out = html(<ProgramFacts program={greenBelt} />);
    expect(out).toContain("54 horas");
    expect(out).toContain("En línea");
  });

  it("joins several modalities in one sentence", () => {
    const out = html(
      <ProgramFacts
        program={{ ...greenBelt, modalities: ["in-person", "online"] }}
      />
    );
    expect(out).toContain("Presencial o en línea");
  });
});

describe("Testimonials", () => {
  it("renders nothing, not even a heading, without approved rows", () => {
    expect(html(<Testimonials items={[]} />)).toBe("");
    expect(html(<Testimonials items={[]} limit={3} more />)).toBe("");
  });

  it("anchors the full section at #casos-de-exito", () => {
    const out = html(<Testimonials items={[testimonial]} />);
    expect(out).toContain('id="casos-de-exito"');
    expect(out).toContain("El proyecto nos ahorró meses.");
    expect(out).toContain("Gerente de calidad, Empresa Ejemplo");
    expect(out).toContain(">AL<");
  });

  it("highlights three on the home page and links to the rest", () => {
    const four = [1, 2, 3, 4].map((n) => ({ ...testimonial, text: `T${n}` }));
    const out = html(<Testimonials items={four} limit={3} more />);
    expect(out.match(/<figure/gu)).toHaveLength(3);
    expect(out).toContain('href="/quienes-somos#casos-de-exito"');
    expect(out).not.toContain('id="casos-de-exito"');
  });

  it("takes initials from the first and last name", () => {
    expect(initials("Ana María López")).toBe("AL");
    expect(initials("Alberto")).toBe("A");
  });
});

describe("ContactDetails", () => {
  it("links email, phone and WhatsApp and prints the address", () => {
    const out = html(
      <ContactDetails
        contact={{
          email: "contacto@example.com",
          telephone: "+52-81-0000-0000",
          address: {
            streetAddress: "Calle Ejemplo 100",
            addressLocality: "Monterrey",
            addressRegion: "Nuevo León",
            postalCode: "64000",
            addressCountry: "MX",
          },
        }}
      />
    );
    expect(out).toContain('href="mailto:contacto@example.com"');
    expect(out).toContain('href="tel:+528100000000"');
    expect(out).toContain('href="https://wa.me/528100000000"');
    expect(out).toContain("+52 81 0000 0000");
    expect(out).toContain("Monterrey, Nuevo León 64000");
  });
});

describe("Markdown", () => {
  it("anchors headings and links site pages in the page's language", () => {
    const { blocks } = parseMarkdown(
      "## Mensaje del director\n\nVer [programas](/entrenamiento) y [LMG](https://www.leanmethods.com)."
    );
    const out = html(<Markdown blocks={blocks} />);
    expect(out).toContain('<h2 class="');
    expect(out).toContain('id="mensaje-del-director"');
    expect(out).toContain('href="/entrenamiento"');
    expect(out).toContain('href="https://www.leanmethods.com"');
  });
});
