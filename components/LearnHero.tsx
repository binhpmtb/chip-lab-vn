"use client";
import { useEffect, useState, type MouseEvent } from "react";
import TimingDiagram from "./TimingDiagram";
import type { Lang } from "@/lib/navigation";

type Text = { vi: string; en: string };
type Module = { id: string; title: Text };
type LessonSummary = { id: string; module: string; title: Text };

function isUnmodifiedLeftClick(e: MouseEvent<HTMLAnchorElement>) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

export default function LearnHero({
  lang,
  modules,
  lessons,
  currentModule,
  done,
  exerciseCount,
  onOpenLesson,
}: {
  lang: Lang;
  modules: Module[];
  lessons: LessonSummary[];
  currentModule: string;
  done: number[];
  exerciseCount: number;
  onOpenLesson: (index: number) => void;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() => ({
    [currentModule]: true,
  }));

  useEffect(() => {
    setOpenModules((prev) =>
      prev[currentModule] ? prev : { ...prev, [currentModule]: true },
    );
  }, [currentModule]);

  return (
    <>
      <section className="hero editorial-section">
        <div className="editorial-label hero-label">
          <span className="section-index">§1</span>
          <div className="eyebrow">
            {t("PHÒNG THỰC HÀNH SỐ", "DIGITAL DESIGN LAB")}
          </div>
        </div>
        <div className="hero-copy">
          <h1>
            {t(
              "Học thiết kế vi mạch bằng cách chạy mạch thật.",
              "Learn digital design by running circuits.",
            )}
          </h1>
          <div className="hero-actions">
            <a
              className="primary-button"
              href={`#/learn/${lessons[0]?.id || "binary"}`}
              onClick={(e) => {
                if (isUnmodifiedLeftClick(e)) {
                  e.preventDefault();
                  onOpenLesson(0);
                }
              }}
            >
              {t("Vào bài 1", "Start lesson 1")}
            </a>
            <a className="secondary-button" href="#/lab">
              {t("Mở Playground", "Open Playground")}
            </a>
            <a className="secondary-button" href="#/physical">
              Physical Design
            </a>
          </div>
          <TimingDiagram />
          <div className="hero-details">
            <p>
              {t(
                `Viết Verilog, mô phỏng và tổng hợp ngay trong trình duyệt. ${lessons.length} bài học, ${exerciseCount} bài thực hành.`,
                `Write Verilog, simulate and synthesize in your browser. ${lessons.length} lessons, ${exerciseCount} exercises.`,
              )}
            </p>
            <div className="hero-meta">
              <span>
                {modules.length} {t("module", "modules")}
              </span>
              <span>
                {lessons.length} {t("bài học", "lessons")}
              </span>
              <span>
                {exerciseCount} {t("bài thực hành", "exercises")}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="editorial-section curriculum-section">
        <div className="editorial-label">
          <span className="section-index">§2</span>
          <h2>{t("Lộ trình của bạn", "Your learning path")}</h2>
          <span className="section-description">
            {t(
              "Học theo thứ tự hoặc chọn một chủ đề",
              "Follow the path or explore a topic",
            )}
          </span>
        </div>
        <div className="module-row">
          {modules.map((m, i) => {
            const items = lessons
              .map((l, index) => ({ ...l, index }))
              .filter((l) => l.module === m.id);
            const count = items.filter((l) => done.includes(l.index)).length;
            const isOpen = Boolean(openModules[m.id]);
            return (
              <details className="module-accordion" key={m.id} open={isOpen}>
                <summary
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenModules((prev) => ({
                      ...prev,
                      [m.id]: !prev[m.id],
                    }));
                  }}
                >
                  <span className="module-number">
                    {String(i + 1).padStart(2, "0")} /
                  </span>
                  <strong>{m.title[lang]}</strong>
                  <span>
                    {count === items.length
                      ? t("Hoàn thành", "Complete")
                      : count
                        ? t("Đang học", "In progress")
                        : t("Chưa bắt đầu", "Not started")}{" "}
                    · {items.length} {t("bài", "lessons")} · {items.length * 10}{" "}
                    {t("phút ước tính", "min estimated")}
                  </span>
                </summary>
                <a
                  className="secondary-button"
                  href={`#/learn/${
                    (items.find((l) => !done.includes(l.index)) ?? items[0]).id
                  }`}
                  onClick={(e) => {
                    if (isUnmodifiedLeftClick(e)) {
                      e.preventDefault();
                      onOpenLesson(
                        items.find((l) => !done.includes(l.index))?.index ??
                          items[0].index,
                      );
                    }
                  }}
                >
                  {t("Tiếp tục học", "Continue learning")}
                </a>
                {items.map((l) => (
                  <a
                    className="lesson-link"
                    key={l.index}
                    href={`#/learn/${l.id}`}
                    onClick={(e) => {
                      if (isUnmodifiedLeftClick(e)) {
                        e.preventDefault();
                        onOpenLesson(l.index);
                      }
                    }}
                  >
                    <span>
                      {done.includes(l.index) ? "☑" : "□"} L
                      {String(l.index + 1).padStart(2, "0")}
                    </span>
                    {l.title[lang]}
                  </a>
                ))}
              </details>
            );
          })}
        </div>
      </section>
    </>
  );
}
