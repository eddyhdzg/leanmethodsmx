import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LocaleSchema, SlugSchema } from "./schema";

/**
 * A page's content, read on the server: while the build prerenders a page
 * the loader calls it in process, and after a client navigation the browser
 * fetches it from the Worker. The content module loads inside the handler,
 * so it never reaches a client bundle. This file's client half (the RPC call
 * and seroval) is a chunk of its own, imported only by `loadPage`
 * (page-data.ts) when a loader actually runs in the browser.
 */
export const getPageData = createServerFn({ method: "GET" })
  // Inline, so the client build drops it with the rest of the validator.
  .validator(
    z.object({
      id: SlugSchema,
      locale: LocaleSchema,
      // Absent from a tab that loaded before routes named their lists: it
      // gets every list, the shape its page code expects.
      parts: z
        .array(z.enum(["cohorts", "matrix", "programs", "testimonials"]))
        .optional(),
    })
  )
  .handler(async ({ data }) => {
    const { pageData } = await import("./bundled");
    return pageData(data.id, data.locale, new Date(), data.parts);
  });
