"use client";

import { ArrowRight, Info } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { PHYSICAL_FLOW_STAGES } from "@/lib/physical/labs";

const NODE_WIDTH = 132;
const NODE_HEIGHT = 128;
const NODE_GAP = 36;
const START_X = 12;
const NODE_Y = 44;

export default function PhysicalHome({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const svgWidth =
    START_X * 2 +
    PHYSICAL_FLOW_STAGES.length * NODE_WIDTH +
    (PHYSICAL_FLOW_STAGES.length - 1) * NODE_GAP;

  return (
    <div className="pd-home">
      <div className="pd-home-header">
        <div>
          <span className="section-index">§1 · PHYSICAL DESIGN</span>
          <h1>
            {t(
              "Từ Netlist đến Silicon: Quy trình Physical Design",
              "From Netlist to Silicon: Physical Design Flow",
            )}
          </h1>
          <p className="pd-summary">
            {t(
              "Sau bước tổng hợp RTL thành netlist, thiết kế vi mạch bước vào chuỗi chuyển đổi hình học và vật lý gồm Floorplan, Placement, CTS, Routing và Signoff.",
              "After RTL synthesis outputs a gate-level netlist, chip implementation progresses through Floorplan, Placement, CTS, Routing, and Signoff.",
            )}
          </p>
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

      <section
        className="pd-flow-section"
        aria-label={t("Sơ đồ quy trình Physical Design", "Physical Design flow diagram")}
      >
        <div className="pd-flow-scroll">
          <svg
            className="pd-flow-svg"
            viewBox={`0 0 ${svgWidth} 216`}
            role="img"
            aria-label={t(
              "Sơ đồ 6 bước: Netlist đến Floorplan, Placement, CTS, Routing, Signoff",
              "6-stage flow: Netlist to Floorplan, Placement, CTS, Routing, Signoff",
            )}
          >
            <defs>
              <marker
                id="pd-flow-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 8 5 L 0 9 z" fill="#1b5073" />
              </marker>
            </defs>

            {PHYSICAL_FLOW_STAGES.map((stage, idx) => {
              const x = START_X + idx * (NODE_WIDTH + NODE_GAP);
              const centerX = x + NODE_WIDTH / 2;
              const centerY = NODE_Y + NODE_HEIGHT / 2;
              const isLab = stage.kind === "lab" && Boolean(stage.href);
              const isIntro = stage.kind === "intro";

              const cardContent = (
                <g
                  className={
                    isLab
                      ? "pd-svg-node is-lab"
                      : isIntro
                        ? "pd-svg-node is-intro"
                        : "pd-svg-node is-input"
                  }
                >
                  <rect
                    x={x}
                    y={NODE_Y}
                    width={NODE_WIDTH}
                    height={NODE_HEIGHT}
                    rx="0"
                  />
                  <text x={centerX} y={NODE_Y + 34} className="pd-svg-step">
                    {String(idx + 1).padStart(2, "0")}
                  </text>
                  <text x={centerX} y={NODE_Y + 68} className="pd-svg-title">
                    {stage.label[lang]}
                  </text>
                  {isLab && (
                    <text x={centerX} y={NODE_Y + 102} className="pd-svg-action">
                      {t("Mở lab →", "Open lab →")}
                    </text>
                  )}
                  {stage.badge && (
                    <text x={centerX} y={NODE_Y + 102} className="pd-svg-muted-tag">
                      {stage.badge[lang]}
                    </text>
                  )}
                  {stage.kind === "input" && (
                    <text x={centerX} y={NODE_Y + 102} className="pd-svg-muted-tag">
                      RTL / Yosys
                    </text>
                  )}
                </g>
              );

              return (
                <g key={stage.id}>
                  {idx < PHYSICAL_FLOW_STAGES.length - 1 && (
                    <line
                      x1={x + NODE_WIDTH + 4}
                      y1={centerY}
                      x2={x + NODE_WIDTH + NODE_GAP - 6}
                      y2={centerY}
                      className="pd-svg-connector"
                      markerEnd="url(#pd-flow-arrow)"
                    />
                  )}
                  {isLab && stage.href ? (
                    <a
                      href={stage.href}
                      aria-label={`${stage.label[lang]} — ${t("Mở bài thực hành", "Open lab")}`}
                    >
                      {cardContent}
                    </a>
                  ) : (
                    cardContent
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      <section
        className="pd-stage-grid"
        aria-label={t("Chi tiết từng bước", "Stage details")}
      >
        {PHYSICAL_FLOW_STAGES.map((stage, idx) => {
          const isLab = stage.kind === "lab" && Boolean(stage.href);
          const isIntro = stage.kind === "intro";
          return (
            <article
              key={stage.id}
              className={
                isLab
                  ? "pd-stage-card is-lab"
                  : isIntro
                    ? "pd-stage-card is-intro"
                    : "pd-stage-card is-input"
              }
            >
              <div className="pd-stage-card-head">
                <span className="pd-stage-num">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <h2>{stage.label[lang]}</h2>
                {stage.badge && (
                  <span className="pd-intro-note">{stage.badge[lang]}</span>
                )}
              </div>
              <p>{stage.note[lang]}</p>
              {isLab && stage.href && (
                <a href={stage.href} className="pd-stage-link">
                  <span>{t("Vào khung lab", "Open lab shell")}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
