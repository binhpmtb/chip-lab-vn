"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { Lang } from "@/lib/navigation";
import type {
  DieEdge,
  FloorplanResult,
  IoPinInput,
  Macro,
  MacroViolation,
} from "@/lib/physical/floorplan";

export interface FloorplanCanvasProps {
  lang: Lang;
  floorplan: FloorplanResult;
  showRows: boolean;
  showPower: boolean;
  siteW: number;
  rowH: number;
  macros: Macro[];
  violations: MacroViolation[];
  selectedMacroId: string | null;
  onSelectMacro: (id: string) => void;
  onMoveMacro: (id: string, x: number, y: number) => void;
  onRotateMacro: (id: string) => void;
  pins: Array<IoPinInput & { edge: DieEdge }>;
  selectedPinId: string | null;
  onSelectPin: (id: string) => void;
  onMovePin: (id: string, x: number, y: number, edge?: DieEdge) => void;
}

const VIEW_W = 640;
const VIEW_H = 440;
const PAD_LEFT = 68;
const PAD_TOP = 46;
const PAD_RIGHT = 52;
const PAD_BOTTOM = 50;

export default function FloorplanCanvas({
  lang,
  floorplan,
  showRows,
  showPower,
  siteW,
  rowH,
  macros,
  violations,
  selectedMacroId,
  onSelectMacro,
  onMoveMacro,
  onRotateMacro,
  pins,
  selectedPinId,
  onSelectPin,
  onMovePin,
}: FloorplanCanvasProps) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const { die, core, rows, rowCount, siteCount } = floorplan;

  const dragRef = useRef<{
    kind: "macro" | "pin";
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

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

  const coreScreenX = toX(core.x);
  const coreScreenY = toY(core.y + core.height);
  const coreScreenW = core.width * scale;
  const coreScreenH = core.height * scale;

  const violatingIds = new Set<string>();
  for (const v of violations) {
    violatingIds.add(v.macroId);
    if (v.otherMacroId) violatingIds.add(v.otherMacroId);
  }

  const handleMacroPointerDown = (
    e: PointerEvent<SVGGElement>,
    macro: Macro,
  ) => {
    e.stopPropagation();
    onSelectMacro(macro.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "macro",
      id: macro.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: macro.x,
      origY: macro.y,
    };
  };

  const handlePinPointerDown = (
    e: PointerEvent<SVGGElement>,
    pin: IoPinInput & { edge: DieEdge },
  ) => {
    e.stopPropagation();
    onSelectPin(pin.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "pin",
      id: pin.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pin.x,
      origY: pin.y,
    };
  };

  const handlePointerMove = (e: PointerEvent<SVGGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const svgEl = e.currentTarget.ownerSVGElement;
    const rect = svgEl?.getBoundingClientRect();
    const cssToView = rect && rect.width > 0 ? VIEW_W / rect.width : 1;
    const dxUnits = ((e.clientX - drag.startClientX) * cssToView) / scale;
    const dyUnits = -((e.clientY - drag.startClientY) * cssToView) / scale;

    if (drag.kind === "macro") {
      onMoveMacro(
        drag.id,
        Math.round(drag.origX + dxUnits),
        Math.round(drag.origY + dyUnits),
      );
    } else {
      onMovePin(
        drag.id,
        Math.round(drag.origX + dxUnits),
        Math.round(drag.origY + dyUnits),
      );
    }
  };

  const handlePointerEnd = (e: PointerEvent<SVGGElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      dragRef.current = null;
    }
  };

  const handleMacroKeyDown = (e: KeyboardEvent<SVGGElement>, macro: Macro) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onMoveMacro(macro.id, macro.x - step, macro.y);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onMoveMacro(macro.id, macro.x + step, macro.y);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onMoveMacro(macro.id, macro.x, macro.y + step);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onMoveMacro(macro.id, macro.x, macro.y - step);
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      onRotateMacro(macro.id);
    }
  };

  const handlePinKeyDown = (
    e: KeyboardEvent<SVGGElement>,
    pin: IoPinInput & { edge: DieEdge },
  ) => {
    const step = e.shiftKey ? 5 : 1;
    if (pin.edge === "top" || pin.edge === "bottom") {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        const nextX = pin.x - step;
        if (nextX < die.x) {
          onMovePin(pin.id, die.x, pin.edge === "top" ? die.height - step : step);
        } else {
          onMovePin(pin.id, nextX, pin.y, pin.edge);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const nextX = pin.x + step;
        if (nextX > die.x + die.width) {
          onMovePin(
            pin.id,
            die.x + die.width,
            pin.edge === "top" ? die.height - step : step,
          );
        } else {
          onMovePin(pin.id, nextX, pin.y, pin.edge);
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onMovePin(pin.id, pin.x, die.y + die.height, "top");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onMovePin(pin.id, pin.x, die.y, "bottom");
      }
    } else {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        const nextY = pin.y + step;
        if (nextY > die.y + die.height) {
          onMovePin(
            pin.id,
            pin.edge === "left" ? step : die.width - step,
            die.y + die.height,
          );
        } else {
          onMovePin(pin.id, pin.x, nextY, pin.edge);
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const nextY = pin.y - step;
        if (nextY < die.y) {
          onMovePin(
            pin.id,
            pin.edge === "left" ? step : die.width - step,
            die.y,
          );
        } else {
          onMovePin(pin.id, pin.x, nextY, pin.edge);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onMovePin(pin.id, die.x, pin.y, "left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onMovePin(pin.id, die.x + die.width, pin.y, "right");
      }
    }
  };

  // Conceptual VDD/VSS stripe intervals across core
  const stripePositions: number[] = [];
  if (showPower) {
    const stripeSpacing = Math.max(6, Math.round(core.width / 4));
    for (let sx = core.x + stripeSpacing; sx < core.x + core.width - 1; sx += stripeSpacing) {
      stripePositions.push(sx);
    }
  }

  const ariaLabel = t(
    `Sơ đồ Floorplan: Die ${die.width}×${die.height}, Core ${core.width}×${core.height}, ${rowCount} hàng, ${macros.length} macro (${violations.length} vi phạm), ${pins.length} chân I/O`,
    `Floorplan diagram: Die ${die.width}×${die.height}, Core ${core.width}×${core.height}, ${rowCount} rows, ${macros.length} macros (${violations.length} violations), ${pins.length} I/O pins`,
  );

  const ringInsetOuter = Math.max(4, Math.min(drawnDieW * 0.04, (coreScreenX - originX) * 0.6));
  const ringInsetInner = Math.max(2, ringInsetOuter * 0.45);

  return (
    <figure className="pd-canvas-box">
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        role="group"
        aria-label={ariaLabel}
        className="pd-floorplan-svg"
      >
        {/* Die */}
        <rect
          x={originX}
          y={originY}
          width={drawnDieW}
          height={drawnDieH}
          className="pd-fp-die"
        />

        {/* Core base */}
        <rect
          x={coreScreenX}
          y={coreScreenY}
          width={coreScreenW}
          height={coreScreenH}
          className="pd-fp-core"
        />

        {/* Standard-cell rows */}
        {showRows && (
          <g className="pd-fp-rows" aria-hidden="true">
            {rows.map((row) => {
              const rx = toX(row.rect.x);
              const ry = toY(row.rect.y + row.rect.height);
              const rw = row.rect.width * scale;
              const rh = row.rect.height * scale;
              return (
                <rect
                  key={row.index}
                  x={rx}
                  y={ry}
                  width={rw}
                  height={rh}
                  className={
                    row.index % 2 === 0 ? "pd-fp-row even" : "pd-fp-row odd"
                  }
                />
              );
            })}
          </g>
        )}

        {/* Conceptual power rings & stripes */}
        {showPower && (
          <g className="pd-fp-power" aria-hidden="true">
            <rect
              x={coreScreenX - ringInsetOuter}
              y={coreScreenY - ringInsetOuter}
              width={coreScreenW + ringInsetOuter * 2}
              height={coreScreenH + ringInsetOuter * 2}
              className="pd-fp-power-ring vdd"
            />
            <rect
              x={coreScreenX - ringInsetInner}
              y={coreScreenY - ringInsetInner}
              width={coreScreenW + ringInsetInner * 2}
              height={coreScreenH + ringInsetInner * 2}
              className="pd-fp-power-ring vss"
            />
            {stripePositions.map((sx, idx) => (
              <line
                key={sx}
                x1={toX(sx)}
                y1={coreScreenY - ringInsetOuter}
                x2={toX(sx)}
                y2={coreScreenY + coreScreenH + ringInsetOuter}
                className={
                  idx % 2 === 0 ? "pd-fp-power-stripe vdd" : "pd-fp-power-stripe vss"
                }
              />
            ))}
          </g>
        )}

        {/* Core boundary */}
        <rect
          x={coreScreenX}
          y={coreScreenY}
          width={coreScreenW}
          height={coreScreenH}
          className="pd-fp-core-outline"
        />

        {/* Interactive Macros */}
        {macros.map((macro) => {
          const isBad = violatingIds.has(macro.id);
          const isSelected = selectedMacroId === macro.id;
          const mx = toX(macro.x);
          const my = toY(macro.y + macro.h);
          const mw = macro.w * scale;
          const mh = macro.h * scale;
          const hx = toX(macro.x - macro.halo);
          const hy = toY(macro.y + macro.h + macro.halo);
          const hw = (macro.w + 2 * macro.halo) * scale;
          const hh = (macro.h + 2 * macro.halo) * scale;

          const macroClass = [
            "pd-fp-macro-group",
            isBad ? "is-violation" : "",
            isSelected ? "is-selected" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <g
              key={macro.id}
              className={macroClass}
              tabIndex={0}
              role="button"
              style={{ touchAction: "none" }}
              aria-label={t(
                `Macro ${macro.id}, kích thước ${macro.w}×${macro.h}, vị trí (${macro.x}, ${macro.y}), halo ${macro.halo}${isBad ? ", đang vi phạm" : ""}. Dùng phím mũi tên để dời, R để xoay.`,
                `Macro ${macro.id}, size ${macro.w}×${macro.h}, position (${macro.x}, ${macro.y}), halo ${macro.halo}${isBad ? ", violating constraints" : ""}. Use arrow keys to move, R to rotate.`,
              )}
              onFocus={() => onSelectMacro(macro.id)}
              onPointerDown={(e) => handleMacroPointerDown(e, macro)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onKeyDown={(e) => handleMacroKeyDown(e, macro)}
            >
              {macro.halo > 0 && (
                <rect
                  x={hx}
                  y={hy}
                  width={hw}
                  height={hh}
                  className="pd-fp-macro-halo"
                />
              )}
              <rect
                x={mx}
                y={my}
                width={mw}
                height={mh}
                className="pd-fp-macro-body"
              />
              <text
                x={mx + mw / 2}
                y={my + mh / 2 + 4}
                className="pd-fp-macro-label"
              >
                {isBad ? `⚠ ${macro.id}` : macro.id}
              </text>
            </g>
          );
        })}

        {/* Interactive I/O Pins along Die edge */}
        {pins.map((pin) => {
          const px = toX(pin.x);
          const py = toY(pin.y);
          const isSelected = selectedPinId === pin.id;
          const labelOffsetX =
            pin.edge === "left" ? -14 : pin.edge === "right" ? 14 : 0;
          const labelOffsetY =
            pin.edge === "top" ? -12 : pin.edge === "bottom" ? 18 : 4;
          const textAnchor =
            pin.edge === "left"
              ? "end"
              : pin.edge === "right"
                ? "start"
                : "middle";

          return (
            <g
              key={pin.id}
              className={
                isSelected ? "pd-fp-pin-group is-selected" : "pd-fp-pin-group"
              }
              tabIndex={0}
              role="button"
              style={{ touchAction: "none" }}
              aria-label={t(
                `Chân I/O ${pin.name ?? pin.id} ở cạnh ${pin.edge}, tọa độ (${pin.x}, ${pin.y}). Dùng phím mũi tên để di chuyển dọc biên die.`,
                `I/O pin ${pin.name ?? pin.id} on ${pin.edge} edge at (${pin.x}, ${pin.y}). Use arrow keys to move along die boundary.`,
              )}
              onFocus={() => onSelectPin(pin.id)}
              onPointerDown={(e) => handlePinPointerDown(e, pin)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onKeyDown={(e) => handlePinKeyDown(e, pin)}
            >
              <rect
                x={px - 7}
                y={py - 7}
                width={14}
                height={14}
                className="pd-fp-pin-pad"
              />
              <text
                x={px + labelOffsetX}
                y={py + labelOffsetY}
                textAnchor={textAnchor}
                className="pd-fp-pin-label"
              >
                {pin.name ?? pin.id}
              </text>
            </g>
          );
        })}

        {/* Dimensions */}
        <text x={originX + drawnDieW / 2} y={originY - 22} className="pd-fp-dim">
          {`DIE ${die.width} × ${die.height}`}
        </text>
        <text
          x={originX - 44}
          y={originY + drawnDieH / 2}
          transform={`rotate(-90 ${originX - 44} ${originY + drawnDieH / 2})`}
          className="pd-fp-dim"
        >
          {`${die.height}`}
        </text>
        <text
          x={coreScreenX + coreScreenW / 2}
          y={originY + drawnDieH + 34}
          className="pd-fp-core-dim"
        >
          {`CORE ${core.width} × ${core.height} (${rowCount} ${t("hàng", "rows")} · ${siteCount} sites/${t("hàng", "row")})`}
        </text>
      </svg>

      <figcaption className="pd-fp-legend">
        <span>
          <i className="pd-swatch die" aria-hidden="true" />
          {t("Khung Die & lề", "Die & margin")}
        </span>
        <span>
          <i className="pd-swatch core" aria-hidden="true" />
          {t("Vùng Core", "Core boundary")}
        </span>
        {showRows && (
          <span>
            <i className="pd-swatch row" aria-hidden="true" />
            {t(
              `Hàng cell (hàng=${rowH}, site=${siteW})`,
              `Cell rows (row=${rowH}, site=${siteW})`,
            )}
          </span>
        )}
        {macros.length > 0 && (
          <span>
            <i className="pd-swatch macro" aria-hidden="true" />
            {t("Macro & halo", "Macro & halo")}
          </span>
        )}
        {violations.length > 0 && (
          <span>
            <i className="pd-swatch violation" aria-hidden="true" />
            {t("⚠ Vi phạm (chồng / ngoài core)", "⚠ Violation (overlap / outside core)")}
          </span>
        )}
        {showPower && (
          <span className="pd-power-note">
            <i className="pd-swatch power" aria-hidden="true" />
            {t(
              "Lớp nguồn minh họa (VDD/VSS rings & stripes — sơ đồ khái niệm, không phân tích IR-drop)",
              "Conceptual power rings & stripes — illustrative only, no IR-drop analysis",
            )}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
