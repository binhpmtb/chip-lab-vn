"use client";

import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Download,
  Info,
  Upload,
} from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { PHYSICAL_FLOW_STAGES } from "@/lib/physical/labs";
import {
  exportPhysicalProgressJson,
  importPhysicalProgressJson,
  PHYSICAL_PROGRESS_EVENT,
  PHYSICAL_PROGRESS_KEY,
  readPhysicalProgress,
  savePhysicalProgress,
} from "@/lib/physical/grade";
import curriculum from "@/content/curriculum.json";
import FlowDiagram from "./FlowDiagram";
import FlowLoopLab from "./FlowLoopLab";
import PhysicalExercisesPanel, {
  PHYSICAL_EXERCISES,
} from "./PhysicalExercisesPanel";

const TOTAL_PROGRESS_ITEMS = PHYSICAL_EXERCISES.length + 2; // 10 exercises + floorplan + routing challenges

export default function PhysicalHome({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [storageError, setStorageError] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const syncProgress = useCallback(() => {
    try {
      const raw = window.localStorage.getItem(PHYSICAL_PROGRESS_KEY);
      setCompletedIds(readPhysicalProgress(raw));
    } catch {
      setStorageError(
        lang === "vi"
          ? "Không đọc được localStorage cho tiến độ Physical."
          : "Unable to read Physical progress from localStorage.",
      );
    }
  }, [lang]);

  useEffect(() => {
    syncProgress();
    const handleSync = () => syncProgress();
    window.addEventListener("storage", handleSync);
    window.addEventListener(PHYSICAL_PROGRESS_EVENT, handleSync);
    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener(PHYSICAL_PROGRESS_EVENT, handleSync);
    };
  }, [syncProgress]);

  const handleMarkCompleted = (id: string) => {
    const next = Array.from(new Set([...completedIds, id]));
    setCompletedIds(next);
    const saved = savePhysicalProgress(next, undefined, lang);
    if (!saved.ok) {
      setStorageError(saved.error ?? "");
    } else {
      setStorageError("");
    }
  };

  const handleExportJson = () => {
    const json = exportPhysicalProgressJson(completedIds);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "chiplab-physical-progress.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setImportStatus({
      ok: true,
      message: t(
        "Đã xuất tệp chiplab-physical-progress.json.",
        "Exported chiplab-physical-progress.json.",
      ),
    });
  };

  const applyImportedJson = (rawText: string) => {
    const parsed = importPhysicalProgressJson(rawText, lang);
    if (!parsed.ok || !parsed.completed) {
      setImportStatus({
        ok: false,
        message: parsed.error ?? t("JSON không hợp lệ.", "Invalid JSON."),
      });
      return;
    }
    const merged = Array.from(new Set([...completedIds, ...parsed.completed]));
    setCompletedIds(merged);
    const saved = savePhysicalProgress(merged, undefined, lang);
    if (!saved.ok) {
      setStorageError(saved.error ?? "");
    } else {
      setStorageError("");
    }
    setImportText("");
    setImportOpen(false);
    setImportStatus({
      ok: true,
      message: t(
        `Đã nhập ${parsed.completed.length} mục tiến độ Physical.`,
        `Imported ${parsed.completed.length} Physical progress item(s).`,
      ),
    });
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      applyImportedJson(content);
    } catch {
      setImportStatus({
        ok: false,
        message: t("Không đọc được tệp JSON đã chọn.", "Unable to read the selected JSON file."),
      });
    }
    e.target.value = "";
  };

  const physicalLessons = curriculum.lessons.filter(
    (l) => l.module === "physical",
  );
  const doneCount = completedIds.length;
  const pct = Math.min(
    100,
    Math.round((doneCount / Math.max(1, TOTAL_PROGRESS_ITEMS)) * 100),
  );

  return (
    <div className="pd-home">
      <div className="pd-home-header">
        <div>
          <span className="section-index">§1 · PHYSICAL DESIGN</span>
          <h1>
            {t(
              "Từ Netlist đến Silicon: Quy trình Physical Design",
              "From Netlist to Silicon: Physical Design Flow",
            )}
          </h1>
          <p className="pd-summary">
            {t(
              "Sau bước tổng hợp RTL thành netlist, thiết kế vi mạch bước vào chuỗi chuyển đổi hình học và vật lý gồm Floorplan, Placement, CTS, Routing và Signoff.",
              "After RTL synthesis outputs a gate-level netlist, chip implementation progresses through Floorplan, Placement, CTS, Routing, and Signoff.",
            )}
          </p>
        </div>

        <p className="pd-edu-disclaimer" role="note">
          <Info size={16} aria-hidden="true" />
          <span>
            {t(
              "Mô phỏng giáo dục, không phải kết quả signoff",
              "Educational simulation, not signoff results",
            )}
          </span>
        </p>
      </div>

      {/* Physical Progress Bar + Safe JSON Export / Import */}
      <section
        className="pd-progress-card"
        aria-label={t("Tiến độ Physical Design", "Physical Design progress")}
        data-testid="physical-progress-card"
      >
        <div className="pd-progress-top">
          <div className="pd-progress-meta">
            <strong>
              {t("Tiến độ Physical Design:", "Physical Design Progress:")}{" "}
              <span data-testid="physical-progress-count">
                {doneCount}/{TOTAL_PROGRESS_ITEMS}
              </span>{" "}
              ({pct}%)
            </strong>
            <progress
              aria-label={t(
                "Tiến độ thực hành Physical Design",
                "Physical Design practice progress",
              )}
              max={TOTAL_PROGRESS_ITEMS}
              value={Math.min(doneCount, TOTAL_PROGRESS_ITEMS)}
            />
          </div>

          <div className="pd-progress-actions">
            <button
              type="button"
              className="secondary-button"
              data-testid="export-physical-progress"
              onClick={handleExportJson}
            >
              <Download size={14} aria-hidden="true" />
              <span>{t("Xuất JSON tiến độ", "Export JSON")}</span>
            </button>
            <button
              type="button"
              className="secondary-button"
              data-testid="toggle-import-physical-progress"
              onClick={() => setImportOpen((v) => !v)}
            >
              <Upload size={14} aria-hidden="true" />
              <span>{t("Nhập JSON tiến độ", "Import JSON")}</span>
            </button>
          </div>
        </div>

        {storageError && (
          <p className="pd-storage-error" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{storageError}</span>
          </p>
        )}

        {importStatus && (
          <p
            className={
              importStatus.ok ? "pd-inline-note" : "pd-storage-error"
            }
            role={importStatus.ok ? "status" : "alert"}
          >
            {importStatus.message}
          </p>
        )}

        {importOpen && (
          <div className="pd-import-box" data-testid="physical-import-box">
            <label className="pd-mini-field">
              <span>
                {t(
                  "Chọn tệp .json hoặc dán nội dung JSON tiến độ:",
                  "Choose a .json file or paste progress JSON:",
                )}
              </span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleFileUpload}
              />
            </label>
            <textarea
              rows={3}
              value={importText}
              data-testid="physical-import-textarea"
              placeholder='{"completed": ["floorplan", "ex-sizing"]}'
              onChange={(e) => setImportText(e.target.value)}
            />
            <div className="pd-rt-inline-actions">
              <button
                type="button"
                className="primary-button"
                data-testid="apply-physical-import"
                onClick={() => applyImportedJson(importText)}
              >
                {t("Áp dụng tiến độ JSON", "Apply JSON progress")}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Interactive 6-Stage Flow Diagram */}
      <section
        className="pd-flow-section"
        aria-label={t("Sơ đồ quy trình Physical Design", "Physical Design flow diagram")}
      >
        <FlowDiagram lang={lang} completedIds={completedIds} />
      </section>

      {/* Labs Overview */}
      <section
        className="pd-stage-grid"
        aria-label={t("Các phòng Lab tương tác", "Interactive Labs")}
      >
        {PHYSICAL_FLOW_STAGES.map((stage, idx) => {
          const isLab = stage.kind === "lab" && Boolean(stage.href);
          const isIntro = stage.kind === "intro";
          const stageDone = completedIds.includes(stage.id);
          return (
            <article
              key={stage.id}
              className={
                isLab
                  ? "pd-stage-card is-lab"
                  : isIntro
                    ? "pd-stage-card is-intro"
                    : "pd-stage-card is-input"
              }
            >
              <div className="pd-stage-card-head">
                <span className="pd-stage-num">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <h2>{stage.label[lang]}</h2>
                {stage.badge && (
                  <span className="pd-intro-note">{stage.badge[lang]}</span>
                )}
                {stageDone && (
                  <span className="pd-intro-note">✓ {t("Đạt", "Done")}</span>
                )}
              </div>
              <p>{stage.note[lang]}</p>
              {isLab && stage.href && (
                <a href={stage.href} className="pd-stage-link">
                  <span>{t("Vào khung lab", "Open lab shell")}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              )}
            </article>
          );
        })}
      </section>

      {/* Wirelength -> Timing Feedback Loop Interactive Demo */}
      <FlowLoopLab lang={lang} />

      {/* Curriculum Links for Physical Module (P1..P12 + existing) */}
      <section
        className="pd-lessons-directory"
        aria-label={t("Chuỗi bài học Physical Design", "Physical Design lessons")}
        data-testid="physical-lessons-directory"
      >
        <div className="pd-ex-head">
          <span className="section-index">§2 · PHYSICAL CURRICULUM</span>
          <h2>
            {t(
              "Toàn bộ bài học từ RTL đến GDSII",
              "Complete RTL-to-GDSII Curriculum",
            )}{" "}
            ({physicalLessons.length})
          </h2>
        </div>
        <div className="pd-lessons-grid">
          {physicalLessons.map((lesson, idx) => (
            <a
              key={lesson.id}
              href={`#/learn/${lesson.id}`}
              className="pd-lesson-tile"
            >
              <span className="pd-lesson-tile-meta">
                <BookOpen size={13} aria-hidden="true" />
                <span>
                  {String(idx + 1).padStart(2, "0")} · {lesson.id}
                </span>
              </span>
              <strong>{lesson.title[lang]}</strong>
            </a>
          ))}
        </div>
      </section>

      {/* Self-grading Exercises Panel */}
      <PhysicalExercisesPanel
        lang={lang}
        completedIds={completedIds}
        onMarkCompleted={handleMarkCompleted}
      />
    </div>
  );
}

