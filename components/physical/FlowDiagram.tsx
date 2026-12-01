"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, RefreshCw } from "lucide-react";
import type { Lang } from "@/lib/navigation";

export type FlowStageId =
  | "netlist"
  | "floorplan"
  | "placement"
  | "cts"
  | "routing"
  | "signoff";

interface StageMeta {
  id: FlowStageId;
  step: string;
  title: { vi: string; en: string };
  tag?: { vi: string; en: string };
  inputs: { vi: string[]; en: string[] };
  outputs: { vi: string[]; en: string[] };
  feedback: { vi: string; en: string };
  lessons: ReadonlyArray<{ id: string; label: { vi: string; en: string } }>;
  labHref?: string;
  labLabel?: { vi: string; en: string };
  completionKeys?: ReadonlyArray<string>;
}

const STAGES: ReadonlyArray<StageMeta> = [
  {
    id: "netlist",
    step: "01",
    title: { vi: "RTL & Netlist", en: "RTL & Netlist" },
    inputs: {
      vi: ["Mã RTL (Verilog/SystemVerilog)", "Ràng buộc clock (SDC) & thư viện cell (.lib)"],
      en: ["RTL source (Verilog/SystemVerilog)", "Clock constraints (SDC) & Liberty cells (.lib)"],
    },
    outputs: {
      vi: ["Gate-level netlist (danh sách cell & net)", "Thống kê số cell ban đầu"],
      en: ["Gate-level netlist (cells & nets)", "Initial logic cell statistics"],
    },
    feedback: {
      vi: "Nếu đường tổ hợp quá dài không sửa nổi ở placement, cần quay lại sửa RTL hoặc pipeline.",
      en: "If critical combinational paths remain too deep after placement, redesign or pipeline the RTL.",
    },
    lessons: [
      { id: "rtl-netlist", label: { vi: "Từ RTL đến netlist", en: "From RTL to a netlist" } },
      { id: "p1-physical-overview", label: { vi: "P1: Bức tranh Physical flow", en: "P1: Physical flow overview" } },
    ],
  },
  {
    id: "floorplan",
    step: "02",
    title: { vi: "Floorplan", en: "Floorplan" },
    inputs: {
      vi: ["Netlist đã tổng hợp & tổng diện tích cell", "Mục tiêu utilization, aspect ratio, lề I/O & kích thước macro"],
      en: ["Synthesized netlist & total cell area", "Target utilization, aspect ratio, I/O margin & macro specs"],
    },
    outputs: {
      vi: ["Kích thước Die/Core, lưới hàng & site", "Vị trí macro có halo, chân I/O biên & lưới nguồn PDN khái niệm"],
      en: ["Die/Core geometry, cell rows & sites", "Legalized macro halos, perimeter I/O pins & conceptual PDN grid"],
    },
    feedback: {
      vi: "Tắc nghẽn toàn cục hoặc IR-drop cao buộc mở rộng Core (giảm utilization) hoặc xoay lại macro.",
      en: "Severe routing congestion or IR-drop forces expanding Core (lowering utilization) or rotating macros.",
    },
    lessons: [
      { id: "p2-cells-metals", label: { vi: "P2: Standard cell & lớp kim loại", en: "P2: Standard cells & metals" } },
      { id: "p3-floorplan-sizing", label: { vi: "P3: Die, Core & Utilization", en: "P3: Die, Core & Utilization" } },
      { id: "p4-macro-placement", label: { vi: "P4: Đặt Macro & Halo", en: "P4: Macro & Halo Placement" } },
      { id: "p5-pins-power", label: { vi: "P5: Chân I/O & Lưới nguồn", en: "P5: I/O Pins & Power Grid" } },
    ],
    labHref: "#/physical/floorplan",
    labLabel: { vi: "Mở Floorplan Lab", en: "Open Floorplan Lab" },
    completionKeys: ["floorplan", "ex-sizing", "ex-macro", "ex-floorplan-util"],
  },
  {
    id: "placement",
    step: "03",
    title: { vi: "Placement", en: "Placement" },
    inputs: {
      vi: ["Floorplan hợp lệ (hàng/site, macro, chân I/O)", "Netlist & ràng buộc timing"],
      en: ["Legal floorplan (rows/sites, macros, I/O pins)", "Netlist & timing constraints"],
    },
    outputs: {
      vi: ["Tọa độ từng standard cell trên hàng/site (Overlap = 0)", "Ước lượng tổng dây HPWL & điểm nóng mật độ"],
      en: ["Legal row/site coordinates per standard cell (0 overlap)", "Total HPWL wirelength & density hotspot map"],
    },
    feedback: {
      vi: "Khi dây nối dài gây setup slack âm hoặc routing overflow > 0, phải đặt lại cell / chèn buffer / tăng khoảng trống.",
      en: "When long interconnects cause negative setup slack or routing overflow, re-place cells, upsize/buffer, or add whitespace.",
    },
    lessons: [
      { id: "p6-hpwl-objective", label: { vi: "P6: HPWL & Hàm mục tiêu", en: "P6: HPWL & Objective Function" } },
      { id: "p7-placement-algorithms", label: { vi: "P7: Global, Legalize, Detailed", en: "P7: Global, Legalize, Detailed" } },
      { id: "p8-timing-congestion", label: { vi: "P8: Timing & Congestion", en: "P8: Timing & Congestion" } },
    ],
    labHref: "#/physical/placement",
    labLabel: { vi: "Mở Placement Lab", en: "Open Placement Lab" },
    completionKeys: ["ex-hpwl-layout", "ex-placement-vs-random", "ex-legalize"],
  },
  {
    id: "cts",
    step: "04",
    title: { vi: "CTS", en: "CTS" },
    tag: { vi: "giới thiệu", en: "intro" },
    inputs: {
      vi: ["Placement hợp lệ có vị trí các flip-flop", "Định nghĩa clock & mục tiêu skew/latency"],
      en: ["Legalized placement with flip-flop locations", "Clock constraints & skew/latency targets"],
    },
    outputs: {
      vi: ["Cây buffer/inverter cân bằng clock tới mọi FF", "Số liệu Clock Skew & Insertion Delay cập nhật"],
      en: ["Balanced buffer/inverter clock distribution tree", "Updated Clock Skew & Insertion Delay metrics"],
    },
    feedback: {
      vi: "Skew hoặc hold violation xuất hiện sau CTS buộc tinh chỉnh cây buffer hoặc sửa hold ở placement.",
      en: "Post-CTS skew or hold violations trigger clock tree tuning or hold-fixing buffer insertion.",
    },
    lessons: [
      { id: "p11-cts-signoff", label: { vi: "P11: CTS & Signoff giới thiệu", en: "P11: CTS & Signoff Intro" } },
      { id: "setup-hold", label: { vi: "Setup, hold & critical path", en: "Setup, hold & critical paths" } },
    ],
  },
  {
    id: "routing",
    step: "05",
    title: { vi: "Routing", en: "Routing" },
    inputs: {
      vi: ["Vị trí cell hợp lệ + cây clock + lưới kim loại M1..M4+", "Quy tắc hướng ưu tiên, chi phí via & khoảng cách DRC"],
      en: ["Legalized cells + clock tree + M1..M4+ layer stack", "Preferred track directions, via weights & DRC spacing rules"],
    },
    outputs: {
      vi: ["Đường dây kim loại & via cho 100% net", "Bản đồ GCell overflow & danh sách lỗi DRC"],
      en: ["Multi-layer metal segments & vias for 100% of nets", "GCell overflow map & DRC violation report"],
    },
    feedback: {
      vi: "Nếu GCell còn overflow hoặc DRC chưa sạch dù đã rip-up & reroute, phải lùi về sửa Placement hoặc nới Floorplan.",
      en: "If overflow or DRC violations persist after rip-up & reroute, step back to spread Placement or enlarge Floorplan.",
    },
    lessons: [
      { id: "physical-flow", label: { vi: "Quy trình Physical tổng quát", en: "Physical flow overview" } },
      { id: "p2-cells-metals", label: { vi: "P2: Lớp kim loại & Via", en: "P2: Metal layers & Vias" } },
    ],
    labHref: "#/physical/routing",
    labLabel: { vi: "Mở Routing Lab", en: "Open Routing Lab" },
    completionKeys: ["routing", "ex-routing-100", "ex-net-order", "ex-drc-cleanup"],
  },
  {
    id: "signoff",
    step: "06",
    title: { vi: "Signoff", en: "Signoff" },
    tag: { vi: "giới thiệu", en: "intro" },
    inputs: {
      vi: ["Layout hoàn chỉnh sau routing + trích xuất ký sinh RC (SPEF)", "Các góc PVT, bộ luật DRC & netlist chuẩn cho LVS"],
      en: ["Post-route layout + extracted RC parasitics (SPEF)", "PVT corners, foundry DRC deck & reference netlist for LVS"],
    },
    outputs: {
      vi: ["Báo cáo Signoff STA (WNS/TNS), DRC = 0, LVS sạch", "Tệp GDSII/OASIS sẵn sàng gửi xưởng đúc (khi chạy PDK thật)"],
      en: ["Clean Signoff STA (WNS/TNS), DRC = 0 & LVS match", "GDSII/OASIS streamout (when running a real foundry PDK)"],
    },
    feedback: {
      vi: "Vi phạm STA hoặc DRC/LVS toàn chip ở Signoff bắt buộc lặp lại ECO Placement/Routing trước khi tape-out.",
      en: "Signoff timing, DRC, or LVS failures require Engineering Change Order (ECO) placement/routing iterations before tape-out.",
    },
    lessons: [
      { id: "p11-cts-signoff", label: { vi: "P11: CTS & Signoff giới thiệu", en: "P11: CTS & Signoff Intro" } },
      { id: "verification-signoff", label: { vi: "DRC, LVS & portfolio tái lập", en: "DRC, LVS & reproducible portfolios" } },
      { id: "p12-real-openlane", label: { vi: "P12: Chạy OpenLane/OpenROAD thật", en: "P12: Running real OpenLane/OpenROAD" } },
    ],
    completionKeys: ["ex-timing-loop"],
  },
];

const NODE_W = 128;
const NODE_H = 104;
const NODE_GAP = 30;
const START_X = 12;
const NODE_Y = 26;

export default function FlowDiagram({
  lang,
  completedIds = [],
  initialStage = "floorplan",
}: {
  lang: Lang;
  completedIds?: ReadonlyArray<string>;
  initialStage?: FlowStageId;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [selectedId, setSelectedId] = useState<FlowStageId>(initialStage);
  const completedSet = new Set(completedIds);

  const selectedStage = STAGES.find((s) => s.id === selectedId) ?? STAGES[1];
  const svgWidth =
    START_X * 2 + STAGES.length * NODE_W + (STAGES.length - 1) * NODE_GAP;

  const isStageDone = (stage: StageMeta) =>
    Boolean(
      stage.completionKeys &&
        stage.completionKeys.length > 0 &&
        stage.completionKeys.some((k) => completedSet.has(k)),
    );

  return (
    <div className="pd-flow-diagram" data-testid="interactive-flow-diagram">
      <div className="pd-flow-scroll">
        <svg
          className="pd-flow-svg"
          viewBox={`0 0 ${svgWidth} 196`}
          role="group"
          aria-label={t(
            "Sơ đồ tương tác 6 bước Physical Design — bấm từng bước để xem đầu vào, đầu ra và vòng lặp phản hồi",
            "Interactive 6-stage Physical Design diagram — click any stage to inspect inputs, outputs, and feedback loops",
          )}
        >
          <defs>
            <marker
              id="pd-fd-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#1b5073" />
            </marker>
            <marker
              id="pd-fd-loop-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 8 5 L 0 9 z" fill="#b84b00" />
            </marker>
          </defs>

          {STAGES.map((stage, idx) => {
            const x = START_X + idx * (NODE_W + NODE_GAP);
            const cx = x + NODE_W / 2;
            const cy = NODE_Y + NODE_H / 2;
            const isSelected = stage.id === selectedId;
            const done = isStageDone(stage);
            const isLab = Boolean(stage.labHref);

            return (
              <g key={stage.id}>
                {idx < STAGES.length - 1 && (
                  <line
                    x1={x + NODE_W + 4}
                    y1={cy}
                    x2={x + NODE_W + NODE_GAP - 6}
                    y2={cy}
                    className="pd-svg-connector"
                    markerEnd="url(#pd-fd-arrow)"
                  />
                )}
                <g
                  role="button"
                  tabIndex={0}
                  data-testid={`flow-node-${stage.id}`}
                  aria-pressed={isSelected}
                  aria-label={`${stage.step} ${stage.title[lang]}`}
                  className={[
                    "pd-svg-node",
                    "pd-fd-node",
                    isLab ? "is-lab" : stage.tag ? "is-intro" : "is-input",
                    isSelected ? "is-selected" : "",
                    done ? "is-done" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setSelectedId(stage.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(stage.id);
                    }
                  }}
                >
                  <rect x={x} y={NODE_Y} width={NODE_W} height={NODE_H} rx="0" />
                  <text x={cx} y={NODE_Y + 26} className="pd-svg-step">
                    {stage.step} {done ? "✓" : ""}
                  </text>
                  <text x={cx} y={NODE_Y + 56} className="pd-svg-title">
                    {stage.title[lang]}
                  </text>
                  <text
                    x={cx}
                    y={NODE_Y + 84}
                    className={isLab ? "pd-svg-action" : "pd-svg-muted-tag"}
                  >
                    {stage.tag
                      ? stage.tag[lang]
                      : isLab
                        ? t("Lab + Bài", "Lab + Lesson")
                        : "RTL / Yosys"}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Feedback loop arc from Routing/Signoff back to Placement & Floorplan */}
          {(() => {
            const fpX = START_X + 1 * (NODE_W + NODE_GAP) + NODE_W / 2;
            const plX = START_X + 2 * (NODE_W + NODE_GAP) + NODE_W / 2;
            const rtX = START_X + 4 * (NODE_W + NODE_GAP) + NODE_W / 2;
            const bottomY = NODE_Y + NODE_H;
            const loopY = bottomY + 34;
            return (
              <g aria-hidden="true">
                <path
                  d={`M ${rtX} ${bottomY + 4} L ${rtX} ${loopY} L ${fpX} ${loopY} L ${fpX} ${bottomY + 8}`}
                  fill="none"
                  className="pd-fd-feedback-line"
                  markerEnd="url(#pd-fd-loop-arrow)"
                />
                <path
                  d={`M ${plX} ${loopY} L ${plX} ${bottomY + 8}`}
                  fill="none"
                  className="pd-fd-feedback-line"
                  markerEnd="url(#pd-fd-loop-arrow)"
                />
                <text
                  x={(fpX + rtX) / 2}
                  y={loopY + 18}
                  className="pd-fd-feedback-label"
                >
                  {t(
                    "Vòng phản hồi timing & congestion (lặp lại Floorplan / Placement khi Slack < 0 hoặc Overflow > 0)",
                    "Timing & congestion feedback loop (iterate Floorplan / Placement when Slack < 0 or Overflow > 0)",
                  )}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      <div
        className="pd-fd-detail"
        role="region"
        aria-live="polite"
        data-testid="flow-diagram-detail"
      >
        <div className="pd-fd-detail-head">
          <div>
            <span className="pd-stage-num">
              {selectedStage.step} · {t("CHI TIẾT BƯỚC", "STAGE INSPECTOR")}
            </span>
            <h3>{selectedStage.title[lang]}</h3>
          </div>
          {isStageDone(selectedStage) && (
            <span className="pd-fd-done-badge">
              <CheckCircle2 size={15} aria-hidden="true" />
              {t("Đã thực hành bước này", "Practiced")}
            </span>
          )}
        </div>

        <div className="pd-fd-io-grid">
          <div className="pd-fd-io-box">
            <strong>{t("Đầu vào (Inputs)", "Inputs")}</strong>
            <ul>
              {selectedStage.inputs[lang].map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="pd-fd-io-box">
            <strong>{t("Đầu ra (Outputs)", "Outputs")}</strong>
            <ul>
              {selectedStage.outputs[lang].map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <p className="pd-fd-feedback-note">
          <RefreshCw size={14} aria-hidden="true" />
          <span>
            <strong>{t("Khi nào phải lặp lại: ", "When to iterate: ")}</strong>
            {selectedStage.feedback[lang]}
          </span>
        </p>

        <div className="pd-fd-links">
          {selectedStage.lessons.map((l) => (
            <a
              key={l.id}
              href={`#/learn/${l.id}`}
              className="secondary-button pd-fd-link-btn"
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>{l.label[lang]}</span>
            </a>
          ))}
          {selectedStage.labHref && selectedStage.labLabel && (
            <a
              href={selectedStage.labHref}
              className="primary-button pd-fd-link-btn"
            >
              <span>{selectedStage.labLabel[lang]}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
