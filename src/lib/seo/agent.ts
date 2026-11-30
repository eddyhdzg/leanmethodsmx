import type { Site } from "@/lib/build-env";
import type { Locale } from "@/paraglide/runtime.js";
import { absoluteUrl, localizedPath, SITE } from "./site";

/**
 * How an agent searches this site: the `agent:` block in every `.md` twin and
 * llms.txt, and brief 03's `agent:*` meta tags. The endpoint is brief 03's
 * `/.well-known/search` on this build's own host.
 */
export interface AgentBlock {
  documentation: string;
  endpoint: string;
  instructions: string;
  method: "GET";
}

const INSTRUCTIONS: Record<Locale, (endpoint: string) => string> = {
  es: (endpoint) =>
    `Busca en el sitio con GET ${endpoint}?q=<texto> (o QUERY con un cuerpo JSON con la clave q); responde en Markdown. Cada página tiene una versión en Markdown: agrega .md a su ruta (/index.md para el inicio).`,
  en: (endpoint) =>
    `Search the site with GET ${endpoint}?q=<text> (or QUERY with a JSON body holding q); it answers in Markdown. Every page has a Markdown version: add .md to its path (/en.md for the home page).`,
};

export function agentBlock(locale: Locale, site: Site = SITE): AgentBlock {
  // In the page's language: with FEATURE_EN, /en/.well-known/search answers
  // from the English index; with English off it is the Spanish path.
  const endpoint = absoluteUrl(
    localizedPath("/.well-known/search", locale),
    site
  );
  return {
    instructions: INSTRUCTIONS[locale](endpoint),
    endpoint,
    method: "GET",
    documentation: absoluteUrl("/llms.txt", site),
  };
}

/** The same block as `agent:*` meta tags, in every page's head (brief 03). */
export function agentMeta(locale: Locale, site: Site = SITE) {
  const block = agentBlock(locale, site);
  return [
    { name: "agent:instructions", content: block.instructions },
    { name: "agent:endpoint", content: block.endpoint },
    { name: "agent:method", content: block.method },
    { name: "agent:documentation", content: block.documentation },
  ];
}
