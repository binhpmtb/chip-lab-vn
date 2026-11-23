"use client";
import {
  PHYSICAL_LABS,
  DEFAULT_PHYSICAL_LAB_ID,
  type PhysicalLabId,
} from "@/lib/physical/labs";
import type { Lang } from "@/lib/navigation";
import FloorplanLab from "./FloorplanLab";
import PlacementLab from "./PlacementLab";
import CtsLab from "./CtsLab";
import SignoffLab from "./SignoffLab";

export default function PhysicalWorkspace({
  labId,
  lang,
}: {
  labId: string;
  lang: Lang;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const current =
    PHYSICAL_LABS.find((l) => l.id === labId) ??
    PHYSICAL_LABS.find((l) => l.id === DEFAULT_PHYSICAL_LAB_ID)!;

  return (
    <section className="editorial-section pd-section">
      <div className="pd-header">
        <div className="pd-title-row">
          <span className="section-index">§1 · PHYSICAL DESIGN</span>
          <h1>{current.title[lang]}</h1>
          <p className="pd-summary">{current.summary[lang]}</p>
        </div>

        <nav
          className="pd-subnav"
          aria-label={t("Các bài lab Physical Design", "Physical Design labs")}
        >
          {PHYSICAL_LABS.map((lab) => {
            const active = lab.id === current.id;
            return (
              <a
                key={lab.id}
                href={`#/physical/${lab.id}`}
                className={active ? "pd-tab active" : "pd-tab"}
                aria-current={active ? "page" : undefined}
              >
                <span className="pd-tab-index">{lab.index}</span>{" "}
                {lab.shortTitle[lang]}
              </a>
            );
          })}
        </nav>

        <div className="pd-command-bar">
          <span>{t("Lệnh OpenROAD / Signoff tham chiếu:", "Reference flow command:")}</span>
          <code>{current.commandHint}</code>
        </div>
      </div>

      <div className="pd-workspace-body">
        {(current.id as PhysicalLabId) === "floorplan" && (
          <FloorplanLab lang={lang} />
        )}
        {(current.id as PhysicalLabId) === "placement" && (
          <PlacementLab lang={lang} />
        )}
        {(current.id as PhysicalLabId) === "cts" && <CtsLab lang={lang} />}
        {(current.id as PhysicalLabId) === "signoff" && (
          <SignoffLab lang={lang} />
        )}
      </div>
    </section>
  );
}
