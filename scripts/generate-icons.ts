/**
 * Draws the favicon and app icons in public/ from the brand mark in
 * public/favicon.svg: favicon.ico (16, 32 and 48 px), favicon-32x32.png,
 * icon-192.png, icon-512.png, apple-touch-icon.png and icon-maskable-512.png.
 * Run it with `pnpm icons`. Node strips the types and the encoders need only
 * node:zlib, so there is nothing to install. Two optional arguments, an SVG
 * and an output directory, point it elsewhere.
 *
 * The icons are committed: regenerate them whenever favicon.svg changes. It
 * draws only what that file uses (translate() groups and straight-line paths
 * filled with #rrggbb) and throws on anything else, so an edit it cannot draw
 * stops it instead of producing a different mark.
 */

import { Buffer } from "node:buffer";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { crc32, deflateSync } from "node:zlib";

interface Point {
  x: number;
  y: number;
}

// From user space to pixels: pixel = point * scale + offset.
interface Frame {
  scale: number;
  x: number;
  y: number;
}

interface Shape {
  fill: number[];
  polygons: Point[][];
}

interface Tag {
  attributes: Map<string, string>;
  closing: boolean;
  name: string;
  selfClosing: boolean;
  source: string;
}

interface Segment {
  letter: string;
  numbers: number[];
}

interface Step {
  axes: (keyof Point)[];
  command: string;
  relative: boolean;
  values: number[];
}

interface Edge {
  bottom: number;
  // +1 going down, -1 going up: the winding count it adds when crossed.
  direction: number;
  slope: number;
  top: number;
  xAtTop: number;
}

type Box = [x: number, y: number, width: number, height: number];

const [input, output] = process.argv.slice(2);
const SVG = input ?? join(import.meta.dirname, "../public/favicon.svg");
const OUT = output ?? join(import.meta.dirname, "../public");
const NAME = basename(SVG);
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
// Sub-scanlines per pixel row. Coverage along each one is exact, so only the
// height of a horizontal edge is rounded, to 1/128 of a pixel.
const SUBSAMPLES = 64;
const ORIGIN: Point = { x: 0, y: 0 };
const ATTRIBUTES = new Map([
  ["svg", ["viewBox", "xmlns"]],
  ["g", ["transform"]],
  ["path", ["d", "fill"]],
]);
// The coordinates each path command sets, in the order it takes them.
const AXES = new Map<string, (keyof Point)[]>([
  ["M", ["x", "y"]],
  ["L", ["x", "y"]],
  ["H", ["x"]],
  ["V", ["y"]],
  ["Z", []],
]);
const TAG_SPLIT = /(?<tag><[^>]*>)/u;
const TAG = /^<(?:\/[a-zA-Z]+\s*|[a-zA-Z]+(?:\s+[\w:-]+="[^"]*")*\s*\/?)>$/u;
const TAG_NAME = /[a-zA-Z]+/u;
const ATTRIBUTE = /\s(?<key>[\w:-]+)="(?<value>[^"]*)"/gu;
const TRANSLATE = /^\s*translate\s*\((?<args>[^()]*)\)\s*$/u;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/u;
const SEPARATOR = /[\s,]+/u;
const HEX_COLOR = /^#[\da-fA-F]{6}$/u;
const PATH_TOKEN =
  /(?<letter>[a-zA-Z])|(?<numeral>[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|[\s,]+|(?<other>.)/gu;

function fail(message: string): never {
  throw new Error(message);
}

function at(values: ArrayLike<number>, index: number): number {
  return values[index] ?? fail(`index ${index} is out of range`);
}

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function isBox(values: number[]): values is Box {
  return values.length === 4;
}

// SVG

// One <svg> root around <path .../> elements, inside <g> groups or not, with
// nothing but blank text between the tags.
function parseSvg(svg: string): { shapes: Shape[]; viewBox: Box } {
  const parts = svg.split(TAG_SPLIT);
  const text = parts
    .filter((_, index) => index % 2 === 0)
    .join("")
    .trim();
  if (text !== "") {
    throw new Error(`${NAME}: unsupported text "${text}"`);
  }
  const [root, ...tags] = parts.filter((_, i) => i % 2 === 1).map(parseTag);
  const end = tags.pop();
  if (
    root?.name !== "svg" ||
    root.closing ||
    root.selfClosing ||
    !end?.closing ||
    end.name !== "svg"
  ) {
    throw new Error(`${NAME}: must be a single <svg>...</svg>`);
  }
  const namespace = root.attributes.get("xmlns") ?? SVG_NAMESPACE;
  const viewBox = parseNumbers(root.attributes.get("viewBox") ?? "", "viewBox");
  if (
    namespace !== SVG_NAMESPACE ||
    !isBox(viewBox) ||
    viewBox[2] <= 0 ||
    viewBox[3] <= 0
  ) {
    throw new Error(`${NAME}: needs the SVG xmlns and a viewBox with an area`);
  }
  return { shapes: parseShapes(tags), viewBox };
}

function parseTag(source: string): Tag {
  const name = TAG_NAME.exec(source)?.[0] ?? "";
  const allowed = ATTRIBUTES.get(name);
  if (allowed === undefined || !TAG.test(source)) {
    throw new Error(
      `${NAME}: cannot draw ${source} (only <svg>, <g> and <path>)`
    );
  }
  const attributes = new Map<string, string>();
  for (const [, key = "", value = ""] of source.matchAll(ATTRIBUTE)) {
    if (!allowed.includes(key) || attributes.has(key)) {
      throw new Error(`${NAME}: unsupported or repeated ${key} in ${source}`);
    }
    attributes.set(key, value);
  }
  const closing = source.startsWith("</");
  return {
    attributes,
    closing,
    name,
    selfClosing: source.endsWith("/>"),
    source,
  };
}

// The paths in order, each moved by the translate() of every <g> around it.
function parseShapes(tags: Tag[]): Shape[] {
  const offsets: Point[] = []; // one per open <g>
  const shapes: Shape[] = [];
  for (const tag of tags) {
    const offset = offsets.at(-1) ?? ORIGIN;
    if (tag.name === "path" && tag.selfClosing) {
      shapes.push(parsePath(tag, offset, `${NAME}, path ${shapes.length + 1}`));
    } else if (tag.name === "g" && tag.closing && offsets.length > 0) {
      offsets.pop();
    } else if (tag.name === "g" && !(tag.closing || tag.selfClosing)) {
      offsets.push(
        add(offset, parseTranslate(tag.attributes.get("transform")))
      );
    } else {
      throw new Error(
        `${NAME}: unexpected ${tag.source} (inside <svg> go only <g>...</g> and <path .../>)`
      );
    }
  }
  if (offsets.length > 0 || shapes.length === 0) {
    throw new Error(`${NAME}: needs a <path .../> and a </g> for every <g>`);
  }
  return shapes;
}

function parsePath(tag: Tag, offset: Point, label: string): Shape {
  const fill = tag.attributes.get("fill") ?? "";
  if (!HEX_COLOR.test(fill)) {
    throw new Error(`${label}: unsupported fill "${fill}" (only #rrggbb)`);
  }
  return {
    fill: [1, 3, 5].map((i) => Number.parseInt(fill.slice(i, i + 2), 16) / 255),
    polygons: trace(tag.attributes.get("d") ?? "", label).map((polygon) =>
      polygon.map((point) => add(point, offset))
    ),
  };
}

function parseTranslate(transform = "translate(0)"): Point {
  const args =
    TRANSLATE.exec(transform)?.groups?.args ??
    fail(`${NAME}: unsupported transform "${transform}" (only translate())`);
  const [x, y = 0, ...rest] = parseNumbers(args, "translate()");
  if (x === undefined || rest.length > 0) {
    throw new Error(
      `${NAME}: translate() takes one or two numbers, not "${args}"`
    );
  }
  return { x, y };
}

function parseNumbers(text: string, context: string): number[] {
  return text
    .trim()
    .split(SEPARATOR)
    .map((part) =>
      NUMBER.test(part)
        ? Number(part)
        : fail(`${NAME}: ${context} has "${part}", not a number`)
    );
}

// Path data

// The subpaths of straight-line path data, in the path's own coordinates.
// Filling closes each one, Z or not.
function trace(d: string, label: string): Point[][] {
  const polygons: Point[][] = [];
  let polygon: Point[] | undefined; // the subpath being drawn, if any
  let start = ORIGIN;
  let current = ORIGIN;
  for (const step of parseSegments(d, label).flatMap((s) =>
    toSteps(s, label)
  )) {
    const point = { ...current };
    for (const [index, axis] of step.axes.entries()) {
      const value = at(step.values, index);
      point[axis] = step.relative ? current[axis] + value : value;
    }
    if (step.command === "Z") {
      polygon = undefined;
      current = start;
      continue;
    }
    if (step.command === "M") {
      polygon = [point];
      polygons.push(polygon);
      start = point;
    } else if (polygon === undefined) {
      // A line after Z starts a new subpath where the closed one began.
      polygon = [current, point];
      polygons.push(polygon);
    } else {
      polygon.push(point);
    }
    current = point;
  }
  return polygons;
}

function parseSegments(d: string, label: string): Segment[] {
  const segments: Segment[] = [];
  for (const [, letter, numeral, other] of d.matchAll(PATH_TOKEN)) {
    const segment = segments.at(-1);
    if (
      other !== undefined ||
      (numeral !== undefined && segment === undefined)
    ) {
      throw new Error(
        `${label}: unexpected "${other ?? numeral}" in the path data`
      );
    }
    if (letter !== undefined) {
      segments.push({ letter, numbers: [] });
    } else if (numeral !== undefined) {
      segment?.numbers.push(Number(numeral));
    }
  }
  if (segments[0]?.letter.toUpperCase() !== "M") {
    throw new Error(`${label}: path data must start with M or m`);
  }
  return segments;
}

// One step per repetition of a command. Pairs after a moveto's first are
// implicit linetos.
function toSteps({ letter, numbers }: Segment, label: string): Step[] {
  const command = letter.toUpperCase();
  const axes =
    AXES.get(command) ??
    fail(
      `${label}: unsupported path command "${letter}" (only M, L, H, V and Z)`
    );
  const count = axes.length === 0 ? 1 : numbers.length / axes.length;
  if (
    !Number.isInteger(count) ||
    count === 0 ||
    (axes.length === 0 && numbers.length > 0)
  ) {
    throw new Error(
      `${label}: ${letter} takes ${axes.length} number(s) per step, not ${numbers.length}`
    );
  }
  return Array.from({ length: count }, (_, index) => ({
    axes,
    command: command === "M" && index > 0 ? "L" : command,
    relative: letter !== command,
    values: numbers.slice(index * axes.length, (index + 1) * axes.length),
  }));
}

// Framing

// favicon.svg's own framing: the viewBox fills the square, centered along its
// shorter side (preserveAspectRatio's default, xMidYMid meet).
function frameAsSvg([x, y, width, height]: Box, size: number): Frame {
  const scale = size / Math.max(width, height);
  return {
    scale,
    x: (size - width * scale) / 2 - x * scale,
    y: (size - height * scale) / 2 - y * scale,
  };
}

// Centers the paths' bounding box, with side(width, height) spanning a share
// of the icon.
function frameAround(
  shapes: Shape[],
  size: number,
  share: number,
  side: (width: number, height: number) => number
): Frame {
  const points = shapes.flatMap((shape) => shape.polygons.flat());
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const scale = (share * size) / side(maxX - minX, maxY - minY);
  return {
    scale,
    x: size / 2 - ((minX + maxX) / 2) * scale,
    y: size / 2 - ((minY + maxY) / 2) * scale,
  };
}

// Rasterizing

// The shapes in path order, each by its coverage over what is below, as a
// PNG. background is 0 (transparent) or 1 (white).
function renderPng(
  shapes: Shape[],
  size: number,
  frame: Frame,
  background: number
): Buffer {
  const pixels = new Float64Array(size * size * 4).fill(background);
  for (const { fill, polygons } of shapes) {
    const projected = polygons.map((polygon) =>
      polygon.map((point) => ({
        x: point.x * frame.scale + frame.x,
        y: point.y * frame.scale + frame.y,
      }))
    );
    for (const [index, amount] of coverage(projected, size).entries()) {
      if (amount > 0) {
        blend(pixels, index * 4, fill, Math.min(1, amount));
      }
    }
  }
  // Each row opens with its filter type, 0 (none): alloc's zero.
  const scanlines = Buffer.alloc(size * (size * 4 + 1));
  for (let pixel = 0; pixel < size * size; pixel += 1) {
    const offset = pixel * 4;
    // A fully transparent pixel stays all zero: its color is never seen.
    for (
      let channel = 0;
      toByte(at(pixels, offset + 3)) > 0 && channel < 4;
      channel += 1
    ) {
      scanlines[offset + Math.floor(pixel / size) + 1 + channel] = toByte(
        at(pixels, offset + channel)
      );
    }
  }
  return encodePng(size, scanlines);
}

// The share of each pixel the polygons cover, from 0 to 1, by SVG's default
// nonzero rule, so overlapping subpaths fill as a browser draws them.
function coverage(polygons: Point[][], size: number): Float64Array {
  const edges: Edge[] = [];
  for (const polygon of polygons) {
    let from = polygon.at(-1);
    for (const to of polygon) {
      // A horizontal edge crosses no scanline.
      if (from !== undefined && from.y !== to.y) {
        const down = from.y < to.y;
        const [top, bottom] = down ? [from, to] : [to, from];
        const slope = (bottom.x - top.x) / (bottom.y - top.y);
        edges.push({
          bottom: bottom.y,
          direction: down ? 1 : -1,
          slope,
          top: top.y,
          xAtTop: top.x,
        });
      }
      from = to;
    }
  }
  const cover = new Float64Array(size * size);
  for (let row = 0; row < size; row += 1) {
    const line = cover.subarray(row * size, (row + 1) * size);
    for (let sample = 0; sample < SUBSAMPLES; sample += 1) {
      fillScanline(line, edges, row + (sample + 0.5) / SUBSAMPLES);
    }
  }
  return cover;
}

// One sub-scanline: inside wherever the winding count is not zero.
function fillScanline(line: Float64Array, edges: Edge[], y: number): void {
  // Half-open, so a vertex two edges share is crossed once.
  const crossings = edges
    .filter((edge) => edge.top <= y && y < edge.bottom)
    .map((edge) => ({
      direction: edge.direction,
      x: edge.xAtTop + (y - edge.top) * edge.slope,
    }))
    .sort((a, b) => a.x - b.x);
  let winding = 0;
  let enter = 0;
  for (const { direction, x } of crossings) {
    if (winding === 0) {
      enter = x;
    }
    winding += direction;
    if (winding === 0) {
      addSpan(line, enter, x);
    }
  }
}

// Adds what one sub-scanline covers of each pixel between from and to.
function addSpan(line: Float64Array, from: number, to: number): void {
  const start = Math.max(0, from);
  const end = Math.min(line.length, to);
  for (let column = Math.floor(start); column < end; column += 1) {
    const share = Math.min(end, column + 1) - Math.max(start, column);
    line[column] = at(line, column) + share * (1 / SUBSAMPLES);
  }
}

// Source over, in straight alpha: over transparency an edge pixel keeps the
// fill's own color and only its alpha drops, so edges get no dark fringe.
function blend(
  pixels: Float64Array,
  offset: number,
  fill: number[],
  alpha: number
): void {
  const below = at(pixels, offset + 3) * (1 - alpha);
  const total = alpha + below;
  for (const [channel, color] of fill.entries()) {
    pixels[offset + channel] =
      (color * alpha + at(pixels, offset + channel) * below) / total;
  }
  pixels[offset + 3] = total;
}

function toByte(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
}

// PNG and ICO

function encodePng(size: number, scanlines: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  // 8 bits per channel, RGBA; bytes 10 to 12 stay 0: deflate, the standard
  // filters, no interlacing.
  header.set([8, 6], 8);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(scanlines, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const bytes = Buffer.alloc(data.length + 12);
  bytes.writeUInt32BE(data.length, 0);
  bytes.write(type, 4, "ascii");
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(data, crc32(type)), data.length + 8);
  return bytes;
}

// An ICONDIR, one ICONDIRENTRY per image, then the images as PNG, which
// every browser and Windows since Vista reads.
function encodeIco(images: [size: number, png: Buffer][]): Buffer {
  const directory = Buffer.alloc(6 + 16 * images.length);
  directory.writeUInt16LE(1, 2); // type 1, an icon
  directory.writeUInt16LE(images.length, 4);
  let offset = directory.length;
  for (const [index, [size, png]] of images.entries()) {
    // Width, height, no palette, reserved, 1 color plane, 32 bits per pixel.
    directory.set([size, size, 0, 0, 1, 0, 32, 0], 6 + 16 * index);
    directory.writeUInt32LE(png.length, 6 + 16 * index + 8);
    directory.writeUInt32LE(offset, 6 + 16 * index + 12);
    offset += png.length;
  }
  return Buffer.concat([directory, ...images.map(([, png]) => png)]);
}

const mark = parseSvg(readFileSync(SVG, "utf8"));
const asSvg = (size: number): Buffer =>
  renderPng(mark.shapes, size, frameAsSvg(mark.viewBox, size), 0);
const around = (size: number, share: number, side: typeof Math.max): Buffer =>
  renderPng(mark.shapes, size, frameAround(mark.shapes, size, share, side), 1);
// Everything renders before anything is written, so a favicon.svg this cannot
// draw leaves the committed icons as they were.
const icons: [string, Buffer][] = [
  ["favicon.ico", encodeIco([16, 32, 48].map((size) => [size, asSvg(size)]))],
  ["favicon-32x32.png", asSvg(32)],
  ["icon-192.png", asSvg(192)],
  ["icon-512.png", asSvg(512)],
  // iOS rounds the corners itself, so the mark keeps a margin: its larger
  // side spans 70% of the icon.
  ["apple-touch-icon.png", around(180, 0.7, Math.max)],
  // A launcher may crop a maskable icon to any shape that keeps a centered
  // circle of radius 40% of the icon, so the box's diagonal spans 80%.
  ["icon-maskable-512.png", around(512, 0.8, Math.hypot)],
];
for (const [name, bytes] of icons) {
  const file = join(OUT, name);
  writeFileSync(file, bytes);
  console.log(`${relative(".", file).padEnd(30)} ${bytes.length} bytes`);
}
