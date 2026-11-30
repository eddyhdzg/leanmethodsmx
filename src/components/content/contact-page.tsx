import { Container, Section } from "@/components/layout/container";
import { LazyLeadForm } from "@/components/lazy-lead-form";
import { PhotoHero } from "@/components/sections/photo-hero";
import { publicContact } from "@/content/contact";
import type { LoadedPage } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import { ContactDetails } from "./contact-details";
import { Markdown } from "./markdown";

/**
 * Contacto, as leanmethods.com draws it: the photo hero under a navy veil,
 * then the page's text and the lead form (brief 04) on a light panel, and
 * the PUBLIC_CONTACT details beside it. No details without PUBLIC_CONTACT.
 */
export function ContactPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { page } = data;
  const details = publicContact(HTML_LANG[getLocale()]);
  return (
    <>
      <PhotoHero
        image={{
          alt: m.contact_hero_alt(),
          phone: hero.phone,
          source: hero.wide,
        }}
        tagline={m.contact_hero_tagline()}
        // At 28 px with the caps' 0.17em, "¿Listo para ver lo que es
        // posible?" takes three lines on a 390 px phone; 0.1em fits two.
        title={
          <span className="tracking-[0.1em] sm:tracking-[inherit]">
            {m.contact_hero_title()}
          </span>
        }
        tone="overlay"
      />
      <Section>
        <Container className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-16">
          <div className="bg-muted rounded-md px-4 py-8 sm:p-8 md:p-10">
            <Markdown
              blocks={page.blocks}
              className="text-muted-foreground mb-6 text-base [&>p:first-child]:mt-0"
              lang={HTML_LANG[page.locale]}
            />
            <LazyLeadForm />
          </div>
          {details ? (
            <div className="lg:pt-10">
              <ContactDetails contact={details} />
            </div>
          ) : null}
        </Container>
      </Section>
    </>
  );
}
