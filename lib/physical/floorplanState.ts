import type { IoPinInput, Macro } from "./floorplan";

export interface ShareableFloorplanState {
  source: "generated" | "user";
  cellCount: number;
  utilization: number;
  aspectRatio: number;
  margin: number;
  showRows: boolean;
  showPower: boolean;
  macros: Macro[];
  pins: IoPinInput[];
}

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function toBase64Url(str: string): string {
  const b64 = btoa(unescape(encodeURIComponent(str)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string {
  const norm = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  return decodeURIComponent(escape(atob(norm + pad)));
}

export function encodeFloorplanState(state: ShareableFloorplanState): string {
  const compact = {
    v: 1,
    src: state.source === "user" ? "u" : "g",
    cc: state.cellCount,
    u: Number(state.utilization.toFixed(2)),
    ar: Number(state.aspectRatio.toFixed(2)),
    m: Math.round(state.margin),
    sr: state.showRows ? 1 : 0,
    sp: state.showPower ? 1 : 0,
    mc: state.macros.map((m) => [
      m.id,
      Math.round(m.x),
      Math.round(m.y),
      Math.round(m.w),
      Math.round(m.h),
      Math.round(m.halo),
    ]),
    pn: state.pins.map((p) => [
      p.id,
      p.name ?? p.id,
      Math.round(p.x),
      Math.round(p.y),
    ]),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeFloorplanState(
  encoded: string,
): Partial<ShareableFloorplanState> | null {
  if (!encoded || encoded.length > 8192) return null;
  try {
    const raw: unknown = JSON.parse(fromBase64Url(encoded));
    if (!raw || typeof raw !== "object") return null;
    const obj = raw as Record<string, unknown>;

    const result: Partial<ShareableFloorplanState> = {};

    if (obj.src === "u" || obj.src === "g") {
      result.source = obj.src === "u" ? "user" : "generated";
    }
    if (typeof obj.cc === "number" && Number.isFinite(obj.cc)) {
      result.cellCount = Math.round(clamp(obj.cc, 12, 144, 24));
    }
    if (typeof obj.u === "number") {
      result.utilization = Number(clamp(obj.u, 0.2, 0.9, 0.6).toFixed(2));
    }
    if (typeof obj.ar === "number") {
      result.aspectRatio = Number(clamp(obj.ar, 0.5, 2.0, 1.0).toFixed(2));
    }
    if (typeof obj.m === "number") {
      result.margin = Math.round(clamp(obj.m, 0, 24, 8));
    }
    if (obj.sr === 0 || obj.sr === 1) {
      result.showRows = obj.sr === 1;
    }
    if (obj.sp === 0 || obj.sp === 1) {
      result.showPower = obj.sp === 1;
    }

    if (Array.isArray(obj.mc)) {
      const macros: Macro[] = [];
      for (const entry of obj.mc.slice(0, 24)) {
        if (
          Array.isArray(entry) &&
          entry.length >= 6 &&
          typeof entry[0] === "string" &&
          typeof entry[1] === "number" &&
          typeof entry[2] === "number" &&
          typeof entry[3] === "number" &&
          typeof entry[4] === "number" &&
          typeof entry[5] === "number"
        ) {
          macros.push({
            id: entry[0].slice(0, 24),
            x: clamp(entry[1], -500, 1000, 0),
            y: clamp(entry[2], -500, 1000, 0),
            w: clamp(entry[3], 2, 128, 6),
            h: clamp(entry[4], 2, 128, 6),
            halo: clamp(entry[5], 0, 32, 2),
          });
        }
      }
      result.macros = macros;
    }

    if (Array.isArray(obj.pn)) {
      const pins: IoPinInput[] = [];
      for (const entry of obj.pn.slice(0, 32)) {
        if (
          Array.isArray(entry) &&
          entry.length >= 4 &&
          typeof entry[0] === "string" &&
          typeof entry[1] === "string" &&
          typeof entry[2] === "number" &&
          typeof entry[3] === "number"
        ) {
          pins.push({
            id: entry[0].slice(0, 24),
            name: entry[1].slice(0, 24),
            x: clamp(entry[2], -500, 1000, 0),
            y: clamp(entry[3], -500, 1000, 0),
          });
        }
      }
      result.pins = pins;
    }

    return result;
  } catch {
    return null;
  }
}

export function extractFloorplanStateFromHash(hash: string): string | null {
  const trimmed = hash.replace(/^#/, "");
  const qIdx = trimmed.indexOf("?");
  if (qIdx === -1) return null;
  const params = new URLSearchParams(trimmed.slice(qIdx + 1));
  return params.get("s");
}
