import { buildGenericCellDef, resolveCellDef } from "./cells";
import type { Cell, Design, Net, Pin, PinDirection } from "./types";

export type YosysBit = number | "0" | "1" | "x" | "z" | string;

export interface YosysPort {
  direction: PinDirection;
  bits: YosysBit[];
}

export interface YosysCell {
  hide_name?: number;
  type: string;
  parameters?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  port_directions?: Record<string, PinDirection>;
  connections: Record<string, YosysBit[]>;
}

export interface YosysNetname {
  hide_name?: number;
  bits: YosysBit[];
}

export interface YosysModule {
  attributes?: Record<string, unknown>;
  ports?: Record<string, YosysPort>;
  cells?: Record<string, YosysCell>;
  netnames?: Record<string, YosysNetname>;
}

export interface YosysNetlist {
  creator?: string;
  modules?: Record<string, YosysModule>;
}

export interface NetlistToDesignOptions {
  moduleName?: string;
}

function isTopAttribute(val: unknown): boolean {
  if (val === 1 || val === true || val === "1") return true;
  if (typeof val === "string" && /^0*1$/.test(val)) return true;
  return false;
}

function pickTargetModule(
  netlist: YosysNetlist,
  moduleName?: string,
): { name: string; mod: YosysModule } | null {
  const entries = Object.entries(netlist.modules ?? {});
  if (entries.length === 0) return null;

  if (moduleName && netlist.modules?.[moduleName]) {
    return { name: moduleName, mod: netlist.modules[moduleName] };
  }

  const markedTop = entries.find(([, mod]) =>
    isTopAttribute(mod.attributes?.top),
  );
  if (markedTop) {
    return { name: markedTop[0], mod: markedTop[1] };
  }

  return { name: entries[0][0], mod: entries[0][1] };
}

function normalizeDirection(dir?: string): PinDirection {
  if (dir === "output" || dir === "inout") return dir;
  return "input";
}

function buildBitNameLookup(mod: YosysModule): Map<number, string> {
  const names = new Map<number, string>();

  for (const [portName, port] of Object.entries(mod.ports ?? {})) {
    const bits = port.bits ?? [];
    bits.forEach((bit, idx) => {
      if (typeof bit === "number" && !names.has(bit)) {
        names.set(bit, bits.length === 1 ? portName : `${portName}[${idx}]`);
      }
    });
  }

  for (const [netName, info] of Object.entries(mod.netnames ?? {})) {
    if (info.hide_name === 1) continue;
    const bits = info.bits ?? [];
    bits.forEach((bit, idx) => {
      if (typeof bit === "number" && !names.has(bit)) {
        names.set(bit, bits.length === 1 ? netName : `${netName}[${idx}]`);
      }
    });
  }

  return names;
}

export function netlistToDesign(
  netlist: YosysNetlist,
  options?: NetlistToDesignOptions,
): Design {
  const warnings: string[] = [];
  const selected = pickTargetModule(netlist, options?.moduleName);

  if (!selected) {
    warnings.push("Netlist JSON contains no modules.");
    return {
      name: options?.moduleName ?? "empty",
      cells: [],
      nets: [],
      warnings,
    };
  }

  const { name: modName, mod } = selected;
  const bitNames = buildBitNameLookup(mod);
  const netAccumulator = new Map<
    number,
    {
      pinIds: string[];
      driverPinId?: string;
      ioPorts: Array<{ name: string; direction: PinDirection }>;
    }
  >();

  const ensureBitBucket = (bit: number) => {
    let bucket = netAccumulator.get(bit);
    if (!bucket) {
      bucket = { pinIds: [], ioPorts: [] };
      netAccumulator.set(bit, bucket);
    }
    return bucket;
  };

  for (const [portName, port] of Object.entries(mod.ports ?? {})) {
    const bits = port.bits ?? [];
    bits.forEach((bit, idx) => {
      if (typeof bit === "number") {
        const label = bits.length === 1 ? portName : `${portName}[${idx}]`;
        ensureBitBucket(bit).ioPorts.push({
          name: label,
          direction: normalizeDirection(port.direction),
        });
      }
    });
  }

  const cells: Cell[] = [];
  const cellEntries = Object.entries(mod.cells ?? {});

  cellEntries.forEach(([rawCellName, rawCell], cellIdx) => {
    const cellId = `c${cellIdx}`;
    const knownDef = resolveCellDef(rawCell.type);
    const connectionEntries = Object.entries(rawCell.connections ?? {});

    // Expand vector connections into per-bit pin entries so every Pin maps to at most 1 net.
    const expandedPins: Array<{
      pinName: string;
      lookupName: string;
      direction: PinDirection;
      bit: YosysBit;
    }> = [];

    for (const [portName, bits] of connectionEntries) {
      const libPin = knownDef?.pins.find((p) => p.name === portName);
      const direction = normalizeDirection(
        rawCell.port_directions?.[portName] ?? libPin?.direction,
      );
      if (bits.length <= 1) {
        expandedPins.push({
          pinName: portName,
          lookupName: portName,
          direction,
          bit: bits[0] ?? "x",
        });
      } else {
        bits.forEach((bit, idx) => {
          expandedPins.push({
            pinName: `${portName}[${idx}]`,
            lookupName: portName,
            direction,
            bit,
          });
        });
      }
    }

    let cellType: string;
    let width: number;
    let isGeneric = false;
    let genericPinDefs: ReturnType<typeof buildGenericCellDef>["pins"] = [];

    if (knownDef) {
      cellType = knownDef.type;
      width = knownDef.width;
    } else {
      isGeneric = true;
      cellType = rawCell.type;
      const genericDef = buildGenericCellDef(
        rawCell.type,
        expandedPins.map((p) => ({ name: p.pinName, direction: p.direction })),
      );
      width = genericDef.width;
      genericPinDefs = genericDef.pins;
      warnings.push(
        `Unsupported cell type "${rawCell.type}" on "${rawCellName}"; mapped to generic cell.`,
      );
    }

    const pins: Pin[] = expandedPins.map((ep, pinIdx) => {
      const defPin = knownDef
        ? knownDef.pins.find((p) => p.name === ep.lookupName)
        : genericPinDefs.find((p) => p.name === ep.pinName);

      const offset = defPin?.offset ?? {
        x: ep.direction === "output" ? width - 0.5 : 0.5,
        y: Number(
          (((pinIdx + 1) / (expandedPins.length + 1))).toFixed(2),
        ),
      };

      const pinId = `${cellId}.${ep.pinName}`;
      let netId: string | undefined;

      if (typeof ep.bit === "number") {
        netId = `n_${ep.bit}`;
        const bucket = ensureBitBucket(ep.bit);
        bucket.pinIds.push(pinId);
        if (ep.direction === "output" && !bucket.driverPinId) {
          bucket.driverPinId = pinId;
        }
      }

      return {
        id: pinId,
        cellId,
        name: ep.pinName,
        direction: ep.direction,
        offset,
        ...(netId ? { netId } : {}),
      };
    });

    cells.push({
      id: cellId,
      name: rawCellName,
      type: cellType,
      ...(rawCell.type !== cellType ? { sourceType: rawCell.type } : {}),
      width,
      height: 1,
      isGeneric,
      pins,
    });
  });

  const nets: Net[] = Array.from(netAccumulator.entries())
    .filter(([, bucket]) => bucket.pinIds.length > 0)
    .sort(([bitA], [bitB]) => bitA - bitB)
    .map(([bit, bucket]) => ({
      id: `n_${bit}`,
      name: bitNames.get(bit) ?? `net_${bit}`,
      pinIds: bucket.pinIds,
      ...(bucket.driverPinId ? { driverPinId: bucket.driverPinId } : {}),
      ...(bucket.ioPorts.length > 0 ? { ioPorts: bucket.ioPorts } : {}),
    }));

  return {
    name: modName,
    cells,
    nets,
    warnings,
  };
}
