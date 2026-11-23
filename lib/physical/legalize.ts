import type { FloorplanRow } from "./floorplan";
import type { Cell, Design, Point } from "./types";

export interface LegalizeOptions {
  siteW?: number;
  rowH?: number;
}

interface PlacedItem {
  cell: Cell;
  widthSites: number;
  desiredSite: number;
  targetX: number;
  targetY: number;
}

interface Cluster {
  items: PlacedItem[];
  totalSites: number;
  startSite: number;
}

function medianRounded(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return Math.round(sorted[mid]);
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function solveClusterStart(cluster: Cluster, maxSite: number): number {
  let offset = 0;
  const shifts: number[] = [];
  for (const item of cluster.items) {
    shifts.push(item.desiredSite - offset);
    offset += item.widthSites;
  }
  const ideal = medianRounded(shifts);
  return Math.min(maxSite - cluster.totalSites, Math.max(0, ideal));
}

/**
 * Packs sorted cells in a single row onto integer site indices without overlap,
 * preserving relative x-order while minimizing total L1 x-displacement.
 */
function legalizeSingleRow(
  items: PlacedItem[],
  rowSiteCount: number,
): Map<string, number> {
  const result = new Map<string, number>();
  if (items.length === 0) return result;

  const clusters: Cluster[] = [];

  for (const item of items) {
    const clampedDesired = Math.min(
      Math.max(0, rowSiteCount - item.widthSites),
      Math.max(0, item.desiredSite),
    );

    clusters.push({
      items: [item],
      totalSites: item.widthSites,
      startSite: clampedDesired,
    });

    // Collapse overlapping adjacent clusters (Abacus L1 cluster merging)
    while (clusters.length >= 2) {
      const last = clusters[clusters.length - 1];
      const prev = clusters[clusters.length - 2];
      if (prev.startSite + prev.totalSites <= last.startSite) {
        break;
      }
      clusters.pop();
      prev.items.push(...last.items);
      prev.totalSites += last.totalSites;
      prev.startSite = solveClusterStart(prev, rowSiteCount);
    }
  }

  for (const cluster of clusters) {
    let cursor = cluster.startSite;
    for (const item of cluster.items) {
      result.set(item.cell.id, cursor);
      cursor += item.widthSites;
    }
  }

  return result;
}

/**
 * Tetris/row-greedy legalizer:
 * - Snaps every cell onto a valid FloorplanRow and integer site boundary.
 * - Eliminates all cell overlaps while keeping relative x-order per row.
 * - Minimizes total displacement from initial positions.
 */
export function legalize(
  design: Design,
  positions: Readonly<Record<string, Point>>,
  rows: ReadonlyArray<FloorplanRow>,
  options: LegalizeOptions = {},
): Record<string, Point> {
  const result: Record<string, Point> = {};
  if (design.cells.length === 0 || rows.length === 0) {
    return result;
  }

  const sortedRows = [...rows].sort((a, b) => a.rect.y - b.rect.y);
  const sampleRow = sortedRows[0];
  const siteW =
    options.siteW && options.siteW > 0
      ? options.siteW
      : sampleRow.rect.width / Math.max(1, sampleRow.siteCount);

  const items: PlacedItem[] = design.cells.map((cell) => {
    const pos = positions[cell.id] ?? cell.position ?? {
      x: sampleRow.rect.x,
      y: sampleRow.rect.y,
    };
    const widthSites = Math.max(1, Math.ceil(cell.width));
    const desiredSite = Math.round((pos.x - sampleRow.rect.x) / siteW);
    return {
      cell,
      widthSites,
      desiredSite,
      targetX: pos.x,
      targetY: pos.y,
    };
  });

  // Sort deterministically by desired x ascending so relative x-order is preserved.
  items.sort(
    (a, b) =>
      a.targetX - b.targetX ||
      a.targetY - b.targetY ||
      a.cell.id.localeCompare(b.cell.id),
  );

  const rowUsedSites = sortedRows.map(() => 0);
  const rowAssignments: PlacedItem[][] = sortedRows.map(() => []);

  for (const item of items) {
    const candidateIndices = sortedRows
      .map((row, idx) => ({
        idx,
        dy: Math.abs(row.rect.y - item.targetY),
      }))
      .sort((a, b) => a.dy - b.dy || a.idx - b.idx);

    let chosenIdx = -1;
    for (const cand of candidateIndices) {
      const row = sortedRows[cand.idx];
      if (rowUsedSites[cand.idx] + item.widthSites <= row.siteCount) {
        chosenIdx = cand.idx;
        break;
      }
    }

    // Fallback if caller supplies rows with smaller capacity than total cell width
    if (chosenIdx === -1) {
      chosenIdx = candidateIndices.reduce((best, cur) =>
        rowUsedSites[cur.idx] < rowUsedSites[best.idx] ? cur : best,
      ).idx;
    }

    const chosenRow = sortedRows[chosenIdx];
    const rowSiteW = chosenRow.rect.width / Math.max(1, chosenRow.siteCount);
    item.desiredSite = Math.round((item.targetX - chosenRow.rect.x) / rowSiteW);
    rowUsedSites[chosenIdx] += item.widthSites;
    rowAssignments[chosenIdx].push(item);
  }

  sortedRows.forEach((row, idx) => {
    const rowItems = rowAssignments[idx];
    if (rowItems.length === 0) return;

    const rowSiteW = row.rect.width / Math.max(1, row.siteCount);
    const totalRowSitesNeeded = rowItems.reduce(
      (sum, it) => sum + it.widthSites,
      0,
    );
    const effectiveCapacity = Math.max(row.siteCount, totalRowSitesNeeded);
    const siteMap = legalizeSingleRow(rowItems, effectiveCapacity);

    for (const item of rowItems) {
      const siteIdx = siteMap.get(item.cell.id) ?? 0;
      result[item.cell.id] = {
        x: row.rect.x + siteIdx * rowSiteW,
        y: row.rect.y,
      };
    }
  });

  return result;
}
