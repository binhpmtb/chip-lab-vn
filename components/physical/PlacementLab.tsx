"use client";

import type { Lang } from "@/lib/navigation";
import { PHYSICAL_LABS } from "@/lib/physical/labs";
import LabShell from "./LabShell";

const spec = PHYSICAL_LABS.find((item) => item.id === "placement")!;

export default function PlacementLab({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  return (
    <LabShell
      lang={lang}
      index={spec.index}
      title={spec.title[lang]}
      summary={spec.summary[lang]}
      controls={
        <div className="pd-placeholder-block">
          <p className="pd-coming-soon">{t("Sắp có", "Coming soon")}</p>
          <p className="pd-placeholder-note">
            {t(
              "Tùy chọn chiến lược đặt cell và giới hạn mật độ sẽ được mở ở bước tiếp theo.",
              "Placement strategy and target density controls will appear here next.",
            )}
          </p>
        </div>
      }
      metrics={
        <div className="pd-table-wrap">
          <table className="pd-table">
            <thead>
              <tr>
                <th>{t("Chỉ số", "Metric")}</th>
                <th>{t("Trạng thái", "Status")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t("Tổng độ dài dây (HPWL)", "Estimated HPWL")}</td>
                <td>{t("Sắp có", "Coming soon")}</td>
              </tr>
              <tr>
                <td>{t("Số bin vượt ngưỡng", "Overflow bins")}</td>
                <td>{t("Sắp có", "Coming soon")}</td>
              </tr>
            </tbody>
          </table>
        </div>
      }
      realFlowDiff={
        <ul>
          {spec.realFlowDiff[lang].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      }
    >
      <div className="pd-canvas-placeholder">
        <p className="pd-coming-soon">{t("Sắp có", "Coming soon")}</p>
        <p className="pd-placeholder-note">
          {t(
            "Vùng vẽ Placement (lưới hàng standard cell và bản đồ mật độ) đang được chuẩn bị.",
            "Placement canvas (standard-cell rows and density heatmap) is coming soon.",
          )}
        </p>
      </div>
    </LabShell>
  );
}
