import type { ReactNode } from "react";
import { Container, Section } from "@/components/layout/container";
import { Hero } from "@/components/layout/hero";
import type { LoadedPage } from "@/content/page-data";
import { HTML_LANG } from "@/lib/i18n";
import { Markdown } from "./markdown";

/**
 * A content page: its title in the hero (with what the route puts there,
 * `lead`), its Markdown, then the route's own blocks. `lang` names the
 * text's language, Spanish on an English page until its translation exists.
 */
export function ContentPage({
  children,
  data,
  lead,
}: Readonly<{ children?: ReactNode; data: LoadedPage; lead?: ReactNode }>) {
  const { page } = data;
  return (
    <article lang={HTML_LANG[page.locale]}>
      <Hero className="pb-0 md:pb-0" title={page.title}>
        {lead}
      </Hero>
      <Section>
        <Container>
          <Markdown blocks={page.blocks} className="max-w-3xl" />
          {children}
        </Container>
      </Section>
    </article>
  );
}
