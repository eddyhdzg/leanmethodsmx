/**
 * Copies photos into src/assets/fotos, by hand, once per photo:
 *
 *   node scripts/shrink-photos.ts <source> <destination> [<source> <destination> ...]
 *
 * Pages never ship these files: ResponsiveImage serves AVIF and WebP made at
 * build time. The repo keeps a source big enough for that: one wider than
 * 3000 px comes out 2400 px wide. A `.jpg` destination is JPEG at quality 90
 * (the opaque PNG exports from WordPress shrink about six times); a source
 * with transparency stays a lossless `.png`. Metadata is dropped either way.
 * docs/ASSETS.md records where each one came from.
 */

import { mkdir } from "node:fs/promises";
import { dirname, extname } from "node:path";
import sharp from "sharp";

const TOO_WIDE = 3000;
const SHRUNK_WIDTH = 2400;

const args = process.argv.slice(2);
if (args.length === 0 || args.length % 2 !== 0) {
  throw new Error(
    "usage: node scripts/shrink-photos.ts <source> <destination> [...]"
  );
}
const pairs = args.flatMap((source, index) =>
  index % 2 === 0 ? [{ source, destination: args[index + 1] ?? "" }] : []
);

for (const { source, destination } of pairs) {
  const format = extname(destination);
  if (format !== ".jpg" && format !== ".png") {
    throw new Error(`${destination}: use .jpg or .png`);
  }
  const { width = 0 } = await sharp(source).metadata();
  const { isOpaque } = await sharp(source).stats();
  if (format === ".jpg" && !isOpaque) {
    throw new Error(`${source} has transparency: give it a .png destination`);
  }
  const image =
    width > TOO_WIDE
      ? sharp(source).resize({ width: SHRUNK_WIDTH })
      : sharp(source);
  await mkdir(dirname(destination), { recursive: true });
  const written = await (format === ".jpg"
    ? image.jpeg({ quality: 90, chromaSubsampling: "4:4:4", mozjpeg: true })
    : image.png({ compressionLevel: 9, adaptiveFiltering: true })
  ).toFile(destination);
  console.log(
    `${destination}: ${written.width} px, ${Math.round(written.size / 1024)} KB`
  );
}
