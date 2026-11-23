"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import {
  computePlacement,
  type PlacementStrategy,
} from "@/lib/physical/math";

const DEFAULT_PARAMS = {
  strategy: "wirelength" as PlacementStrategy,
  maxDensityPct: 78,
  bufferBudgetPct: 8,
};

export default function PlacementLab({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [strategy, setStrategy] = useState<PlacementStrategy>(
    DEFAULT_PARAMS.strategy,
  );
  const [maxDensityPct, setMaxDensityPct] = useState(
    DEFAULT_PARAMS.maxDensityPct,
  );
  const [bufferBudgetPct, setBufferBudgetPct] = useState(
    DEFAULT_PARAMS.bufferBudgetPct,
  );

  const res = computePlacement({
    strategy,
    maxDensityPct,
    bufferBudgetPct,
  });

  return (
    <div className="pd-lab-grid">
      <div className="pd-controls">
        <div className="pd-control">
          <label htmlFor="pd-strategy">
            {t("Chiến lược Global Placement", "Global placement strategy")}
          </label>
          <select
            id="pd-strategy"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value as PlacementStrategy)}
          >
            <option value="wirelength">
              {t("Tối ưu tổng dây (Wirelength-driven)", "Wirelength-driven")}
            </option>
            <option value="timing">
              {t("Ưu tiên đường tới hạn (Timing-driven)", "Timing-driven")}
            </option>
            <option value="congestion">
              {t("Giãn mật độ (Congestion-aware)", "Congestion-aware")}
            </option>
          </select>
        </div>

        <div className="pd-control">
          <label htmlFor="pd-density">
            {t("Ngưỡng mật độ cell tối đa", "Target max cell density")}:{" "}
            <strong>{maxDensityPct}%</strong>
          </label>
          <input
            id="pd-density"
            type="range"
            min={55}
            max={95}
            step={1}
            value={maxDensityPct}
            onChange={(e) => setMaxDensityPct(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-buffers">
            {t("Ngân sách chèn buffer timing", "Timing buffer insertion")}:{" "}
            <strong>{bufferBudgetPct}%</strong>
          </label>
          <input
            id="pd-buffers"
            type="range"
            min={0}
            max={25}
            step={1}
            value={bufferBudgetPct}
            onChange={(e) => setBufferBudgetPct(Number(e.target.value))}
          />
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            setStrategy(DEFAULT_PARAMS.strategy);
            setMaxDensityPct(DEFAULT_PARAMS.maxDensityPct);
            setBufferBudgetPct(DEFAULT_PARAMS.bufferBudgetPct);
          }}
        >
          <RotateCcw size={15} />
          {t("Khôi phục thông số", "Reset parameters")}
        </button>
      </div>

      <div className="pd-stage">
        <div className="pd-metrics">
          <div>
            <span>{t("Mật độ đỉnh", "Peak bin density")}</span>
            <strong>{res.peakDensityPct}%</strong>
          </div>
          <div>
            <span>{t("Bin tràn (Overflow)", "Overflow bins")}</span>
            <strong>{res.overflowBins} / 24</strong>
          </div>
          <div>
            <span>{t("Tổng dây ước tính", "Est. wirelength")}</span>
            <strong>{res.estWirelengthMm} mm</strong>
          </div>
          <div>
            <span>{t("Đường tới hạn", "Critical path")}</span>
            <strong>{res.criticalPathNs} ns</strong>
          </div>
          <div>
            <span>{t("Trạng thái định tuyến", "Routability")}</span>
            <strong
              className={
                res.status === "critical"
                  ? "pd-status-bad"
                  : res.status === "elevated"
                    ? "pd-status-warn"
                    : "pd-status-ok"
              }
            >
              {res.status === "nominal" ? (
                <CheckCircle2 size={14} aria-hidden="true" />
              ) : (
                <AlertTriangle size={14} aria-hidden="true" />
              )}
              {res.status === "nominal"
                ? t("THÔNG THOÁNG · CLEAN", "CLEAN · ROUTABLE")
                : res.status === "elevated"
                  ? t("CĂNG DÂY · TIGHT", "TIGHT · WATCH")
                  : t("TRÀN KÊNH · OVERFLOW", "OVERFLOW · RISK")}
            </strong>
          </div>
        </div>

        <figure className="pd-canvas-box">
          <div
            className="pd-heatmap"
            role="grid"
            aria-label={t(
              "Bản đồ mật độ placement 6 cột 4 hàng",
              "6 by 4 placement density heatmap",
            )}
          >
            {res.bins.map((bin) => {
              const toneClass = bin.overflow
                ? "pd-bin overflow"
                : bin.densityPct >= 75
                  ? "pd-bin warm"
                  : "pd-bin calm";
              return (
                <div
                  key={`${bin.row}-${bin.col}`}
                  className={toneClass}
                  role="gridcell"
                >
                  <span className="pd-bin-id">
                    R{bin.row}C{bin.col}
                  </span>
                  <strong>{bin.densityPct}%</strong>
                  <small>
                    {bin.overflow ? "!" : "·"} {bin.routingDemandPct}% rt
                  </small>
                </div>
              );
            })}
          </div>
          <figcaption>
            {t(
              "Mỗi ô là 1 global routing bin: hiển thị % diện tích cell và % nhu cầu rãnh định tuyến (rt). Ô có dấu ! bị tràn.",
              "Each cell is a global routing bin showing cell density % and routing track demand % (rt). Bins marked ! overflow.",
            )}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
