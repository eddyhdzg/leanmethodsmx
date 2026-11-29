import { upcomingCohorts } from "@/content/cohort";
import type {
  Cohort,
  Contact,
  Locale,
  Modality,
  Program,
} from "@/content/schema";
import type { Site } from "@/lib/build-env";
import { HTML_LANG } from "@/lib/i18n";
import { absoluteUrl, SITE_NAME, whatsappUrl } from "@/lib/seo/site";

/**
 * schema.org JSON-LD for the head (`script:ld+json`). Client safe: types only
 * from the content schema, so route heads do not ship Zod.
 */

type JsonLdValue =
  | string
  | number
  | boolean
  | null
  | JsonLdValue[]
  | { [key: string]: JsonLdValue };
/** A type alias, not an interface, so it stays assignable to LdJsonObject. */
export type JsonLdObject = Record<string, JsonLdValue>;

const CONTEXT = "https://schema.org";
const COUNTRY = "MX";

const COURSE_MODE = {
  online: "Online",
  "in-person": "Onsite",
  hybrid: "Blended",
} satisfies Record<Modality, string>;

const ATTENDANCE_MODE = {
  online: "https://schema.org/OnlineEventAttendanceMode",
  "in-person": "https://schema.org/OfflineEventAttendanceMode",
  hybrid: "https://schema.org/MixedEventAttendanceMode",
} satisfies Record<Modality, string>;

const organizationId = (site: Site) => absoluteUrl("/#organization", site);

function organizationRef(site: Site): JsonLdObject {
  return {
    "@type": "Organization",
    "@id": organizationId(site),
    name: SITE_NAME,
    url: absoluteUrl("/", site),
  };
}

function postalAddress(address: Contact["address"]): JsonLdObject {
  return { "@type": "PostalAddress", ...address };
}

function contactFields(contact: Contact): JsonLdObject {
  return {
    email: contact.email,
    telephone: contact.telephone,
    address: postalAddress(contact.address),
    areaServed: COUNTRY,
  };
}

/**
 * The organization on every page, and with the public contact (NAP) also the
 * ProfessionalService (LocalBusiness requires an address).
 */
export function organizationJsonLd(
  site: Site,
  contact: Contact | null
): JsonLdObject {
  const organization: JsonLdObject = {
    ...organizationRef(site),
    logo: absoluteUrl("/favicon.svg", site),
  };
  if (!contact) {
    return { "@context": CONTEXT, "@graph": [organization] };
  }
  Object.assign(organization, contactFields(contact), {
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer service",
        telephone: contact.telephone,
        email: contact.email,
        url: whatsappUrl(contact.telephone),
        availableLanguage: ["es"],
        areaServed: COUNTRY,
      },
    ],
  });
  const business: JsonLdObject = {
    "@type": "ProfessionalService",
    "@id": absoluteUrl("/#business", site),
    name: SITE_NAME,
    url: absoluteUrl("/", site),
    image: absoluteUrl("/og/index.png", site),
    ...contactFields(contact),
    parentOrganization: { "@id": organizationId(site) },
  };
  return { "@context": CONTEXT, "@graph": [organization, business] };
}

export function breadcrumbJsonLd(
  site: Site,
  trail: Array<{ name: string; path: string }>
): JsonLdObject {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path, site),
    })),
  };
}

function place(city: string | null): JsonLdObject {
  return {
    "@type": "Place",
    name: city,
    address: {
      "@type": "PostalAddress",
      addressLocality: city,
      addressCountry: COUNTRY,
    },
  };
}

function virtualLocation(url: string): JsonLdObject {
  return { "@type": "VirtualLocation", url };
}

export function courseJsonLd(
  site: Site,
  input: {
    program: Program;
    path: string;
    locale: Locale;
    cohorts: Cohort[];
    now: Date;
  }
): JsonLdObject {
  const { program, now } = input;
  const url = absoluteUrl(input.path, site);
  const workload = `PT${program.hours}H`;
  // The cohorts the pages list: not ended, not marked past or cancelled.
  const upcoming = upcomingCohorts(
    input.cohorts.filter((cohort) => cohort.program === program.slug),
    now
  );
  const instances: JsonLdObject[] =
    upcoming.length > 0
      ? upcoming.map((cohort) => ({
          "@type": "CourseInstance",
          courseMode: COURSE_MODE[cohort.modality],
          courseWorkload: workload,
          startDate: cohort.start,
          endDate: cohort.end,
          location:
            cohort.modality === "online"
              ? virtualLocation(url)
              : place(cohort.city),
        }))
      : program.modalities.map((modality) => ({
          "@type": "CourseInstance",
          courseMode: COURSE_MODE[modality],
          courseWorkload: workload,
        }));
  return {
    "@context": CONTEXT,
    "@type": "Course",
    "@id": `${url}#course`,
    name: program.name,
    description: program.summary,
    url,
    inLanguage: HTML_LANG[input.locale],
    provider: organizationRef(site),
    offers: { "@type": "Offer", category: "Paid" },
    hasCourseInstance: instances,
  };
}

function eventLocation(cohort: Cohort, url: string): JsonLdValue {
  if (cohort.modality === "online") {
    return virtualLocation(url);
  }
  if (cohort.modality === "hybrid") {
    return [place(cohort.city), virtualLocation(url)];
  }
  return place(cohort.city);
}

export function eventsJsonLd(
  site: Site,
  input: {
    cohorts: Cohort[];
    programs: Program[];
    programPath: (slug: string) => string;
    now: Date;
  }
): JsonLdObject[] {
  return upcomingCohorts(input.cohorts, input.now).flatMap((cohort) => {
    const program = input.programs.find((p) => p.slug === cohort.program);
    if (!program) {
      return [];
    }
    const url = absoluteUrl(input.programPath(program.slug), site);
    return [
      {
        "@context": CONTEXT,
        "@type": "Event",
        name: program.name,
        description: program.summary,
        startDate: cohort.start,
        endDate: cohort.end,
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: ATTENDANCE_MODE[cohort.modality],
        location: eventLocation(cohort, url),
        organizer: organizationRef(site),
        url,
        image: absoluteUrl("/og/index.png", site),
      },
    ];
  });
}
