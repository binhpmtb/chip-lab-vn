import type { Design, Point, Rect } from "./types";

export interface PlacementGeometryOptions {
  siteW?: number;
  rowH?: number;
}

/**
 * Computes Half-Perimeter Wirelength (HPWL) for every net in the design.
 * Nets with fewer than two placed pins have HPWL = 0.
 */
export function hpwlPerNet(
  design: Design,
  positions: Readonly<Record<string, Point>>,
): Record<string, number> {
  const pinToCell = new Map<string, string>();
  const pinOffsets = new Map<string, Point>();
  const cellPositions = new Map<string, Point>();

  for (const cell of design.cells) {
    const pos = positions[cell.id] ?? cell.position;
    if (pos) cellPositions.set(cell.id, pos);
    for (const pin of cell.pins) {
      pinToCell.set(pin.id, cell.id);
      pinOffsets.set(pin.id, pin.offset);
    }
  }

  const result: Record<string, number> = {};

  for (const net of design.nets) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;

    for (const pinId of net.pinIds) {
      const cellId = pinToCell.get(pinId);
      if (!cellId) continue;
      const base = cellPositions.get(cellId);
      const offset = pinOffsets.get(pinId);
      if (!base || !offset) continue;

      const px = base.x + offset.x;
      const py = base.y + offset.y;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
      count++;
    }

    result[net.id] = count >= 2 ? maxX - minX + (maxY - minY) : 0;
  }

  return result;
}

/**
 * Computes total Half-Perimeter Wirelength (HPWL) summed across all nets.
 */
export function hpwl(
  design: Design,
  positions: Readonly<Record<string, Point>>,
): number {
  const perNet = hpwlPerNet(design, positions);
  let total = 0;
  for (const val of Object.values(perNet)) {
    total += val;
  }
  return total;
}

export function rectOverlapArea(a: Rect, b: Rect): number {
  const ox = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return ox * oy;
}

/**
 * Computes total pairwise cell overlap area for a placement.
 * Touching edges without interior intersection contribute 0.
 */
export function overlapArea(
  design: Design,
  positions: Readonly<Record<string, Point>>,
  options: PlacementGeometryOptions = {},
): number {
  const siteW = options.siteW && options.siteW > 0 ? options.siteW : 1;
  const rowH = options.rowH && options.rowH > 0 ? options.rowH : 1;

  const rects: Rect[] = [];
  for (const cell of design.cells) {
    const pos = positions[cell.id] ?? cell.position;
    if (!pos) continue;
    rects.push({
      x: pos.x,
      y: pos.y,
      width: cell.width * siteW,
      height: cell.height * rowH,
    });
  }

  let total = 0;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      total += rectOverlapArea(rects[i], rects[j]);
    }
  }
  return total;
}
