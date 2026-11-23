import { CELL_LIBRARY, ILLUSTRATIVE_CELL_TYPES } from "./cells";
import { mulberry32 } from "./rng";
import type { Cell, Design, Net, Pin } from "./types";

export interface GridGeneratorOptions {
  /** Number of standard-cell rows (M). Default: 4. */
  rows?: number;
  /** Number of cells per row (N). Default: 6. */
  cols?: number;
  /** Deterministic PRNG seed. Default: 1. */
  seed?: number;
  /** Probability [0, 1] of connecting to a nearby neighbor cell. Default: 0.8. */
  locality?: number;
  /** Manhattan grid radius for local connections. Default: 2. */
  radius?: number;
  /** Optional design name. */
  name?: string;
}

const DEFAULT_TYPES = ILLUSTRATIVE_CELL_TYPES.filter((t) => t !== "BUF");

export function generateGridDesign(options: GridGeneratorOptions = {}): Design {
  const rows = Math.max(1, Math.floor(options.rows ?? 4));
  const cols = Math.max(1, Math.floor(options.cols ?? 6));
  const seed = options.seed ?? 1;
  const locality = Math.min(1, Math.max(0, options.locality ?? 0.8));
  const radius = Math.max(1, Math.floor(options.radius ?? 2));
  const designName = options.name ?? `grid_${rows}x${cols}`;

  const rand = mulberry32(seed);
  const cells: Cell[] = [];
  const gridCoords: Array<{ row: number; col: number }> = [];

  for (let row = 0; row < rows; row++) {
    let cursorX = 0;
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const typeName =
        DEFAULT_TYPES[Math.floor(rand() * DEFAULT_TYPES.length)] ?? "NAND2";
      const def = CELL_LIBRARY[typeName];
      const cellId = `c${idx}`;

      const pins: Pin[] = def.pins.map((pinDef) => ({
        id: `${cellId}.${pinDef.name}`,
        cellId,
        name: pinDef.name,
        direction: pinDef.direction,
        offset: { ...pinDef.offset },
      }));

      cells.push({
        id: cellId,
        name: `u_${row}_${col}_${typeName.toLowerCase()}`,
        type: def.type,
        width: def.width,
        height: def.height,
        position: { x: cursorX, y: row },
        isGeneric: false,
        pins,
      });
      gridCoords.push({ row, col });
      cursorX += def.width + 1;
    }
  }

  // Track candidate output pin per cell so each cell can drive neighbors.
  const cellOutputPin = cells.map(
    (cell) => cell.pins.find((p) => p.direction === "output") ?? cell.pins[0],
  );
  const netByDriverPin = new Map<string, Net>();

  const ensureDriverNet = (cellIdx: number): Net => {
    const outPin = cellOutputPin[cellIdx];
    let net = netByDriverPin.get(outPin.id);
    if (!net) {
      net = {
        id: `n_${cellIdx}`,
        name: `w_${cells[cellIdx].name}`,
        pinIds: [outPin.id],
        driverPinId: outPin.id,
      };
      outPin.netId = net.id;
      netByDriverPin.set(outPin.id, net);
    }
    return net;
  };

  if (cells.length > 1) {
    cells.forEach((cell, idx) => {
      const { row, col } = gridCoords[idx];
      const localCandidates: number[] = [];
      const globalCandidates: number[] = [];

      for (let j = 0; j < cells.length; j++) {
        if (j === idx) continue;
        globalCandidates.push(j);
        const dist =
          Math.abs(gridCoords[j].row - row) +
          Math.abs(gridCoords[j].col - col);
        if (dist <= radius) {
          localCandidates.push(j);
        }
      }

      const inputPins = cell.pins.filter((p) => p.direction === "input");
      for (const inPin of inputPins) {
        const useLocal = localCandidates.length > 0 && rand() < locality;
        const pool = useLocal ? localCandidates : globalCandidates;
        const driverIdx = pool[Math.floor(rand() * pool.length)];
        const net = ensureDriverNet(driverIdx);
        inPin.netId = net.id;
        net.pinIds.push(inPin.id);
      }
    });
  }

  const nets = Array.from(netByDriverPin.values()).filter(
    (net) => net.pinIds.length >= 2,
  );

  return {
    name: designName,
    cells,
    nets,
    warnings: [],
  };
}
