"use client";

import { useCallback, type KeyboardEvent } from "react";
import type { Lang } from "@/lib/navigation";
import {
  isCellBlocked,
  type DrcViolation,
  type GridPoint3D,
  type OverflowMap,
  type RoutableNet,
  type RouteResult,
  type RoutingGrid,
  type Via,
  type WireSegment,
} from "@/lib/physical/router";
import type { ManualNetState } from "@/lib/physical/routingPresets";

export interface LayerVisualStyle {
  layer: number;
  name: string;
  directionLabel: { vi: string; en: string };
  color: string;
  dasharray?: string;
  strokeWidth: number;
}

export const LAYER_STYLES: ReadonlyArray<LayerVisualStyle> = [
  {
    layer: 1,
    name: "M1",
    directionLabel: { vi: "Ngang", en: "H" },
    color: "#123A55",
    strokeWidth: 4.5,
  },
  {
    layer: 2,
    name: "M2",
    directionLabel: { vi: "Dọc", en: "V" },
    color: "#0E7490",
    dasharray: "9 4",
    strokeWidth: 4,
  },
  {
    layer: 3,
    name: "M3",
    directionLabel: { vi: "Ngang", en: "H" },
    color: "#B45309",
    dasharray: "10 3 2 3",
    strokeWidth: 3.5,
  },
  {
    layer: 4,
    name: "M4",
    directionLabel: { vi: "Dọc", en: "V" },
    color: "#4D7C0F",
    dasharray: "3 4",
    strokeWidth: 3.5,
  },
];

export interface PartialManualOverlay {
  netId: string;
  segments: WireSegment[];
  vias: Via[];
  activeTip: GridPoint3D;
}

export interface RoutingCanvasProps {
  lang: Lang;
  grid: RoutingGrid;
  nets: ReadonlyArray<RoutableNet>;
  routes: Readonly<Record<string, RouteResult>>;
  visibleLayers: ReadonlyArray<boolean>;
  showOverflow: boolean;
  overflowMap: OverflowMap;
  violations: ReadonlyArray<DrcViolation>;
  manualMode: boolean;
  activeManualNetId: string;
  activeLayer: number;
  manualState?: ManualNetState;
  partialManual?: PartialManualOverlay | null;
  cursor: GridPoint3D;
  onCursorMove: (next: GridPoint3D) => void;
  onCellActivate: (x: number, y: number) => void;
  onSelectLayer: (layer: number) => void;
}

const VIEW_W = 640;
const VIEW_H = 440;
const PAD_LEFT = 42;
const PAD_RIGHT = 24;
const PAD_TOP = 24;
const PAD_BOTTOM = 40;

export default function RoutingCanvas({
  lang,
  grid,
  nets,
  routes,
  visibleLayers,
  showOverflow,
  overflowMap,
  violations,
  manualMode,
  activeManualNetId,
  activeLayer,
  partialManual,
  cursor,
  onCursorMove,
  onCellActivate,
  onSelectLayer,
}: RoutingCanvasProps) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  const availW = VIEW_W - PAD_LEFT - PAD_RIGHT;
  const availH = VIEW_H - PAD_TOP - PAD_BOTTOM;
  const cellSize = Math.min(
    availW / Math.max(1, grid.width),
    availH / Math.max(1, grid.height),
  );
  const drawnW = cellSize * grid.width;
  const drawnH = cellSize * grid.height;
  const originX = PAD_LEFT + (availW - drawnW) / 2;
  const originY = PAD_TOP + (availH - drawnH) / 2;

  const cx = (gx: number) => originX + (gx + 0.5) * cellSize;
  const cy = (gy: number) => originY + (grid.height - 1 - gy + 0.5) * cellSize;
  const cellLeft = (gx: number) => originX + gx * cellSize;
  const cellTop = (gy: number) => originY + (grid.height - 1 - gy) * cellSize;

  const isLayerShown = useCallback(
    (layer: number) => Boolean(visibleLayers[layer - 1]),
    [visibleLayers],
  );

  const getLayerStyle = (layer: number): LayerVisualStyle =>
    LAYER_STYLES[layer - 1] ?? {
      layer,
      name: `M${layer}`,
      directionLabel: {
        vi: layer % 2 === 1 ? "Ngang" : "Dọc",
        en: layer % 2 === 1 ? "H" : "V",
      },
      color: "#123A55",
      strokeWidth: 3.5,
    };

  const handleKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!manualMode) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onCursorMove({ ...cursor, x: Math.max(0, cursor.x - 1) });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onCursorMove({ ...cursor, x: Math.min(grid.width - 1, cursor.x + 1) });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onCursorMove({ ...cursor, y: Math.min(grid.height - 1, cursor.y + 1) });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onCursorMove({ ...cursor, y: Math.max(0, cursor.y - 1) });
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onCellActivate(cursor.x, cursor.y);
    } else if (e.key >= "1" && e.key <= String(grid.layers)) {
      e.preventDefault();
      onSelectLayer(Number(e.key));
    }
  };

  // Track cell coordinates occupied by terminal pins so obstacle labels never collide with pins
  const pinCellSet = new Set<string>();
  for (const net of nets) {
    for (const pin of net.pins) {
      pinCellSet.add(`${Math.floor(pin.x)},${Math.floor(pin.y)}`);
    }
  }

  // Precompute blocked cells for visible layers
  const blockedCells: Array<{ x: number; y: number; layers: number[] }> = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const blockedOnVisible: number[] = [];
      for (let l = 1; l <= grid.layers; l++) {
        if (isLayerShown(l) && isCellBlocked(grid, x, y, l)) {
          blockedOnVisible.push(l);
        }
      }
      if (blockedOnVisible.length > 0) {
        blockedCells.push({ x, y, layers: blockedOnVisible });
      }
    }
  }

  // Gather routed segments & vias across nets
  const allSegments: Array<{ netId: string; seg: WireSegment; partial?: boolean }> = [];
  const allVias: Array<{ netId: string; via: Via; partial?: boolean }> = [];

  for (const net of nets) {
    const r = routes[net.id];
    if (r?.routed) {
      for (const seg of r.segments) {
        if (isLayerShown(seg.layer)) {
          allSegments.push({ netId: net.id, seg });
        }
      }
      for (const via of r.vias) {
        if (isLayerShown(via.fromLayer) || isLayerShown(via.toLayer)) {
          allVias.push({ netId: net.id, via });
        }
      }
    }
  }

  if (partialManual) {
    for (const seg of partialManual.segments) {
      if (isLayerShown(seg.layer)) {
        allSegments.push({ netId: partialManual.netId, seg, partial: true });
      }
    }
    for (const via of partialManual.vias) {
      if (isLayerShown(via.fromLayer) || isLayerShown(via.toLayer)) {
        allVias.push({ netId: partialManual.netId, via, partial: true });
      }
    }
  }

  // Sort segments by layer ascending so higher layers render cleanly on top
  allSegments.sort((a, b) => a.seg.layer - b.seg.layer);

  return (
    <figure className="pd-canvas-box">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="pd-routing-svg"
        role={manualMode ? "application" : "img"}
        aria-roledescription={
          manualMode
            ? t("Lưới định tuyến tương tác", "Interactive routing grid")
            : undefined
        }
        tabIndex={manualMode ? 0 : undefined}
        onKeyDown={handleKeyDown}
        aria-label={t(
          `Lưới định tuyến ${grid.width} nhân ${grid.height}, ${grid.layers} lớp kim loại`,
          `${grid.width} by ${grid.height} routing grid with ${grid.layers} metal layers`,
        )}
        data-testid="routing-canvas-svg"
      >
        <defs>
          <pattern
            id="pd-rt-obs-hatch"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#e2e8f0" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#475569" strokeWidth="2" />
          </pattern>
          <pattern
            id="pd-rt-ovf-hatch"
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect width="10" height="10" fill="#ffedd5" fillOpacity="0.6" />
            <line x1="0" y1="0" x2="0" y2="10" stroke="#c2410c" strokeWidth="1.8" strokeOpacity="0.45" />
          </pattern>
        </defs>

        {/* Grid background */}
        <rect
          x={originX}
          y={originY}
          width={drawnW}
          height={drawnH}
          className="pd-rt-board"
        />

        {/* GCell overflow map overlay */}
        {showOverflow &&
          overflowMap.gcells.map((gc) => {
            const x = cellLeft(gc.x0);
            const y = cellTop(gc.y1);
            const w = (gc.x1 - gc.x0 + 1) * cellSize;
            const h = (gc.y1 - gc.y0 + 1) * cellSize;
            const isOverflow = gc.overflow > 0;
            return (
              <g key={`gc-${gc.gx}-${gc.gy}`}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={isOverflow ? "url(#pd-rt-ovf-hatch)" : "none"}
                  stroke={isOverflow ? "#c2410c" : "#123a55"}
                  strokeOpacity={isOverflow ? 0.95 : 0.3}
                  strokeWidth={isOverflow ? 2 : 1}
                  strokeDasharray="4 3"
                />
                <text
                  x={x + 4}
                  y={y + 12}
                  className={isOverflow ? "pd-rt-gcell-label is-overflow" : "pd-rt-gcell-label"}
                >
                  {gc.demand}/{gc.capacity}
                  {isOverflow ? ` (+${gc.overflow})` : ""}
                </text>
              </g>
            );
          })}

        {/* Obstacles */}
        {blockedCells.map((obs) => {
          const hasPinHere = pinCellSet.has(`${obs.x},${obs.y}`);
          const obsText =
            obs.layers.length === grid.layers
              ? "BLK"
              : obs.layers.length >= 3
                ? `-M${[1, 2, 3, 4].filter((l) => !obs.layers.includes(l)).join("")}`
                : obs.layers.map((l) => `M${l}`).join(",");
          return (
            <g key={`obs-${obs.x}-${obs.y}`}>
              <rect
                x={cellLeft(obs.x) + 1}
                y={cellTop(obs.y) + 1}
                width={Math.max(2, cellSize - 2)}
                height={Math.max(2, cellSize - 2)}
                fill="url(#pd-rt-obs-hatch)"
                stroke="#334155"
                strokeWidth={1.2}
              />
              {cellSize >= 28 && !hasPinHere && (
                <text
                  x={cx(obs.x)}
                  y={cy(obs.y) + 4}
                  className="pd-rt-obs-text"
                >
                  {obsText}
                </text>
              )}
            </g>
          );
        })}

        {/* Fine cell gridlines */}
        {Array.from({ length: grid.width + 1 }, (_, i) => {
          const x = originX + i * cellSize;
          return (
            <line
              key={`vx-${i}`}
              x1={x}
              y1={originY}
              x2={x}
              y2={originY + drawnH}
              className="pd-rt-gridline"
            />
          );
        })}
        {Array.from({ length: grid.height + 1 }, (_, j) => {
          const y = originY + j * cellSize;
          return (
            <line
              key={`hy-${j}`}
              x1={originX}
              y1={y}
              x2={originX + drawnW}
              y2={y}
              className="pd-rt-gridline"
            />
          );
        })}

        {/* Axis coordinates */}
        {Array.from({ length: grid.width }, (_, x) => (
          <text
            key={`ax-x-${x}`}
            x={cx(x)}
            y={originY + drawnH + 18}
            className="pd-rt-axis-text"
          >
            {x}
          </text>
        ))}
        {Array.from({ length: grid.height }, (_, y) => (
          <text
            key={`ax-y-${y}`}
            x={originX - 14}
            y={cy(y) + 4}
            className="pd-rt-axis-text"
          >
            {y}
          </text>
        ))}

        {/* Routed wire segments with distinct color + dash texture per layer */}
        {allSegments.map((item, idx) => {
          const style = getLayerStyle(item.seg.layer);
          const x1 = cx(item.seg.from.x);
          const y1 = cy(item.seg.from.y);
          const x2 = cx(item.seg.to.x);
          const y2 = cy(item.seg.to.y);
          return (
            <line
              key={`seg-${item.netId}-${item.seg.layer}-${idx}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={style.color}
              strokeWidth={style.strokeWidth}
              strokeDasharray={style.dasharray}
              strokeLinecap="round"
              strokeOpacity={item.partial ? 0.72 : 0.96}
            />
          );
        })}

        {/* Vias */}
        {allVias.map((item, idx) => {
          const x = cx(item.via.x);
          const y = cy(item.via.y);
          const pad = Math.min(12, Math.max(7, cellSize * 0.28));
          return (
            <g key={`via-${item.netId}-${idx}`}>
              <rect
                x={x - pad / 2}
                y={y - pad / 2}
                width={pad}
                height={pad}
                fill="#ffffff"
                stroke="#123a55"
                strokeWidth={1.8}
              />
              <line
                x1={x - pad / 3}
                y1={y - pad / 3}
                x2={x + pad / 3}
                y2={y + pad / 3}
                stroke="#123a55"
                strokeWidth={1.5}
              />
              <line
                x1={x - pad / 3}
                y1={y + pad / 3}
                x2={x + pad / 3}
                y2={y - pad / 3}
                stroke="#123a55"
                strokeWidth={1.5}
              />
            </g>
          );
        })}

        {/* Terminal Pins */}
        {nets.map((net) => {
          const isManualActive = manualMode && net.id === activeManualNetId;
          const isRouted = Boolean(routes[net.id]?.routed);
          return net.pins.map((pin, pinIdx) => {
            const layer = pin.layer ?? 1;
            const style = getLayerStyle(layer);
            const x = cx(pin.x);
            const y = cy(pin.y);
            const r = Math.min(10, Math.max(6, cellSize * 0.24));
            const gcellSize = overflowMap.gcellSize || 2;
            const nearGCellTop =
              showOverflow && Math.floor(pin.y) % gcellSize === gcellSize - 1;
            const placeLabelBelow =
              Math.floor(pin.y) >= grid.height - 1 || nearGCellTop;
            const labelY = placeLabelBelow ? y + r + 11 : y - r - 4;
            return (
              <g key={`pin-${net.id}-${pinIdx}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={isManualActive ? "#c8ef58" : isRouted ? "#ffffff" : "#fef3c7"}
                  stroke={style.color}
                  strokeWidth={isManualActive ? 2.6 : 2}
                />
                <text
                  x={x}
                  y={labelY}
                  className={isManualActive ? "pd-rt-pin-label is-active" : "pd-rt-pin-label"}
                >
                  {net.name ?? net.id}
                </text>
              </g>
            );
          });
        })}

        {/* Manual mode active tip + keyboard cursor reticle */}
        {manualMode && partialManual && (
          <circle
            cx={cx(partialManual.activeTip.x)}
            cy={cy(partialManual.activeTip.y)}
            r={Math.min(13, Math.max(8, cellSize * 0.34))}
            fill="none"
            stroke="#123a55"
            strokeWidth={2}
            strokeDasharray="3 2"
          />
        )}
        {manualMode && (
          <g pointerEvents="none">
            <rect
              x={cellLeft(cursor.x) + 2}
              y={cellTop(cursor.y) + 2}
              width={Math.max(4, cellSize - 4)}
              height={Math.max(4, cellSize - 4)}
              fill="none"
              stroke="#0a2538"
              strokeWidth={2.4}
              strokeDasharray="5 3"
            />
            <text
              x={cellLeft(cursor.x) + cellSize - 4}
              y={cellTop(cursor.y) + 12}
              className="pd-rt-cursor-tag"
            >
              M{activeLayer}
            </text>
          </g>
        )}

        {/* DRC violation highlights (only shown for visible layers) */}
        {violations.map((v, idx) => {
          if (!isLayerShown(v.layer)) return null;
          if (v.type === "short") {
            const x = cx(v.cellA.x);
            const y = cy(v.cellA.y);
            const r = Math.min(13, Math.max(8, cellSize * 0.34));
            return (
              <g key={`drc-short-${idx}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill="#fee2e2"
                  fillOpacity={0.75}
                  stroke="#dc2626"
                  strokeWidth={2.4}
                />
                <text x={x} y={y + 4} className="pd-rt-drc-glyph">
                  ✕
                </text>
              </g>
            );
          }
          const x1 = cx(v.cellA.x);
          const y1 = cy(v.cellA.y);
          const x2 = cx(v.cellB.x);
          const y2 = cy(v.cellB.y);
          return (
            <g key={`drc-sp-${idx}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#dc2626"
                strokeWidth={2.5}
                strokeDasharray="3 2"
              />
              <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r={7} fill="#dc2626" />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 + 4} className="pd-rt-drc-badge">
                !
              </text>
            </g>
          );
        })}

        {/* Transparent interactive cell grid layer for pointer clicks in Manual mode */}
        {manualMode &&
          Array.from({ length: grid.height }, (_, y) =>
            Array.from({ length: grid.width }, (_, x) => (
              <rect
                key={`hit-${x}-${y}`}
                x={cellLeft(x)}
                y={cellTop(y)}
                width={cellSize}
                height={cellSize}
                fill="transparent"
                className="pd-rt-hitcell"
                onClick={() => {
                  onCursorMove({ x, y, layer: activeLayer });
                  onCellActivate(x, y);
                }}
              />
            )),
          )}
      </svg>

      {/* Accessible Legend showing BOTH Color AND Line Pattern per layer */}
      <figcaption className="pd-fp-legend">
        {LAYER_STYLES.slice(0, grid.layers).map((st) => (
          <span key={st.layer} className="pd-rt-legend-item">
            <svg width="28" height="12" viewBox="0 0 28 12" aria-hidden="true">
              <line
                x1="2"
                y1="6"
                x2="26"
                y2="6"
                stroke={st.color}
                strokeWidth={3.2}
                strokeDasharray={st.dasharray}
                strokeLinecap="round"
              />
            </svg>
            <span>
              {st.name} ({st.directionLabel[lang]})
            </span>
          </span>
        ))}
        <span>
          <span className="pd-swatch via" aria-hidden="true" />{" "}
          {t("Via chuyển lớp", "Layer via")}
        </span>
        <span>
          <span className="pd-swatch obs" aria-hidden="true" />{" "}
          {t("Vật cản", "Obstacle")}
        </span>
        {showOverflow && (
          <span>
            <span className="pd-swatch violation" aria-hidden="true" />{" "}
            {t("GCell Overflow", "GCell Overflow")}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
