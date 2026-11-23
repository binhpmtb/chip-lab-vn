"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { computeFloorplan, type MacroLayout } from "@/lib/physical/math";

const DEFAULT_PARAMS = {
  utilizationPct: 60,
  aspectRatio: 1.0,
  haloUm: 6,
  macroLayout: "split-corners" as MacroLayout,
};

export default function FloorplanLab({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [util, setUtil] = useState(DEFAULT_PARAMS.utilizationPct);
  const [aspect, setAspect] = useState(DEFAULT_PARAMS.aspectRatio);
  const [halo, setHalo] = useState(DEFAULT_PARAMS.haloUm);
  const [macroLayout, setMacroLayout] = useState<MacroLayout>(
    DEFAULT_PARAMS.macroLayout,
  );

  const res = computeFloorplan({
    utilizationPct: util,
    aspectRatio: aspect,
    haloUm: halo,
    macroLayout,
  });

  const viewW = Math.max(260, res.dieWidthUm + 40);
  const viewH = Math.max(220, res.dieHeightUm + 40);
  const offsetX = (viewW - res.dieWidthUm) / 2;
  const offsetY = (viewH - res.dieHeightUm) / 2;

  return (
    <div className="pd-lab-grid">
      <div className="pd-controls">
        <div className="pd-control">
          <label htmlFor="pd-util">
            {t("Mật độ sử dụng core (Utilization)", "Core utilization")}:{" "}
            <strong>{util}%</strong>
          </label>
          <input
            id="pd-util"
            type="range"
            min={35}
            max={85}
            step={1}
            value={util}
            onChange={(e) => setUtil(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-ar">
            {t("Tỉ lệ khung core (Width / Height)", "Core aspect ratio (W/H)")}:{" "}
            <strong>{aspect.toFixed(1)}</strong>
          </label>
          <input
            id="pd-ar"
            type="range"
            min={0.6}
            max={1.6}
            step={0.1}
            value={aspect}
            onChange={(e) => setAspect(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-halo">
            {t("Khoảng đệm halo quanh macro", "Macro keepout halo")}:{" "}
            <strong>{halo} µm</strong>
          </label>
          <input
            id="pd-halo"
            type="range"
            min={2}
            max={14}
            step={1}
            value={halo}
            onChange={(e) => setHalo(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-macro-layout">
            {t("Vị trí đặt macro SRAM", "SRAM macro placement")}
          </label>
          <select
            id="pd-macro-layout"
            value={macroLayout}
            onChange={(e) => setMacroLayout(e.target.value as MacroLayout)}
          >
            <option value="split-corners">
              {t("Tách 2 góc trên (Split corners)", "Split top corners")}
            </option>
            <option value="top-left">
              {t("Gom góc trên trái (Clustered)", "Clustered top-left")}
            </option>
            <option value="bottom-band">
              {t("Dải đáy dưới (Bottom corners)", "Bottom corners")}
            </option>
          </select>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            setUtil(DEFAULT_PARAMS.utilizationPct);
            setAspect(DEFAULT_PARAMS.aspectRatio);
            setHalo(DEFAULT_PARAMS.haloUm);
            setMacroLayout(DEFAULT_PARAMS.macroLayout);
          }}
        >
          <RotateCcw size={15} />
          {t("Khôi phục thông số", "Reset parameters")}
        </button>
      </div>

      <div className="pd-stage">
        <div className="pd-metrics">
          <div>
            <span>{t("Kích thước Die", "Die size")}</span>
            <strong>
              {res.dieWidthUm} × {res.dieHeightUm} µm
            </strong>
          </div>
          <div>
            <span>{t("Diện tích Core", "Core area")}</span>
            <strong>{res.coreAreaUm2.toLocaleString()} µm²</strong>
          </div>
          <div>
            <span>{t("Ước lượng HPWL", "Est. HPWL")}</span>
            <strong>{res.hpwlProxyUm.toLocaleString()} µm</strong>
          </div>
          <div>
            <span>{t("Rủi ro nghẽn dây", "Congestion risk")}</span>
            <strong
              className={
                res.congestionRisk === "critical"
                  ? "pd-status-bad"
                  : res.congestionRisk === "elevated"
                    ? "pd-status-warn"
                    : "pd-status-ok"
              }
            >
              {res.congestionRisk === "nominal" ? (
                <CheckCircle2 size={14} aria-hidden="true" />
              ) : (
                <AlertTriangle size={14} aria-hidden="true" />
              )}
              {res.congestionRisk === "nominal"
                ? t("ĐẠT · NOMINAL", "OK · NOMINAL")
                : res.congestionRisk === "elevated"
                  ? t("CHÚ Ý · ELEVATED", "WARN · ELEVATED")
                  : t("NGHẼN · CRITICAL", "RISK · CRITICAL")}
            </strong>
          </div>
        </div>

        <figure className="pd-canvas-box">
          <svg
            viewBox={`0 0 ${viewW} ${viewH}`}
            role="img"
            aria-label={t(
              `Sơ đồ floorplan die ${res.dieWidthUm} nhân ${res.dieHeightUm} micromet`,
              `Floorplan die diagram ${res.dieWidthUm} by ${res.dieHeightUm} micrometers`,
            )}
          >
            <rect
              x={offsetX}
              y={offsetY}
              width={res.dieWidthUm}
              height={res.dieHeightUm}
              fill="#f4f7f9"
              stroke="#1b5073"
              strokeWidth="2"
            />
            <rect
              x={offsetX + res.coreRect.x}
              y={offsetY + res.coreRect.y}
              width={res.coreRect.width}
              height={res.coreRect.height}
              fill="#ffffff"
              stroke="#1b5073"
              strokeDasharray="4 3"
              strokeWidth="1.5"
            />
            {res.macroRects.map((m) => (
              <g key={m.id}>
                <rect
                  x={offsetX + m.x - halo}
                  y={offsetY + m.y - halo}
                  width={m.width + halo * 2}
                  height={m.height + halo * 2}
                  fill="#b1d458"
                  fillOpacity="0.24"
                  stroke="#123a55"
                  strokeDasharray="2 2"
                  strokeWidth="1"
                />
                <rect
                  x={offsetX + m.x}
                  y={offsetY + m.y}
                  width={m.width}
                  height={m.height}
                  fill="#1b5073"
                />
                <text
                  x={offsetX + m.x + m.width / 2}
                  y={offsetY + m.y + m.height / 2 + 4}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="11"
                  fontWeight="700"
                >
                  {m.id}
                </text>
              </g>
            ))}
            <text
              x={offsetX + 6}
              y={offsetY + 13}
              fill="#123a55"
              fontSize="10"
              fontWeight="700"
            >
              IO RING ({res.pinCount} pins)
            </text>
            <text
              x={offsetX + res.coreRect.x + 8}
              y={offsetY + res.coreRect.y + res.coreRect.height - 8}
              fill="#123a55"
              fontSize="10"
            >
              STD CELL REGION · {util}% util
            </text>
          </svg>
          <figcaption>
            {t(
              "Khung ngoài: Die + I/O Ring · Nét đứt xanh đậm: Core · Viền xanh nhạt quanh SRAM: Halo keepout.",
              "Outer frame: Die + I/O Ring · Dashed frame: Core · Shaded perimeter around SRAM: Halo keepout.",
            )}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
