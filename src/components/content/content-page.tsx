import type { ReactNode } from "react";
import type { LoadedPage } from "@/content/page-data";
import { HTML_LANG } from "@/lib/i18n";
import { Markdown } from "./markdown";

/**
 * A content page: its title, what the route puts first (`lead`), its
 * Markdown, then the route's own blocks. `lang` names the text's language,
 * Spanish on an English page until its translation exists.
 */
export function ContentPage({
  children,
  data,
  lead,
  logo,
}: Readonly<{
  children?: ReactNode;
  data: LoadedPage;
  lead?: ReactNode;
  logo?: ReactNode;
}>) {
  const { page } = data;
  return (
    <article
      className="mx-auto w-full max-w-3xl px-4 py-12 md:px-6 md:py-16"
      lang={HTML_LANG[page.locale]}
    >
      {logo}
      <h1 className="font-display text-primary text-4xl italic md:text-5xl">
        {page.title}
      </h1>
      {lead}
      <Markdown blocks={page.blocks} className="mt-6" />
      {children}
    </article>
  );
}
