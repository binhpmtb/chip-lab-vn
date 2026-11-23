import type { IoPinInput } from "./floorplan";
import { hpwl, overlapArea } from "./hpwl";
import { placeRandom } from "./placeRandom";
import type { Cell, Design, Point, Rect } from "./types";

export interface PlaceForceOptions {
  /** Number of force-directed + spreading iterations. Default: 35. */
  iterations?: number;
  /** Blend factor [0.05..1] toward equilibrium target each round. Default: 0.55. */
  damping?: number;
  /** Deterministic seed used when initialPositions are not supplied. Default: 1. */
  seed?: number;
  /** Site width in world units. Default: 1. */
  siteW?: number;
  /** Row height in world units. Default: 1. */
  rowH?: number;
  /** Optional starting positions. Defaults to seeded placeRandom within core. */
  initialPositions?: Readonly<Record<string, Point>>;
  /** Optional explicit I/O pin anchors matching Net.ioPorts names or ids. */
  ioPins?: ReadonlyArray<Pick<IoPinInput, "name" | "x" | "y"> & { id?: string }>;
  /** Optional map from I/O port name or net ID to anchor Point. */
  anchors?: Readonly<Record<string, Point>>;
  /** Spring weight for real or virtual I/O anchors. Default: 1.5. */
  ioWeight?: number;
  /** Number of overlap-repulsion spreading sub-passes per iteration. Default: 4. */
  spreadPasses?: number;
  /** Extra spacing margin (in world units) during spreading. Default: 0.25. */
  spreadPadding?: number;
}

export interface PlaceForceResult {
  /** Final cell positions after all iterations. */
  positions: Record<string, Point>;
  /** History of positions per round (index 0 = initial, index N = final) for UI playback. */
  history: Array<Record<string, Point>>;
  /** Total HPWL recorded at each history frame. */
  hpwlHistory: number[];
  /** Total pairwise overlap area recorded at each history frame. */
  overlapHistory: number[];
}

function clampToCore(x: number, y: number, w: number, h: number, core: Rect): Point {
  const maxX = Math.max(core.x, core.x + core.width - w);
  const maxY = Math.max(core.y, core.y + core.height - h);
  return {
    x: Math.min(maxX, Math.max(core.x, x)),
    y: Math.min(maxY, Math.max(core.y, y)),
  };
}

function clonePositions(pos: Readonly<Record<string, Point>>): Record<string, Point> {
  const out: Record<string, Point> = {};
  for (const [k, v] of Object.entries(pos)) {
    out[k] = { x: v.x, y: v.y };
  }
  return out;
}

/**
 * Picks up to 4 well-separated cells in the connectivity graph using BFS sweeps
 * so designs without explicit I/O ports still stay anchored across the core.
 */
function pickGraphCornerCells(
  cells: ReadonlyArray<Cell>,
  adj: ReadonlyArray<ReadonlyArray<number>>,
): number[] {
  if (cells.length === 0) return [];
  if (cells.length === 1) return [0];

  const bfsDistances = (starts: number[]): number[] => {
    const dist = new Array<number>(cells.length).fill(-1);
    const queue: number[] = [];
    for (const s of starts) {
      dist[s] = 0;
      queue.push(s);
    }
    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      for (const v of adj[u]) {
        if (dist[v] === -1) {
          dist[v] = dist[u] + 1;
          queue.push(v);
        }
      }
    }
    return dist;
  };

  const farthestFrom = (dist: number[], fallback: number): number => {
    let best = fallback;
    let bestDist = -1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] > bestDist) {
        bestDist = dist[i];
        best = i;
      }
    }
    return best;
  };

  const d0 = bfsDistances([0]);
  const a = farthestFrom(d0, 0);
  const da = bfsDistances([a]);
  const b = farthestFrom(da, cells.length - 1);
  if (cells.length <= 2 || a === b) {
    return a === b ? [0, cells.length - 1] : [a, b];
  }

  const db = bfsDistances([b]);
  const chosen = new Set<number>([a, b]);

  // Pick a third cell maximizing minimum distance to {a, b}
  let c = -1;
  let bestScoreC = -1;
  for (let i = 0; i < cells.length; i++) {
    if (chosen.has(i)) continue;
    const score = Math.min(da[i] < 0 ? 999 : da[i], db[i] < 0 ? 999 : db[i]);
    if (score > bestScoreC) {
      bestScoreC = score;
      c = i;
    }
  }
  if (c >= 0) chosen.add(c);

  if (cells.length >= 4 && c >= 0) {
    const dc = bfsDistances([c]);
    let d = -1;
    let bestScoreD = -1;
    for (let i = 0; i < cells.length; i++) {
      if (chosen.has(i)) continue;
      const score = Math.min(
        da[i] < 0 ? 999 : da[i],
        db[i] < 0 ? 999 : db[i],
        dc[i] < 0 ? 999 : dc[i],
      );
      if (score > bestScoreD) {
        bestScoreD = score;
        d = i;
      }
    }
    if (d >= 0) chosen.add(d);
  }

  return Array.from(chosen);
}

/**
 * Simple force-directed / quadratic placement:
 * - Pulls each cell toward the weighted centroid of connected pins and I/O anchors.
 * - Anchors cells to I/O ports (or deterministic graph-extremal core anchors when no I/O ports exist)
 *   so the layout does not collapse into a single point.
 * - Applies iterative overlap-repulsion spreading and core clamping each round.
 * - Returns full per-round position history for UI playback.
 */
export function placeForce(
  design: Design,
  core: Rect,
  options: PlaceForceOptions = {},
): PlaceForceResult {
  const iterations = Math.max(1, Math.floor(options.iterations ?? 35));
  const damping = Math.min(1, Math.max(0.05, options.damping ?? 0.55));
  const seed = options.seed ?? 1;
  const siteW = options.siteW && options.siteW > 0 ? options.siteW : 1;
  const rowH = options.rowH && options.rowH > 0 ? options.rowH : 1;
  const ioWeight = Math.max(0.1, options.ioWeight ?? 1.5);
  const spreadPasses = Math.max(1, Math.floor(options.spreadPasses ?? 6));
  const spreadPadding = Math.max(0, options.spreadPadding ?? 0.25);

  const cells = design.cells;
  const n = cells.length;

  let current = options.initialPositions
    ? clonePositions(options.initialPositions)
    : placeRandom(design, core, { seed, siteW, rowH });

  // Ensure every cell has a clamped starting point
  for (const cell of cells) {
    const p = current[cell.id] ?? cell.position ?? { x: core.x, y: core.y };
    current[cell.id] = clampToCore(p.x, p.y, cell.width * siteW, cell.height * rowH, core);
  }

  const history: Array<Record<string, Point>> = [clonePositions(current)];
  const hpwlHistory: number[] = [hpwl(design, current)];
  const overlapHistory: number[] = [overlapArea(design, current, { siteW, rowH })];

  if (n === 0) {
    return { positions: current, history, hpwlHistory, overlapHistory };
  }

  const cellIndexById = new Map<string, number>();
  const pinToCellIdx = new Map<string, { cellIdx: number; offset: Point }>();
  cells.forEach((cell, idx) => {
    cellIndexById.set(cell.id, idx);
    for (const pin of cell.pins) {
      pinToCellIdx.set(pin.id, { cellIdx: idx, offset: pin.offset });
    }
  });

  // Lookup explicit I/O pins
  const explicitIoMap = new Map<string, Point>();
  if (options.ioPins) {
    for (const pin of options.ioPins) {
      const pt = { x: pin.x, y: pin.y };
      if (pin.name) explicitIoMap.set(pin.name, pt);
      if (pin.id) explicitIoMap.set(pin.id, pt);
    }
  }
  if (options.anchors) {
    for (const [key, pt] of Object.entries(options.anchors)) {
      explicitIoMap.set(key, pt);
    }
  }

  interface NetEndpoint {
    cellIdx: number;
    offset: Point;
  }
  interface PreparedNet {
    endpoints: NetEndpoint[];
    ioPoints: Point[];
    cliqueWeight: number;
  }

  const adj: number[][] = Array.from({ length: n }, () => []);
  const preparedNets: PreparedNet[] = [];
  let totalIoAnchors = 0;

  // Deterministic edge allocation for I/O ports lacking explicit coordinates
  let inputIdx = 0;
  let outputIdx = 0;
  let inoutIdx = 0;
  const totalInputs = design.nets.reduce(
    (s, net) => s + (net.ioPorts?.filter((p) => p.direction === "input").length ?? 0),
    0,
  );
  const totalOutputs = design.nets.reduce(
    (s, net) => s + (net.ioPorts?.filter((p) => p.direction === "output").length ?? 0),
    0,
  );
  const totalInouts = design.nets.reduce(
    (s, net) => s + (net.ioPorts?.filter((p) => p.direction === "inout").length ?? 0),
    0,
  );

  for (const net of design.nets) {
    const endpoints: NetEndpoint[] = [];
    for (const pinId of net.pinIds) {
      const info = pinToCellIdx.get(pinId);
      if (info) endpoints.push(info);
    }

    const ioPoints: Point[] = [];
    const netAnchor = explicitIoMap.get(net.id);
    if (netAnchor) {
      ioPoints.push(netAnchor);
    }
    if (net.ioPorts) {
      for (const port of net.ioPorts) {
        const pt = explicitIoMap.get(port.name);
        if (pt) {
          ioPoints.push(pt);
        } else if (port.direction === "input") {
          const frac = (inputIdx + 1) / (totalInputs + 1);
          inputIdx++;
          ioPoints.push({ x: core.x, y: core.y + frac * core.height });
        } else if (port.direction === "output") {
          const frac = (outputIdx + 1) / (totalOutputs + 1);
          outputIdx++;
          ioPoints.push({ x: core.x + core.width, y: core.y + frac * core.height });
        } else {
          const frac = (inoutIdx + 1) / (totalInouts + 1);
          inoutIdx++;
          ioPoints.push({ x: core.x + frac * core.width, y: core.y });
        }
      }
    }

    const degree = endpoints.length + ioPoints.length;
    if (degree < 2 || endpoints.length === 0) continue;

    for (let a = 0; a < endpoints.length; a++) {
      for (let b = a + 1; b < endpoints.length; b++) {
        const u = endpoints[a].cellIdx;
        const v = endpoints[b].cellIdx;
        if (u !== v) {
          adj[u].push(v);
          adj[v].push(u);
        }
      }
    }

    totalIoAnchors += ioPoints.length;
    preparedNets.push({
      endpoints,
      ioPoints,
      cliqueWeight: 1 / Math.max(1, degree - 1),
    });
  }

  // Fallback perimeter anchors for netlists without explicit I/O ports (prevents collapse)
  const virtualAnchors = new Map<number, Point>();
  if (totalIoAnchors < 2) {
    const cornerIndices = pickGraphCornerCells(cells, adj);
    const cornerTargets: Point[] = [
      { x: core.x + core.width * 0.08, y: core.y + core.height * 0.5 },
      { x: core.x + core.width * 0.92, y: core.y + core.height * 0.5 },
      { x: core.x + core.width * 0.5, y: core.y + core.height * 0.08 },
      { x: core.x + core.width * 0.5, y: core.y + core.height * 0.92 },
    ];
    cornerIndices.forEach((cellIdx, i) => {
      if (i < cornerTargets.length) {
        virtualAnchors.set(cellIdx, cornerTargets[i]);
      }
    });
  }

  const cellW = cells.map((c) => c.width * siteW);
  const cellH = cells.map((c) => c.height * rowH);
  const xs = cells.map((c) => current[c.id].x);
  const ys = cells.map((c) => current[c.id].y);

  const sumX = new Float64Array(n);
  const sumY = new Float64Array(n);
  const sumW = new Float64Array(n);

  for (let iter = 0; iter < iterations; iter++) {
    sumX.fill(0);
    sumY.fill(0);
    sumW.fill(0);

    // 1. Quadratic / force-directed attraction along nets + I/O anchors
    for (const net of preparedNets) {
      const w = net.cliqueWeight;
      const m = net.endpoints.length;

      for (let i = 0; i < m; i++) {
        const ei = net.endpoints[i];
        for (let j = 0; j < m; j++) {
          if (i === j) continue;
          const ej = net.endpoints[j];
          if (ei.cellIdx === ej.cellIdx) continue;
          const targetX = xs[ej.cellIdx] + ej.offset.x - ei.offset.x;
          const targetY = ys[ej.cellIdx] + ej.offset.y - ei.offset.y;
          sumX[ei.cellIdx] += w * targetX;
          sumY[ei.cellIdx] += w * targetY;
          sumW[ei.cellIdx] += w;
        }
        for (const ioPt of net.ioPoints) {
          const wIo = w * ioWeight;
          sumX[ei.cellIdx] += wIo * (ioPt.x - ei.offset.x);
          sumY[ei.cellIdx] += wIo * (ioPt.y - ei.offset.y);
          sumW[ei.cellIdx] += wIo;
        }
      }
    }

    for (const [cellIdx, anchorPt] of virtualAnchors.entries()) {
      const wAnchor = 0.85;
      sumX[cellIdx] += wAnchor * (anchorPt.x - cellW[cellIdx] * 0.5);
      sumY[cellIdx] += wAnchor * (anchorPt.y - cellH[cellIdx] * 0.5);
      sumW[cellIdx] += wAnchor;
    }

    // Decaying step size helps smooth convergence
    const step = damping * (1 - 0.35 * (iter / iterations));
    for (let i = 0; i < n; i++) {
      if (sumW[i] > 0) {
        const targetX = sumX[i] / sumW[i];
        const targetY = sumY[i] / sumW[i];
        xs[i] = xs[i] + step * (targetX - xs[i]);
        ys[i] = ys[i] + step * (targetY - ys[i]);
      }
      const clamped = clampToCore(xs[i], ys[i], cellW[i], cellH[i], core);
      xs[i] = clamped.x;
      ys[i] = clamped.y;
    }

    // 2. Spreading / overlap repulsion pass so cells don't pile on top of each other
    for (let pass = 0; pass < spreadPasses; pass++) {
      for (let i = 0; i < n; i++) {
        const wi = cellW[i] + spreadPadding;
        const hi = cellH[i] + spreadPadding;
        const cxi = xs[i] + cellW[i] * 0.5;
        const cyi = ys[i] + cellH[i] * 0.5;

        for (let j = i + 1; j < n; j++) {
          const wj = cellW[j] + spreadPadding;
          const hj = cellH[j] + spreadPadding;
          const cxj = xs[j] + cellW[j] * 0.5;
          const cyj = ys[j] + cellH[j] * 0.5;

          const dx = cxj - cxi;
          const dy = cyj - cyi;
          const reqX = (wi + wj) * 0.5;
          const reqY = (hi + hj) * 0.5;
          const ox = reqX - Math.abs(dx);
          const oy = reqY - Math.abs(dy);

          if (ox > 0 && oy > 0) {
            if (ox <= oy) {
              const dir = dx === 0 ? ((i + j) % 2 === 0 ? 1 : -1) : Math.sign(dx);
              const shift = ox * 0.52 * dir;
              xs[i] -= shift;
              xs[j] += shift;
            } else {
              const dir = dy === 0 ? ((i + j) % 2 === 0 ? 1 : -1) : Math.sign(dy);
              const shift = oy * 0.52 * dir;
              ys[i] -= shift;
              ys[j] += shift;
            }
          }
        }
      }

      for (let i = 0; i < n; i++) {
        const clamped = clampToCore(xs[i], ys[i], cellW[i], cellH[i], core);
        xs[i] = clamped.x;
        ys[i] = clamped.y;
      }
    }

    const frame: Record<string, Point> = {};
    for (let i = 0; i < n; i++) {
      frame[cells[i].id] = { x: xs[i], y: ys[i] };
    }
    current = frame;
    history.push(clonePositions(frame));
    hpwlHistory.push(hpwl(design, frame));
    overlapHistory.push(overlapArea(design, frame, { siteW, rowH }));
  }

  return {
    positions: current,
    history,
    hpwlHistory,
    overlapHistory,
  };
}
