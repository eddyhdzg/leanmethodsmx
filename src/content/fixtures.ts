// With its extension: vite.config.ts loads this file (read-content.ts).
import { CohortSchema, PageSchema, ProgramSchema } from "./schema.ts";

/**
 * One record of each content type, parsed at import so an invalid fixture
 * fails the build and the tests. Briefs 03 and 06 build against these until
 * brief 02 replaces them with `content/**` and the Sheet.
 *
 * Copy comes from the current leanmethods.com.mx pages (home and
 * green-belt-detalle, 2025).
 */

export const homePage = PageSchema.parse({
  id: "inicio",
  locale: "es",
  path: "/",
  title: "Lean Methods México",
  description:
    "Consultoría y entrenamiento en Lean Six Sigma, planeación estratégica e innovación. Certificaciones Green Belt, Black Belt y Master Black Belt.",
  body: [
    "## Consultoría",
    "",
    "Cada problema tiene una solución. Brindamos consultoría a directivos para diseñar la estrategia de implementación de Lean Six Sigma y certificar a su personal.",
    "",
    "## Entrenamiento",
    "",
    "Entrenamientos con asesoría de proyectos para lograr las certificaciones Green Belt, Black Belt y Master Black Belt.",
  ].join("\n"),
  updated: "2026-11-28",
});

export const greenBelt = ProgramSchema.parse({
  slug: "green-belt",
  name: "Green Belt",
  hours: 54,
  modalities: ["online"],
  summary:
    "Lidera proyectos de mejora a nivel operativo con Lean Six Sigma: elimina desperdicios, reduce la variabilidad y aplica soluciones que duran.",
});

/**
 * The November 2024 online cohort, long past, so it exercises the "never
 * render a past cohort" rule. Its start date is from the 2024 dates page; the
 * end is derived (54 h at 3 h a week is 18 weeks). Real dates come only from
 * the Sheet's Fechas tab (brief 02).
 */
export const greenBeltNov2024 = CohortSchema.parse({
  program: "green-belt",
  start: "2024-11-03",
  end: "2025-03-02",
  city: null,
  modality: "online",
});
