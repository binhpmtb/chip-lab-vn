"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { Lang } from "@/lib/navigation";
import { PHYSICAL_LABS, type PhysicalLabId } from "@/lib/physical/labs";
import physicalExerciseData from "@/content/physical-exercises.json";
import {
  PHYSICAL_PROGRESS_EVENT,
  PHYSICAL_PROGRESS_KEY,
  readPhysicalProgress,
} from "@/lib/physical/grade";

const TOTAL_PHYSICAL_ITEMS = physicalExerciseData.length + 2;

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
  const [doneCount, setDoneCount] = useState(0);

  const sync = useCallback(() => {
    try {
      setDoneCount(
        readPhysicalProgress(window.localStorage.getItem(PHYSICAL_PROGRESS_KEY)).length,
      );
    } catch {}
  }, []);

  useEffect(() => {
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(PHYSICAL_PROGRESS_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(PHYSICAL_PROGRESS_EVENT, sync);
    };
  }, [sync]);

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
        <a
          href="#/physical"
          className="pd-subnav-progress"
          aria-label={t("Tiến độ Physical Design", "Physical Design progress")}
        >
          <span>
            {t("Tiến độ", "Progress")}: {doneCount}/{TOTAL_PHYSICAL_ITEMS}
          </span>
          <progress
            max={TOTAL_PHYSICAL_ITEMS}
            value={Math.min(doneCount, TOTAL_PHYSICAL_ITEMS)}
          />
        </a>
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
