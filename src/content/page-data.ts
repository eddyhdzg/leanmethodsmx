import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import { LocaleSchema, SlugSchema } from "./schema";

/**
 * A page's content, read on the server: while the build prerenders a page
 * the loader calls it in process, and after a client navigation the browser
 * fetches it from the Worker. The content module loads inside the handler,
 * so it never reaches a client bundle.
 */
const getPageData = createServerFn({ method: "GET" })
  // Inline, so the client build drops it with the rest of the validator.
  .validator(z.object({ id: SlugSchema, locale: LocaleSchema }))
  .handler(async ({ data }) => {
    const { pageData } = await import("./bundled");
    return pageData(data.id, data.locale, new Date());
  });

/** A route's loader: the page `id` (its content/es/<id>.md) in this locale. */
export function loadPage(id: string) {
  return getPageData({ data: { id, locale: getLocale() } });
}

export type LoadedPage = Awaited<ReturnType<typeof loadPage>>;

/** `<title>` and the meta description, from the page's front matter. */
export function pageHead(data: LoadedPage | undefined) {
  if (!data) {
    return {};
  }
  const { page } = data;
  const site = m.home_title();
  return {
    meta: [
      { title: page.path === "/" ? site : `${page.title} | ${site}` },
      { name: "description", content: page.description },
    ],
  };
}
