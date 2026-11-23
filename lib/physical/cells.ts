// LƯU Ý: Đây là thư viện cell minh họa dùng cho học tập và trực quan hóa,
// KHÔNG phải PDK thực tế (Illustrative educational cell library, NOT a foundry PDK).

import type { PinDirection, Point } from "./types";

export interface CellPinDef {
  name: string;
  direction: PinDirection;
  offset: Point;
}

export interface CellDef {
  type: string;
  /** Width measured in placement sites. */
  width: number;
  /** Height measured in standard-cell rows (always 1 for single-row cells). */
  height: 1;
  pins: ReadonlyArray<CellPinDef>;
}

export const CELL_LIBRARY: Readonly<Record<string, CellDef>> = {
  INV: {
    type: "INV",
    width: 2,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.5 } },
      { name: "Y", direction: "output", offset: { x: 1.5, y: 0.5 } },
    ],
  },
  BUF: {
    type: "BUF",
    width: 2,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.5 } },
      { name: "Y", direction: "output", offset: { x: 1.5, y: 0.5 } },
    ],
  },
  NAND2: {
    type: "NAND2",
    width: 3,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "Y", direction: "output", offset: { x: 2.5, y: 0.5 } },
    ],
  },
  NOR2: {
    type: "NOR2",
    width: 3,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "Y", direction: "output", offset: { x: 2.5, y: 0.5 } },
    ],
  },
  AND2: {
    type: "AND2",
    width: 4,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "Y", direction: "output", offset: { x: 3.5, y: 0.5 } },
    ],
  },
  OR2: {
    type: "OR2",
    width: 4,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "Y", direction: "output", offset: { x: 3.5, y: 0.5 } },
    ],
  },
  XOR2: {
    type: "XOR2",
    width: 5,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "Y", direction: "output", offset: { x: 4.5, y: 0.5 } },
    ],
  },
  XNOR2: {
    type: "XNOR2",
    width: 5,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "Y", direction: "output", offset: { x: 4.5, y: 0.5 } },
    ],
  },
  MUX2: {
    type: "MUX2",
    width: 6,
    height: 1,
    pins: [
      { name: "A", direction: "input", offset: { x: 0.5, y: 0.25 } },
      { name: "B", direction: "input", offset: { x: 0.5, y: 0.55 } },
      { name: "S", direction: "input", offset: { x: 2.5, y: 0.8 } },
      { name: "Y", direction: "output", offset: { x: 5.5, y: 0.5 } },
    ],
  },
  DFF: {
    type: "DFF",
    width: 8,
    height: 1,
    pins: [
      { name: "D", direction: "input", offset: { x: 0.5, y: 0.3 } },
      { name: "C", direction: "input", offset: { x: 0.5, y: 0.7 } },
      { name: "R", direction: "input", offset: { x: 3.5, y: 0.8 } },
      { name: "Q", direction: "output", offset: { x: 7.5, y: 0.5 } },
    ],
  },
};

export const ILLUSTRATIVE_CELL_TYPES = Object.keys(CELL_LIBRARY);

export const YOSYS_TO_CELL_TYPE: Readonly<Record<string, string>> = {
  "$_NOT_": "INV",
  "$_BUF_": "BUF",
  "$_NAND_": "NAND2",
  "$_NOR_": "NOR2",
  "$_AND_": "AND2",
  "$_OR_": "OR2",
  "$_XOR_": "XOR2",
  "$_XNOR_": "XNOR2",
  "$_MUX_": "MUX2",
  "$_DFF_P_": "DFF",
  "$_DFF_N_": "DFF",
  "$_SDFF_PP0_": "DFF",
  "$_SDFF_PP1_": "DFF",
  "$_DFF_PP0_": "DFF",
  "$_DFF_PP1_": "DFF",
};

export function resolveCellDef(rawType: string): CellDef | null {
  if (rawType in CELL_LIBRARY) {
    return CELL_LIBRARY[rawType];
  }
  const mapped = YOSYS_TO_CELL_TYPE[rawType];
  if (mapped && mapped in CELL_LIBRARY) {
    return CELL_LIBRARY[mapped];
  }
  return null;
}

export function buildGenericCellDef(
  typeName: string,
  pinSpecs: ReadonlyArray<{ name: string; direction: PinDirection }>,
): CellDef {
  const inputs = pinSpecs.filter((p) => p.direction !== "output");
  const outputs = pinSpecs.filter((p) => p.direction === "output");
  const width = Math.max(4, inputs.length * 2 + outputs.length * 2);

  const pins: CellPinDef[] = [];
  inputs.forEach((pin, idx) => {
    pins.push({
      name: pin.name,
      direction: pin.direction,
      offset: {
        x: 0.5,
        y: Number((((idx + 1) / (inputs.length + 1))).toFixed(2)),
      },
    });
  });
  outputs.forEach((pin, idx) => {
    pins.push({
      name: pin.name,
      direction: pin.direction,
      offset: {
        x: width - 0.5,
        y: Number((((idx + 1) / (outputs.length + 1))).toFixed(2)),
      },
    });
  });

  return {
    type: typeName,
    width,
    height: 1,
    pins,
  };
}
