import { describe, expect, it } from "vitest";
import { z } from "zod";
import { upcomingCohorts } from "@/content/cohort";
import { greenBelt, greenBeltNov2024 } from "@/content/fixtures";
import { readContent } from "@/content/read-content";
import type { Cohort, Contact, Program } from "@/content/schema";
import type { Site } from "@/lib/build-env";
import {
  breadcrumbJsonLd,
  courseJsonLd,
  eventsJsonLd,
  organizationJsonLd,
} from "./jsonld";

// Example values only. Never real contact data in this public repo.
const SITE: Site = { url: "https://example.test", indexable: true };
const CONTACT: Contact = {
  email: "hola@example.com",
  telephone: "+1-555-0100",
  address: {
    streetAddress: "1 Example St",
    addressLocality: "Springfield",
    addressRegion: "IL",
    postalCode: "62701",
    addressCountry: "US",
  },
};
const NOW = new Date(Date.UTC(2026, 10, 29, 18));

const blackBelt: Program = {
  slug: "black-belt",
  name: "Black Belt",
  hours: 120,
  modalities: ["in-person", "hybrid"],
  modules: null,
  summary: "Proyectos estratégicos.",
};
const onlineCohort: Cohort = {
  program: "green-belt",
  start: "2026-12-01",
  end: "2026-12-15",
  city: null,
  modality: "online",
  hours: null,
  format: null,
  status: null,
};
const inPersonCohort: Cohort = {
  program: "black-belt",
  start: "2027-01-10",
  end: "2027-03-10",
  city: "Monterrey",
  modality: "in-person",
  hours: null,
  format: null,
  status: null,
};
const hybridCohort: Cohort = { ...inPersonCohort, modality: "hybrid" };

const url = z.url();
const PostalAddress = z.object({
  "@type": z.literal("PostalAddress"),
  streetAddress: z.string().min(1),
  addressLocality: z.string().min(1),
  addressRegion: z.string().min(1),
  postalCode: z.string().min(1),
  addressCountry: z.string().regex(/^[A-Z]{2}$/u),
});
const ContactPoint = z.object({
  "@type": z.literal("ContactPoint"),
  contactType: z.literal("customer service"),
  telephone: z.string().regex(/^\+\d/u),
  email: z.email(),
  url,
  availableLanguage: z.array(z.string()).min(1),
  areaServed: z.literal("MX"),
});
const Organization = z.object({
  "@type": z.literal("Organization"),
  "@id": url,
  name: z.literal("Lean Methods México"),
  url,
  logo: url,
});
const OrganizationWithContact = Organization.extend({
  email: z.email(),
  telephone: z.string(),
  address: PostalAddress,
  areaServed: z.literal("MX"),
  contactPoint: z.array(ContactPoint).length(1),
});
const ProfessionalService = z.object({
  "@type": z.literal("ProfessionalService"),
  "@id": url,
  name: z.string().min(1),
  url,
  image: url,
  email: z.email(),
  telephone: z.string(),
  address: PostalAddress,
  areaServed: z.literal("MX"),
  parentOrganization: z.object({ "@id": url }),
});
const Place = z.object({
  "@type": z.literal("Place"),
  name: z.string().min(1),
  address: z.object({
    "@type": z.literal("PostalAddress"),
    addressLocality: z.string().min(1),
    addressCountry: z.literal("MX"),
  }),
});
const VirtualLocation = z.object({
  "@type": z.literal("VirtualLocation"),
  url,
});
const OrgRef = z.object({
  "@type": z.literal("Organization"),
  "@id": url,
  name: z.string().min(1),
  url,
});
const CourseInstance = z.object({
  "@type": z.literal("CourseInstance"),
  courseMode: z.enum(["Online", "Onsite", "Blended"]),
  courseWorkload: z.string().regex(/^PT\d+H$/u),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  location: z.union([Place, VirtualLocation]).optional(),
});
const Course = z.object({
  "@context": z.literal("https://schema.org"),
  "@type": z.literal("Course"),
  "@id": url,
  name: z.string().min(1),
  description: z.string().min(1),
  url,
  inLanguage: z.enum(["es-MX", "en"]),
  provider: OrgRef,
  offers: z.object({
    "@type": z.literal("Offer"),
    category: z.string().min(1),
  }),
  hasCourseInstance: z.array(CourseInstance).min(1),
});
const Event = z.object({
  "@context": z.literal("https://schema.org"),
  "@type": z.literal("Event"),
  name: z.string().min(1),
  description: z.string().min(1),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  eventStatus: z.literal("https://schema.org/EventScheduled"),
  eventAttendanceMode: z.enum([
    "https://schema.org/OnlineEventAttendanceMode",
    "https://schema.org/OfflineEventAttendanceMode",
    "https://schema.org/MixedEventAttendanceMode",
  ]),
  location: z.union([
    Place,
    VirtualLocation,
    z.tuple([Place, VirtualLocation]),
  ]),
  organizer: OrgRef,
  url,
  image: url,
});
const BreadcrumbList = z.object({
  "@context": z.literal("https://schema.org"),
  "@type": z.literal("BreadcrumbList"),
  itemListElement: z
    .array(
      z.object({
        "@type": z.literal("ListItem"),
        position: z.number().int().positive(),
        name: z.string().min(1),
        item: url,
      })
    )
    .min(1),
});

const programPath = (slug: string) => `/entrenamiento/${slug}`;
const events = (cohorts: Cohort[], now: Date = NOW) =>
  z.array(Event).parse(
    eventsJsonLd(SITE, {
      cohorts,
      programs: [greenBelt, blackBelt],
      programPath,
      now,
    })
  );

describe("organizationJsonLd", () => {
  it("without contact: Organization only, no email", () => {
    const ld = z
      .object({
        "@context": z.literal("https://schema.org"),
        "@graph": z.tuple([Organization.strict()]),
      })
      .parse(organizationJsonLd(SITE, null));
    expect(ld["@graph"][0]).toEqual({
      "@type": "Organization",
      "@id": "https://example.test/#organization",
      name: "Lean Methods México",
      url: "https://example.test/",
      logo: "https://example.test/favicon.svg",
    });
    expect(JSON.stringify(ld)).not.toContain("email");
  });

  it("with contact: Organization and ProfessionalService", () => {
    const ld = z
      .object({
        "@context": z.literal("https://schema.org"),
        "@graph": z.tuple([OrganizationWithContact, ProfessionalService]),
      })
      .parse(organizationJsonLd(SITE, CONTACT));
    const [org, business] = ld["@graph"];
    expect(org.contactPoint[0]?.url).toBe("https://wa.me/15550100");
    expect(business.address.addressCountry).toBe("US");
    expect(business.parentOrganization["@id"]).toBe(org["@id"]);
    expect(business.image).toBe("https://example.test/og/index.png");
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers the trail from 1 with absolute items", () => {
    const ld = BreadcrumbList.parse(
      breadcrumbJsonLd(SITE, [
        { name: "Inicio", path: "/" },
        { name: "Entrenamiento", path: "/entrenamiento" },
        { name: "Green Belt", path: "/entrenamiento/green-belt" },
      ])
    );
    expect(ld.itemListElement.map((item) => item.position)).toEqual([1, 2, 3]);
    expect(ld.itemListElement[2]?.item).toBe(
      "https://example.test/entrenamiento/green-belt"
    );
  });
});

describe("courseJsonLd", () => {
  const course = (program: Program, cohorts: Cohort[]) =>
    Course.parse(
      courseJsonLd(SITE, {
        program,
        path: programPath(program.slug),
        locale: "es",
        cohorts,
        now: NOW,
      })
    );

  it("falls back to one instance per modality with no upcoming cohort", () => {
    const ld = course(greenBelt, [greenBeltNov2024]);
    expect(ld["@id"]).toBe(
      "https://example.test/entrenamiento/green-belt#course"
    );
    expect(ld.inLanguage).toBe("es-MX");
    expect(ld.offers.category).toBe("Paid");
    expect(ld.hasCourseInstance).toEqual([
      {
        "@type": "CourseInstance",
        courseMode: "Online",
        courseWorkload: "PT54H",
      },
    ]);
  });

  it("lists upcoming cohorts of this program only", () => {
    const ld = course(greenBelt, [
      greenBeltNov2024,
      onlineCohort,
      inPersonCohort,
    ]);
    expect(ld.hasCourseInstance).toEqual([
      {
        "@type": "CourseInstance",
        courseMode: "Online",
        courseWorkload: "PT54H",
        startDate: "2026-12-01",
        endDate: "2026-12-15",
        location: {
          "@type": "VirtualLocation",
          url: "https://example.test/entrenamiento/green-belt",
        },
      },
    ]);
  });

  it("leaves out a cohort the Sheet marks cancelled, as the pages do", () => {
    const ld = course(greenBelt, [{ ...onlineCohort, status: "cancelada" }]);
    expect(ld.hasCourseInstance).toEqual([
      {
        "@type": "CourseInstance",
        courseMode: "Online",
        courseWorkload: "PT54H",
      },
    ]);
  });

  it("places an in-person cohort in its city", () => {
    const ld = course(blackBelt, [inPersonCohort]);
    expect(ld.hasCourseInstance[0]?.courseMode).toBe("Onsite");
    expect(ld.hasCourseInstance[0]?.location).toEqual({
      "@type": "Place",
      name: "Monterrey",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Monterrey",
        addressCountry: "MX",
      },
    });
  });
});

describe("eventsJsonLd", () => {
  it("drops past cohorts and cohorts without a program", () => {
    const orphan: Cohort = { ...onlineCohort, program: "lean-office" };
    expect(events([greenBeltNov2024, orphan])).toEqual([]);
  });

  it("drops cohorts the Sheet marks past or cancelled before they end", () => {
    expect(
      events([
        { ...onlineCohort, status: "pasada" },
        { ...inPersonCohort, status: "Cancelada" },
      ])
    ).toEqual([]);
  });

  it("emits online, in-person and hybrid events", () => {
    const [online, inPerson, hybrid] = events([
      onlineCohort,
      inPersonCohort,
      hybridCohort,
    ]);
    expect(online?.eventAttendanceMode).toBe(
      "https://schema.org/OnlineEventAttendanceMode"
    );
    expect(online?.location).toEqual({
      "@type": "VirtualLocation",
      url: "https://example.test/entrenamiento/green-belt",
    });
    expect(inPerson?.eventAttendanceMode).toBe(
      "https://schema.org/OfflineEventAttendanceMode"
    );
    expect(Place.safeParse(inPerson?.location).success).toBe(true);
    expect(hybrid?.eventAttendanceMode).toBe(
      "https://schema.org/MixedEventAttendanceMode"
    );
    expect(Array.isArray(hybrid?.location)).toBe(true);
    expect(online?.organizer["@id"]).toBe("https://example.test/#organization");
  });

  it("keeps the last class day through midnight in Monterrey", () => {
    // Monterrey is UTC-6: 23:30 on Dec 15 is 05:30 UTC on Dec 16.
    expect(
      events([onlineCohort], new Date(Date.UTC(2026, 11, 16, 5, 30)))
    ).toHaveLength(1);
    // 00:30 on Dec 16 in Monterrey.
    expect(
      events([onlineCohort], new Date(Date.UTC(2026, 11, 16, 6, 30)))
    ).toEqual([]);
  });
});

describe("JSON-LD from content/", () => {
  const { programs, cohorts } = readContent();
  // The fixtures' day and the first day of every real cohort, noon in
  // Monterrey: whatever the Sheet lists on one of them keeps these shapes.
  const days = [
    NOW,
    ...cohorts.map((cohort) => new Date(`${cohort.start}T18:00:00Z`)),
  ];

  it.each(programs)(
    "describes $slug as a Course on each of those days",
    (program) => {
      for (const now of days) {
        const ld = Course.parse(
          courseJsonLd(SITE, {
            program,
            path: programPath(program.slug),
            locale: "es",
            cohorts,
            now,
          })
        );
        expect(ld.name).toBe(program.name);
        const listed = upcomingCohorts(
          cohorts.filter((cohort) => cohort.program === program.slug),
          now
        );
        // Its listed cohorts, else one instance per modality.
        expect(ld.hasCourseInstance).toHaveLength(
          listed.length || program.modalities.length
        );
        for (const instance of ld.hasCourseInstance) {
          expect(instance.courseWorkload).toBe(`PT${program.hours}H`);
        }
      }
    }
  );

  it("emits an Event for every cohort the pages list on each of those days", () => {
    for (const now of days) {
      const ld = z
        .array(Event)
        .parse(eventsJsonLd(SITE, { cohorts, programs, programPath, now }));
      expect(ld).toHaveLength(upcomingCohorts(cohorts, now).length);
    }
  });
});
