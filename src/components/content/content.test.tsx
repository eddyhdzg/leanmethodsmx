import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@/content/markdown";
import { readContent } from "@/content/read-content";
import type { Cohort, Program, Testimonial } from "@/content/schema";
import { dayAndMonth, initials } from "@/lib/format";
import { beltPhotoAlt, photoSlug } from "./belt-photo";
import { UpcomingCohorts } from "./cohorts";
import { ContactDetails } from "./contact-details";
import { Markdown } from "./markdown";
import { ProgramFacts } from "./program-facts";
import { Testimonials } from "./testimonials";
import { TrainingPage } from "./training-page";

// Rendered as the build prerenders them: Spanish, no PUBLIC_CONTACT
// (vitest.config.ts), so no WhatsApp link beside the call to action.
const html = (node: React.ReactNode) => renderToStaticMarkup(node);

const DL_CLASS = /^<dl class="(?<names>[^"]*)"/u;
/** A testimonial's card, marked as the Sheet's Spanish. */
const SPANISH_FIGURE = /<figure class="[^"]*" lang="es-MX">/u;
/** A fact's row: a div spanning both columns, on the list's own grid. */
const SUBGRID_ROW = /<div class="[^"]*\bgrid-cols-subgrid\b[^"]*"><dt/gu;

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

  it("marks the Sheet's own words as Spanish, on English pages too", () => {
    const out = html(
      <UpcomingCohorts
        cohorts={[{ ...cohort, format: "Abierto al público" }]}
        programs={[greenBelt]}
      />
    );
    expect(out).toContain(
      'En línea<span lang="es-MX"> · Abierto al público</span>'
    );
  });
});

describe("dayAndMonth", () => {
  // tz-test.sh runs this under UTC, Chicago and Sydney: a calendar day.
  it("reads a calendar day's day and month name, as the date tile shows them", () => {
    expect(dayAndMonth("2027-01-05")).toEqual({ day: "5", month: "enero" });
    expect(dayAndMonth("2027-12-31")).toEqual({
      day: "31",
      month: "diciembre",
    });
  });
});

describe("Próximos entrenamientos on /entrenamiento", () => {
  const content = readContent();
  const page = content.pages.find(
    (p) => p.id === "entrenamiento" && p.locale === "es"
  );
  const picture = {
    sources: { avif: "/assets/heroe.avif 390w" },
    img: { src: "/assets/heroe.webp", w: 390, h: 260 },
  };
  const render = (cohorts: Cohort[]) =>
    page
      ? html(
          <TrainingPage
            data={{
              page,
              programs: content.programs,
              cohorts,
              matrix: content.matrix,
              stats: content.stats.entrenamiento ?? [],
              testimonials: [],
              trail: [],
            }}
            hero={{ phone: picture, wide: picture }}
          />
        )
      : "";

  it("dates the next cohort on a tile and sends Regístrate to its program's form", () => {
    const out = render([cohort]);
    expect(out).toContain(">15</span>");
    expect(out).toContain(">enero</span>");
    expect(out).toContain("Del 15 de enero de 2027 al 14 de mayo de 2027");
    expect(out).toContain(
      'href="/entrenamiento/green-belt#solicitud-de-informacion"'
    );
    expect(out).toContain("Regístrate");
    expect(out).not.toContain("Próximas fechas: contáctanos");
  });

  it("with none announced, asks the visitor to get in touch", () => {
    const out = render([]);
    expect(out).toContain("Próximas fechas: contáctanos");
    expect(out).not.toContain("Regístrate");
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

  it("is a card in two columns, each fact's name before its value", () => {
    const out = html(<ProgramFacts program={greenBelt} />);
    expect(DL_CLASS.exec(out)?.groups?.names?.split(" ")).toEqual(
      expect.arrayContaining(["bg-card", "shadow-xl", "grid-cols-[auto_1fr]"])
    );
    // A row per fact, the modules included.
    expect(out.match(SUBGRID_ROW)).toHaveLength(3);
    expect(out).toContain(
      '<dt class="text-muted-foreground">Módulos</dt><dd class="text-lg font-semibold">4</dd>'
    );
    expect(out.indexOf("Duración")).toBeLessThan(out.indexOf("54 horas"));
  });
});

describe("the belt photos", () => {
  const program = (slug: string, name: string): Program => ({
    ...greenBelt,
    slug,
    name,
  });
  const programs = [
    program("black-belt", "Black Belt"),
    program("upgrade-black-belt", "Upgrade a Black Belt"),
  ];

  it("show each belt its own, and the upgrade the Black Belt's", () => {
    expect(photoSlug("green-belt")).toBe("green-belt");
    expect(photoSlug("upgrade-black-belt")).toBe("black-belt");
  });

  it("name the belt printed on the photo, in the text's language", () => {
    expect(beltPhotoAlt(programs, "upgrade-black-belt", "es")).toBe(
      "Participantes en un salón de entrenamiento, bajo el letrero Black Belt"
    );
    expect(beltPhotoAlt(programs, "black-belt", "en")).toBe(
      "Participants in a training room, under a Black Belt banner"
    );
  });

  it("leave a photo decorative when the data lacks its belt", () => {
    expect(beltPhotoAlt([], "green-belt", "es")).toBe("");
  });
});

describe("Testimonials", () => {
  it("renders nothing, not even a heading, without approved rows", () => {
    expect(html(<Testimonials items={[]} />)).toBe("");
    expect(html(<Testimonials items={[]} limit={3} more />)).toBe("");
  });

  it("marks each quote as Spanish, as the Sheet writes it", () => {
    const out = html(<Testimonials items={[testimonial]} />);
    expect(out).toContain('<figure class="');
    expect(out).toMatch(SPANISH_FIGURE);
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
          phone: "+52 81 0000 0000",
          address: [
            "Calle Ejemplo 100",
            "Monterrey, Nuevo León 64000",
            "México",
          ],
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
