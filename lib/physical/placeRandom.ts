import { mulberry32 } from "./rng";
import type { Design, Point, Rect } from "./types";

export interface PlaceRandomOptions {
  seed?: number;
  siteW?: number;
  rowH?: number;
}

/**
 * Places every cell of the design randomly inside the core bounding box using a deterministic seed.
 */
export function placeRandom(
  design: Design,
  core: Rect,
  seedOrOptions: number | PlaceRandomOptions = 1,
): Record<string, Point> {
  const opts: PlaceRandomOptions =
    typeof seedOrOptions === "number" ? { seed: seedOrOptions } : seedOrOptions;

  const seed = opts.seed ?? 1;
  const siteW = opts.siteW && opts.siteW > 0 ? opts.siteW : 1;
  const rowH = opts.rowH && opts.rowH > 0 ? opts.rowH : 1;

  const rand = mulberry32(seed);
  const positions: Record<string, Point> = {};

  for (const cell of design.cells) {
    const cellW = cell.width * siteW;
    const cellH = cell.height * rowH;
    const spanX = Math.max(0, core.width - cellW);
    const spanY = Math.max(0, core.height - cellH);

    positions[cell.id] = {
      x: core.x + rand() * spanX,
      y: core.y + rand() * spanY,
    };
  }

  return positions;
}
