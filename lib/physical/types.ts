export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PinDirection = "input" | "output" | "inout";

export interface Pin {
  id: string;
  cellId: string;
  name: string;
  direction: PinDirection;
  offset: Point;
  netId?: string;
}

export interface Cell {
  id: string;
  name: string;
  type: string;
  sourceType?: string;
  width: number;
  height: number;
  position?: Point;
  isGeneric?: boolean;
  pins: Pin[];
}

export interface Net {
  id: string;
  name: string;
  pinIds: string[];
  driverPinId?: string;
  ioPorts?: Array<{ name: string; direction: PinDirection }>;
}

export interface Design {
  name: string;
  cells: Cell[];
  nets: Net[];
  warnings: string[];
}
