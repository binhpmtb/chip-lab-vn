"use client";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { evaluateSignoffDrc } from "@/lib/physical/math";

const DEFAULT_PARAMS = {
  metalWidthNm: 160,
  metalSpacingNm: 150,
  viaEnclosureNm: 45,
  antennaRatio: 260,
};

export default function SignoffLab({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [metalWidthNm, setMetalWidthNm] = useState(DEFAULT_PARAMS.metalWidthNm);
  const [metalSpacingNm, setMetalSpacingNm] = useState(
    DEFAULT_PARAMS.metalSpacingNm,
  );
  const [viaEnclosureNm, setViaEnclosureNm] = useState(
    DEFAULT_PARAMS.viaEnclosureNm,
  );
  const [antennaRatio, setAntennaRatio] = useState(DEFAULT_PARAMS.antennaRatio);

  const res = evaluateSignoffDrc({
    metalWidthNm,
    metalSpacingNm,
    viaEnclosureNm,
    antennaRatio,
  });

  const trackW = Math.max(24, Math.round(metalWidthNm * 0.45));
  const trackGap = Math.max(16, Math.round(metalSpacingNm * 0.45));
  const viaPad = Math.min(trackW - 4, Math.max(10, Math.round(viaEnclosureNm * 0.4)));

  return (
    <div className="pd-lab-grid">
      <div className="pd-controls">
        <div className="pd-control">
          <label htmlFor="pd-m1-w">
            {t("Độ rộng dây Metal 1 (met1.1)", "Metal 1 width (met1.1)")}:{" "}
            <strong>{metalWidthNm} nm</strong>
          </label>
          <input
            id="pd-m1-w"
            type="range"
            min={100}
            max={240}
            step={10}
            value={metalWidthNm}
            onChange={(e) => setMetalWidthNm(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-m1-s">
            {t("Khoảng cách Metal 1 (met1.2)", "Metal 1 spacing (met1.2)")}:{" "}
            <strong>{metalSpacingNm} nm</strong>
          </label>
          <input
            id="pd-m1-s"
            type="range"
            min={90}
            max={240}
            step={10}
            value={metalSpacingNm}
            onChange={(e) => setMetalSpacingNm(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-via-enc">
            {t("Độ phủ kim loại Via (via.4a)", "Via metal enclosure (via.4a)")}:{" "}
            <strong>{viaEnclosureNm} nm</strong>
          </label>
          <input
            id="pd-via-enc"
            type="range"
            min={20}
            max={90}
            step={5}
            value={viaEnclosureNm}
            onChange={(e) => setViaEnclosureNm(Number(e.target.value))}
          />
        </div>

        <div className="pd-control">
          <label htmlFor="pd-antenna">
            {t("Tỉ số antenna (ant.1)", "Antenna ratio (ant.1)")}:{" "}
            <strong>{antennaRatio}:1</strong>
          </label>
          <input
            id="pd-antenna"
            type="range"
            min={150}
            max={600}
            step={20}
            value={antennaRatio}
            onChange={(e) => setAntennaRatio(Number(e.target.value))}
          />
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            setMetalWidthNm(DEFAULT_PARAMS.metalWidthNm);
            setMetalSpacingNm(DEFAULT_PARAMS.metalSpacingNm);
            setViaEnclosureNm(DEFAULT_PARAMS.viaEnclosureNm);
            setAntennaRatio(DEFAULT_PARAMS.antennaRatio);
          }}
        >
          <RotateCcw size={15} />
          {t("Khôi phục thông số", "Reset parameters")}
        </button>
      </div>

      <div className="pd-stage">
        <div className="pd-metrics">
          <div>
            <span>DRC Check</span>
            <strong
              className={res.drcClean ? "pd-status-ok" : "pd-status-bad"}
            >
              {res.drcClean ? (
                <CheckCircle2 size={14} aria-hidden="true" />
              ) : (
                <AlertTriangle size={14} aria-hidden="true" />
              )}
              {res.drcClean
                ? t("SẠCH · 0 LỖI", "CLEAN · 0 ERRORS")
                : t(
                    `${res.violationCount} VI PHẠM`,
                    `${res.violationCount} VIOLATIONS`,
                  )}
            </strong>
          </div>
          <div>
            <span>LVS Netlist Match</span>
            <strong className="pd-status-ok">
              <CheckCircle2 size={14} aria-hidden="true" />
              {t("KHỚP · MATCHED", "EQUIVALENT · MATCHED")}
            </strong>
          </div>
        </div>

        <figure className="pd-canvas-box">
          <svg
            viewBox="0 0 560 150"
            role="img"
            aria-label={t(
              "Minh họa hình học lớp Metal 1 và Via trong kiểm tra DRC",
              "Metal 1 and Via geometry preview for DRC verification",
            )}
          >
            <rect
              x="40"
              y="36"
              width="210"
              height={trackW}
              fill={metalWidthNm >= 140 ? "#1b5073" : "#b3392f"}
            />
            <rect
              x="40"
              y={36 + trackW + trackGap}
              width="210"
              height={trackW}
              fill={metalWidthNm >= 140 ? "#1b5073" : "#b3392f"}
            />
            <rect
              x="76"
              y={36 + Math.max(2, (trackW - viaPad) / 2)}
              width={viaPad}
              height={viaPad}
              fill={viaEnclosureNm >= 40 ? "#b1d458" : "#b3392f"}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <line
              x1="270"
              y1="36"
              x2="270"
              y2={36 + trackW}
              stroke="#123a55"
              strokeWidth="1.5"
            />
            <text x="280" y={36 + trackW / 2 + 4} fill="#123a55" fontSize="11">
              W = {metalWidthNm} nm ({metalWidthNm >= 140 ? "OK" : "< 140 nm"})
            </text>
            <line
              x1="270"
              y1={36 + trackW}
              x2="270"
              y2={36 + trackW + trackGap}
              stroke={metalSpacingNm >= 140 ? "#123a55" : "#b3392f"}
              strokeDasharray="2 2"
              strokeWidth="1.5"
            />
            <text
              x="280"
              y={36 + trackW + trackGap / 2 + 4}
              fill={metalSpacingNm >= 140 ? "#123a55" : "#b3392f"}
              fontSize="11"
            >
              S = {metalSpacingNm} nm ({metalSpacingNm >= 140 ? "OK" : "< 140 nm"})
            </text>
          </svg>
        </figure>

        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>Rule</th>
                <th>{t("Kiểm tra", "Check")}</th>
                <th>{t("Đo được", "Measured")}</th>
                <th>{t("Giới hạn", "Limit")}</th>
                <th>{t("Trạng thái", "Result")}</th>
              </tr>
            </thead>
            <tbody>
              {res.rules.map((rule) => (
                <tr key={rule.id}>
                  <td>
                    <code>{rule.ruleCode}</code>
                  </td>
                  <td>{rule.label[lang]}</td>
                  <td>{rule.measured}</td>
                  <td>{rule.limit}</td>
                  <td className={rule.pass ? "pd-status-ok" : "pd-status-bad"}>
                    {rule.pass ? "✓ PASS" : "✕ FAIL"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
