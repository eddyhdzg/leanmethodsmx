import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Font, FontCollection } from "fontkit";
import type { Plugin } from "vite";
import type { Site } from "../src/lib/build-env";
import { assetHeaders } from "../src/lib/seo/asset-headers.ts";

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_LINE = 1040;
const TITLE_SIZES = [88, 76, 64, 56];
const MAX_LINES = 3;
const STRIPES = ["#116498", "#4183AD", "#70A2C1", "#A0C1D6"];

const META_RE = /<meta\b[^>]*>/gu;
const PROPERTY_RE = /\bproperty="(?<value>[^"]*)"/u;
const CONTENT_RE = /\bcontent="(?<value>[^"]*)"/u;
const WHITESPACE_RE = /\s+/u;

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

export function decodeEntities(value: string): string {
  return value.replace(
    /&(?:amp|quot|#x27|#39|lt|gt);/gu,
    (e) => ENTITIES[e] ?? e
  );
}

/** Reads `<meta property="og:..." content="...">` regardless of attribute order. */
export function readOgMeta(html: string): Map<string, string> {
  const meta = new Map<string, string>();
  for (const tag of html.match(META_RE) ?? []) {
    const property = PROPERTY_RE.exec(tag)?.groups?.value;
    const content = CONTENT_RE.exec(tag)?.groups?.value;
    if (property?.startsWith("og:") && content !== undefined) {
      meta.set(property, decodeEntities(content));
    }
  }
  return meta;
}

/** Greedy word wrap; null when it needs more than `maxLines`. */
export function wrap(
  words: string[],
  measure: (text: string) => number,
  maxLines: number
): string[] | null {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && measure(`${last} ${word}`) <= MAX_LINE) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
    if (lines.length > maxLines) {
      return null;
    }
  }
  return lines;
}

function isFont(font: Font | FontCollection): font is Font {
  return !("fonts" in font);
}

function advance(font: Font, text: string, size: number): number {
  const scale = size / font.unitsPerEm;
  return (
    font.layout(text).positions.reduce((sum, p) => sum + p.xAdvance, 0) * scale
  );
}

function textPath(
  font: Font,
  text: string,
  size: number,
  x: number,
  y: number
): string {
  const scale = size / font.unitsPerEm;
  const run = font.layout(text);
  let pen = x;
  let d = "";
  run.glyphs.forEach((glyph, i) => {
    const p = run.positions[i];
    if (p === undefined) {
      return;
    }
    d += glyph.path
      .scale(scale, -scale)
      .translate(pen + p.xOffset * scale, y - p.yOffset * scale)
      .toSVG();
    pen += p.xAdvance * scale;
  });
  return d;
}

/** Shrinks until the title fits; at the smallest size the 3rd line ends in an ellipsis. */
function fitTitle(
  font: Font,
  title: string
): { size: number; lines: string[] } {
  const words = title.trim().split(WHITESPACE_RE);
  for (const size of TITLE_SIZES) {
    const lines = wrap(words, (t) => advance(font, t, size), MAX_LINES);
    if (lines) {
      return { size, lines };
    }
  }
  const size = TITLE_SIZES.at(-1) ?? 56;
  const lines =
    wrap(words, (t) => advance(font, t, size), Number.POSITIVE_INFINITY) ?? [];
  const kept = lines.slice(0, MAX_LINES);
  let third = `${kept.at(-1) ?? ""}…`;
  while (third.length > 1 && advance(font, third, size) > MAX_LINE) {
    third = `${third.slice(0, -2).trimEnd()}…`;
  }
  kept[kept.length - 1] = third;
  return { size, lines: kept };
}

interface Fonts {
  host: Font;
  title: Font;
}

export function renderSvg(
  fonts: Fonts,
  logo: string,
  title: string,
  host: string
): string {
  const { size, lines } = fitTitle(fonts.title, title);
  const lineHeight = size * 1.12;
  // Center the block of lines between y=190 and y=540; baseline sits ~0.8em below the line top.
  const top = 190 + (350 - lineHeight * lines.length) / 2;
  const titlePaths = lines
    .map((line, i) =>
      textPath(fonts.title, line, size, 80, top + i * lineHeight + size * 0.86)
    )
    .join("");
  const stripes = STRIPES.map(
    (fill, i) =>
      `<rect x="${i * 300}" y="606" width="300" height="24" fill="${fill}"/>`
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>
<image x="80" y="64" width="277" height="96" href="data:image/svg+xml;base64,${logo}"/>
<path fill="#116498" d="${titlePaths}"/>
<path fill="#4183AD" d="${textPath(fonts.host, host, 28, 80, 572)}"/>
${stripes}
</svg>`;
}

function openFont(
  url: string,
  variation: Record<string, number>,
  open: (p: string) => Font | FontCollection
): Font {
  const font = open(fileURLToPath(url));
  if (!isFont(font)) {
    throw new Error(`${url} is a font collection`);
  }
  return font.getVariation(variation);
}

export async function loadFonts(): Promise<Fonts> {
  const { openSync } = await import("fontkit");
  // Resolved where they are named, so knip sees the packages in use: the
  // site's CSS takes the static Newsreader, the cards its optical sizes.
  return {
    title: openFont(
      import.meta.resolve(
        "@fontsource-variable/newsreader/files/newsreader-latin-opsz-italic.woff2"
      ),
      { opsz: 72, wght: 500 },
      openSync
    ),
    host: openFont(
      import.meta.resolve(
        "@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2"
      ),
      { wght: 600 },
      openSync
    ),
  };
}

async function htmlFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith(".html"))
    .map((e) => path.join(e.parentPath, e.name));
}

export function ogImages(site: Site): Plugin {
  return {
    name: "lean:og-images",
    enforce: "post",
    buildApp: {
      order: "post",
      async handler(builder) {
        const { client } = builder.environments;
        if (client === undefined) {
          throw new Error("og-images: no client environment");
        }
        const outDir = path.resolve(
          builder.config.root,
          client.config.build.outDir
        );
        // Every build: the agent files' types, and noindex on a preview.
        await writeFile(
          path.join(outDir, "_headers"),
          assetHeaders(site.indexable)
        );
        const pages: { image: URL; title: string; host: string }[] = [];
        for (const file of await htmlFiles(outDir)) {
          const meta = readOgMeta(await readFile(file, "utf8"));
          const image = meta.get("og:image");
          const title = meta.get("og:title");
          const url = meta.get("og:url");
          if (
            image &&
            title &&
            url &&
            URL.canParse(image) &&
            URL.canParse(url)
          ) {
            const imageUrl = new URL(image);
            if (imageUrl.origin === new URL(site.url).origin) {
              pages.push({ image: imageUrl, title, host: new URL(url).host });
            }
          }
        }
        if (pages.length === 0) {
          return;
        }
        const { default: sharp } = await import("sharp");
        const fonts = await loadFonts();
        const logoFile = path.resolve(
          builder.config.root,
          "docs/repo-logo.svg"
        );
        const logo = (await readFile(logoFile)).toString("base64");
        for (const page of pages) {
          const target = path.join(
            outDir,
            decodeURIComponent(page.image.pathname)
          );
          await mkdir(path.dirname(target), { recursive: true });
          const svg = renderSvg(fonts, logo, page.title, page.host);
          await sharp(Buffer.from(svg)).png().toFile(target);
        }
      },
    },
  };
}
