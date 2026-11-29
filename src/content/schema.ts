import { z } from "zod";

/**
 * The content model every page, the search index (brief 03) and the agent
 * files (brief 06) read. Brief 02 fills it from `content/**` and the Google
 * Sheet; until then `fixtures.ts` holds one valid record of each.
 *
 * Field names are English; the Sheet's Spanish columns map onto them in the
 * sync (Programas: slug, programa, horas, modalidades, resumen; Fechas:
 * programa, inicio, fin, ciudad, modalidad). Columns no surface reads yet
 * (formato, estado, módulos) join the schema with the sync that writes them.
 */

/** Paraglide locale codes. `es` is the base locale, served at `/`. */
export const LocaleSchema = z.enum(["es", "en"]);

const LOCALE_PREFIX = /^\/(?:es|en)(?:\/|$)/u;

/** A URL segment: lowercase words joined by single hyphens. */
export const SlugSchema = z
  .string()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/u,
    "use lowercase words joined by hyphens"
  );

/** A real calendar day, `YYYY-MM-DD` (rejects 2024-02-30). */
export const CalendarDateSchema = z.iso.date();

export const ModalitySchema = z.enum(["online", "in-person", "hybrid"]);

export const PageSchema = z.object({
  /** Stable across locales: the es and en versions of a page share it. */
  id: SlugSchema,
  locale: LocaleSchema,
  /** Site path without the locale prefix: `/`, `/entrenamiento/green-belt`. */
  path: z
    .string()
    .regex(/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/u)
    .refine((path) => !LOCALE_PREFIX.test(path), "drop the locale prefix"),
  title: z.string().min(1),
  /** Meta description and the one-line summary in search and llms.txt. */
  description: z.string().min(1).max(160),
  /** Markdown. H2 headings are the page's sections. */
  body: z.string().min(1),
  updated: CalendarDateSchema,
});

export const ProgramSchema = z.object({
  slug: SlugSchema,
  name: z.string().min(1),
  hours: z.number().int().positive(),
  modalities: z.array(ModalitySchema).min(1),
  summary: z.string().min(1),
});

export const CohortSchema = z
  .object({
    /** The `slug` of a Program. */
    program: SlugSchema,
    start: CalendarDateSchema,
    /** Last class day. A cohort is listed through this day (`cohort.ts`). */
    end: CalendarDateSchema,
    /** `null` for an online cohort. */
    city: z.string().min(1).nullable(),
    modality: ModalitySchema,
  })
  .refine((cohort) => cohort.end >= cohort.start, {
    message: "end must be on or after start",
    path: ["end"],
  });

/**
 * The public contact details: the footer and /contacto (brief 02) and the
 * Organization JSON-LD (brief 06). The values never live in this public repo:
 * they come from the PUBLIC_CONTACT repository variable at build time
 * (src/lib/build-env.ts).
 */
export const ContactSchema = z.object({
  email: z.email(),
  /** International, dash separated, as JSON-LD shows it: `+52-55-5555-5555`. */
  telephone: z.string().regex(/^\+\d+(?:-\d+)+$/u, "use +<country>-<digits>"),
  /** A schema.org PostalAddress. */
  address: z.object({
    streetAddress: z.string().min(1),
    addressLocality: z.string().min(1),
    addressRegion: z.string().min(1),
    postalCode: z.string().min(1),
    /** ISO 3166-1 alpha-2, `US` or `MX`. */
    addressCountry: z.string().regex(/^[A-Z]{2}$/u),
  }),
});

export type Locale = z.infer<typeof LocaleSchema>;
export type Modality = z.infer<typeof ModalitySchema>;
export type Page = z.infer<typeof PageSchema>;
export type Program = z.infer<typeof ProgramSchema>;
export type Cohort = z.infer<typeof CohortSchema>;
export type Contact = z.infer<typeof ContactSchema>;
