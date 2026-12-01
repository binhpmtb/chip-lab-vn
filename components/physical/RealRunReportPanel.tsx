"use client";

import { useState } from "react";
import { AlertCircle, CheckSquare, FileText, Square } from "lucide-react";
import type { Lang } from "@/lib/navigation";

export interface RealRunReport {
  designName: string;
  pdk: string;
  toolVersion: string;
  clockPeriodNs: number;
  wnsNs: number;
  tnsNs: number;
  drcViolations: number;
  lvsClean: boolean;
  runDate: string;
  command: string;
}

/**
 * Placeholder slot for a verified local OpenLane 2 / OpenROAD run.
 * Intentionally `null` until the repository owner runs a real flow and pastes
 * verified reports per docs/PD-REAL-RUN.md.
 */
const VERIFIED_REAL_RUN: RealRunReport | null = null;

const LOG_CHECKLIST: ReadonlyArray<{
  id: string;
  stage: string;
  fileHint: string;
  vi: string;
  en: string;
}> = [
  {
    id: "synth",
    stage: "Synthesis",
    fileHint: "reports/synthesis/stat.rpt",
    vi: "Kiểm tra tổng số standard cell và xác nhận không suy ra latch ngoài ý muốn.",
    en: "Verify total standard-cell count and confirm zero unintended latches were inferred.",
  },
  {
    id: "fp",
    stage: "Floorplan",
    fileHint: "logs/floorplan.log",
    vi: "Đối chiếu kích thước Die/Core (µm), utilization thực tế và kết nối lưới nguồn PDN.",
    en: "Check Die/Core dimensions (µm), achieved utilization, and PDN power grid straps.",
  },
  {
    id: "place",
    stage: "Placement",
    fileHint: "logs/placement.log",
    vi: "Đảm bảo Global Placement hội tụ (overflow thấp) và Detailed Placement không còn overlap.",
    en: "Confirm Global Placement convergence (low overflow) and 0 overlap after Detailed Placement.",
  },
  {
    id: "cts",
    stage: "CTS",
    fileHint: "reports/cts/",
    vi: "Đọc Max Clock Skew và Clock Insertion Delay tại các điểm cuối flip-flop.",
    en: "Inspect Max Clock Skew and Clock Insertion Delay across sequential sinks.",
  },
  {
    id: "route",
    stage: "Routing",
    fileHint: "reports/routing/drt.drc",
    vi: "Xác nhận bộ định tuyến chi tiết (TritonRoute) báo DRC violations = 0.",
    en: "Verify detailed routing (TritonRoute) converges with DRC violations = 0.",
  },
  {
    id: "signoff",
    stage: "Signoff STA & LVS",
    fileHint: "reports/signoff/",
    vi: "Kiểm tra WNS ≥ 0, TNS = 0 ở các góc PVT, Magic DRC sạch và Netgen LVS khớp netlist.",
    en: "Confirm WNS ≥ 0 and TNS = 0 across PVT corners, clean Magic DRC, and matching Netgen LVS.",
  },
];

export default function RealRunReportPanel({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [checked, setChecked] = useState<string[]>([]);
  const report: RealRunReport | null = VERIFIED_REAL_RUN;

  const toggleItem = (id: string) => {
    setChecked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div className="pd-real-run-panel" data-testid="real-run-report-panel">
      {!report ? (
        <div
          className="pd-challenge-box is-pending"
          role="status"
          data-testid="no-real-report-banner"
        >
          <div className="pd-challenge-head">
            <span className="pd-challenge-status">
              <AlertCircle size={16} aria-hidden="true" />
              {t("Chưa có báo cáo thật", "No real run report yet")}
            </span>
            <span className="pd-index-tag">OPENLANE 2 / OPENROAD</span>
          </div>
          <p className="pd-inline-note">
            {t(
              "Hiện chưa có tệp báo cáo chạy flow OpenLane/OpenROAD thật nào được đính kèm trong repository (mọi số liệu ở các lab tương tác là mô phỏng giáo dục). Hãy làm theo hướng dẫn trong docs/PD-REAL-RUN.md để tự chạy trên Docker + PDK SKY130 và dán báo cáo thật vào đây.",
              "No verified local OpenLane/OpenROAD run report is attached yet (interactive browser labs are educational simulations). Follow docs/PD-REAL-RUN.md to execute a real Docker + SKY130 run and paste your measured report here.",
            )}
          </p>
        </div>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table">
            <tbody>
              <tr>
                <th>Design / PDK</th>
                <td>
                  {report.designName} ({report.pdk})
                </td>
              </tr>
              <tr>
                <th>WNS / TNS</th>
                <td>
                  {report.wnsNs} ns / {report.tnsNs} ns
                </td>
              </tr>
              <tr>
                <th>DRC / LVS</th>
                <td>
                  {report.drcViolations} / {report.lvsClean ? "Clean" : "Mismatch"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="pd-checklist-card">
        <div className="pd-panel-heading">
          <FileText size={14} aria-hidden="true" />{" "}
          {t("Checklist tự kiểm tra khi đọc log OpenLane", "OpenLane Log-Reading Checklist")}
          <span>
            {" "}
            ({checked.length}/{LOG_CHECKLIST.length})
          </span>
        </div>
        <ul className="pd-checklist">
          {LOG_CHECKLIST.map((item) => {
            const isChecked = checked.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="pd-checklist-btn"
                  aria-pressed={isChecked}
                  onClick={() => toggleItem(item.id)}
                >
                  {isChecked ? (
                    <CheckSquare size={16} aria-hidden="true" />
                  ) : (
                    <Square size={16} aria-hidden="true" />
                  )}
                  <span>
                    <strong>{item.stage}</strong> (<code>{item.fileHint}</code>):{" "}
                    {lang === "vi" ? item.vi : item.en}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
