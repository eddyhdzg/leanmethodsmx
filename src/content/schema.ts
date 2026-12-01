import { z } from "zod";

/**
 * The content model every page, the search index (brief 03) and the agent
 * files (brief 06) read. `content/**` holds the data (`load.ts` validates it
 * at build); the Docs and the Sheet write it through
 * `scripts/sync-content.ts`.
 *
 * Field names are English; the Sheet's Spanish columns map onto them in the
 * sync (Programas: slug, programa, horas, modalidades, módulos;
 * Fechas: programa, horas, formato, inicio, fin, ciudad, modalidad, estado;
 * Testimonios: nombre, puesto, empresa, texto, foto_url). `notas` and `fuente`
 * stay in the Sheet.
 *
 * Objects are strict: a misspelled field is an error, not a silent default.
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

/** Site path without the locale prefix: `/`, `/entrenamiento/green-belt`. */
export const PathSchema = z
  .string()
  .regex(/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/u)
  .refine((path) => !LOCALE_PREFIX.test(path), "drop the locale prefix");

/** Text that is shown: trimmed, never blank. */
const Text = z.string().trim().min(1);

export const PageSchema = z.strictObject({
  /** Stable across locales: the es and en versions of a page share it. */
  id: SlugSchema,
  locale: LocaleSchema,
  /** The Spanish route path; English URLs are its localized form. */
  path: PathSchema,
  title: Text,
  /** Meta description and the one-line summary in search and llms.txt. */
  description: Text.max(160),
  /** Markdown (`markdown.ts`). H2 headings are the page's sections. */
  body: Text,
  updated: CalendarDateSchema,
});

/** A program as content/programs.json (the Sheet's Programas tab) holds it. */
export const ProgramFileSchema = z.strictObject({
  slug: SlugSchema,
  name: Text,
  hours: z.number().int().positive(),
  modalities: z.array(ModalitySchema).min(1),
  /** How many modules the program has, when the Sheet says (`módulos`). */
  modules: z.number().int().positive().nullable().default(null),
});

/**
 * A program as pages show it: its `summary` is the first sentence of its own
 * page (load.ts), so a card and the page it opens never disagree.
 */
export const ProgramSchema = ProgramFileSchema.extend({ summary: Text });

/** A figure and its label, as a StatRow shows them: `10,521` Black Belts. */
export const StatSchema = z.strictObject({ value: Text, label: Text });

/**
 * content/stats.json: a page's figures by page id, edited by hand. Each
 * label as the MX page prints it, and `en`, its English.
 */
export const StatsSchema = z.record(
  SlugSchema,
  z.array(StatSchema.extend({ en: Text })).min(1)
);

/**
 * content/en/programs.json: each program's English name, by slug.
 * content/programs.json comes from the Sheet, in Spanish only.
 */
export const ProgramNamesSchema = z.record(SlugSchema, Text);

/**
 * content/program-matrix.json: which phases of which level each program
 * covers, drawn as a table on /entrenamiento and ¿Qué programa elegir? (the
 * MX `programas.jpg`, 2025). `labels` are its column headers, as the MX
 * table prints them (the belts' names, the same in English); `all` is every
 * phase of that level. `en` names the levels (by id) and the phases (in
 * their order) in English; a page gets the table in its own language
 * (load.ts), without `en`.
 */
export const ProgramMatrixSchema = z
  .strictObject({
    programs: z.array(SlugSchema).min(1),
    labels: z.record(SlugSchema, Text),
    levels: z.array(z.strictObject({ id: SlugSchema, label: Text })).min(1),
    phases: z.array(Text).min(1),
    covers: z.record(
      SlugSchema,
      z.record(SlugSchema, z.union([z.literal("all"), z.array(Text).min(1)]))
    ),
    en: z.strictObject({
      levels: z.record(SlugSchema, Text),
      phases: z.array(Text),
    }),
  })
  .superRefine((matrix, context) => {
    const programs = new Set(matrix.programs);
    const levels = new Set(matrix.levels.map((level) => level.id));
    const phases = new Set(matrix.phases);
    for (const slug of matrix.programs) {
      if (!matrix.labels[slug]) {
        context.addIssue({
          code: "custom",
          message: `no column label for "${slug}"`,
          path: ["labels", slug],
        });
      }
    }
    const english = Object.keys(matrix.en.levels);
    if (
      english.length !== levels.size ||
      english.some((id) => !levels.has(id))
    ) {
      context.addIssue({
        code: "custom",
        message: `name each level once in English: ${[...levels].join(", ")}`,
        path: ["en", "levels"],
      });
    }
    if (matrix.en.phases.length !== matrix.phases.length) {
      context.addIssue({
        code: "custom",
        message: `name the ${matrix.phases.length} phases in English, in their order`,
        path: ["en", "phases"],
      });
    }
    for (const [slug, cover] of Object.entries(matrix.covers)) {
      if (!programs.has(slug)) {
        context.addIssue({
          code: "custom",
          message: `"${slug}" is not in programs`,
          path: ["covers", slug],
        });
      }
      for (const [level, covered] of Object.entries(cover)) {
        const unknown = [
          ...(levels.has(level) ? [] : [`level "${level}"`]),
          ...(covered === "all" ? [] : covered)
            .filter((phase) => !phases.has(phase))
            .map((phase) => `phase "${phase}"`),
        ];
        if (unknown.length > 0) {
          context.addIssue({
            code: "custom",
            message: `unknown ${unknown.join(", ")}`,
            path: ["covers", slug, level],
          });
        }
      }
    }
  });

/**
 * A file in content/fixes/: corrections to one page's MX text, held back
 * until `enabled` (a fact the owner still has to confirm). Each `mx` must
 * appear on the page exactly once, on or off, so the text cannot drift from
 * the fix unnoticed; on, each becomes its `fixed` text at build.
 */
export const FixSetSchema = z.strictObject({
  enabled: z.boolean(),
  page: SlugSchema,
  fixes: z.array(z.strictObject({ id: Text, mx: Text, fixed: Text })).min(1),
});

export const CohortSchema = z
  .strictObject({
    /** The `slug` of a Program. */
    program: SlugSchema,
    start: CalendarDateSchema,
    /** Last class day. A cohort is listed through this day (`cohort.ts`). */
    end: CalendarDateSchema,
    /** `null` for an online cohort. */
    city: Text.nullable(),
    modality: ModalitySchema,
    /** This cohort's hours when they differ from the program's. */
    hours: z.number().int().positive().nullable().default(null),
    /** `formato`, as written in the Sheet ("Abierto al público"). */
    format: Text.nullable().default(null),
    /** `estado`, as written in the Sheet. `pasada` or `cancelada` hides it. */
    status: Text.nullable().default(null),
  })
  .refine((cohort) => cohort.end >= cohort.start, {
    message: "end must be on or after start",
    path: ["end"],
  });

/**
 * A testimonial the person approved (`permiso = sí`). The sync drops every
 * other row, so an unapproved one never reaches the repo or a page.
 */
export const TestimonialSchema = z.strictObject({
  name: Text,
  role: Text.nullable(),
  company: Text.nullable(),
  text: Text,
  /** Served from this site (the sync downloads it); `null` shows initials. */
  photo: z
    .string()
    .regex(/^\/testimonios\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/u)
    .nullable(),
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

/**
 * A `##` section a page must have: its heading in each language, and `id`,
 * its anchor in both (`#nuestras-raices` on /quienes-somos and on
 * /en/about), so the layouts find it and the language switch keeps it.
 */
const SectionSchema = z.strictObject({
  id: SlugSchema,
  es: Text,
  en: Text,
});

/** A Google Docs or Sheets id, as in its URL. */
const GoogleId = z.string().regex(/^[\w-]{20,}$/u);

/**
 * Where the text comes from: one Google Doc per page, its `##` headings
 * fixed, and one Sheet for programs, dates and testimonials. /admin's
 * Contenido card reads `sheetId` and `docs` (brief 05).
 */
export const SourcesSchema = z.strictObject({
  /** The "Programas y fechas" Sheet. */
  sheetId: GoogleId,
  /** Each page's Doc, by page id; `null` until the Doc exists. */
  docs: z.record(SlugSchema, GoogleId.nullable()),
  /** Every public page: its Spanish route path and its fixed sections. */
  pages: z
    .array(
      z.strictObject({
        id: SlugSchema,
        path: PathSchema,
        /** The `##` sections the page (and its Doc) must have. */
        sections: z.array(SectionSchema),
      })
    )
    .min(1),
});

export type Locale = z.infer<typeof LocaleSchema>;
export type Modality = z.infer<typeof ModalitySchema>;
export type Page = z.infer<typeof PageSchema>;
export type ProgramFile = z.infer<typeof ProgramFileSchema>;
export type Program = z.infer<typeof ProgramSchema>;
export type Stat = z.infer<typeof StatSchema>;
/** content/program-matrix.json as the file holds it, `en` included. */
export type ProgramMatrixFile = z.infer<typeof ProgramMatrixSchema>;
/** The table as a page draws it: its levels and phases in one language. */
export type ProgramMatrix = Omit<ProgramMatrixFile, "en">;
export type FixSet = z.infer<typeof FixSetSchema>;
export type Cohort = z.infer<typeof CohortSchema>;
export type Testimonial = z.infer<typeof TestimonialSchema>;
export type Contact = z.infer<typeof ContactSchema>;
export type Sources = z.infer<typeof SourcesSchema>;
