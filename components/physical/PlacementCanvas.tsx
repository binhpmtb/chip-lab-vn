"use client";

import type { Lang } from "@/lib/navigation";
import type { FloorplanResult, IoPinInput } from "@/lib/physical/floorplan";
import type { DensityAnalysis, NetBoundingBox } from "@/lib/physical/placementLab";
import type { Cell, Design, Point } from "@/lib/physical/types";

export interface PlacementCanvasProps {
  lang: Lang;
  title?: string;
  floorplan: FloorplanResult;
  design: Design;
  positions: Readonly<Record<string, Point>>;
  ioPins?: ReadonlyArray<IoPinInput>;
  siteW: number;
  rowH: number;
  showRows: boolean;
  showNets: boolean;
  showBoundingBoxes: boolean;
  showDensityMap: boolean;
  highlightLongNets: boolean;
  densityAnalysis: DensityAnalysis;
  netBoxes: NetBoundingBox[];
  longNetIds: ReadonlySet<string>;
  selectedNetId: string | null;
  onSelectNet: (netId: string) => void;
  selectedCellId: string | null;
  onSelectCell: (cellId: string) => void;
  compact?: boolean;
}

const VIEW_W = 640;
const VIEW_H = 420;
const PAD_LEFT = 46;
const PAD_TOP = 34;
const PAD_RIGHT = 36;
const PAD_BOTTOM = 40;

function cellOverlapsAny(
  idx: number,
  rects: Array<{ id: string; x0: number; y0: number; x1: number; y1: number }>,
): boolean {
  const a = rects[idx];
  for (let j = 0; j < rects.length; j++) {
    if (j === idx) continue;
    const b = rects[j];
    const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    if (ox > 1e-6 && oy > 1e-6) return true;
  }
  return false;
}

export default function PlacementCanvas({
  lang,
  title,
  floorplan,
  design,
  positions,
  ioPins = [],
  siteW,
  rowH,
  showRows,
  showNets,
  showBoundingBoxes,
  showDensityMap,
  highlightLongNets,
  densityAnalysis,
  netBoxes,
  longNetIds,
  selectedNetId,
  onSelectNet,
  selectedCellId,
  onSelectCell,
  compact = false,
}: PlacementCanvasProps) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const { die, core, rows } = floorplan;

  const availW = VIEW_W - PAD_LEFT - PAD_RIGHT;
  const availH = VIEW_H - PAD_TOP - PAD_BOTTOM;
  const scale = Math.min(
    availW / Math.max(die.width, 1),
    availH / Math.max(die.height, 1),
  );

  const drawnDieW = die.width * scale;
  const drawnDieH = die.height * scale;
  const originX = PAD_LEFT + (availW - drawnDieW) / 2;
  const originY = PAD_TOP + (availH - drawnDieH) / 2;

  const toX = (x: number) => originX + x * scale;
  const toY = (y: number) => originY + (die.height - y) * scale;

  const cellRects = design.cells.map((cell) => {
    const pos = positions[cell.id] ?? cell.position ?? { x: core.x, y: core.y };
    return {
      id: cell.id,
      cell,
      x0: pos.x,
      y0: pos.y,
      x1: pos.x + cell.width * siteW,
      y1: pos.y + cell.height * rowH,
    };
  });

  const selectedCell: Cell | undefined = selectedCellId
    ? design.cells.find((c) => c.id === selectedCellId)
    : undefined;
  const relatedNetIds = new Set(
    selectedCell ? selectedCell.pins.map((p) => p.netId).filter(Boolean) : [],
  );

  const highlightedNetBox =
    netBoxes.find((b) => b.netId === selectedNetId) ?? netBoxes[0] ?? null;
  const boxesToRender = showBoundingBoxes
    ? highlightedNetBox
      ? [highlightedNetBox, ...netBoxes.filter((b) => b.netId !== highlightedNetBox.netId).slice(0, 2)]
      : []
    : [];

  return (
    <figure className={compact ? "pd-canvas-box is-compact" : "pd-canvas-box"}>
      {title && <figcaption className="pd-pl-caption">{title}</figcaption>}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="pd-placement-svg"
        role="img"
        aria-label={t(
          `Bản vẽ placement cho ${design.cells.length} cell và ${design.nets.length} net`,
          `Placement canvas for ${design.cells.length} cells and ${design.nets.length} nets`,
        )}
      >
        {/* Die & core */}
        <rect
          x={toX(0)}
          y={toY(die.height)}
          width={drawnDieW}
          height={drawnDieH}
          className="pd-fp-die"
        />
        <rect
          x={toX(core.x)}
          y={toY(core.y + core.height)}
          width={core.width * scale}
          height={core.height * scale}
          className="pd-fp-core"
        />

        {/* Standard cell rows */}
        {showRows &&
          rows.map((row) => (
            <rect
              key={row.index}
              x={toX(row.rect.x)}
              y={toY(row.rect.y + row.rect.height)}
              width={row.rect.width * scale}
              height={row.rect.height * scale}
              className={row.index % 2 === 0 ? "pd-fp-row even" : "pd-fp-row odd"}
            />
          ))}

        {/* Density / Congestion heatmap bins */}
        {showDensityMap &&
          densityAnalysis.bins.map((bin) => {
            const fillOpacity = Math.min(0.62, Math.max(0.06, bin.density * 0.48));
            const sx = toX(bin.rect.x);
            const sy = toY(bin.rect.y + bin.rect.height);
            const sw = bin.rect.width * scale;
            const sh = bin.rect.height * scale;
            return (
              <g key={`bin-${bin.row}-${bin.col}`}>
                <rect
                  x={sx}
                  y={sy}
                  width={sw}
                  height={sh}
                  fill={bin.congested ? "#d95f02" : "#123a55"}
                  fillOpacity={fillOpacity}
                  stroke={bin.congested ? "#b84b00" : "#123a55"}
                  strokeWidth={bin.congested ? 1.8 : 0.7}
                  strokeDasharray={bin.congested ? "4 2" : undefined}
                />
                <text
                  x={sx + sw / 2}
                  y={sy + sh / 2 + 4}
                  className={
                    bin.congested ? "pd-pl-bin-label is-hot" : "pd-pl-bin-label"
                  }
                >
                  {Math.round(bin.density * 100)}%
                </text>
              </g>
            );
          })}

        {/* Core dashed frame */}
        <rect
          x={toX(core.x)}
          y={toY(core.y + core.height)}
          width={core.width * scale}
          height={core.height * scale}
          className="pd-fp-core-outline"
        />

        {/* I/O pins along die boundary */}
        {ioPins.map((pin) => (
          <g key={pin.id ?? pin.name}>
            <rect
              x={toX(pin.x) - 5}
              y={toY(pin.y) - 5}
              width={10}
              height={10}
              className="pd-fp-pin-pad"
            />
            <text
              x={toX(pin.x)}
              y={toY(pin.y) - 9}
              className="pd-pl-pin-text"
            >
              {pin.name}
            </text>
          </g>
        ))}

        {/* Net connections (star from driver/first pin) */}
        {showNets &&
          netBoxes.map((box) => {
            const isLong = highlightLongNets && longNetIds.has(box.netId);
            const isSelected =
              box.netId === selectedNetId || relatedNetIds.has(box.netId);
            const anchor = box.pinPoints[0];
            return (
              <g
                key={`net-${box.netId}`}
                className={
                  isSelected
                    ? "pd-pl-net is-selected"
                    : isLong
                      ? "pd-pl-net is-long"
                      : "pd-pl-net"
                }
                onClick={() => onSelectNet(box.netId)}
              >
                {box.pinPoints.slice(1).map((pt, pIdx) => (
                  <line
                    key={`${box.netId}-seg-${pIdx}`}
                    x1={toX(anchor.x)}
                    y1={toY(anchor.y)}
                    x2={toX(pt.x)}
                    y2={toY(pt.y)}
                  />
                ))}
              </g>
            );
          })}

        {/* Standard cells */}
        {cellRects.map((item, idx) => {
          const sx = toX(item.x0);
          const sy = toY(item.y1);
          const sw = Math.max(4, (item.x1 - item.x0) * scale);
          const sh = Math.max(4, (item.y1 - item.y0) * scale);
          const overlaps = cellOverlapsAny(idx, cellRects);
          const isSelected = item.id === selectedCellId;
          return (
            <g
              key={item.id}
              tabIndex={0}
              role="button"
              aria-label={`${item.cell.type} ${item.id} (${item.x0.toFixed(1)}, ${item.y0.toFixed(1)})`}
              className={`pd-pl-cell${overlaps ? " is-overlap" : ""}${isSelected ? " is-selected" : ""}`}
              onClick={() => onSelectCell(item.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectCell(item.id);
                }
              }}
            >
              <rect x={sx} y={sy} width={sw} height={sh} rx={1.5} />
              {sw >= 22 && sh >= 14 && (
                <text x={sx + sw / 2} y={sy + sh / 2 + 3.5}>
                  {item.cell.type}
                </text>
              )}
            </g>
          );
        })}

        {/* HPWL bounding box overlay */}
        {boxesToRender.map((box, bIdx) => {
          const bx = toX(box.minX);
          const by = toY(box.maxY);
          const bw = Math.max(2, (box.maxX - box.minX) * scale);
          const bh = Math.max(2, (box.maxY - box.minY) * scale);
          const primary = bIdx === 0;
          return (
            <g key={`bbox-${box.netId}`} pointerEvents="none">
              <rect
                x={bx}
                y={by}
                width={bw}
                height={bh}
                className={primary ? "pd-pl-bbox primary" : "pd-pl-bbox secondary"}
              />
              {primary && (
                <text x={bx + bw / 2} y={Math.max(16, by - 5)} className="pd-pl-bbox-label">
                  {box.netName}: HPWL {box.hpwl.toFixed(1)}
                </text>
              )}
            </g>
          );
        })}

        {/* Dimensions */}
        <text x={originX + drawnDieW / 2} y={originY + drawnDieH + 22} className="pd-fp-dim">
          Die {die.width} × {die.height} · Core {core.width} × {core.height}
        </text>
      </svg>
    </figure>
  );
}
