import {
  blockBox,
  cellKey,
  createRoutingGrid,
  getLayerPreferredDirection,
  isCellBlocked,
  type GridPoint3D,
  type RoutableNet,
  type RoutePin,
  type RouteResult,
  type RoutingDirection,
  type RoutingGrid,
  type Via,
  type WireSegment,
} from "./router";
import type { Design, Point } from "./types";

export const PLACEMENT_EXPORT_KEY = "chiplab-placement-result";

export interface RoutingPreset {
  id: string;
  difficulty: "easy" | "medium" | "hard";
  difficultyLabel: { vi: string; en: string };
  title: { vi: string; en: string };
  description: { vi: string; en: string };
  width: number;
  height: number;
  layers: number;
  gcellSize: number;
  defaultViaCost: number;
  defaultWrongWayCost: number;
  obstacles: GridPoint3D[];
  nets: RoutableNet[];
}

export interface PlacementExportPayload {
  design: Design;
  positions: Record<string, Point>;
  core?: { x: number; y: number; width: number; height: number };
  siteW?: number;
  rowH?: number;
}

export interface RoutingProblem {
  id: string;
  title: { vi: string; en: string };
  description: { vi: string; en: string };
  grid: RoutingGrid;
  nets: RoutableNet[];
  gcellSize: number;
  isFromPlacement: boolean;
}

function buildBoxObstacles(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  layers: number[],
): GridPoint3D[] {
  const out: GridPoint3D[] = [];
  for (const layer of layers) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        out.push({ x, y, layer });
      }
    }
  }
  return out;
}

export const ROUTING_PRESETS: ReadonlyArray<RoutingPreset> = [
  {
    id: "easy-cross",
    difficulty: "easy",
    difficultyLabel: { vi: "Dễ", en: "Easy" },
    title: {
      vi: "1. Ngã tư 4 net cơ bản (8×6)",
      en: "1. Basic 4-net Crossing (8×6)",
    },
    description: {
      vi: "Lưới nhỏ 4 lớp với một khối vật cản nhỏ ở giữa. Quan sát M1 (ngang) và M2 (dọc) vượt nhau qua via.",
      en: "Small 4-layer grid with a central blockage. Observe M1 (horizontal) and M2 (vertical) crossing with vias.",
    },
    width: 8,
    height: 6,
    layers: 4,
    gcellSize: 2,
    defaultViaCost: 2,
    defaultWrongWayCost: 3,
    obstacles: [...buildBoxObstacles(3, 2, 3, 3, [1, 2])],
    nets: [
      { id: "n0", name: "clk", pins: [{ x: 0, y: 2, layer: 1 }, { x: 7, y: 2, layer: 1 }] },
      { id: "n1", name: "bus_a", pins: [{ x: 4, y: 0, layer: 2 }, { x: 4, y: 5, layer: 2 }] },
      { id: "n2", name: "sig_b", pins: [{ x: 1, y: 1, layer: 1 }, { x: 6, y: 4, layer: 1 }] },
      { id: "n3", name: "fan3", pins: [{ x: 1, y: 4, layer: 1 }, { x: 5, y: 4, layer: 1 }, { x: 5, y: 1, layer: 1 }] },
    ],
  },
  {
    id: "medium-bridge",
    difficulty: "medium",
    difficultyLabel: { vi: "Trung bình", en: "Medium" },
    title: {
      vi: "2. Cầu vượt M3/M4 & Vật cản (10×8)",
      en: "2. M3/M4 Overpass & Blockages (10×8)",
    },
    description: {
      vi: "Tường vật cản chặn M1 và M2 ở giữa chip, buộc các net leo lên M3/M4 để bắc cầu mà vẫn tránh va chạm.",
      en: "Macro blockages cover M1 and M2 across the middle, forcing nets up to M3/M4 without shorting.",
    },
    width: 10,
    height: 8,
    layers: 4,
    gcellSize: 2,
    defaultViaCost: 2,
    defaultWrongWayCost: 3,
    obstacles: [
      ...buildBoxObstacles(4, 1, 5, 6, [1, 2]),
      ...buildBoxObstacles(2, 3, 2, 4, [1, 2, 3, 4]),
    ],
    nets: [
      { id: "n0", name: "data0", pins: [{ x: 0, y: 2, layer: 1 }, { x: 9, y: 2, layer: 1 }] },
      { id: "n1", name: "data1", pins: [{ x: 0, y: 5, layer: 1 }, { x: 9, y: 5, layer: 1 }] },
      { id: "n2", name: "ctrl", pins: [{ x: 1, y: 1, layer: 1 }, { x: 8, y: 6, layer: 1 }, { x: 6, y: 1, layer: 1 }] },
      { id: "n3", name: "v_tap", pins: [{ x: 3, y: 0, layer: 2 }, { x: 3, y: 7, layer: 2 }] },
      { id: "n4", name: "out_r", pins: [{ x: 7, y: 0, layer: 2 }, { x: 7, y: 7, layer: 2 }] },
    ],
  },
  {
    id: "hard-bottleneck",
    difficulty: "hard",
    difficultyLabel: { vi: "Khó", en: "Hard" },
    title: {
      vi: "3. Nút cổ chai Rip-up & Reroute (10×8)",
      en: "3. Bottleneck Rip-up & Reroute (10×8)",
    },
    description: {
      vi: "Hai khe qua tường ở cột x=4 tạo xung đột nếu đi 1 lượt tham lam; cần rip-up & reroute (hoặc chọn thứ tự hợp lý) để overflow = 0.",
      en: "Two narrow gaps at x=4 cause a greedy single-pass block; requires rip-up & reroute (or smart net order) to reach overflow = 0.",
    },
    width: 10,
    height: 8,
    layers: 4,
    gcellSize: 2,
    defaultViaCost: 2,
    defaultWrongWayCost: 3,
    obstacles: [
      // Wall at x=4 except tight gap (4,2,L1) and wide gap (4,5,L1..L4)
      ...buildBoxObstacles(4, 0, 4, 1, [1, 2, 3, 4]),
      ...buildBoxObstacles(4, 2, 4, 2, [2, 3, 4]),
      ...buildBoxObstacles(4, 3, 4, 4, [1, 2, 3, 4]),
      ...buildBoxObstacles(4, 6, 4, 7, [1, 2, 3, 4]),
      // Box around n_locked pins (3,1,L1) -> (5,1,L1) so it must cross (4,2,L1) via row y=2
      ...buildBoxObstacles(2, 1, 2, 1, [1, 2, 3, 4]),
      ...buildBoxObstacles(6, 1, 6, 1, [1, 2, 3, 4]),
      ...buildBoxObstacles(3, 0, 5, 0, [1, 2, 3, 4]),
      ...buildBoxObstacles(3, 1, 3, 1, [2, 3, 4]),
      ...buildBoxObstacles(5, 1, 5, 1, [2, 3, 4]),
    ],
    nets: [
      { id: "n_flex", name: "flex", pins: [{ x: 0, y: 2, layer: 1 }, { x: 8, y: 2, layer: 1 }] },
      { id: "n_locked", name: "locked", pins: [{ x: 3, y: 1, layer: 1 }, { x: 5, y: 1, layer: 1 }] },
      { id: "n_bus", name: "bus", pins: [{ x: 1, y: 5, layer: 1 }, { x: 8, y: 5, layer: 1 }] },
      { id: "n_vert", name: "vert", pins: [{ x: 7, y: 0, layer: 2 }, { x: 7, y: 7, layer: 2 }] },
      { id: "n_tree", name: "tree", pins: [{ x: 1, y: 3, layer: 1 }, { x: 2, y: 6, layer: 1 }, { x: 7, y: 6, layer: 1 }] },
    ],
  },
];

export function buildPresetProblem(
  preset: RoutingPreset,
  overrides?: { wireCost?: number; wrongWayCost?: number; viaCost?: number },
): RoutingProblem {
  const grid = createRoutingGrid({
    width: preset.width,
    height: preset.height,
    layers: preset.layers,
    wireCost: overrides?.wireCost ?? 1,
    wrongWayCost: overrides?.wrongWayCost ?? preset.defaultWrongWayCost,
    viaCost: overrides?.viaCost ?? preset.defaultViaCost,
    obstacles: preset.obstacles,
  });

  return {
    id: preset.id,
    title: preset.title,
    description: preset.description,
    grid,
    nets: preset.nets,
    gcellSize: preset.gcellSize,
    isFromPlacement: false,
  };
}

/**
 * Safely parses a Placement Lab export payload from localStorage and projects
 * placed cells + connected nets onto an integer routing grid.
 */
export function parsePlacementExport(
  raw: string | null,
  overrides?: { wireCost?: number; wrongWayCost?: number; viaCost?: number },
): RoutingProblem | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<PlacementExportPayload>;
    if (!obj.design || !Array.isArray(obj.design.cells) || !Array.isArray(obj.design.nets) || !obj.positions) {
      return null;
    }

    const design = obj.design;
    const positions = obj.positions;
    const siteW = obj.siteW && obj.siteW > 0 ? obj.siteW : 1;
    const rowH = obj.rowH && obj.rowH > 0 ? obj.rowH : 4;

    let minX = obj.core ? obj.core.x : Infinity;
    let minY = obj.core ? obj.core.y : Infinity;
    let maxX = obj.core ? obj.core.x + obj.core.width : -Infinity;
    let maxY = obj.core ? obj.core.y + obj.core.height : -Infinity;

    for (const cell of design.cells) {
      const pos = positions[cell.id] ?? cell.position;
      if (!pos) continue;
      minX = Math.min(minX, pos.x);
      minY = Math.min(minY, pos.y);
      maxX = Math.max(maxX, pos.x + cell.width * siteW);
      maxY = Math.max(maxY, pos.y + cell.height * rowH);
    }

    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      return null;
    }

    const spanW = Math.max(4, maxX - minX);
    const spanH = Math.max(4, maxY - minY);
    const targetGridW = Math.min(18, Math.max(10, Math.ceil(spanW)));
    const targetGridH = Math.min(14, Math.max(8, Math.ceil(spanH)));

    const grid = createRoutingGrid({
      width: targetGridW,
      height: targetGridH,
      layers: 4,
      wireCost: overrides?.wireCost ?? 1,
      wrongWayCost: overrides?.wrongWayCost ?? 3,
      viaCost: overrides?.viaCost ?? 2,
    });

    const cellPosById = new Map<string, Point>();
    const pinLookup = new Map<string, { x: number; y: number }>();
    for (const cell of design.cells) {
      const pos = positions[cell.id] ?? cell.position;
      if (!pos) continue;
      cellPosById.set(cell.id, pos);
      for (const pin of cell.pins) {
        pinLookup.set(pin.id, {
          x: pos.x + pin.offset.x,
          y: pos.y + pin.offset.y,
        });
      }
    }

    const usedPinCoords = new Set<string>();
    const mapCoord = (wx: number, wy: number): GridPoint3D => {
      const baseX = Math.min(
        targetGridW - 1,
        Math.max(0, Math.round(((wx - minX) / spanW) * (targetGridW - 1))),
      );
      const baseY = Math.min(
        targetGridH - 1,
        Math.max(0, Math.round(((wy - minY) / spanH) * (targetGridH - 1))),
      );

      // Keep distinct pins on disjoint coordinates by nudging radially when quantized onto the same track
      for (let radius = 0; radius <= 3; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const cx = baseX + dx;
            const cy = baseY + dy;
            if (cx < 0 || cx >= targetGridW || cy < 0 || cy >= targetGridH) continue;
            const key = cellKey(cx, cy, 1);
            if (!usedPinCoords.has(key)) {
              usedPinCoords.add(key);
              return { x: cx, y: cy, layer: 1 };
            }
          }
        }
      }
      return { x: baseX, y: baseY, layer: 1 };
    };

    const nets: RoutableNet[] = [];
    for (const net of design.nets) {
      const pins: RoutePin[] = [];
      for (const pinId of net.pinIds) {
        const pt = pinLookup.get(pinId);
        if (!pt) continue;
        pins.push(mapCoord(pt.x, pt.y));
      }
      if (pins.length >= 2) {
        nets.push({ id: net.id, name: net.name, pins });
      }
      if (nets.length >= 12) break;
    }

    if (nets.length === 0) return null;

    // Add a couple small interior M1 cell-row obstructions away from pins to mirror real blockage
    for (let x = 2; x < targetGridW - 2; x += 4) {
      const y = Math.floor(targetGridH / 2);
      if (!usedPinCoords.has(cellKey(x, y, 1))) {
        blockBox(grid, x, y, x, y, [1]);
      }
    }

    return {
      id: "placement-import",
      title: {
        vi: `Từ Placement Lab (${design.name})`,
        en: `From Placement Lab (${design.name})`,
      },
      description: {
        vi: `Chuyển ${nets.length} net từ vị trí cell Placement Lab lên lưới ${targetGridW}×${targetGridH}×4.`,
        en: `Projected ${nets.length} nets from Placement Lab cell coordinates onto a ${targetGridW}×${targetGridH}×4 grid.`,
      },
      grid,
      nets,
      gcellSize: 2,
      isFromPlacement: true,
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Manual Hand-Routing State & Validation Helpers                             */
/* -------------------------------------------------------------------------- */

export interface ManualEdge {
  from: GridPoint3D;
  to: GridPoint3D;
}

export interface ManualNetState {
  netId: string;
  edges: ManualEdge[];
  activeTip: GridPoint3D;
}

export interface ManualStepValidation {
  ok: boolean;
  reason?: string;
  addedEdges?: ManualEdge[];
  nextTip?: GridPoint3D;
}

export function createInitialManualState(net: RoutableNet): ManualNetState {
  const firstPin = net.pins[0] ?? { x: 0, y: 0, layer: 1 };
  return {
    netId: net.id,
    edges: [],
    activeTip: {
      x: Math.floor(firstPin.x),
      y: Math.floor(firstPin.y),
      layer: Math.floor(firstPin.layer ?? 1),
    },
  };
}

function collectForeignPins(
  nets: ReadonlyArray<RoutableNet>,
  currentNetId: string,
): Set<string> {
  const foreign = new Set<string>();
  for (const net of nets) {
    if (net.id === currentNetId) continue;
    for (const p of net.pins) {
      foreign.add(cellKey(Math.floor(p.x), Math.floor(p.y), Math.floor(p.layer ?? 1)));
    }
  }
  return foreign;
}

/**
 * Validates and expands a manual routing click/Enter action from `state.activeTip`
 * to `target`. Allows:
 * - Same-layer orthogonal segments (dx=0 or dy=0, layer unchanged)
 * - Layer transitions (vias) at the exact same (x, y)
 * Rejects diagonal jumps, out-of-bounds cells, grid obstacles, and foreign terminal pins.
 */
export function validateManualStep(
  grid: RoutingGrid,
  nets: ReadonlyArray<RoutableNet>,
  state: ManualNetState,
  target: GridPoint3D,
  lang: "vi" | "en" = "vi",
): ManualStepValidation {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  const tx = Math.floor(target.x);
  const ty = Math.floor(target.y);
  const tl = Math.floor(target.layer);

  if (
    tx < 0 ||
    tx >= grid.width ||
    ty < 0 ||
    ty >= grid.height ||
    tl < 1 ||
    tl > grid.layers
  ) {
    return {
      ok: false,
      reason: t("Tọa độ nằm ngoài lưới định tuyến.", "Target cell is outside grid bounds."),
    };
  }

  const tip = state.activeTip;
  if (tx === tip.x && ty === tip.y && tl === tip.layer) {
    return {
      ok: true,
      addedEdges: [],
      nextTip: { x: tx, y: ty, layer: tl },
    };
  }

  const dx = tx - tip.x;
  const dy = ty - tip.y;
  const dl = tl - tip.layer;

  if (dl !== 0 && (dx !== 0 || dy !== 0)) {
    return {
      ok: false,
      reason: t(
        "Hãy chuyển lớp (tạo via) tại chỗ trước, hoặc đi ngang/dọc trên cùng lớp.",
        "Switch layers (add a via) in place first, or move horizontally/vertically on the same layer.",
      ),
    };
  }

  if (dl === 0 && dx !== 0 && dy !== 0) {
    return {
      ok: false,
      reason: t(
        "Không thể đi chéo; dây chỉ đi ngang hoặc dọc theo rãnh.",
        "Diagonal segments are invalid; route orthogonally along horizontal or vertical tracks.",
      ),
    };
  }

  const foreignPins = collectForeignPins(nets, state.netId);
  const steps: GridPoint3D[] = [];

  if (dl !== 0) {
    const dir = dl > 0 ? 1 : -1;
    for (let l = tip.layer + dir; dir > 0 ? l <= tl : l >= tl; l += dir) {
      steps.push({ x: tip.x, y: tip.y, layer: l });
    }
  } else if (dx !== 0) {
    const dir = dx > 0 ? 1 : -1;
    for (let x = tip.x + dir; dir > 0 ? x <= tx : x >= tx; x += dir) {
      steps.push({ x, y: tip.y, layer: tip.layer });
    }
  } else {
    const dir = dy > 0 ? 1 : -1;
    for (let y = tip.y + dir; dir > 0 ? y <= ty : y >= ty; y += dir) {
      steps.push({ x: tip.x, y, layer: tip.layer });
    }
  }

  const addedEdges: ManualEdge[] = [];
  let prev = tip;
  for (const pt of steps) {
    if (isCellBlocked(grid, pt.x, pt.y, pt.layer)) {
      return {
        ok: false,
        reason: t(
          `Ô (${pt.x}, ${pt.y}) trên M${pt.layer} bị vật cản chặn.`,
          `Cell (${pt.x}, ${pt.y}) on M${pt.layer} is blocked by an obstacle.`,
        ),
      };
    }
    if (foreignPins.has(cellKey(pt.x, pt.y, pt.layer))) {
      return {
        ok: false,
        reason: t(
          `Ô (${pt.x}, ${pt.y}) trên M${pt.layer} trùng chân pin của net khác.`,
          `Cell (${pt.x}, ${pt.y}) on M${pt.layer} belongs to another net's pin.`,
        ),
      };
    }
    addedEdges.push({ from: prev, to: pt });
    prev = pt;
  }

  return {
    ok: true,
    addedEdges,
    nextTip: { x: tx, y: ty, layer: tl },
  };
}

/**
 * Checks whether all pins of a net are mutually reachable via the manual edges,
 * and builds a RouteResult (returning segments/vias even for partial progress).
 */
export function evaluateManualRoute(
  net: RoutableNet,
  state: ManualNetState,
  grid: Pick<RoutingGrid, "wireCost" | "wrongWayCost" | "viaCost">,
): { route: RouteResult; partialSegments: WireSegment[]; partialVias: Via[]; connected: boolean } {
  const segments: WireSegment[] = [];
  const vias: Via[] = [];
  const seenVia = new Set<string>();
  const pathPoints: GridPoint3D[] = [];
  const adj = new Map<string, GridPoint3D[]>();

  const addAdj = (a: GridPoint3D, b: GridPoint3D) => {
    const ka = cellKey(a.x, a.y, a.layer);
    const kb = cellKey(b.x, b.y, b.layer);
    let listA = adj.get(ka);
    if (!listA) {
      listA = [];
      adj.set(ka, listA);
    }
    listA.push(b);
    let listB = adj.get(kb);
    if (!listB) {
      listB = [];
      adj.set(kb, listB);
    }
    listB.push(a);
  };

  let totalCost = 0;
  for (const edge of state.edges) {
    addAdj(edge.from, edge.to);
    pathPoints.push(edge.from, edge.to);
    if (edge.from.layer !== edge.to.layer) {
      const lo = Math.min(edge.from.layer, edge.to.layer);
      const hi = Math.max(edge.from.layer, edge.to.layer);
      const vk = `${edge.from.x},${edge.from.y},${lo}-${hi}`;
      if (!seenVia.has(vk)) {
        seenVia.add(vk);
        const c = (hi - lo) * grid.viaCost;
        vias.push({
          x: edge.from.x,
          y: edge.from.y,
          fromLayer: edge.from.layer,
          toLayer: edge.to.layer,
          cost: c,
        });
        totalCost += c;
      }
    } else {
      const dir: RoutingDirection =
        edge.from.x !== edge.to.x ? "horizontal" : "vertical";
      const pref = getLayerPreferredDirection(edge.from.layer) === dir;
      const unit = pref ? grid.wireCost : grid.wrongWayCost;
      const last = segments[segments.length - 1];
      if (
        last &&
        last.layer === edge.from.layer &&
        last.direction === dir &&
        last.to.x === edge.from.x &&
        last.to.y === edge.from.y
      ) {
        last.to = { x: edge.to.x, y: edge.to.y };
        last.length += 1;
        last.cost += unit;
      } else {
        segments.push({
          layer: edge.from.layer,
          from: { x: edge.from.x, y: edge.from.y },
          to: { x: edge.to.x, y: edge.to.y },
          direction: dir,
          preferred: pref,
          length: 1,
          cost: unit,
        });
      }
      totalCost += unit;
    }
  }

  let connected = false;
  if (net.pins.length >= 2 && state.edges.length > 0) {
    const start = net.pins[0];
    const startKey = cellKey(Math.floor(start.x), Math.floor(start.y), Math.floor(start.layer ?? 1));
    const visited = new Set<string>([startKey]);
    const queue: string[] = [startKey];

    for (let head = 0; head < queue.length; head++) {
      const curKey = queue[head];
      const neighbors = adj.get(curKey) ?? [];
      for (const nb of neighbors) {
        const nk = cellKey(nb.x, nb.y, nb.layer);
        if (!visited.has(nk)) {
          visited.add(nk);
          queue.push(nk);
        }
      }
    }

    connected = net.pins.every((p) =>
      visited.has(cellKey(Math.floor(p.x), Math.floor(p.y), Math.floor(p.layer ?? 1))),
    );
  }

  const route: RouteResult = {
    routed: connected,
    algorithm: "bfs",
    segments: connected ? segments : [],
    vias: connected ? vias : [],
    pathPoints: connected ? pathPoints : [],
    cost: connected ? totalCost : Infinity,
    expandedNodes: state.edges.length,
    pinCount: net.pins.length,
    ...(connected ? {} : { reason: "Manual wire has not connected all pins yet." }),
  };

  return {
    route,
    partialSegments: segments,
    partialVias: vias,
    connected,
  };
}
