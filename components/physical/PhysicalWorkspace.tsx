"use client";

import dynamic from "next/dynamic";
import type { Lang } from "@/lib/navigation";
import { PHYSICAL_LABS, type PhysicalLabId } from "@/lib/physical/labs";

const PhysicalHome = dynamic(() => import("./PhysicalHome"), {
  ssr: false,
  loading: () => <div className="pd-loading">Loading…</div>,
});

const FloorplanLab = dynamic(() => import("./FloorplanLab"), {
  ssr: false,
  loading: () => <div className="pd-loading">Loading…</div>,
});

const PlacementLab = dynamic(() => import("./PlacementLab"), {
  ssr: false,
  loading: () => <div className="pd-loading">Loading…</div>,
});

const RoutingLab = dynamic(() => import("./RoutingLab"), {
  ssr: false,
  loading: () => <div className="pd-loading">Loading…</div>,
});

export default function PhysicalWorkspace({
  labId,
  lang,
}: {
  labId?: string;
  lang: Lang;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const currentLab = labId
    ? PHYSICAL_LABS.find((l) => l.id === labId)
    : undefined;

  return (
    <section className="editorial-section pd-section">
      <nav
        className="pd-subnav"
        aria-label={t("Điều hướng Physical Design", "Physical Design navigation")}
      >
        <a
          href="#/physical"
          className={!currentLab ? "pd-tab active" : "pd-tab"}
          aria-current={!currentLab ? "page" : undefined}
        >
          {t("Tổng quan Flow", "Flow Overview")}
        </a>
        {PHYSICAL_LABS.map((lab) => {
          const active = currentLab?.id === lab.id;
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

      <div className="pd-workspace-body">
        {!currentLab && <PhysicalHome lang={lang} />}
        {(currentLab?.id as PhysicalLabId | undefined) === "floorplan" && (
          <FloorplanLab lang={lang} />
        )}
        {(currentLab?.id as PhysicalLabId | undefined) === "placement" && (
          <PlacementLab lang={lang} />
        )}
        {(currentLab?.id as PhysicalLabId | undefined) === "routing" && (
          <RoutingLab lang={lang} />
        )}
      </div>
    </section>
  );
}
