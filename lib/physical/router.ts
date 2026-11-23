import { mulberry32 } from "./rng";
import type { Point } from "./types";

export type RoutingDirection = "horizontal" | "vertical";

export interface GridPoint3D {
  x: number;
  y: number;
  /** 1-indexed metal layer (1 = M1, 2 = M2, ...). Odd = horizontal, Even = vertical. */
  layer: number;
}

export interface RoutePin {
  x: number;
  y: number;
  /** Optional 1-indexed layer. Defaults to 1 (M1). */
  layer?: number;
}

export interface RoutingGridConfig {
  width: number;
  height: number;
  /** Number of metal layers (must be >= 4 per multi-layer routing model; defaults to 4). */
  layers?: number;
  /** Cost per unit step along a layer's preferred direction. Default: 1. */
  wireCost?: number;
  /** Cost per unit step perpendicular to a layer's preferred direction. Default: 3. */
  wrongWayCost?: number;
  /** Cost per via transition between adjacent layers (layer <-> layer +/- 1). Default: 2. */
  viaCost?: number;
  /** Initial blocked 3D grid cells. */
  obstacles?: ReadonlyArray<GridPoint3D>;
}

export interface RoutingGrid {
  readonly width: number;
  readonly height: number;
  readonly layers: number;
  readonly wireCost: number;
  readonly wrongWayCost: number;
  readonly viaCost: number;
  /** Blocked cells keyed by "x,y,layer". */
  readonly obstacles: Set<string>;
}

export interface WireSegment {
  layer: number;
  from: Point;
  to: Point;
  direction: RoutingDirection;
  preferred: boolean;
  length: number;
  cost: number;
}

export interface Via {
  x: number;
  y: number;
  fromLayer: number;
  toLayer: number;
  cost: number;
}

export interface RouteResult {
  routed: boolean;
  algorithm: "bfs" | "astar";
  segments: WireSegment[];
  vias: Via[];
  pathPoints: GridPoint3D[];
  cost: number;
  expandedNodes: number;
  pinCount: number;
  reason?: string;
}

export interface RouteOptions {
  /** Override grid wireCost for this route call. */
  wireCost?: number;
  /** Override grid wrongWayCost for this route call. */
  wrongWayCost?: number;
  /** Override grid viaCost for this route call. */
  viaCost?: number;
  /** Additional temporary obstacles for this route call. */
  extraObstacles?: ReadonlyArray<GridPoint3D>;
  /** Optional per-cell penalty array indexed by toIndex(...). */
  cellPenalty?: Float64Array;
  /** Optional per-cell hard block mask (1 = blocked) indexed by toIndex(...). */
  blockedMask?: Uint8Array;
}

export function cellKey(x: number, y: number, layer: number): string {
  return `${x},${y},${layer}`;
}

/**
 * Layer direction convention:
 * - Odd layers (1, 3, 5, ...) prefer horizontal routing.
 * - Even layers (2, 4, 6, ...) prefer vertical routing.
 */
export function getLayerPreferredDirection(layer: number): RoutingDirection {
  return layer % 2 === 1 ? "horizontal" : "vertical";
}

export function createRoutingGrid(config: RoutingGridConfig): RoutingGrid {
  const width = Math.max(1, Math.floor(config.width));
  const height = Math.max(1, Math.floor(config.height));
  const layers = Math.max(4, Math.floor(config.layers ?? 4));
  const wireCost = Math.max(0.001, config.wireCost ?? 1);
  const wrongWayCost = Math.max(0.001, config.wrongWayCost ?? 3);
  const viaCost = Math.max(0, config.viaCost ?? 2);

  const obstacles = new Set<string>();
  if (config.obstacles) {
    for (const obs of config.obstacles) {
      const lx = Math.floor(obs.x);
      const ly = Math.floor(obs.y);
      const ll = Math.floor(obs.layer);
      if (lx >= 0 && lx < width && ly >= 0 && ly < height && ll >= 1 && ll <= layers) {
        obstacles.add(cellKey(lx, ly, ll));
      }
    }
  }

  return {
    width,
    height,
    layers,
    wireCost,
    wrongWayCost,
    viaCost,
    obstacles,
  };
}

export function blockCell(grid: RoutingGrid, x: number, y: number, layer: number): void {
  if (x >= 0 && x < grid.width && y >= 0 && y < grid.height && layer >= 1 && layer <= grid.layers) {
    grid.obstacles.add(cellKey(x, y, layer));
  }
}

export function blockBox(
  grid: RoutingGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  layers?: ReadonlyArray<number>,
): void {
  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(grid.width - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(grid.height - 1, Math.max(y0, y1));
  const targetLayers =
    layers && layers.length > 0
      ? layers
      : Array.from({ length: grid.layers }, (_, i) => i + 1);

  for (const layer of targetLayers) {
    if (layer < 1 || layer > grid.layers) continue;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        grid.obstacles.add(cellKey(x, y, layer));
      }
    }
  }
}

export function isCellBlocked(grid: RoutingGrid, x: number, y: number, layer: number): boolean {
  if (x < 0 || x >= grid.width || y < 0 || y >= grid.height || layer < 1 || layer > grid.layers) {
    return true;
  }
  return grid.obstacles.has(cellKey(x, y, layer));
}

function toIndex(x: number, y: number, layer: number, width: number, height: number): number {
  return (layer - 1) * width * height + y * width + x;
}

function fromIndex(idx: number, width: number, height: number): GridPoint3D {
  const layerSize = width * height;
  const layerZero = Math.floor(idx / layerSize);
  const rem = idx % layerSize;
  const y = Math.floor(rem / width);
  const x = rem % width;
  return { x, y, layer: layerZero + 1 };
}

interface CostParams {
  wireCost: number;
  wrongWayCost: number;
  viaCost: number;
}

function stepCost(
  from: GridPoint3D,
  to: GridPoint3D,
  costs: CostParams,
): number {
  if (from.layer !== to.layer) {
    return Math.abs(to.layer - from.layer) * costs.viaCost;
  }
  const dir: RoutingDirection = to.x !== from.x ? "horizontal" : "vertical";
  const pref = getLayerPreferredDirection(from.layer);
  return dir === pref ? costs.wireCost : costs.wrongWayCost;
}

interface MinHeapItem {
  idx: number;
  f: number;
  g: number;
}

class MinHeap {
  private items: MinHeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: MinHeapItem): void {
    this.items.push(item);
    this.bubbleUp(this.items.length - 1);
  }

  pop(): MinHeapItem | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    const arr = this.items;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (arr[i].f < arr[parent].f || (arr[i].f === arr[parent].f && arr[i].g < arr[parent].g)) {
        const tmp = arr[i];
        arr[i] = arr[parent];
        arr[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(i: number): void {
    const arr = this.items;
    const len = arr.length;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (
        left < len &&
        (arr[left].f < arr[smallest].f ||
          (arr[left].f === arr[smallest].f && arr[left].g < arr[smallest].g))
      ) {
        smallest = left;
      }
      if (
        right < len &&
        (arr[right].f < arr[smallest].f ||
          (arr[right].f === arr[smallest].f && arr[right].g < arr[smallest].g))
      ) {
        smallest = right;
      }
      if (smallest === i) break;
      const tmp = arr[i];
      arr[i] = arr[smallest];
      arr[smallest] = tmp;
      i = smallest;
    }
  }
}

interface SearchStepResult {
  found: boolean;
  path: GridPoint3D[];
  cost: number;
  expandedNodes: number;
}

function buildNeighbors(
  pt: GridPoint3D,
  width: number,
  height: number,
  layers: number,
): GridPoint3D[] {
  const neighbors: GridPoint3D[] = [];
  if (pt.x > 0) neighbors.push({ x: pt.x - 1, y: pt.y, layer: pt.layer });
  if (pt.x + 1 < width) neighbors.push({ x: pt.x + 1, y: pt.y, layer: pt.layer });
  if (pt.y > 0) neighbors.push({ x: pt.x, y: pt.y - 1, layer: pt.layer });
  if (pt.y + 1 < height) neighbors.push({ x: pt.x, y: pt.y + 1, layer: pt.layer });
  if (pt.layer > 1) neighbors.push({ x: pt.x, y: pt.y, layer: pt.layer - 1 });
  if (pt.layer < layers) neighbors.push({ x: pt.x, y: pt.y, layer: pt.layer + 1 });
  return neighbors;
}

function isBlockedWithExtras(
  grid: RoutingGrid,
  x: number,
  y: number,
  layer: number,
  extraObstacles?: ReadonlySet<string>,
): boolean {
  const key = cellKey(x, y, layer);
  return grid.obstacles.has(key) || Boolean(extraObstacles?.has(key));
}

/**
 * Lee wave-propagation search from `start` to any node in `targets`.
 * - Under uniform step costs, behaves as exact unweighted FIFO BFS.
 * - Under weighted wire/wrong-way/via costs, relaxes shorter cost paths cleanly.
 */
function findShortestPathBFS(
  grid: RoutingGrid,
  start: GridPoint3D,
  targets: ReadonlyArray<GridPoint3D>,
  costs: CostParams,
  extraObstacles?: ReadonlySet<string>,
  cellPenalty?: Float64Array,
  blockedMask?: Uint8Array,
): SearchStepResult {
  const { width, height, layers } = grid;
  const total = width * height * layers;
  const dist = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(-1);
  const inQueue = new Uint8Array(total);

  const startIdx = toIndex(start.x, start.y, start.layer, width, height);
  const targetSet = new Set<number>(
    targets.map((t) => toIndex(t.x, t.y, t.layer, width, height)),
  );

  if (targetSet.has(startIdx)) {
    return { found: true, path: [start], cost: 0, expandedNodes: 0 };
  }

  const uniformWeights =
    !cellPenalty &&
    Math.abs(costs.wireCost - costs.wrongWayCost) < 1e-12 &&
    Math.abs(costs.wireCost - costs.viaCost) < 1e-12;

  dist[startIdx] = 0;
  const queue: number[] = [startIdx];
  inQueue[startIdx] = 1;

  let expanded = 0;
  let bestTargetIdx = -1;
  let bestTargetCost = Infinity;

  for (let head = 0; head < queue.length; head++) {
    const curIdx = queue[head];
    inQueue[curIdx] = 0;
    const curDist = dist[curIdx];

    // Prune branches already worse than an established target solution
    if (curDist >= bestTargetCost) continue;

    expanded++;
    const cur = fromIndex(curIdx, width, height);
    const neighbors = buildNeighbors(cur, width, height, layers);

    for (const next of neighbors) {
      const nextIdx = toIndex(next.x, next.y, next.layer, width, height);
      if (
        (blockedMask && blockedMask[nextIdx] === 1) ||
        isBlockedWithExtras(grid, next.x, next.y, next.layer, extraObstacles)
      ) {
        continue;
      }

      const penalty = cellPenalty ? cellPenalty[nextIdx] : 0;
      const nextDist = curDist + stepCost(cur, next, costs) + penalty;

      if (nextDist + 1e-12 < dist[nextIdx]) {
        dist[nextIdx] = nextDist;
        parent[nextIdx] = curIdx;

        if (targetSet.has(nextIdx)) {
          if (nextDist < bestTargetCost) {
            bestTargetCost = nextDist;
            bestTargetIdx = nextIdx;
          }
          if (uniformWeights) {
            // Unweighted BFS hits minimum cost on the very first arrival at a target
            head = queue.length;
            break;
          }
        } else if (!inQueue[nextIdx]) {
          queue.push(nextIdx);
          inQueue[nextIdx] = 1;
        }
      }
    }
  }

  if (bestTargetIdx === -1) {
    return { found: false, path: [], cost: Infinity, expandedNodes: expanded };
  }

  const path: GridPoint3D[] = [];
  let cursor = bestTargetIdx;
  while (cursor !== -1) {
    path.push(fromIndex(cursor, width, height));
    cursor = parent[cursor];
  }
  path.reverse();

  return {
    found: true,
    path,
    cost: bestTargetCost,
    expandedNodes: expanded,
  };
}

/**
 * Admissible 3D Manhattan heuristic against the nearest node in `targets`.
 */
function heuristicToTargets(
  pt: GridPoint3D,
  targets: ReadonlyArray<GridPoint3D>,
  costs: CostParams,
): number {
  const minStep = Math.min(costs.wireCost, costs.wrongWayCost);
  let best = Infinity;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const h =
      (Math.abs(pt.x - t.x) + Math.abs(pt.y - t.y)) * minStep +
      Math.abs(pt.layer - t.layer) * costs.viaCost;
    if (h < best) best = h;
  }
  return best;
}

/**
 * Optimal A* search from `start` to any node in `targets` using an admissible 3D heuristic.
 */
function findShortestPathAStar(
  grid: RoutingGrid,
  start: GridPoint3D,
  targets: ReadonlyArray<GridPoint3D>,
  costs: CostParams,
  extraObstacles?: ReadonlySet<string>,
  cellPenalty?: Float64Array,
  blockedMask?: Uint8Array,
): SearchStepResult {
  const { width, height, layers } = grid;
  const total = width * height * layers;
  const gScore = new Float64Array(total).fill(Infinity);
  const closed = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);

  const startIdx = toIndex(start.x, start.y, start.layer, width, height);
  const targetSet = new Set<number>(
    targets.map((t) => toIndex(t.x, t.y, t.layer, width, height)),
  );

  if (targetSet.has(startIdx)) {
    return { found: true, path: [start], cost: 0, expandedNodes: 0 };
  }

  gScore[startIdx] = 0;
  const heap = new MinHeap();
  heap.push({
    idx: startIdx,
    g: 0,
    f: heuristicToTargets(start, targets, costs),
  });

  let expanded = 0;

  while (heap.size > 0) {
    const current = heap.pop()!;
    const curIdx = current.idx;
    if (closed[curIdx]) continue;
    closed[curIdx] = 1;

    const cur = fromIndex(curIdx, width, height);
    if (targetSet.has(curIdx)) {
      const path: GridPoint3D[] = [];
      let cursor = curIdx;
      while (cursor !== -1) {
        path.push(fromIndex(cursor, width, height));
        cursor = parent[cursor];
      }
      path.reverse();
      return {
        found: true,
        path,
        cost: gScore[curIdx],
        expandedNodes: expanded,
      };
    }

    expanded++;
    const neighbors = buildNeighbors(cur, width, height, layers);
    for (const next of neighbors) {
      const nextIdx = toIndex(next.x, next.y, next.layer, width, height);
      if (
        closed[nextIdx] ||
        (blockedMask && blockedMask[nextIdx] === 1) ||
        isBlockedWithExtras(grid, next.x, next.y, next.layer, extraObstacles)
      ) {
        continue;
      }

      const penalty = cellPenalty ? cellPenalty[nextIdx] : 0;
      const tentativeG = gScore[curIdx] + stepCost(cur, next, costs) + penalty;
      if (tentativeG + 1e-12 < gScore[nextIdx]) {
        gScore[nextIdx] = tentativeG;
        parent[nextIdx] = curIdx;
        heap.push({
          idx: nextIdx,
          g: tentativeG,
          f: tentativeG + heuristicToTargets(next, targets, costs),
        });
      }
    }
  }

  return { found: false, path: [], cost: Infinity, expandedNodes: expanded };
}

/**
 * Converts a sequence of 3D grid steps into merged straight WireSegments and Vias.
 */
function pathToSegmentsAndVias(
  path: ReadonlyArray<GridPoint3D>,
  costs: CostParams,
): { segments: WireSegment[]; vias: Via[] } {
  const segments: WireSegment[] = [];
  const vias: Via[] = [];
  if (path.length < 2) return { segments, vias };

  let runStart: GridPoint3D | null = null;
  let runDir: RoutingDirection | null = null;
  let runEnd: GridPoint3D | null = null;

  const flushRun = () => {
    if (runStart && runEnd && runDir) {
      const length =
        Math.abs(runEnd.x - runStart.x) + Math.abs(runEnd.y - runStart.y);
      if (length > 0) {
        const pref = getLayerPreferredDirection(runStart.layer) === runDir;
        const unit = pref ? costs.wireCost : costs.wrongWayCost;
        segments.push({
          layer: runStart.layer,
          from: { x: runStart.x, y: runStart.y },
          to: { x: runEnd.x, y: runEnd.y },
          direction: runDir,
          preferred: pref,
          length,
          cost: length * unit,
        });
      }
    }
    runStart = null;
    runDir = null;
    runEnd = null;
  };

  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1];
    const curr = path[i];

    if (prev.layer !== curr.layer) {
      flushRun();
      vias.push({
        x: prev.x,
        y: prev.y,
        fromLayer: prev.layer,
        toLayer: curr.layer,
        cost: Math.abs(curr.layer - prev.layer) * costs.viaCost,
      });
      continue;
    }

    const stepDir: RoutingDirection =
      curr.x !== prev.x ? "horizontal" : "vertical";

    if (runStart && runDir === stepDir && runStart.layer === curr.layer) {
      runEnd = curr;
    } else {
      flushRun();
      runStart = prev;
      runDir = stepDir;
      runEnd = curr;
    }
  }
  flushRun();

  return { segments, vias };
}

function routeNetWithAlgorithm(
  grid: RoutingGrid,
  pins: ReadonlyArray<RoutePin>,
  algorithm: "bfs" | "astar",
  options: RouteOptions = {},
): RouteResult {
  const costs: CostParams = {
    wireCost: options.wireCost ?? grid.wireCost,
    wrongWayCost: options.wrongWayCost ?? grid.wrongWayCost,
    viaCost: options.viaCost ?? grid.viaCost,
  };

  const normalizedPins: GridPoint3D[] = pins.map((p) => ({
    x: Math.floor(p.x),
    y: Math.floor(p.y),
    layer: Math.floor(p.layer ?? 1),
  }));

  if (normalizedPins.length < 2) {
    return {
      routed: true,
      algorithm,
      segments: [],
      vias: [],
      pathPoints: normalizedPins,
      cost: 0,
      expandedNodes: 0,
      pinCount: normalizedPins.length,
    };
  }

  const extraSet =
    options.extraObstacles && options.extraObstacles.length > 0
      ? new Set(options.extraObstacles.map((o) => cellKey(o.x, o.y, o.layer)))
      : undefined;

  for (const pin of normalizedPins) {
    if (
      pin.x < 0 ||
      pin.x >= grid.width ||
      pin.y < 0 ||
      pin.y >= grid.height ||
      pin.layer < 1 ||
      pin.layer > grid.layers
    ) {
      return {
        routed: false,
        algorithm,
        segments: [],
        vias: [],
        pathPoints: [],
        cost: Infinity,
        expandedNodes: 0,
        pinCount: normalizedPins.length,
        reason: `Pin (${pin.x}, ${pin.y}, L${pin.layer}) is outside the ${grid.width}x${grid.height}x${grid.layers} grid.`,
      };
    }
    const startCellIdx = toIndex(pin.x, pin.y, pin.layer, grid.width, grid.height);
    if (
      (options.blockedMask && options.blockedMask[startCellIdx] === 1) ||
      isBlockedWithExtras(grid, pin.x, pin.y, pin.layer, extraSet)
    ) {
      return {
        routed: false,
        algorithm,
        segments: [],
        vias: [],
        pathPoints: [],
        cost: Infinity,
        expandedNodes: 0,
        pinCount: normalizedPins.length,
        reason: `Pin (${pin.x}, ${pin.y}, L${pin.layer}) is blocked by an obstacle.`,
      };
    }
  }

  const runSearch =
    algorithm === "bfs" ? findShortestPathBFS : findShortestPathAStar;

  // Sequential tree growth: connect P0->P1, then each Pi to any node already on the routed tree.
  const treeMap = new Map<string, GridPoint3D>();
  const addTreePoints = (pts: ReadonlyArray<GridPoint3D>) => {
    for (const pt of pts) {
      treeMap.set(cellKey(pt.x, pt.y, pt.layer), pt);
    }
  };

  const allSegments: WireSegment[] = [];
  const allVias: Via[] = [];
  const seenVias = new Set<string>();
  const allPathPoints: GridPoint3D[] = [];
  let totalCost = 0;
  let totalExpanded = 0;

  const first = runSearch(
    grid,
    normalizedPins[0],
    [normalizedPins[1]],
    costs,
    extraSet,
    options.cellPenalty,
    options.blockedMask,
  );
  totalExpanded += first.expandedNodes;

  if (!first.found) {
    return {
      routed: false,
      algorithm,
      segments: [],
      vias: [],
      pathPoints: [],
      cost: Infinity,
      expandedNodes: totalExpanded,
      pinCount: normalizedPins.length,
      reason: "No unblocked route exists between pins.",
    };
  }

  addTreePoints(first.path);
  allPathPoints.push(...first.path);
  totalCost += first.cost;

  const firstGeom = pathToSegmentsAndVias(first.path, costs);
  allSegments.push(...firstGeom.segments);
  for (const v of firstGeom.vias) {
    const vKey = `${v.x},${v.y},${Math.min(v.fromLayer, v.toLayer)}-${Math.max(v.fromLayer, v.toLayer)}`;
    if (!seenVias.has(vKey)) {
      seenVias.add(vKey);
      allVias.push(v);
    }
  }

  for (let i = 2; i < normalizedPins.length; i++) {
    const pin = normalizedPins[i];
    if (treeMap.has(cellKey(pin.x, pin.y, pin.layer))) {
      continue;
    }

    const targets = Array.from(treeMap.values());
    const branch = runSearch(
      grid,
      pin,
      targets,
      costs,
      extraSet,
      options.cellPenalty,
      options.blockedMask,
    );
    totalExpanded += branch.expandedNodes;

    if (!branch.found) {
      return {
        routed: false,
        algorithm,
        segments: allSegments,
        vias: allVias,
        pathPoints: allPathPoints,
        cost: Infinity,
        expandedNodes: totalExpanded,
        pinCount: normalizedPins.length,
        reason: `Failed to connect pin #${i + 1} (${pin.x}, ${pin.y}, L${pin.layer}) to routed net tree.`,
      };
    }

    addTreePoints(branch.path);
    allPathPoints.push(...branch.path);
    totalCost += branch.cost;

    const geom = pathToSegmentsAndVias(branch.path, costs);
    allSegments.push(...geom.segments);
    for (const v of geom.vias) {
      const vKey = `${v.x},${v.y},${Math.min(v.fromLayer, v.toLayer)}-${Math.max(v.fromLayer, v.toLayer)}`;
      if (!seenVias.has(vKey)) {
        seenVias.add(vKey);
        allVias.push(v);
      }
    }
  }

  return {
    routed: true,
    algorithm,
    segments: allSegments,
    vias: allVias,
    pathPoints: allPathPoints,
    cost: totalCost,
    expandedNodes: totalExpanded,
    pinCount: normalizedPins.length,
  };
}

/**
 * Lee BFS grid router for 2-pin and sequential multi-pin nets.
 */
export function routeNetBFS(
  grid: RoutingGrid,
  pins: ReadonlyArray<RoutePin>,
  options: RouteOptions = {},
): RouteResult {
  return routeNetWithAlgorithm(grid, pins, "bfs", options);
}

/**
 * A* grid router for 2-pin and sequential multi-pin nets.
 */
export function routeNetAStar(
  grid: RoutingGrid,
  pins: ReadonlyArray<RoutePin>,
  options: RouteOptions = {},
): RouteResult {
  return routeNetWithAlgorithm(grid, pins, "astar", options);
}

/* -------------------------------------------------------------------------- */
/* GCell Overflow, Sequential Rip-up/Reroute (routeAll), and Basic DRC        */
/* -------------------------------------------------------------------------- */

export interface RoutableNet {
  id: string;
  name?: string;
  pins: ReadonlyArray<RoutePin>;
}

export type RouteInputMap =
  | Readonly<Record<string, RouteResult>>
  | ReadonlyArray<{ netId: string; route: RouteResult }>;

export interface OverflowOptions {
  /** Number of grid cells per GCell side (k x k). Default: 2. */
  gcellSize?: number;
  /** Optional explicit capacity cap per GCell (defaults to unobstructed cell count). */
  capacityPerGCell?: number;
  /** Optional fractional multiplier applied to unobstructed capacity [0..1]. Default: 1. */
  capacityScale?: number;
}

export interface GCellInfo {
  gx: number;
  gy: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  capacity: number;
  demand: number;
  overflow: number;
  congestedCells: number;
}

export interface OverflowMap {
  gcellSize: number;
  cols: number;
  rows: number;
  gcells: GCellInfo[];
  totalCapacity: number;
  totalDemand: number;
  totalOverflow: number;
  maxOverflow: number;
}

export type NetOrderStrategy =
  | "input"
  | "short-first"
  | "long-first"
  | "fanout-first"
  | "seed";

export interface RouteAllOptions {
  /** Ordering heuristic for sequential net routing. Default: "input". */
  order?: NetOrderStrategy;
  /** Explicit net ID ordering prefix when custom ordering is desired. */
  customOrder?: ReadonlyArray<string>;
  /** Deterministic PRNG seed used for "seed" order and rip-up tie-breaking. Default: 1. */
  seed?: number;
  /** Maximum rip-up and reroute rounds (N). Default: 12. */
  maxIterations?: number;
  /** Routing kernel to use for individual nets. Default: "astar". */
  algorithm?: "astar" | "bfs";
  /** GCell side length k (k x k cells per GCell). Default: 2. */
  gcellSize?: number;
  /** Optional GCell capacity limit override. */
  capacityPerGCell?: number;
  /** Additive history penalty added to contested/overflowing cells after each round. Default: 6. */
  historyIncrement?: number;
  /** Base penalty multiplied by present congestion during rip-up search. Default: 25. */
  presentPenalty?: number;
  /** Multiplier applied to presentPenalty each round. Default: 1.6. */
  presentFactor?: number;
  wireCost?: number;
  wrongWayCost?: number;
  viaCost?: number;
}

export interface RouteAllResult {
  routes: Record<string, RouteResult>;
  unroutedNets: string[];
  totalWirelength: number;
  totalVias: number;
  overflowMap: OverflowMap;
  totalOverflow: number;
  iterations: number;
  netOrder: string[];
}

export interface DrcOptions {
  /** Minimum required center-to-center distance between different nets on the same layer. Default: 1 (no shorts). */
  minSpacing?: number;
  /** Distance metric for spacing checks. Default: "manhattan". */
  spacingMetric?: "manhattan" | "chebyshev";
}

export type DrcViolationType = "short" | "spacing";

export interface DrcViolation {
  type: DrcViolationType;
  layer: number;
  netA: string;
  netB: string;
  cellA: Point;
  cellB: Point;
  distance: number;
  requiredSpacing: number;
  message: string;
}

export interface DrcReport {
  clean: boolean;
  shortCount: number;
  spacingCount: number;
  violations: DrcViolation[];
}

function normalizeRouteEntries(
  routes: RouteInputMap,
): Array<{ netId: string; route: RouteResult }> {
  if (Array.isArray(routes)) {
    return [...routes];
  }
  return Object.entries(routes).map(([netId, route]) => ({ netId, route }));
}

/**
 * Extracts deduplicated 3D grid cells occupied by a single net's routed segments and vias.
 */
export function rasterizeRouteCells(
  route: RouteResult,
  grid: Pick<RoutingGrid, "width" | "height" | "layers">,
): GridPoint3D[] {
  if (!route.routed) return [];

  const seen = new Set<string>();
  const cells: GridPoint3D[] = [];

  const pushCell = (x: number, y: number, layer: number) => {
    if (
      x < 0 ||
      x >= grid.width ||
      y < 0 ||
      y >= grid.height ||
      layer < 1 ||
      layer > grid.layers
    ) {
      return;
    }
    const key = cellKey(x, y, layer);
    if (!seen.has(key)) {
      seen.add(key);
      cells.push({ x, y, layer });
    }
  };

  for (const seg of route.segments) {
    const x0 = Math.min(seg.from.x, seg.to.x);
    const x1 = Math.max(seg.from.x, seg.to.x);
    const y0 = Math.min(seg.from.y, seg.to.y);
    const y1 = Math.max(seg.from.y, seg.to.y);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        pushCell(x, y, seg.layer);
      }
    }
  }

  for (const via of route.vias) {
    const lo = Math.min(via.fromLayer, via.toLayer);
    const hi = Math.max(via.fromLayer, via.toLayer);
    for (let l = lo; l <= hi; l++) {
      pushCell(via.x, via.y, l);
    }
  }

  if (cells.length === 0) {
    for (const pt of route.pathPoints) {
      pushCell(pt.x, pt.y, pt.layer);
    }
  }

  return cells;
}

/**
 * Computes GCell capacity, demand, and overflow across k x k regions of the routing grid.
 */
export function computeOverflowMap(
  grid: RoutingGrid,
  routes: RouteInputMap,
  options: OverflowOptions = {},
): OverflowMap {
  const k = Math.max(1, Math.floor(options.gcellSize ?? 2));
  const cols = Math.ceil(grid.width / k);
  const rows = Math.ceil(grid.height / k);
  const scale =
    options.capacityScale !== undefined
      ? Math.max(0, options.capacityScale)
      : 1;

  const usage = new Int32Array(grid.width * grid.height * grid.layers);
  const entries = normalizeRouteEntries(routes);

  for (const { route } of entries) {
    if (!route.routed) continue;
    const cells = rasterizeRouteCells(route, grid);
    for (const c of cells) {
      usage[toIndex(c.x, c.y, c.layer, grid.width, grid.height)] += 1;
    }
  }

  const gcells: GCellInfo[] = [];
  let totalCapacity = 0;
  let totalDemand = 0;
  let totalOverflow = 0;
  let maxOverflow = 0;

  for (let gy = 0; gy < rows; gy++) {
    const y0 = gy * k;
    const y1 = Math.min(grid.height - 1, (gy + 1) * k - 1);

    for (let gx = 0; gx < cols; gx++) {
      const x0 = gx * k;
      const x1 = Math.min(grid.width - 1, (gx + 1) * k - 1);

      let rawOpenCells = 0;
      let demand = 0;
      let fineOverflow = 0;
      let congestedCells = 0;

      for (let layer = 1; layer <= grid.layers; layer++) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const blocked = isCellBlocked(grid, x, y, layer);
            if (!blocked) rawOpenCells++;

            const u = usage[toIndex(x, y, layer, grid.width, grid.height)];
            demand += u;

            const cellCap = blocked ? 0 : 1;
            if (u > cellCap) {
              fineOverflow += u - cellCap;
              congestedCells++;
            }
          }
        }
      }

      let capacity = Math.floor(rawOpenCells * scale);
      if (options.capacityPerGCell !== undefined) {
        capacity = Math.min(
          capacity,
          Math.max(0, Math.floor(options.capacityPerGCell)),
        );
      }

      const regionOverflow = Math.max(0, demand - capacity);
      const overflow = Math.max(regionOverflow, fineOverflow);

      gcells.push({
        gx,
        gy,
        x0,
        y0,
        x1,
        y1,
        capacity,
        demand,
        overflow,
        congestedCells,
      });

      totalCapacity += capacity;
      totalDemand += demand;
      totalOverflow += overflow;
      if (overflow > maxOverflow) maxOverflow = overflow;
    }
  }

  return {
    gcellSize: k,
    cols,
    rows,
    gcells,
    totalCapacity,
    totalDemand,
    totalOverflow,
    maxOverflow,
  };
}

function netBoundingBoxHpwl(pins: ReadonlyArray<RoutePin>): number {
  if (pins.length < 2) return 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pins) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return maxX - minX + (maxY - minY);
}

function orderNets(
  netlist: ReadonlyArray<RoutableNet>,
  options: RouteAllOptions,
): RoutableNet[] {
  const indexed = netlist.map((net, index) => ({
    net,
    index,
    hpwl: netBoundingBoxHpwl(net.pins),
  }));

  if (options.customOrder && options.customOrder.length > 0) {
    const rank = new Map<string, number>();
    options.customOrder.forEach((id, i) => rank.set(id, i));
    return [...indexed]
      .sort((a, b) => {
        const ra = rank.get(a.net.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = rank.get(b.net.id) ?? Number.MAX_SAFE_INTEGER;
        return ra - rb || a.index - b.index;
      })
      .map((entry) => entry.net);
  }

  const strategy = options.order ?? "input";
  if (strategy === "short-first") {
    return [...indexed]
      .sort((a, b) => a.hpwl - b.hpwl || a.index - b.index)
      .map((e) => e.net);
  }
  if (strategy === "long-first") {
    return [...indexed]
      .sort((a, b) => b.hpwl - a.hpwl || a.index - b.index)
      .map((e) => e.net);
  }
  if (strategy === "fanout-first") {
    return [...indexed]
      .sort((a, b) => b.net.pins.length - a.net.pins.length || a.index - b.index)
      .map((e) => e.net);
  }
  if (strategy === "seed") {
    const rand = mulberry32(options.seed ?? 1);
    const arr = indexed.map((e) => e.net);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  return indexed.map((e) => e.net);
}

/**
 * Routes all nets sequentially using selectable net ordering and iterative
 * rip-up-and-reroute with history cost accumulation on congested cells.
 */
export function routeAll(
  netlist: ReadonlyArray<RoutableNet>,
  grid: RoutingGrid,
  options: RouteAllOptions = {},
): RouteAllResult {
  const maxIterations = Math.max(1, Math.floor(options.maxIterations ?? 12));
  const seed = options.seed ?? 1;
  const algorithm = options.algorithm ?? "astar";
  const gcellSize = Math.max(1, Math.floor(options.gcellSize ?? 2));
  const historyIncrement = Math.max(0.5, options.historyIncrement ?? 6);
  const presentFactor = Math.max(1.05, options.presentFactor ?? 1.6);
  let presentCost = Math.max(1, options.presentPenalty ?? 25);

  const wireCost = options.wireCost ?? grid.wireCost;
  const wrongWayCost = options.wrongWayCost ?? grid.wrongWayCost;
  const viaCost = options.viaCost ?? grid.viaCost;

  const orderedNets = orderNets(netlist, options);
  const netById = new Map<string, RoutableNet>();
  for (const net of orderedNets) {
    netById.set(net.id, net);
  }

  const totalCells = grid.width * grid.height * grid.layers;
  const usage = new Int32Array(totalCells);
  const historyCost = new Float64Array(totalCells);
  const netCellIndices = new Map<string, number[]>();
  const currentRoutes: Record<string, RouteResult> = {};

  // Pin index registry per net so other nets do not route through foreign terminal pins.
  const pinCellsByNet = new Map<string, Set<number>>();
  const pinOwners = new Map<number, Set<string>>();

  for (const net of orderedNets) {
    const set = new Set<number>();
    for (const p of net.pins) {
      const px = Math.floor(p.x);
      const py = Math.floor(p.y);
      const pl = Math.floor(p.layer ?? 1);
      if (
        px >= 0 &&
        px < grid.width &&
        py >= 0 &&
        py < grid.height &&
        pl >= 1 &&
        pl <= grid.layers
      ) {
        const idx = toIndex(px, py, pl, grid.width, grid.height);
        set.add(idx);
        let owners = pinOwners.get(idx);
        if (!owners) {
          owners = new Set<string>();
          pinOwners.set(idx, owners);
        }
        owners.add(net.id);
      }
    }
    pinCellsByNet.set(net.id, set);
  }

  const removeNetFromGrid = (netId: string) => {
    const indices = netCellIndices.get(netId);
    if (indices) {
      for (const idx of indices) {
        usage[idx] = Math.max(0, usage[idx] - 1);
      }
    }
    netCellIndices.delete(netId);
  };

  const addNetToGrid = (netId: string, route: RouteResult) => {
    currentRoutes[netId] = route;
    if (!route.routed) {
      netCellIndices.delete(netId);
      return;
    }
    const cells = rasterizeRouteCells(route, grid);
    const indices = cells.map((c) =>
      toIndex(c.x, c.y, c.layer, grid.width, grid.height),
    );
    for (const idx of indices) {
      usage[idx] += 1;
    }
    netCellIndices.set(netId, indices);
  };

  const buildMasksForNet = (netId: string, strictDisjoint: boolean) => {
    const blockedMask = new Uint8Array(totalCells);
    const cellPenalty = new Float64Array(totalCells);
    const ownPins = pinCellsByNet.get(netId);

    for (const [pinIdx, owners] of pinOwners.entries()) {
      if (ownPins?.has(pinIdx)) continue;
      if (owners.size > 0) {
        blockedMask[pinIdx] = 1;
      }
    }

    for (let idx = 0; idx < totalCells; idx++) {
      const u = usage[idx];
      if (strictDisjoint && u > 0) {
        blockedMask[idx] = 1;
      }
      cellPenalty[idx] = historyCost[idx] + presentCost * u;
    }

    return { blockedMask, cellPenalty };
  };

  const routeSingleNet = (
    net: RoutableNet,
    allowCongestionFallback: boolean,
  ): { result: RouteResult; usedCongestion: boolean } => {
    const routeKernel = algorithm === "bfs" ? routeNetBFS : routeNetAStar;
    const strictMasks = buildMasksForNet(net.id, true);
    const strictRes = routeKernel(grid, net.pins, {
      wireCost,
      wrongWayCost,
      viaCost,
      blockedMask: strictMasks.blockedMask,
      cellPenalty: strictMasks.cellPenalty,
    });
    if (strictRes.routed || !allowCongestionFallback) {
      return { result: strictRes, usedCongestion: false };
    }

    // Congestion-aware fallback reveals contested bottleneck cells for history updates
    const relaxedMasks = buildMasksForNet(net.id, false);
    const relaxedRes = routeKernel(grid, net.pins, {
      wireCost,
      wrongWayCost,
      viaCost,
      blockedMask: relaxedMasks.blockedMask,
      cellPenalty: relaxedMasks.cellPenalty,
    });
    return { result: relaxedRes, usedCongestion: true };
  };

  let pendingQueue = orderedNets.map((n) => n.id);
  let executedIterations = 0;

  for (let round = 1; round <= maxIterations; round++) {
    executedIterations = round;
    const allowCongestion = round < maxIterations;
    const fallbackBlockedSet = new Set<string>();

    for (const netId of pendingQueue) {
      const net = netById.get(netId);
      if (!net) continue;
      removeNetFromGrid(netId);
      const { result, usedCongestion } = routeSingleNet(net, allowCongestion);
      if (usedCongestion) fallbackBlockedSet.add(netId);
      addNetToGrid(netId, result);
    }

    // Inspect conflicts: shared cells, unrouted nets, and GCell overflow
    const sharedCellSet = new Set<number>();
    for (let idx = 0; idx < totalCells; idx++) {
      if (usage[idx] > 1) {
        sharedCellSet.add(idx);
      }
    }

    const overflowSnapshot = computeOverflowMap(grid, currentRoutes, {
      gcellSize,
      capacityPerGCell: options.capacityPerGCell,
    });

    const overflowingGCells = new Set<number>();
    overflowSnapshot.gcells.forEach((gc, idx) => {
      if (gc.overflow > 0) overflowingGCells.add(idx);
    });

    const unroutedIds: string[] = [];
    const conflictedIds = new Set<string>();

    for (const net of orderedNets) {
      const route = currentRoutes[net.id];
      if (!route || !route.routed) {
        unroutedIds.push(net.id);
        conflictedIds.add(net.id);
        continue;
      }
      const indices = netCellIndices.get(net.id) ?? [];
      for (const idx of indices) {
        if (sharedCellSet.has(idx)) {
          conflictedIds.add(net.id);
          break;
        }
        if (overflowingGCells.size > 0) {
          const pt = fromIndex(idx, grid.width, grid.height);
          const gx = Math.floor(pt.x / gcellSize);
          const gy = Math.floor(pt.y / gcellSize);
          const gcIdx = gy * overflowSnapshot.cols + gx;
          if (overflowingGCells.has(gcIdx)) {
            conflictedIds.add(net.id);
            break;
          }
        }
      }
    }

    if (
      unroutedIds.length === 0 &&
      sharedCellSet.size === 0 &&
      overflowSnapshot.totalOverflow === 0
    ) {
      break;
    }

    if (round >= maxIterations) {
      break;
    }

    // Escalate history costs on shared/congested cells
    for (const idx of sharedCellSet) {
      historyCost[idx] += historyIncrement * Math.max(1, usage[idx] - 1);
    }
    if (overflowingGCells.size > 0) {
      for (const gcIdx of overflowingGCells) {
        const gc = overflowSnapshot.gcells[gcIdx];
        for (let l = 1; l <= grid.layers; l++) {
          for (let y = gc.y0; y <= gc.y1; y++) {
            for (let x = gc.x0; x <= gc.x1; x++) {
              const cellIdx = toIndex(x, y, l, grid.width, grid.height);
              if (usage[cellIdx] > 0) {
                historyCost[cellIdx] += historyIncrement * 0.5;
              }
            }
          }
        }
      }
    }

    // If a net failed even congestion routing, rip up adjacent routed nets near its pins too
    if (unroutedIds.length > 0) {
      for (const uid of unroutedIds) {
        const uNet = netById.get(uid);
        if (!uNet) continue;
        for (const p of uNet.pins) {
          const px = Math.floor(p.x);
          const py = Math.floor(p.y);
          const pl = Math.floor(p.layer ?? 1);
          const neigh = buildNeighbors(
            { x: px, y: py, layer: pl },
            grid.width,
            grid.height,
            grid.layers,
          );
          for (const nb of neigh) {
            const nbIdx = toIndex(nb.x, nb.y, nb.layer, grid.width, grid.height);
            historyCost[nbIdx] += historyIncrement;
            for (const [otherId, otherIndices] of netCellIndices.entries()) {
              if (otherId !== uid && otherIndices.includes(nbIdx)) {
                conflictedIds.add(otherId);
              }
            }
          }
        }
      }
    }

    // Rip up conflicted nets and prioritize unrouted/congestion-blocked nets first on next round
    const rand = mulberry32(seed + round * 101);
    const ripList = Array.from(conflictedIds);
    const blockedSet = new Set<string>([...unroutedIds, ...fallbackBlockedSet]);

    ripList.sort((a, b) => {
      const aBlocked = blockedSet.has(a) ? 0 : 1;
      const bBlocked = blockedSet.has(b) ? 0 : 1;
      if (aBlocked !== bBlocked) return aBlocked - bBlocked;
      return rand() - 0.5;
    });

    for (const id of ripList) {
      removeNetFromGrid(id);
    }
    pendingQueue = ripList;
    presentCost *= presentFactor;
  }

  // Final disjoint cleanup if any cells are still shared at the iteration cap
  const remainingShared = new Set<string>();
  for (let idx = 0; idx < totalCells; idx++) {
    if (usage[idx] > 1) {
      for (const [netId, indices] of netCellIndices.entries()) {
        if (indices.includes(idx)) remainingShared.add(netId);
      }
    }
  }
  if (remainingShared.size > 0) {
    for (const id of remainingShared) {
      removeNetFromGrid(id);
    }
    for (const id of remainingShared) {
      const net = netById.get(id);
      if (!net) continue;
      const { result: cleanRes } = routeSingleNet(net, false);
      addNetToGrid(id, cleanRes);
    }
  }

  const unroutedNets: string[] = [];
  let totalWirelength = 0;
  let totalVias = 0;

  for (const net of orderedNets) {
    const r = currentRoutes[net.id];
    if (!r || !r.routed) {
      unroutedNets.push(net.id);
    } else {
      for (const seg of r.segments) {
        totalWirelength += seg.length;
      }
      totalVias += r.vias.length;
    }
  }

  const overflowMap = computeOverflowMap(grid, currentRoutes, {
    gcellSize,
    capacityPerGCell: options.capacityPerGCell,
  });

  return {
    routes: currentRoutes,
    unroutedNets,
    totalWirelength,
    totalVias,
    overflowMap,
    totalOverflow: overflowMap.totalOverflow,
    iterations: executedIterations,
    netOrder: orderedNets.map((n) => n.id),
  };
}

/**
 * Basic physical Design Rule Check (DRC) detecting:
 * - Shorts: two distinct nets occupying the same (x, y, layer) cell.
 * - Minimum spacing violations: distinct nets on the same layer closer than `minSpacing`.
 */
export function drcBasic(
  routes: RouteInputMap,
  grid: Pick<RoutingGrid, "width" | "height" | "layers">,
  options: DrcOptions = {},
): DrcReport {
  const minSpacing = Math.max(1, options.minSpacing ?? 1);
  const metric = options.spacingMetric ?? "manhattan";

  const entries = normalizeRouteEntries(routes).sort((a, b) =>
    a.netId.localeCompare(b.netId),
  );

  // Per-layer list of occupied cells grouped by net
  const layerCells = new Map<
    number,
    Array<{ netId: string; x: number; y: number }>
  >();

  for (const { netId, route } of entries) {
    if (!route.routed) continue;
    const cells = rasterizeRouteCells(route, grid);
    for (const c of cells) {
      let arr = layerCells.get(c.layer);
      if (!arr) {
        arr = [];
        layerCells.set(c.layer, arr);
      }
      arr.push({ netId, x: c.x, y: c.y });
    }
  }

  const violations: DrcViolation[] = [];
  let shortCount = 0;
  let spacingCount = 0;

  const layersSorted = Array.from(layerCells.keys()).sort((a, b) => a - b);
  for (const layer of layersSorted) {
    const items = layerCells.get(layer) ?? [];
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        if (a.netId === b.netId) continue;

        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        const dist = metric === "chebyshev" ? Math.max(dx, dy) : dx + dy;

        if (dx === 0 && dy === 0) {
          shortCount++;
          violations.push({
            type: "short",
            layer,
            netA: a.netId,
            netB: b.netId,
            cellA: { x: a.x, y: a.y },
            cellB: { x: b.x, y: b.y },
            distance: 0,
            requiredSpacing: minSpacing,
            message: `Short on L${layer} at (${a.x}, ${a.y}) between ${a.netId} and ${b.netId}.`,
          });
        } else if (dist < minSpacing) {
          spacingCount++;
          violations.push({
            type: "spacing",
            layer,
            netA: a.netId,
            netB: b.netId,
            cellA: { x: a.x, y: a.y },
            cellB: { x: b.x, y: b.y },
            distance: dist,
            requiredSpacing: minSpacing,
            message: `Spacing violation on L${layer} between ${a.netId} (${a.x},${a.y}) and ${b.netId} (${b.x},${b.y}): distance ${dist} < ${minSpacing}.`,
          });
        }
      }
    }
  }

  return {
    clean: violations.length === 0,
    shortCount,
    spacingCount,
    violations,
  };
}

