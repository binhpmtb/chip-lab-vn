"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Info, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import {
  DEFAULT_FLOW_LOOP_CONSTANTS,
  evaluateFlowLoopTiming,
} from "@/lib/physical/flowLoop";

export default function FlowLoopLab({
  lang,
  initialWireLengthUm = 1200,
}: {
  lang: Lang;
  initialWireLengthUm?: number;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [wireLengthUm, setWireLengthUm] = useState(initialWireLengthUm);
  const [clockPeriodNs, setClockPeriodNs] = useState<number>(
    DEFAULT_FLOW_LOOP_CONSTANTS.clockPeriodNs,
  );

  const timing = evaluateFlowLoopTiming({
    wireLengthUm,
    clockPeriodNs,
    logicDelayNs: DEFAULT_FLOW_LOOP_CONSTANTS.logicDelayNs,
    setupTimeNs: DEFAULT_FLOW_LOOP_CONSTANTS.setupTimeNs,
  });

  // Scale timing bar cleanly relative to max display budget
  const barScaleMax = Math.max(timing.requiredTimeNs, timing.arrivalTimeNs, 13.5);
  const svgW = 540;
  const barX = 16;
  const barW = svgW - 32;
  const toPx = (ns: number) => Math.max(2, (ns / barScaleMax) * barW);

  const logicPx = toPx(timing.logicDelayNs);
  const wirePx = toPx(timing.wireDelayNs);
  const requiredPx = toPx(timing.requiredTimeNs);

  return (
    <section
      className="pd-flow-loop"
      aria-label={t(
        "Mô phỏng vòng lặp độ dài dây và Setup Slack",
        "Wire length vs Setup Slack feedback loop simulator",
      )}
      data-testid="flow-loop-lab"
    >
      <div className="pd-loop-header">
        <div>
          <span className="pd-index-tag">FLOW FEEDBACK LOOP</span>
          <h3>
            {t(
              "Độ dài dây → Setup Slack: Vì sao Flow phải lặp?",
              "Wire Length → Setup Slack: Why Physical Design Iterates",
            )}
          </h3>
        </div>
        <p className="pd-edu-disclaimer" role="note">
          <Info size={15} aria-hidden="true" />
          <span>
            {t(
              "Mô phỏng giáo dục (tham số minh họa, không phải PDK thật)",
              "Educational simulation (illustrative constants, not foundry PDK)",
            )}
          </span>
        </p>
      </div>

      <div className="pd-loop-formula" role="region" aria-label={t("Công thức tuyến tính", "Linear delay formula")}>
        <strong>
          {t("Mô hình trễ dây tuyến tính minh họa:", "Illustrative linear wire-delay model:")}
        </strong>
        <code>
          T_wire(L) = {timing.baseWireDelayNs.toFixed(1)} +{" "}
          {timing.wireDelayPer1000UmNs.toFixed(1)} × (L / 1000) ns
        </code>
        <code>
          T_arrival = T_logic ({timing.logicDelayNs.toFixed(1)} ns) + T_wire(L)
          {"  ·  "}
          T_required = T_clk ({timing.clockPeriodNs.toFixed(1)} ns) − T_setup (
          {timing.setupTimeNs.toFixed(1)} ns)
        </code>
        <code>Slack = T_required − T_arrival</code>
      </div>

      <div className="pd-loop-controls">
        <div className="pd-control">
          <div className="pd-control-head">
            <label htmlFor="pd-loop-wire">
              {t("Độ dài dây L (µm minh họa)", "Wire length L (illustrative µm)")}
            </label>
            <input
              id="pd-loop-wire-num"
              type="number"
              min={100}
              max={2500}
              step={20}
              value={wireLengthUm}
              aria-label={t("Nhập độ dài dây", "Wire length input")}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) {
                  setWireLengthUm(Math.max(100, Math.min(2500, n)));
                }
              }}
            />
          </div>
          <input
            id="pd-loop-wire"
            data-testid="flow-loop-wire-slider"
            type="range"
            min={100}
            max={2500}
            step={20}
            value={wireLengthUm}
            onChange={(e) => setWireLengthUm(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <div className="pd-control-head">
            <label htmlFor="pd-loop-clk">
              {t("Chu kỳ clock T_clk (ns)", "Clock period T_clk (ns)")}
            </label>
            <span className="pd-inline-val">{clockPeriodNs.toFixed(1)} ns</span>
          </div>
          <input
            id="pd-loop-clk"
            data-testid="flow-loop-clk-slider"
            type="range"
            min={8.0}
            max={13.0}
            step={0.2}
            value={clockPeriodNs}
            onChange={(e) => setClockPeriodNs(Number(e.target.value))}
          />
        </div>
      </div>

      <svg
        className="pd-loop-svg"
        viewBox={`0 0 ${svgW} 112`}
        role="img"
        aria-label={t(
          "Biểu đồ so sánh thời gian đến (logic + dây) với thời gian yêu cầu",
          "Timing bar comparing arrival time (logic + wire) against required time",
        )}
      >
        <text x={barX} y={18} className="pd-loop-svg-label">
          {t("Thời gian đến (Arrival Time):", "Arrival Time:")}{" "}
          {timing.arrivalTimeNs.toFixed(2)} ns
        </text>
        <rect
          x={barX}
          y={26}
          width={logicPx}
          height={24}
          className="pd-loop-bar-logic"
        />
        <rect
          x={barX + logicPx}
          y={26}
          width={wirePx}
          height={24}
          className={
            timing.passed ? "pd-loop-bar-wire is-pass" : "pd-loop-bar-wire is-fail"
          }
        />
        <line
          x1={barX + requiredPx}
          y1={14}
          x2={barX + requiredPx}
          y2={84}
          className="pd-loop-req-line"
        />
        <text
          x={Math.min(svgW - 10, barX + requiredPx)}
          y={100}
          textAnchor={requiredPx > barW * 0.72 ? "end" : "middle"}
          className="pd-loop-req-text"
        >
          T_required = {timing.requiredTimeNs.toFixed(2)} ns
        </text>
        <text x={barX + 6} y={42} className="pd-loop-bar-inner">
          Logic {timing.logicDelayNs.toFixed(1)}ns
        </text>
        {wirePx >= 64 && (
          <text x={barX + logicPx + 6} y={42} className="pd-loop-bar-inner">
            Wire {timing.wireDelayNs.toFixed(2)}ns
          </text>
        )}
      </svg>

      <div className="pd-loop-stats">
        <div>
          <span>T_wire</span>
          <strong data-testid="flow-loop-twire">
            {timing.wireDelayNs.toFixed(2)} ns
          </strong>
        </div>
        <div>
          <span>T_arrival</span>
          <strong data-testid="flow-loop-tarr">
            {timing.arrivalTimeNs.toFixed(2)} ns
          </strong>
        </div>
        <div>
          <span>T_required</span>
          <strong>{timing.requiredTimeNs.toFixed(2)} ns</strong>
        </div>
        <div>
          <span>Setup Slack</span>
          <strong
            data-testid="flow-loop-slack"
            className={timing.passed ? "is-pass" : "is-fail"}
          >
            {timing.slackNs >= 0 ? "+" : ""}
            {timing.slackNs.toFixed(2)} ns
          </strong>
        </div>
      </div>

      <div
        className={
          timing.passed ? "pd-challenge-box is-pass" : "pd-challenge-box is-pending"
        }
        role="status"
      >
        <div className="pd-challenge-head">
          <span className="pd-challenge-status">
            {timing.passed ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : (
              <AlertTriangle size={16} aria-hidden="true" />
            )}
            {timing.passed
              ? t(
                  "Timing đạt (Slack ≥ 0) → đủ điều kiện sang Signoff",
                  "Timing closed (Slack ≥ 0) → ready for Signoff",
                )
              : timing.loopTarget === "placement"
                ? t(
                    "Slack âm → Phải lặp lại Placement / Buffer sizing để rút dây",
                    "Negative slack → Iterate Placement / Buffer sizing to shorten wire",
                  )
                : t(
                    "Slack âm nặng → Phải quay lại Floorplan / Pipeline hoặc hạ xung nhịp",
                    "Severe negative slack → Return to Floorplan / Pipeline or relax clock",
                  )}
          </span>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setWireLengthUm(initialWireLengthUm);
              setClockPeriodNs(DEFAULT_FLOW_LOOP_CONSTANTS.clockPeriodNs);
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>{t("Đặt lại", "Reset")}</span>
          </button>
        </div>
        <p className="pd-inline-note">
          {t(
            `Với tham số hiện tại, chiều dài dây tối đa giữ được slack ≥ 0 là L ≤ ${Math.floor(timing.maxCleanWireLengthUm)} µm.`,
            `Under current constants, maximum wire length keeping slack ≥ 0 is L ≤ ${Math.floor(timing.maxCleanWireLengthUm)} µm.`,
          )}
        </p>
      </div>
    </section>
  );
}
