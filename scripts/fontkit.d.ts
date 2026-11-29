declare module "fontkit" {
  export interface Path {
    scale: (sx: number, sy: number) => Path;
    toSVG: () => string;
    translate: (x: number, y: number) => Path;
  }
  export interface Glyph {
    path: Path;
  }
  export interface GlyphPosition {
    xAdvance: number;
    xOffset: number;
    yOffset: number;
  }
  export interface GlyphRun {
    glyphs: Glyph[];
    positions: GlyphPosition[];
  }
  export interface Font {
    getVariation: (settings: Record<string, number>) => Font;
    layout: (text: string) => GlyphRun;
    type: string;
    unitsPerEm: number;
  }
  export interface FontCollection {
    fonts: Font[];
    type: "TTC" | "DFont";
  }
  export function openSync(filename: string): Font | FontCollection;
}
