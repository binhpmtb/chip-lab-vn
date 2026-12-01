"use client";

import type { ReactNode } from "react";
import { ArrowLeft, Info } from "lucide-react";
import type { Lang } from "@/lib/navigation";

export type LabShellProps = {
  lang: Lang;
  index?: string;
  title: string;
  summary?: string;
  embedded?: boolean;
  controls: ReactNode;
  metrics: ReactNode;
  children: ReactNode;
  realFlowDiff: ReactNode;
};

export default function LabShell({
  lang,
  index,
  title,
  summary,
  embedded = false,
  controls,
  metrics,
  children,
  realFlowDiff,
}: LabShellProps) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const TitleTag = embedded ? "h3" : "h1";
  const PanelTag = embedded ? "h4" : "h2";

  return (
    <div className="pd-lab-shell">
      <div className="pd-shell-top">
        <div className="pd-shell-heading">
          <div className="pd-shell-meta-row">
            {!embedded && (
              <a href="#/physical" className="pd-back-link">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>{t("Tổng quan Physical Design", "Physical Design overview")}</span>
              </a>
            )}
            {index && <span className="pd-index-tag">{index}</span>}
          </div>
          <TitleTag>{title}</TitleTag>
          {summary && <p className="pd-summary">{summary}</p>}
        </div>

        <p className="pd-edu-disclaimer" role="note">
          <Info size={16} aria-hidden="true" />
          <span>
            {t(
              "Mô phỏng giáo dục, không phải kết quả signoff",
              "Educational simulation, not signoff results",
            )}
          </span>
        </p>
      </div>

      <div className="pd-shell-grid">
        <div className="pd-shell-side">
          <section
            className="pd-shell-panel pd-controls-panel"
            aria-label={t("Điều khiển mô phỏng", "Simulation controls")}
          >
            <PanelTag className="pd-panel-heading">{t("Điều khiển", "Controls")}</PanelTag>
            {controls}
          </section>

          <section
            className="pd-shell-panel pd-metrics-panel"
            aria-label={t("Bảng số liệu", "Metrics table")}
          >
            <PanelTag className="pd-panel-heading">{t("Bảng số liệu", "Metrics")}</PanelTag>
            {metrics}
          </section>
        </div>

        <section
          className="pd-shell-panel pd-canvas-panel"
          aria-label={t("Vùng vẽ mô phỏng", "Simulation drawing canvas")}
        >
          <PanelTag className="pd-panel-heading">{t("Vùng vẽ", "Drawing view")}</PanelTag>
          {children}
        </section>
      </div>

      <details className="pd-real-flow">
        <summary>{t("Khác gì flow thật", "How this differs from real flow")}</summary>
        <div className="pd-real-flow-body">{realFlowDiff}</div>
      </details>
    </div>
  );
}
