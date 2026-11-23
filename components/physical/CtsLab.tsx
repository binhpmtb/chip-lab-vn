"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { computeCts } from "@/lib/physical/math";

const DEFAULT_PARAMS = {
  clockPeriodNs: 4.5,
  treeLevels: 3,
  ocvDeratePct: 5,
  skewBudgetPs: 120,
};

export default function CtsLab({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [clockPeriodNs, setClockPeriodNs] = useState(
    DEFAULT_PARAMS.clockPeriodNs,
  );
  const [treeLevels, setTreeLevels] = useState(DEFAULT_PARAMS.treeLevels);
  const [ocvDeratePct, setOcvDeratePct] = useState(DEFAULT_PARAMS.ocvDeratePct);
  const [skewBudgetPs, setSkewBudgetPs] = useState(DEFAULT_PARAMS.skewBudgetPs);

  const res = computeCts({
    clockPeriodNs,
    treeLevels,
    ocvDeratePct,
    skewBudgetPs,
  });

  return (
    <div className="pd-lab-grid">
      <div className="pd-controls">
        <div className="pd-control">
          <label htmlFor="pd-period">
            {t("Chu kỳ clock mục tiêu", "Target clock period")}:{" "}
            <strong>{clockPeriodNs.toFixed(1)} ns</strong> (
            {Math.round(1000 / clockPeriodNs)} MHz)
          </label>
          <input
            id="pd-period"
            type="range"
            min={2.0}
            max={10.0}
            step={0.1}
            value={clockPeriodNs}
            onChange={(e) => setClockPeriodNs(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-levels">
            {t("Số tầng buffer H-tree", "H-tree buffer stages")}:{" "}
            <strong>{treeLevels}</strong>
          </label>
          <input
            id="pd-levels"
            type="range"
            min={1}
            max={4}
            step={1}
            value={treeLevels}
            onChange={(e) => setTreeLevels(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-ocv">
            {t("Biên độ biến thiên OCV", "On-chip variation (OCV) derate")}:{" "}
            <strong>{ocvDeratePct}%</strong>
          </label>
          <input
            id="pd-ocv"
            type="range"
            min={0}
            max={15}
            step={1}
            value={ocvDeratePct}
            onChange={(e) => setOcvDeratePct(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-skew-budget">
            {t("Giới hạn skew cho phép", "Skew budget")}:{" "}
            <strong>{skewBudgetPs} ps</strong>
          </label>
          <input
            id="pd-skew-budget"
            type="range"
            min={30}
            max={250}
            step={10}
            value={skewBudgetPs}
            onChange={(e) => setSkewBudgetPs(Number(e.target.value))}
          />
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            setClockPeriodNs(DEFAULT_PARAMS.clockPeriodNs);
            setTreeLevels(DEFAULT_PARAMS.treeLevels);
            setOcvDeratePct(DEFAULT_PARAMS.ocvDeratePct);
            setSkewBudgetPs(DEFAULT_PARAMS.skewBudgetPs);
          }}
        >
          <RotateCcw size={15} />
          {t("Khôi phục thông số", "Reset parameters")}
        </button>
      </div>

      <div className="pd-stage">
        <div className="pd-metrics">
          <div>
            <span>{t("Độ trễ min / max", "Insertion min / max")}</span>
            <strong>
              {res.minLatencyPs} / {res.maxLatencyPs} ps
            </strong>
          </div>
          <div>
            <span>{t("Clock skew đo được", "Measured skew")}</span>
            <strong className={res.skewPass ? "pd-status-ok" : "pd-status-bad"}>
              {res.skewPs} ps ({res.skewPass ? "≤" : ">"} {skewBudgetPs} ps)
            </strong>
          </div>
          <div>
            <span>{t("Kết luận timing", "Timing signoff")}</span>
            <strong
              className={res.overallPass ? "pd-status-ok" : "pd-status-bad"}
            >
              {res.overallPass ? (
                <CheckCircle2 size={14} aria-hidden="true" />
              ) : (
                <AlertTriangle size={14} aria-hidden="true" />
              )}
              {res.overallPass
                ? t("ĐẠT · MET", "PASS · MET")
                : t("VI PHẠM · VIOLATION", "FAIL · VIOLATION")}
            </strong>
          </div>
        </div>

        <figure className="pd-canvas-box">
          <svg
            viewBox="0 0 600 185"
            role="img"
            aria-label={t(
              "Sơ đồ cây phân phối clock tới 8 flip-flop đích",
              "Clock distribution H-tree feeding 8 flip-flop sinks",
            )}
          >
            <rect
              x="265"
              y="10"
              width="70"
              height="24"
              fill="#1b5073"
            />
            <text
              x="300"
              y="26"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="11"
              fontWeight="700"
            >
              CLK_ROOT
            </text>
            <line
              x1="300"
              y1="34"
              x2="300"
              y2="56"
              stroke="#1b5073"
              strokeWidth="2"
            />
            <line
              x1="153"
              y1="56"
              x2="449"
              y2="56"
              stroke="#1b5073"
              strokeWidth="2"
            />
            {[
              { bx: 153, left: 42, right: 264 },
              { bx: 449, left: 338, right: 560 },
            ].map(({ bx, left, right }) => (
              <g key={bx}>
                <line
                  x1={bx}
                  y1="56"
                  x2={bx}
                  y2="82"
                  stroke="#1b5073"
                  strokeWidth="1.5"
                />
                <polygon
                  points={`${bx - 10},82 ${bx + 10},82 ${bx},98`}
                  fill="#b1d458"
                  stroke="#123a55"
                  strokeWidth="1.5"
                />
                <line
                  x1={left}
                  y1="112"
                  x2={right}
                  y2="112"
                  stroke="#1b5073"
                  strokeWidth="1.5"
                />
                <line
                  x1={bx}
                  y1="98"
                  x2={bx}
                  y2="112"
                  stroke="#1b5073"
                  strokeWidth="1.5"
                />
              </g>
            ))}
            {res.sinkDelaysPs.map((delay, idx) => {
              const x = 42 + idx * 74;
              const isSlow = delay === res.maxLatencyPs;
              const isFast = delay === res.minLatencyPs;
              return (
                <g key={idx}>
                  <line
                    x1={x}
                    y1="112"
                    x2={x}
                    y2="132"
                    stroke="#1b5073"
                    strokeWidth="1.5"
                  />
                  <rect
                    x={x - 24}
                    y="132"
                    width="48"
                    height="26"
                    fill={isSlow || isFast ? "#f4f7f9" : "#ffffff"}
                    stroke={isSlow ? "#b3392f" : "#1b5073"}
                    strokeWidth={isSlow || isFast ? "2" : "1"}
                  />
                  <text
                    x={x}
                    y="149"
                    textAnchor="middle"
                    fill="#123a55"
                    fontSize="10"
                    fontWeight="700"
                  >
                    FF{idx}
                  </text>
                  <text
                    x={x}
                    y="174"
                    textAnchor="middle"
                    fill={isSlow ? "#b3392f" : "#123a55"}
                    fontSize="10"
                  >
                    {delay}ps
                  </text>
                </g>
              );
            })}
          </svg>
        </figure>

        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>Corner</th>
                <th>Setup Slack</th>
                <th>Hold Slack</th>
                <th>{t("Kết quả", "Status")}</th>
              </tr>
            </thead>
            <tbody>
              {res.corners.map((c) => {
                const ok = c.setupPass && c.holdPass;
                return (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td className={c.setupPass ? "" : "pd-status-bad"}>
                      {c.setupSlackPs} ps
                    </td>
                    <td className={c.holdPass ? "" : "pd-status-bad"}>
                      {c.holdSlackPs} ps
                    </td>
                    <td className={ok ? "pd-status-ok" : "pd-status-bad"}>
                      {ok ? "✓ PASS" : "✕ VIOLATION"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
