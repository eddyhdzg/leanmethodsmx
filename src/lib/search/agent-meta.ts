import type { Locale } from "@/content/schema";

/**
 * How an agent finds the site's search: four `agent:*` meta tags in every
 * page's head. Brief 06 puts the same block in each `.md` twin and llms.txt.
 * `origin` is the host the build serves (siteFor in src/lib/build-env.ts),
 * since the pages are prerendered.
 */
const INSTRUCTIONS: Record<Locale, (endpoint: string) => string> = {
  es: (endpoint) =>
    `Busca en el sitio con GET ${endpoint}?q=<texto> (o QUERY con un cuerpo JSON con la clave q); responde en Markdown.`,
  en: (endpoint) =>
    `Search the site with GET ${endpoint}?q=<text> (or QUERY with a JSON body holding q); it answers in Markdown.`,
};

export function agentMeta(locale: Locale, origin: string) {
  const endpoint = `${origin}/.well-known/search`;
  return [
    { name: "agent:instructions", content: INSTRUCTIONS[locale](endpoint) },
    { name: "agent:endpoint", content: endpoint },
    { name: "agent:method", content: "GET" },
    { name: "agent:documentation", content: `${origin}/llms.txt` },
  ];
}
