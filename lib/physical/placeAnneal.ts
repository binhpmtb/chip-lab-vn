import { hpwl, overlapArea, rectOverlapArea } from "./hpwl";
import { placeRandom } from "./placeRandom";
import { mulberry32 } from "./rng";
import type { Design, Point, Rect } from "./types";

export interface PlaceAnnealOptions {
  /** Starting temperature. Default: 120. */
  initialTemp?: number;
  /** Multiplicative cooling factor per outer round (0 < coolingRate < 1). Default: 0.94. */
  coolingRate?: number;
  /** Number of outer temperature rounds. Default: 120. */
  iterations?: number;
  /** Proposals attempted per outer round. Default: max(12, cellCount * 2). */
  movesPerRound?: number;
  /** Deterministic PRNG seed. Default: 1. */
  seed?: number;
  /** Penalty multiplier applied to total pairwise cell overlap area. Default: 3. */
  overlapPenalty?: number;
  /** Site width in world units. Default: 1. */
  siteW?: number;
  /** Row height in world units. Default: 1. */
  rowH?: number;
  /** Optional starting positions. Defaults to seeded placeRandom inside core. */
  initialPositions?: Readonly<Record<string, Point>>;
  /** Record a position snapshot every K rounds (0 disables intermediate snapshots). Default: 4. */
  snapshotInterval?: number;
}

export interface AnnealSnapshot {
  round: number;
  temperature: number;
  hpwl: number;
  overlap: number;
  cost: number;
  positions: Record<string, Point>;
}

export interface PlaceAnnealResult {
  /** Final cell positions at the end of the annealing schedule. */
  positions: Record<string, Point>;
  /** HPWL value at each round (index 0 = initial, index iterations = final). */
  hpwlHistory: number[];
  /** Objective cost (HPWL + overlapPenalty * overlap) at each round. */
  costHistory: number[];
  /** Sampled position snapshots for UI playback scrubbing. */
  snapshots: AnnealSnapshot[];
  /** Best objective cost seen during the run. */
  bestCost: number;
  /** Best positions observed during the run. */
  bestPositions: Record<string, Point>;
}

function clampToCore(x: number, y: number, w: number, h: number, core: Rect): Point {
  const maxX = Math.max(core.x, core.x + core.width - w);
  const maxY = Math.max(core.y, core.y + core.height - h);
  return {
    x: Math.min(maxX, Math.max(core.x, x)),
    y: Math.min(maxY, Math.max(core.y, y)),
  };
}

function cloneCoords(
  cellIds: ReadonlyArray<string>,
  xs: Float64Array,
  ys: Float64Array,
): Record<string, Point> {
  const out: Record<string, Point> = {};
  for (let i = 0; i < cellIds.length; i++) {
    out[cellIds[i]] = { x: xs[i], y: ys[i] };
  }
  return out;
}

/**
 * Simulated Annealing placement optimizing cost = HPWL + overlapPenalty * overlapArea.
 * Supports single-cell window shifts and two-cell swaps inside core, with deterministic seed,
 * per-round HPWL history, and sampled snapshots for UI scrubbing.
 */
export function placeAnneal(
  design: Design,
  core: Rect,
  options: PlaceAnnealOptions = {},
): PlaceAnnealResult {
  const initialTemp = Math.max(1e-3, options.initialTemp ?? 120);
  const coolingRate = Math.min(0.9999, Math.max(0.5, options.coolingRate ?? 0.94));
  const iterations = Math.max(1, Math.floor(options.iterations ?? 120));
  const seed = options.seed ?? 1;
  const overlapPenalty = Math.max(0, options.overlapPenalty ?? 3);
  const siteW = options.siteW && options.siteW > 0 ? options.siteW : 1;
  const rowH = options.rowH && options.rowH > 0 ? options.rowH : 1;
  const snapshotInterval = Math.max(0, Math.floor(options.snapshotInterval ?? 4));

  const cells = design.cells;
  const n = cells.length;
  const movesPerRound = Math.max(
    1,
    Math.floor(options.movesPerRound ?? Math.max(12, n * 2)),
  );

  const startMap = options.initialPositions
    ? options.initialPositions
    : placeRandom(design, core, { seed, siteW, rowH });

  if (n === 0) {
    return {
      positions: {},
      hpwlHistory: [0],
      costHistory: [0],
      snapshots: [
        {
          round: 0,
          temperature: initialTemp,
          hpwl: 0,
          overlap: 0,
          cost: 0,
          positions: {},
        },
      ],
      bestCost: 0,
      bestPositions: {},
    };
  }

  const rand = mulberry32(seed ^ 0x9e3779b9);
  const cellIds = cells.map((c) => c.id);
  const cellW = cells.map((c) => c.width * siteW);
  const cellH = cells.map((c) => c.height * rowH);
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const p = startMap[cells[i].id] ?? cells[i].position ?? { x: core.x, y: core.y };
    const clamped = clampToCore(p.x, p.y, cellW[i], cellH[i], core);
    xs[i] = clamped.x;
    ys[i] = clamped.y;
  }

  // Pre-index nets and pin offsets for fast incremental delta evaluation
  const pinLookup = new Map<string, { cellIdx: number; ox: number; oy: number }>();
  cells.forEach((cell, idx) => {
    for (const pin of cell.pins) {
      pinLookup.set(pin.id, { cellIdx: idx, ox: pin.offset.x, oy: pin.offset.y });
    }
  });

  interface NetRef {
    pins: Array<{ cellIdx: number; ox: number; oy: number }>;
  }
  const nets: NetRef[] = [];
  const cellToNets: number[][] = Array.from({ length: n }, () => []);

  for (const net of design.nets) {
    const pins: Array<{ cellIdx: number; ox: number; oy: number }> = [];
    const seenCells = new Set<number>();
    for (const pinId of net.pinIds) {
      const info = pinLookup.get(pinId);
      if (info) {
        pins.push(info);
        seenCells.add(info.cellIdx);
      }
    }
    if (pins.length >= 2) {
      const netIdx = nets.length;
      nets.push({ pins });
      for (const cIdx of seenCells) {
        cellToNets[cIdx].push(netIdx);
      }
    }
  }

  const netHpwls = new Float64Array(nets.length);
  const computeSingleNetHpwl = (netIdx: number): number => {
    const netPins = nets[netIdx].pins;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < netPins.length; i++) {
      const p = netPins[i];
      const px = xs[p.cellIdx] + p.ox;
      const py = ys[p.cellIdx] + p.oy;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return maxX - minX + (maxY - minY);
  };

  let currentHpwl = 0;
  for (let ni = 0; ni < nets.length; ni++) {
    const val = computeSingleNetHpwl(ni);
    netHpwls[ni] = val;
    currentHpwl += val;
  }

  const pairOverlapForCell = (i: number, ignoreIdx = -1): number => {
    const rectI: Rect = { x: xs[i], y: ys[i], width: cellW[i], height: cellH[i] };
    let sum = 0;
    for (let j = 0; j < n; j++) {
      if (j === i || j === ignoreIdx) continue;
      sum += rectOverlapArea(rectI, {
        x: xs[j],
        y: ys[j],
        width: cellW[j],
        height: cellH[j],
      });
    }
    return sum;
  };

  let currentOverlap = 0;
  for (let i = 0; i < n; i++) {
    const rectI: Rect = { x: xs[i], y: ys[i], width: cellW[i], height: cellH[i] };
    for (let j = i + 1; j < n; j++) {
      currentOverlap += rectOverlapArea(rectI, {
        x: xs[j],
        y: ys[j],
        width: cellW[j],
        height: cellH[j],
      });
    }
  }

  let currentCost = currentHpwl + overlapPenalty * currentOverlap;
  let bestCost = currentCost;
  let bestPositions = cloneCoords(cellIds, xs, ys);

  const initialPosObj = cloneCoords(cellIds, xs, ys);
  const hpwlHistory: number[] = [hpwl(design, initialPosObj)];
  const costHistory: number[] = [currentCost];
  const snapshots: AnnealSnapshot[] = [
    {
      round: 0,
      temperature: initialTemp,
      hpwl: hpwlHistory[0],
      overlap: overlapArea(design, initialPosObj, { siteW, rowH }),
      cost: currentCost,
      positions: initialPosObj,
    },
  ];

  let temp = initialTemp;
  const affectedNetSet = new Set<number>();

  for (let round = 1; round <= iterations; round++) {
    // Window size shrinks gradually with temperature ratio
    const tempRatio = Math.min(1, Math.max(0.08, temp / initialTemp));
    const rangeX = Math.max(siteW, core.width * (0.15 + 0.85 * tempRatio));
    const rangeY = Math.max(rowH, core.height * (0.15 + 0.85 * tempRatio));

    for (let m = 0; m < movesPerRound; m++) {
      const doSwap = n >= 2 && rand() < 0.4;

      if (!doSwap) {
        // Single-cell shift move
        const i = Math.floor(rand() * n);
        const oldX = xs[i];
        const oldY = ys[i];
        const oldLocalOverlap = pairOverlapForCell(i);

        const cand = clampToCore(
          oldX + (rand() * 2 - 1) * rangeX,
          oldY + (rand() * 2 - 1) * rangeY,
          cellW[i],
          cellH[i],
          core,
        );

        xs[i] = cand.x;
        ys[i] = cand.y;

        const newLocalOverlap = pairOverlapForCell(i);
        const incident = cellToNets[i];
        let deltaHpwl = 0;
        const nextNetVals: number[] = new Array(incident.length);
        for (let k = 0; k < incident.length; k++) {
          const netIdx = incident[k];
          const val = computeSingleNetHpwl(netIdx);
          nextNetVals[k] = val;
          deltaHpwl += val - netHpwls[netIdx];
        }

        const deltaOverlap = newLocalOverlap - oldLocalOverlap;
        const deltaCost = deltaHpwl + overlapPenalty * deltaOverlap;

        if (deltaCost <= 0 || rand() < Math.exp(-deltaCost / Math.max(1e-9, temp))) {
          currentHpwl += deltaHpwl;
          currentOverlap += deltaOverlap;
          currentCost += deltaCost;
          for (let k = 0; k < incident.length; k++) {
            netHpwls[incident[k]] = nextNetVals[k];
          }
          if (currentCost < bestCost) {
            bestCost = currentCost;
            bestPositions = cloneCoords(cellIds, xs, ys);
          }
        } else {
          xs[i] = oldX;
          ys[i] = oldY;
        }
      } else {
        // Two-cell swap move
        const i = Math.floor(rand() * n);
        let j = Math.floor(rand() * (n - 1));
        if (j >= i) j++;

        const oldXi = xs[i];
        const oldYi = ys[i];
        const oldXj = xs[j];
        const oldYj = ys[j];

        const oldOverlapPair =
          pairOverlapForCell(i, j) +
          pairOverlapForCell(j, i) +
          rectOverlapArea(
            { x: oldXi, y: oldYi, width: cellW[i], height: cellH[i] },
            { x: oldXj, y: oldYj, width: cellW[j], height: cellH[j] },
          );

        const nextI = clampToCore(oldXj, oldYj, cellW[i], cellH[i], core);
        const nextJ = clampToCore(oldXi, oldYi, cellW[j], cellH[j], core);
        xs[i] = nextI.x;
        ys[i] = nextI.y;
        xs[j] = nextJ.x;
        ys[j] = nextJ.y;

        const newOverlapPair =
          pairOverlapForCell(i, j) +
          pairOverlapForCell(j, i) +
          rectOverlapArea(
            { x: xs[i], y: ys[i], width: cellW[i], height: cellH[i] },
            { x: xs[j], y: ys[j], width: cellW[j], height: cellH[j] },
          );

        affectedNetSet.clear();
        for (const ni of cellToNets[i]) affectedNetSet.add(ni);
        for (const nj of cellToNets[j]) affectedNetSet.add(nj);

        const affectedList = Array.from(affectedNetSet);
        const nextNetVals = new Array<number>(affectedList.length);
        let deltaHpwl = 0;
        for (let k = 0; k < affectedList.length; k++) {
          const netIdx = affectedList[k];
          const val = computeSingleNetHpwl(netIdx);
          nextNetVals[k] = val;
          deltaHpwl += val - netHpwls[netIdx];
        }

        const deltaOverlap = newOverlapPair - oldOverlapPair;
        const deltaCost = deltaHpwl + overlapPenalty * deltaOverlap;

        if (deltaCost <= 0 || rand() < Math.exp(-deltaCost / Math.max(1e-9, temp))) {
          currentHpwl += deltaHpwl;
          currentOverlap += deltaOverlap;
          currentCost += deltaCost;
          for (let k = 0; k < affectedList.length; k++) {
            netHpwls[affectedList[k]] = nextNetVals[k];
          }
          if (currentCost < bestCost) {
            bestCost = currentCost;
            bestPositions = cloneCoords(cellIds, xs, ys);
          }
        } else {
          xs[i] = oldXi;
          ys[i] = oldYi;
          xs[j] = oldXj;
          ys[j] = oldYj;
        }
      }
    }

    // Refresh exact totals once per outer round to prevent floating-point drift
    let exactHpwl = 0;
    for (let ni = 0; ni < nets.length; ni++) {
      const val = computeSingleNetHpwl(ni);
      netHpwls[ni] = val;
      exactHpwl += val;
    }
    let exactOverlap = 0;
    for (let i = 0; i < n; i++) {
      const rectI: Rect = { x: xs[i], y: ys[i], width: cellW[i], height: cellH[i] };
      for (let j = i + 1; j < n; j++) {
        exactOverlap += rectOverlapArea(rectI, {
          x: xs[j],
          y: ys[j],
          width: cellW[j],
          height: cellH[j],
        });
      }
    }
    currentHpwl = exactHpwl;
    currentOverlap = exactOverlap;
    currentCost = currentHpwl + overlapPenalty * currentOverlap;

    hpwlHistory.push(currentHpwl);
    costHistory.push(currentCost);

    const isSnapshotRound =
      round === iterations ||
      (snapshotInterval > 0 && round % snapshotInterval === 0);

    if (isSnapshotRound) {
      snapshots.push({
        round,
        temperature: temp,
        hpwl: currentHpwl,
        overlap: currentOverlap,
        cost: currentCost,
        positions: cloneCoords(cellIds, xs, ys),
      });
    }

    temp *= coolingRate;
  }

  return {
    positions: cloneCoords(cellIds, xs, ys),
    hpwlHistory,
    costHistory,
    snapshots,
    bestCost,
    bestPositions,
  };
}
