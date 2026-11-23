import type { Design, Point, Rect } from "./types";

export interface FloorplanInput {
  totalCellArea: number;
  utilization: number;
  aspectRatio?: number;
  margin?: number;
  siteW?: number;
  rowH?: number;
}

export interface FloorplanRow {
  index: number;
  rect: Rect;
  siteCount: number;
}

export interface FloorplanResult {
  core: Rect;
  die: Rect;
  rows: FloorplanRow[];
  rowCount: number;
  siteCount: number;
  coreArea: number;
  dieArea: number;
  achievedUtilization: number;
  achievedAspectRatio: number;
}

export interface Macro {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  halo: number;
}

export type MacroViolationType = "out-of-core" | "overlap" | "invalid-size";

export interface MacroViolation {
  type: MacroViolationType;
  macroId: string;
  otherMacroId?: string;
  message: string;
}

export type DieEdge = "left" | "right" | "bottom" | "top";

export interface IoPinInput {
  id: string;
  name?: string;
  x: number;
  y: number;
  edge?: DieEdge;
}

export interface SnappedIoPin extends IoPinInput {
  edge: DieEdge;
}

export interface WirelengthEstimate {
  /** Rough educational wirelength estimate (not routed length). */
  totalWirelength: number;
  netCount: number;
  method: "placement-hpwl" | "area-estimate";
  note: string;
}

/**
 * Computes die, core, and standard-cell rows snapped to integer site counts and integer row counts.
 * Aspect ratio is defined as coreWidth / coreHeight.
 */
export function computeFloorplan(input: FloorplanInput): FloorplanResult {
  const totalCellArea = Math.max(0, input.totalCellArea);
  const utilization = Math.min(1, Math.max(0.01, input.utilization));
  const aspectRatio =
    input.aspectRatio && input.aspectRatio > 0 ? input.aspectRatio : 1;
  const margin = Math.max(0, input.margin ?? 0);
  const siteW = input.siteW && input.siteW > 0 ? input.siteW : 1;
  const rowH = input.rowH && input.rowH > 0 ? input.rowH : 1;

  const targetCoreArea = totalCellArea / utilization;
  const idealHeight = Math.sqrt(targetCoreArea / aspectRatio);
  const idealWidth = idealHeight * aspectRatio;

  const rowCount = Math.max(1, Math.ceil(idealHeight / rowH));
  const siteCount = Math.max(1, Math.ceil(idealWidth / siteW));

  const coreWidth = siteCount * siteW;
  const coreHeight = rowCount * rowH;

  const core: Rect = {
    x: margin,
    y: margin,
    width: coreWidth,
    height: coreHeight,
  };

  const die: Rect = {
    x: 0,
    y: 0,
    width: coreWidth + 2 * margin,
    height: coreHeight + 2 * margin,
  };

  const rows: FloorplanRow[] = Array.from({ length: rowCount }, (_, index) => ({
    index,
    siteCount,
    rect: {
      x: core.x,
      y: core.y + index * rowH,
      width: coreWidth,
      height: rowH,
    },
  }));

  const coreArea = coreWidth * coreHeight;
  const dieArea = die.width * die.height;

  return {
    core,
    die,
    rows,
    rowCount,
    siteCount,
    coreArea,
    dieArea,
    achievedUtilization: coreArea > 0 ? totalCellArea / coreArea : 0,
    achievedAspectRatio: coreHeight > 0 ? coreWidth / coreHeight : 1,
  };
}

function strictlyIntersects(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Checks macro bounds against the core rectangle and detects pairwise overlaps including keepout halos.
 */
export function checkMacros(
  core: Rect,
  macros: ReadonlyArray<Macro>,
): MacroViolation[] {
  const violations: MacroViolation[] = [];

  for (const m of macros) {
    if (m.w <= 0 || m.h <= 0 || m.halo < 0) {
      violations.push({
        type: "invalid-size",
        macroId: m.id,
        message: `Macro "${m.id}" has invalid dimensions (w=${m.w}, h=${m.h}, halo=${m.halo}).`,
      });
      continue;
    }

    const outLeft = m.x < core.x;
    const outBottom = m.y < core.y;
    const outRight = m.x + m.w > core.x + core.width;
    const outTop = m.y + m.h > core.y + core.height;

    if (outLeft || outBottom || outRight || outTop) {
      violations.push({
        type: "out-of-core",
        macroId: m.id,
        message: `Macro "${m.id}" extends outside the core boundary.`,
      });
    }
  }

  for (let i = 0; i < macros.length; i++) {
    const a = macros[i];
    if (a.w <= 0 || a.h <= 0 || a.halo < 0) continue;
    const boxA: Rect = {
      x: a.x - a.halo,
      y: a.y - a.halo,
      width: a.w + 2 * a.halo,
      height: a.h + 2 * a.halo,
    };

    for (let j = i + 1; j < macros.length; j++) {
      const b = macros[j];
      if (b.w <= 0 || b.h <= 0 || b.halo < 0) continue;
      const boxB: Rect = {
        x: b.x - b.halo,
        y: b.y - b.halo,
        width: b.w + 2 * b.halo,
        height: b.h + 2 * b.halo,
      };

      if (strictlyIntersects(boxA, boxB)) {
        violations.push({
          type: "overlap",
          macroId: a.id,
          otherMacroId: b.id,
          message: `Macros "${a.id}" and "${b.id}" overlap (including keepout halos).`,
        });
      }
    }
  }

  return violations;
}

function isRect(value: Readonly<Record<string, Point>> | Rect): value is Rect {
  return (
    typeof (value as Rect).width === "number" &&
    typeof (value as Rect).height === "number"
  );
}

/**
 * Rough wirelength estimate ("ước lượng") for educational exploration only.
 * Uses pin HPWL when a placement map or cell positions are available,
 * otherwise falls back to a rough area-based scaling estimate.
 */
export function estimateWireLength(
  design: Design,
  tempPlacement?: Readonly<Record<string, Point>> | Rect,
): WirelengthEstimate {
  const pinToCell = new Map<string, string>();
  const cellPos = new Map<string, Point>();
  const pinOffset = new Map<string, Point>();

  const placementMap =
    tempPlacement && !isRect(tempPlacement) ? tempPlacement : undefined;

  for (const cell of design.cells) {
    const pos = placementMap?.[cell.id] ?? cell.position;
    if (pos) cellPos.set(cell.id, pos);
    for (const pin of cell.pins) {
      pinToCell.set(pin.id, cell.id);
      pinOffset.set(pin.id, pin.offset);
    }
  }

  const allCellsPlaced =
    design.cells.length > 0 && design.cells.every((c) => cellPos.has(c.id));

  if (allCellsPlaced) {
    let total = 0;
    for (const net of design.nets) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let count = 0;

      for (const pinId of net.pinIds) {
        const cid = pinToCell.get(pinId);
        if (!cid) continue;
        const base = cellPos.get(cid);
        const off = pinOffset.get(pinId);
        if (!base || !off) continue;
        const px = base.x + off.x;
        const py = base.y + off.y;
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);
        count++;
      }

      if (count >= 2) {
        total += maxX - minX + (maxY - minY);
      }
    }

    return {
      totalWirelength: Number(total.toFixed(2)),
      netCount: design.nets.length,
      method: "placement-hpwl",
      note: "Ước lượng (HPWL sơ bộ theo vị trí cell, chưa tính routing thật).",
    };
  }

  const boxArea =
    tempPlacement && isRect(tempPlacement)
      ? Math.max(1, tempPlacement.width * tempPlacement.height)
      : Math.max(
          1,
          design.cells.reduce((sum, c) => sum + c.width * c.height, 0) / 0.6,
        );
  const span = Math.sqrt(boxArea);
  const netFactor = Math.max(1, design.nets.length);
  const avgStep = span * 0.25;

  return {
    totalWirelength: Number((netFactor * avgStep).toFixed(2)),
    netCount: design.nets.length,
    method: "area-estimate",
    note: "Ước lượng thô theo diện tích (educational area-based estimate).",
  };
}

/**
 * Snaps I/O pins onto the nearest edge (or specified edge) of the die rectangle.
 */
export function snapPinsToEdge<T extends IoPinInput>(
  pins: ReadonlyArray<T>,
  die: Rect,
): Array<T & { edge: DieEdge }> {
  const left = die.x;
  const right = die.x + die.width;
  const bottom = die.y;
  const top = die.y + die.height;

  const clampX = (val: number) => Math.min(right, Math.max(left, val));
  const clampY = (val: number) => Math.min(top, Math.max(bottom, val));

  return pins.map((pin) => {
    const cx = clampX(pin.x);
    const cy = clampY(pin.y);

    let edge: DieEdge;
    if (pin.edge) {
      edge = pin.edge;
    } else {
      const distances: Array<{ edge: DieEdge; dist: number }> = [
        { edge: "left", dist: Math.abs(cx - left) },
        { edge: "right", dist: Math.abs(right - cx) },
        { edge: "bottom", dist: Math.abs(cy - bottom) },
        { edge: "top", dist: Math.abs(top - cy) },
      ];
      distances.sort((a, b) => a.dist - b.dist);
      edge = distances[0].edge;
    }

    let snappedX = cx;
    let snappedY = cy;
    if (edge === "left") snappedX = left;
    else if (edge === "right") snappedX = right;
    else if (edge === "bottom") snappedY = bottom;
    else snappedY = top;

    return {
      ...pin,
      x: snappedX,
      y: snappedY,
      edge,
    };
  });
}
