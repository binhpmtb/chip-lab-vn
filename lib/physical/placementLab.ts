import { hpwlPerNet } from "./hpwl";
import type { Design, Point, Rect } from "./types";

export type PlacementAlgorithmMode = "random" | "force" | "anneal" | "compare";

export type PlacementPresetId = "standalone" | "p6-hpwl" | "p7-compare" | "p8-congestion";

export interface PlacementLabPreset {
  id: PlacementPresetId;
  algorithm: PlacementAlgorithmMode;
  cellCount: number;
  utilization: number;
  seed: number;
  legalizeEnabled: boolean;
  showRows: boolean;
  showNets: boolean;
  showBoundingBoxes: boolean;
  showDensityMap: boolean;
  highlightLongNets: boolean;
  note: { vi: string; en: string };
}

export const PLACEMENT_PRESETS: Readonly<Record<PlacementPresetId, PlacementLabPreset>> = {
  standalone: {
    id: "standalone",
    algorithm: "force",
    cellCount: 24,
    utilization: 0.65,
    seed: 7,
    legalizeEnabled: true,
    showRows: true,
    showNets: true,
    showBoundingBoxes: false,
    showDensityMap: false,
    highlightLongNets: false,
    note: {
      vi: "Cấu hình mặc định: chạy Force-Directed rồi Legalize về hàng standard cell.",
      en: "Default setup: run Force-Directed placement and legalize cells onto standard-cell rows.",
    },
  },
  "p6-hpwl": {
    id: "p6-hpwl",
    algorithm: "force",
    cellCount: 24,
    utilization: 0.65,
    seed: 7,
    legalizeEnabled: false,
    showRows: true,
    showNets: true,
    showBoundingBoxes: true,
    showDensityMap: false,
    highlightLongNets: false,
    note: {
      vi: "Gợi ý P6: hiển thị khung bao HPWL từng net và tắt sẵn Legalize để quan sát Overlap trước khi hít về hàng.",
      en: "P6 preset: displays net HPWL bounding boxes with Legalize initially off so you can inspect overlap before snapping to rows.",
    },
  },
  "p7-compare": {
    id: "p7-compare",
    algorithm: "compare",
    cellCount: 24,
    utilization: 0.65,
    seed: 7,
    legalizeEnabled: true,
    showRows: true,
    showNets: true,
    showBoundingBoxes: false,
    showDensityMap: false,
    highlightLongNets: false,
    note: {
      vi: "Gợi ý P7: mở sẵn chế độ so sánh Force-Directed và Simulated Annealing trên cùng mạch và seed.",
      en: "P7 preset: opens side-by-side comparison of Force-Directed vs Simulated Annealing on the same netlist and seed.",
    },
  },
  "p8-congestion": {
    id: "p8-congestion",
    algorithm: "force",
    cellCount: 48,
    utilization: 0.78,
    seed: 11,
    legalizeEnabled: true,
    showRows: true,
    showNets: true,
    showBoundingBoxes: false,
    showDensityMap: true,
    highlightLongNets: true,
    note: {
      vi: "Gợi ý P8: utilization cao (0.78), bật bản đồ mật độ/tắc nghẽn bin và tô nổi các net dài nhất (proxy critical path).",
      en: "P8 preset: tighter utilization (0.78) with bin density/congestion heatmap and longest-net critical-path proxy highlights.",
    },
  },
};

export interface DensityBin {
  col: number;
  row: number;
  rect: Rect;
  cellArea: number;
  binArea: number;
  density: number;
  netCrossings: number;
  congested: boolean;
}

export interface DensityAnalysis {
  cols: number;
  rows: number;
  bins: DensityBin[];
  maxDensity: number;
  maxNetCrossings: number;
  overflowBins: number;
}

/**
 * Splits `core` into a cols x rows grid of bins and measures:
 * - fractional cell area density per bin (cellArea / binArea)
 * - number of net HPWL bounding boxes intersecting each bin (conceptual congestion proxy)
 */
export function computeDensityBins(
  design: Design,
  positions: Readonly<Record<string, Point>>,
  core: Rect,
  options: {
    cols?: number;
    rows?: number;
    siteW?: number;
    rowH?: number;
    congestionThreshold?: number;
  } = {},
): DensityAnalysis {
  const cols = Math.max(1, Math.floor(options.cols ?? 4));
  const rows = Math.max(1, Math.floor(options.rows ?? 4));
  const siteW = options.siteW && options.siteW > 0 ? options.siteW : 1;
  const rowH = options.rowH && options.rowH > 0 ? options.rowH : 1;
  const threshold = options.congestionThreshold ?? 0.9;

  const binW = Math.max(1e-6, core.width / cols);
  const binH = Math.max(1e-6, core.height / rows);
  const binArea = binW * binH;

  const bins: DensityBin[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bins.push({
        col: c,
        row: r,
        rect: {
          x: core.x + c * binW,
          y: core.y + r * binH,
          width: binW,
          height: binH,
        },
        cellArea: 0,
        binArea,
        density: 0,
        netCrossings: 0,
        congested: false,
      });
    }
  }

  for (const cell of design.cells) {
    const pos = positions[cell.id] ?? cell.position;
    if (!pos) continue;
    const cx0 = pos.x;
    const cy0 = pos.y;
    const cx1 = pos.x + cell.width * siteW;
    const cy1 = pos.y + cell.height * rowH;

    for (const bin of bins) {
      const bx0 = bin.rect.x;
      const by0 = bin.rect.y;
      const bx1 = bx0 + bin.rect.width;
      const by1 = by0 + bin.rect.height;
      const ox = Math.max(0, Math.min(cx1, bx1) - Math.max(cx0, bx0));
      const oy = Math.max(0, Math.min(cy1, by1) - Math.max(cy0, by0));
      if (ox > 0 && oy > 0) {
        bin.cellArea += ox * oy;
      }
    }
  }

  // Pin lookup for net bounding box intersections
  const pinWorld = new Map<string, Point>();
  for (const cell of design.cells) {
    const pos = positions[cell.id] ?? cell.position;
    if (!pos) continue;
    for (const pin of cell.pins) {
      pinWorld.set(pin.id, {
        x: pos.x + pin.offset.x,
        y: pos.y + pin.offset.y,
      });
    }
  }

  for (const net of design.nets) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;
    for (const pid of net.pinIds) {
      const pt = pinWorld.get(pid);
      if (!pt) continue;
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minY = Math.min(minY, pt.y);
      maxY = Math.max(maxY, pt.y);
      count++;
    }
    if (count < 2) continue;

    for (const bin of bins) {
      const bx0 = bin.rect.x;
      const by0 = bin.rect.y;
      const bx1 = bx0 + bin.rect.width;
      const by1 = by0 + bin.rect.height;
      if (maxX >= bx0 && minX <= bx1 && maxY >= by0 && minY <= by1) {
        bin.netCrossings += 1;
      }
    }
  }

  let maxDensity = 0;
  let maxNetCrossings = 0;
  let overflowBins = 0;
  for (const bin of bins) {
    bin.density = bin.cellArea / bin.binArea;
    if (bin.density > maxDensity) maxDensity = bin.density;
    if (bin.netCrossings > maxNetCrossings) maxNetCrossings = bin.netCrossings;
    bin.congested = bin.density >= threshold;
    if (bin.congested) overflowBins++;
  }

  return {
    cols,
    rows,
    bins,
    maxDensity,
    maxNetCrossings,
    overflowBins,
  };
}

export interface NetBoundingBox {
  netId: string;
  netName: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  hpwl: number;
  pinPoints: Point[];
}

/**
 * Extracts bounding box and world pin positions for every multi-pin net,
 * sorted descending by HPWL so longest nets (timing-wire proxy) come first.
 */
export function computeNetBoundingBoxes(
  design: Design,
  positions: Readonly<Record<string, Point>>,
): NetBoundingBox[] {
  const pinWorld = new Map<string, Point>();
  for (const cell of design.cells) {
    const pos = positions[cell.id] ?? cell.position;
    if (!pos) continue;
    for (const pin of cell.pins) {
      pinWorld.set(pin.id, {
        x: pos.x + pin.offset.x,
        y: pos.y + pin.offset.y,
      });
    }
  }

  const perNet = hpwlPerNet(design, positions);
  const out: NetBoundingBox[] = [];

  for (const net of design.nets) {
    const pts: Point[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const pid of net.pinIds) {
      const pt = pinWorld.get(pid);
      if (!pt) continue;
      pts.push(pt);
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minY = Math.min(minY, pt.y);
      maxY = Math.max(maxY, pt.y);
    }

    if (pts.length >= 2) {
      out.push({
        netId: net.id,
        netName: net.name,
        minX,
        maxX,
        minY,
        maxY,
        hpwl: perNet[net.id] ?? maxX - minX + (maxY - minY),
        pinPoints: pts,
      });
    }
  }

  out.sort((a, b) => b.hpwl - a.hpwl || a.netId.localeCompare(b.netId));
  return out;
}

export interface TimingProxySummary {
  maxNetHpwl: number;
  topLongNets: NetBoundingBox[];
  meanNetHpwl: number;
}

/**
 * Educational wire-length timing proxy: highlights the longest HPWL nets
 * (not real Liberty cell delay or Elmore RC extraction).
 */
export function computeTimingProxySummary(
  design: Design,
  positions: Readonly<Record<string, Point>>,
  topK = 3,
): TimingProxySummary {
  const boxes = computeNetBoundingBoxes(design, positions);
  if (boxes.length === 0) {
    return { maxNetHpwl: 0, topLongNets: [], meanNetHpwl: 0 };
  }
  const total = boxes.reduce((s, b) => s + b.hpwl, 0);
  return {
    maxNetHpwl: boxes[0].hpwl,
    topLongNets: boxes.slice(0, Math.max(1, topK)),
    meanNetHpwl: total / boxes.length,
  };
}
