"use client";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import dynamic from "next/dynamic";
import Markdown from "react-markdown";
import TimingDiagram from "./TimingDiagram";
import CodeBlock from "./CodeBlock";
import LessonAnswer from "./LessonAnswer";
import AppHeader from "./AppHeader";
import AppFooter from "./AppFooter";
import LearnHero from "./LearnHero";
import ExamplesView, { type Example } from "./ExamplesView";
import ResourcesView from "./ResourcesView";
import CreditsView from "./CreditsView";
import {
  Play,
  Layers,
  Check,
  ChevronRight,
  Terminal,
  RotateCcw,
  Share2,
} from "lucide-react";
import curriculum from "@/content/curriculum.json";
import exerciseData from "@/content/exercises.json";
import exampleData from "@/content/examples.json";
import { grade, readProgress, basicLint } from "@/lib/grading";
import { parseVcd } from "@/lib/vcd";
import {
  NAV_ITEMS,
  decodeShareCode,
  encodeShareCode,
  parseHash,
  routeToHash,
  type AppRoute,
  type Lang,
  type ViewId,
} from "@/lib/navigation";

import type { PlacementPresetId } from "@/lib/physical/placementLab";
import physicalExerciseData from "@/content/physical-exercises.json";
import {
  PHYSICAL_PROGRESS_EVENT,
  PHYSICAL_PROGRESS_KEY,
  readPhysicalProgress,
} from "@/lib/physical/grade";

const TOTAL_PHYSICAL_ITEMS = physicalExerciseData.length + 2;

function isUnmodifiedLeftClick(e: MouseEvent<HTMLAnchorElement>) {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => <div className="editor-loading">Đang mở trình soạn thảo…</div>,
});

const PhysicalWorkspace = dynamic(
  () => import("./physical/PhysicalWorkspace"),
  {
    ssr: false,
    loading: () => <div className="pd-loading">Đang tải Physical Design…</div>,
  },
);

const EmbeddedFloorplanLab = dynamic(
  () => import("./physical/FloorplanLab"),
  {
    ssr: false,
    loading: () => <div className="pd-loading">Đang tải Floorplan Lab…</div>,
  },
);

const EmbeddedPlacementLab = dynamic(
  () => import("./physical/PlacementLab"),
  {
    ssr: false,
    loading: () => <div className="pd-loading">Đang tải Placement Lab…</div>,
  },
);

const EmbeddedFlowDiagram = dynamic(() => import("./physical/FlowDiagram"), {
  ssr: false,
  loading: () => <div className="pd-loading">Đang tải Flow Diagram…</div>,
});

const EmbeddedFlowLoopLab = dynamic(() => import("./physical/FlowLoopLab"), {
  ssr: false,
  loading: () => <div className="pd-loading">Đang tải Flow Loop Lab…</div>,
});

const EmbeddedRealRunReportPanel = dynamic(
  () => import("./physical/RealRunReportPanel"),
  {
    ssr: false,
    loading: () => <div className="pd-loading">Đang tải khung báo cáo…</div>,
  },
);

const PLACEMENT_MARKER_PRESET: Record<string, PlacementPresetId> = {
  "[[lab:placement]]": "standalone",
  "[[lab:placement:p6]]": "p6-hpwl",
  "[[lab:placement:p7]]": "p7-compare",
  "[[lab:placement:p8]]": "p8-congestion",
};

type Text = { vi: string; en: string };
type Exercise = {
  id: string;
  module: string;
  title: Text;
  prompt: Text;
  hints: { vi: string[]; en: string[] };
  starter: string;
  solution: string;
  testbench: string;
};
type Netlist = {
  modules: Record<
    string,
    {
      cells?: Record<
        string,
        { type: string; connections: Record<string, (string | number)[]> }
      >;
      ports?: Record<string, { direction: string; bits: (number | string)[] }>;
    }
  >;
};

const exercises = exerciseData as Exercise[];
const examples = exampleData as Example[];
const initial = examples[0];

export default function Lab() {
  const dark = true;
  const [route, setRoute] = useState<AppRoute>({ view: "learn" });
  const [done, setDone] = useState<number[]>([]);
  const [mobilePractice, setMobilePractice] = useState(false);
  const [lang, setLang] = useState<Lang>("vi");
  const [editorVisible, setEditorVisible] = useState(false);
  const editorContainer = useRef<HTMLDivElement>(null);
  const [lessonIndex, setLessonIndex] = useState(0);
  const [design, setDesign] = useState(initial.design);
  const [tb, setTb] = useState(initial.testbench);
  const [editorTab, setEditorTab] = useState("design");
  const [resultTab, setResultTab] = useState("wave");
  const [log, setLog] = useState("");
  const [vcd, setVcd] = useState("");
  const [netlist, setNetlist] = useState<Netlist | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [exerciseId, setExerciseId] = useState(exercises[0].id);
  const [exerciseDrafts, setExerciseDrafts] = useState<Record<string, string>>(
    {},
  );
  const [selectedExample, setSelectedExample] = useState("");
  const [hint, setHint] = useState(0);
  const [progress, setProgress] = useState<string[]>([]);
  const [physicalProgress, setPhysicalProgress] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [svg, setSvg] = useState("");
  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerRef = useRef<HTMLDetailsElement>(null);
  const prevViewRef = useRef<ViewId | null>(null);
  const exerciseIdRef = useRef(exercises[0].id);

  const view = route.view;
  const lesson = curriculum.lessons[lessonIndex];
  const exercise = exercises.find((e) => e.id === exerciseId)!;
  const activeDesign =
    view === "exercises" ? (exerciseDrafts[exerciseId] ?? exercise.starter) : design;
  const showEditor =
    editorVisible || view === "lab" || view === "exercises" || mobilePractice;
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  const updateActiveDesign = (next: string) => {
    if (view === "exercises") {
      setExerciseDrafts((prev) => ({ ...prev, [exerciseId]: next }));
    } else {
      setDesign(next);
    }
  };

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    setBusy(false);
  }, []);

  const applyExercise = useCallback((id: string) => {
    const item = exercises.find((e) => e.id === id);
    if (!item) return;
    exerciseIdRef.current = id;
    setExerciseId(id);
    setHint(0);
    setEditorTab("design");
    setVcd("");
    setNetlist(null);
    setSvg("");
    setError("");
    setStatus("");
    setLog("");
  }, []);

  const syncFromHash = useCallback(() => {
    stop();
    const parsed = parseHash(window.location.hash);
    const prevView = prevViewRef.current;
    prevViewRef.current = parsed.view;
    setRoute(parsed);

    if (parsed.view === "learn") {
      setMobilePractice(false);
      if (parsed.lessonId) {
        const idx = curriculum.lessons.findIndex((l) => l.id === parsed.lessonId);
        if (idx >= 0) setLessonIndex(idx);
      }
    } else if (parsed.view === "exercises") {
      setMobilePractice(false);
      if (parsed.exerciseId) {
        applyExercise(parsed.exerciseId);
      } else if (prevView !== "exercises") {
        applyExercise(exerciseIdRef.current);
      }
    } else if (parsed.view === "lab" && parsed.sharedCode) {
      const decoded = decodeShareCode(parsed.sharedCode);
      if (decoded !== null) {
        setDesign(decoded);
        setEditorTab("design");
        setVcd("");
        setNetlist(null);
        setSvg("");
        setError("");
        setStatus("");
        setLog("");
      } else {
        setError("Link chia sẻ không hợp lệ / Invalid share link.");
      }
    }

    if (
      prevView !== null &&
      prevView !== parsed.view &&
      !(parsed.view === "learn" && parsed.lessonId)
    ) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [applyExercise, stop]);

  const openLesson = (index: number) => {
    const clamped = Math.max(0, Math.min(index, curriculum.lessons.length - 1));
    setLessonIndex(clamped);
    setMobilePractice(false);
    if (drawerRef.current) {
      drawerRef.current.open = false;
    }
    const targetLesson = curriculum.lessons[clamped];
    const nextHash = routeToHash({
      view: "learn",
      lessonId: targetLesson?.id,
    });
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute({ view: "learn", lessonId: targetLesson?.id });
    }
    setTimeout(() => {
      const target =
        document.querySelector(".lesson-panel") ??
        document.querySelector(".lab-section");
      target?.scrollIntoView({ behavior: "auto", block: "start" });
    }, 0);
  };

  const loadExercise = (id: string) => {
    applyExercise(id);
    setMobilePractice(false);
    const nextHash = routeToHash({ view: "exercises", exerciseId: id });
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute({ view: "exercises", exerciseId: id });
    }
  };

  useEffect(() => {
    if (editorVisible || !editorContainer.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setEditorVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(editorContainer.current);
    return () => observer.disconnect();
  }, [view, editorVisible]);

  useEffect(() => {
    try {
      const savedLessons = JSON.parse(
        localStorage.getItem("chiplab-lessons") || "[]",
      );
      if (Array.isArray(savedLessons))
        setDone(
          savedLessons.filter(
            (x) =>
              Number.isInteger(x) && x >= 0 && x < curriculum.lessons.length,
          ),
        );
      setProgress(readProgress(localStorage.getItem("chiplab-progress")));
      setPhysicalProgress(
        readPhysicalProgress(localStorage.getItem(PHYSICAL_PROGRESS_KEY)),
      );
      const saved = localStorage.getItem("chiplab-design");
      if (saved !== null) setDesign(saved);
      const savedTb = localStorage.getItem("chiplab-tb");
      if (savedTb !== null) setTb(savedTb);
    } catch {}

    const syncPhysical = () => {
      try {
        setPhysicalProgress(
          readPhysicalProgress(localStorage.getItem(PHYSICAL_PROGRESS_KEY)),
        );
      } catch {}
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener("storage", syncPhysical);
    window.addEventListener(PHYSICAL_PROGRESS_EVENT, syncPhysical);
    setHydrated(true);
    return () => {
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener("storage", syncPhysical);
      window.removeEventListener(PHYSICAL_PROGRESS_EVENT, syncPhysical);
      workerRef.current?.terminate();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [syncFromHash]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = "fet";
    if (hydrated) {
      try {
        localStorage.setItem("chiplab-theme", dark ? "dark" : "light");
        localStorage.setItem("chiplab-lessons", JSON.stringify(done));
      } catch {}
    }
  }, [lang, hydrated, dark, done]);

  useEffect(() => {
    if (hydrated) {
      try {
        localStorage.setItem("chiplab-design", design);
        localStorage.setItem("chiplab-tb", tb);
        localStorage.setItem("chiplab-progress", JSON.stringify(progress));
      } catch {
        setError("Không lưu được trên thiết bị / Device storage unavailable.");
      }
    }
  }, [design, tb, progress, hydrated]);

  async function renderSchematic(data: Netlist) {
    try {
      const w = window as unknown as {
        netlistsvg?: {
          render: (skin: string, data: Netlist) => Promise<string>;
          digitalSkin: string;
        };
      };
      for (const src of [
        "/vendor/elk.bundled.js",
        "/vendor/netlistsvg.bundle.js",
      ]) {
        if (!document.querySelector(`script[src="${src}"]`)) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = src;
            script.onload = () => resolve();
            script.onerror = () => {
              script.remove();
              reject(new Error("Schematic library unavailable"));
            };
            document.head.append(script);
          });
        }
      }
      if (w.netlistsvg)
        setSvg(
          await w.netlistsvg.render(
            w.netlistsvg.digitalSkin,
            structuredClone(data),
          ),
        );
    } catch {
      setError(
        t(
          "Đã tổng hợp, nhưng không vẽ được sơ đồ. Xem netlist và log.",
          "Synthesis completed, but schematic rendering failed. Inspect netlist and logs.",
        ),
      );
    }
  }

  function run(action: "simulate" | "synthesize" | "grade") {
    if (busy) return;
    setMobilePractice(true);
    setEditorVisible(true);
    setError("");
    setLog("");
    setStatus(t("Đang tải công cụ…", "Loading engine…"));
    setBusy(true);
    if (action === "synthesize") {
      setNetlist(null);
      setSvg("");
      setResultTab("circuit");
    } else {
      setVcd("");
      setResultTab("wave");
    }
    const worker = new Worker("/engine/worker.js", { type: "module" });
    workerRef.current = worker;
    timerRef.current = setTimeout(() => {
      stop();
      setError(
        t(
          "Đã dừng sau 90 giây. Kiểm tra vòng lặp, clock và $finish trong testbench.",
          "Stopped after 90 seconds. Check loops, clocks and $finish in the testbench.",
        ),
      );
      setStatus("");
    }, 90000);
    worker.onerror = (event) => {
      stop();
      setError(event.message || "Worker error");
      setStatus("");
    };
    worker.onmessage = (event) => {
      const data = event.data;
      if (data.type === "progress") {
        setStatus(data.message);
        return;
      }
      stop();
      setStatus("");
      if (data.type === "error") {
        setError(data.message);
        setLog(data.message || "");
        if (action === "grade") {
          setStatus(
            t(
              "Chưa đạt · xem lỗi và thử lại.",
              "Not yet · inspect the error and try again.",
            ),
          );
        }
        setResultTab("log");
        return;
      }
      setLog(data.log || "");
      if (data.vcd) setVcd(data.vcd);
      if (data.netlist) {
        setNetlist(data.netlist);
        void renderSchematic(data.netlist);
      }
      if (action === "grade") {
        const passed = grade(data.log || "", exercise.id);
        setStatus(
          passed
            ? t(
                "Đạt · tất cả kiểm tra đều đúng.",
                "Passed · all checks succeeded.",
              )
            : t(
                "Chưa đạt · xem log và thử lại.",
                "Not yet · inspect the log and try again.",
              ),
        );
        if (passed)
          setProgress((old) => Array.from(new Set([...old, exercise.id])));
        setResultTab("log");
      }
    };
    worker.postMessage({
      action: action === "synthesize" ? "synthesize" : "simulate",
      design: activeDesign,
      testbench:
        action === "grade" || view === "exercises" ? exercise.testbench : tb,
    });
  }

  async function share() {
    try {
      const code = encodeShareCode(activeDesign);
      const url = location.origin + "/#code=" + encodeURIComponent(code);
      await navigator.clipboard.writeText(url);
      setStatus(t("Đã sao chép link code.", "Code link copied."));
    } catch {
      setError(
        t(
          "Trình duyệt chưa cho phép sao chép.",
          "Clipboard access unavailable.",
        ),
      );
    }
  }

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key === "Enter" &&
        ["learn", "lab", "exercises"].includes(view)
      ) {
        event.preventDefault();
        run("simulate");
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

  const lint = basicLint(activeDesign);
  const waveform = vcd ? parseVcd(vcd) : null;
  const cells = Object.values(netlist?.modules || {}).flatMap((m) =>
    Object.values(m.cells || {}),
  );
  const cellCounts = cells.reduce<Record<string, number>>((counts, c) => {
    counts[c.type] = (counts[c.type] || 0) + 1;
    return counts;
  }, {});

  const breadcrumbLabel =
    NAV_ITEMS.find((n) => n.id === view)?.label[lang] ||
    t("Nguồn & giấy phép", "Credits & licenses");

  return (
    <div className="app-shell">
      <AppHeader
        view={view}
        lang={lang}
        onToggleLang={() => setLang(lang === "vi" ? "en" : "vi")}
        completedCount={progress.length}
        totalExercises={exercises.length}
        breadcrumbLabel={breadcrumbLabel}
      />

      <div className="workspace">
        <main id="main">
          {view === "learn" && (
            <LearnHero
              lang={lang}
              modules={curriculum.modules}
              lessons={curriculum.lessons}
              currentModule={lesson.module}
              done={done}
              exerciseCount={exercises.length}
              onOpenLesson={openLesson}
            />
          )}

          {route.view === "physical" && (
            <PhysicalWorkspace labId={route.labId} lang={lang} />
          )}

          {(view === "learn" || view === "lab" || view === "exercises") && (
            <section className="editorial-section lab-section">
              <div className="editorial-label lab-heading">
                <span className="section-index">
                  {view === "learn" ? "§3" : "§1"}
                </span>
                <h2>
                  {view === "exercises"
                    ? t("Thử sức với RTL", "Put your RTL to the test")
                    : view === "lab"
                      ? "Playground"
                      : t("Học và thực hành", "Learn by doing")}
                </h2>
                <span className="section-description">
                  Icarus Verilog · Yosys WASM
                </span>
              </div>
              <div
                className="mobile-lesson-tabs"
                role="group"
                aria-label={t("Chế độ học", "Learning mode")}
              >
                <button
                  type="button"
                  aria-pressed={!mobilePractice}
                  onClick={() => setMobilePractice(false)}
                >
                  {t("Bài học", "Lesson")}
                </button>
                <button
                  type="button"
                  aria-pressed={mobilePractice}
                  onClick={() => setMobilePractice(true)}
                >
                  {t("Thực hành", "Practice")}
                </button>
              </div>
              <div
                className={
                  "lab-grid " +
                  (mobilePractice || view === "lab"
                    ? "show-practice"
                    : "show-lesson")
                }
              >
                <details className="lesson-drawer" ref={drawerRef}>
                  <summary>{t("Danh sách bài học", "Lesson index")}</summary>
                  <nav aria-label={t("Danh sách bài", "Lessons")}>
                    {curriculum.lessons.map((l, i) => (
                      <a
                        className={i === lessonIndex ? "current" : ""}
                        key={l.id}
                        href={`#/learn/${l.id}`}
                        onClick={(e) => {
                          if (isUnmodifiedLeftClick(e)) {
                            e.preventDefault();
                            openLesson(i);
                          }
                        }}
                        aria-current={i === lessonIndex ? "page" : undefined}
                      >
                        L{String(i + 1).padStart(2, "0")} {l.title[lang]}
                      </a>
                    ))}
                  </nav>
                  <div
                    className="sidebar-physical-progress"
                    data-testid="sidebar-physical-progress"
                  >
                    <a href="#/physical">
                      <span>Physical: {physicalProgress.length}/{TOTAL_PHYSICAL_ITEMS}</span>
                      <progress
                        aria-label={t("Tiến độ Physical Design", "Physical Design progress")}
                        max={TOTAL_PHYSICAL_ITEMS}
                        value={Math.min(physicalProgress.length, TOTAL_PHYSICAL_ITEMS)}
                      />
                    </a>
                  </div>
                </details>
                <section className="lesson-panel panel">
                  {view === "exercises" ? (
                    <>
                      <label className="field-label" htmlFor="exercise">
                        {t("Chọn bài tập", "Choose an exercise")}
                      </label>
                      <select
                        id="exercise"
                        value={exerciseId}
                        onChange={(e) => loadExercise(e.target.value)}
                        disabled={busy}
                      >
                        {exercises.map((e) => (
                          <option key={e.id} value={e.id}>
                            {progress.includes(e.id) ? "✓ " : ""}
                            {e.title[lang]}
                          </option>
                        ))}
                      </select>
                      <h2>{exercise.title[lang]}</h2>
                      <Markdown>{exercise.prompt[lang]}</Markdown>
                      <div className="hint-box">
                        <button
                          type="button"
                          className="text-button"
                          onClick={() =>
                            setHint(
                              Math.min(hint + 1, exercise.hints[lang].length),
                            )
                          }
                        >
                          {t("Mở gợi ý", "Reveal hint")} ({hint}/
                          {exercise.hints[lang].length})
                        </button>
                        {exercise.hints[lang].slice(0, hint).map((h) => (
                          <p key={h}>{h}</p>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="primary-button full"
                        disabled={busy}
                        onClick={() => run("grade")}
                      >
                        <Check size={16} aria-hidden="true" />
                        {t("Nộp bài & kiểm tra", "Submit & check")}
                      </button>
                      <p className="fineprint">
                        {t(
                          "Testbench được ẩn khỏi trình soạn thảo. Đây là chấm bài tự học trên thiết bị, không dùng để chứng nhận.",
                          "The testbench is hidden from the editor. Local grading supports self-study, not certification.",
                        )}
                      </p>
                    </>
                  ) : view === "learn" ? (
                    <>
                      <label className="field-label" htmlFor="lesson">
                        {t("Bài học", "Lesson")}
                      </label>
                      <select
                        id="lesson"
                        value={lessonIndex}
                        onChange={(e) => openLesson(Number(e.target.value))}
                      >
                        {curriculum.lessons.map((l, i) => (
                          <option key={l.id} value={i}>
                            {l.title[lang]}
                          </option>
                        ))}
                      </select>
                      <article className="lesson-content">
                        <h2>{lesson.title[lang]}</h2>
                        {lesson.body[lang]
                          .split(
                            /(\[\[lab:(?:floorplan|flow-diagram|flow-loop|real-report|placement(?::[a-z0-9-]+)?)\]\])/g,
                          )
                          .map((part, partIdx) => {
                            if (part === "[[lab:flow-diagram]]") {
                              return (
                                <div
                                  key={`${lesson.id}-fd-${partIdx}`}
                                  className="pd-embedded-lab"
                                  data-testid="embedded-flow-diagram"
                                >
                                  <div className="pd-embedded-bar">
                                    <span>
                                      {t(
                                        "Sơ đồ Physical Flow tương tác",
                                        "Interactive Physical Flow Diagram",
                                      )}
                                    </span>
                                    <a href="#/physical">
                                      {t("Mở trang Physical", "Open Physical hub")}
                                    </a>
                                  </div>
                                  <EmbeddedFlowDiagram
                                    lang={lang}
                                    completedIds={physicalProgress}
                                  />
                                </div>
                              );
                            }
                            if (part === "[[lab:flow-loop]]") {
                              return (
                                <div
                                  key={`${lesson.id}-fl-${partIdx}`}
                                  className="pd-embedded-lab"
                                  data-testid="embedded-flow-loop"
                                >
                                  <EmbeddedFlowLoopLab lang={lang} />
                                </div>
                              );
                            }
                            if (part === "[[lab:real-report]]") {
                              return (
                                <div
                                  key={`${lesson.id}-rr-${partIdx}`}
                                  className="pd-embedded-lab"
                                  data-testid="embedded-real-report"
                                >
                                  <EmbeddedRealRunReportPanel lang={lang} />
                                </div>
                              );
                            }
                            if (part === "[[lab:floorplan]]") {
                              return (
                                <div
                                  key={`${lesson.id}-fp-${partIdx}`}
                                  className="pd-embedded-lab"
                                  data-testid="embedded-floorplan-lab"
                                >
                                  <div className="pd-embedded-bar">
                                    <span>
                                      {t(
                                        "Floorplan Lab nhúng trực tiếp",
                                        "Embedded Floorplan Lab",
                                      )}
                                    </span>
                                    <a href="#/physical/floorplan">
                                      {t("Mở trang riêng", "Open full view")}
                                    </a>
                                  </div>
                                  <EmbeddedFloorplanLab lang={lang} />
                                </div>
                              );
                            }
                            if (part in PLACEMENT_MARKER_PRESET) {
                              const presetId = PLACEMENT_MARKER_PRESET[part];
                              return (
                                <div
                                  key={`${lesson.id}-pl-${presetId}-${partIdx}`}
                                  className="pd-embedded-lab"
                                  data-testid="embedded-placement-lab"
                                  data-preset={presetId}
                                >
                                  <div className="pd-embedded-bar">
                                    <span>
                                      {t(
                                        "Placement Lab nhúng trực tiếp",
                                        "Embedded Placement Lab",
                                      )}
                                    </span>
                                    <a href="#/physical/placement">
                                      {t("Mở trang riêng", "Open full view")}
                                    </a>
                                  </div>
                                  <EmbeddedPlacementLab
                                    key={`${lesson.id}-${presetId}`}
                                    lang={lang}
                                    initialPreset={presetId}
                                  />
                                </div>
                              );
                            }
                            if (part.trim().length === 0) return null;
                            return (
                              <div key={`${lesson.id}-part-${partIdx}`}>
                                <Markdown
                                  components={{
                                    pre: CodeBlock,
                                    blockquote: ({ children }) => (
                                      <LessonAnswer lang={lang}>{children}</LessonAnswer>
                                    ),
                                  }}
                                >
                                  {part}
                                </Markdown>
                              </div>
                            );
                          })}
                        {lessonIndex === 0 && (
                          <table>
                            <caption>
                              {t(
                                "Trọng số bit (8 bit)",
                                "Bit weights (8 bits)",
                              )}
                            </caption>
                            <tbody>
                              <tr>
                                {[128, 64, 32, 16, 8, 4, 2, 1].map((n) => (
                                  <td key={n}>{n}</td>
                                ))}
                              </tr>
                            </tbody>
                          </table>
                        )}
                        <div className="lesson-navigation">
                          <progress
                            aria-label={t(
                              "Tiến độ module",
                              "Module progress",
                            )}
                            max={
                              curriculum.lessons.filter(
                                (l) => l.module === lesson.module,
                              ).length
                            }
                            value={
                              done.filter(
                                (i) =>
                                  curriculum.lessons[i]?.module ===
                                  lesson.module,
                              ).length
                            }
                          />
                          <button
                            type="button"
                            disabled={lessonIndex === 0}
                            onClick={() => openLesson(lessonIndex - 1)}
                          >
                            {t("Trước", "Previous")}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDone((old) =>
                                Array.from(new Set([...old, lessonIndex])),
                              )
                            }
                          >
                            {done.includes(lessonIndex) ? "✓ " : ""}
                            {t("Đã học xong", "Mark complete")}
                          </button>
                          <button
                            type="button"
                            disabled={
                              lessonIndex === curriculum.lessons.length - 1
                            }
                            onClick={() => openLesson(lessonIndex + 1)}
                          >
                            {t("Sau", "Next")}
                          </button>
                        </div>
                      </article>
                      <button
                        type="button"
                        className="secondary-button full"
                        disabled={busy}
                        onClick={() => {
                          const exampleExercise = exercises.find(
                            (e) => e.id === lesson.exerciseIds[0],
                          );
                          if (exampleExercise) {
                            setDesign(exampleExercise.solution);
                            setTb(exampleExercise.testbench);
                            setEditorTab("design");
                            setVcd("");
                            setNetlist(null);
                            setSvg("");
                            setError("");
                            setStatus("");
                            setLog("");
                            setEditorVisible(true);
                            setMobilePractice(true);
                            setTimeout(() => {
                              document
                                .querySelector(".workbench")
                                ?.scrollIntoView({ behavior: "auto", block: "start" });
                            }, 0);
                          }
                        }}
                      >
                        {t("Mở ví dụ chạy được", "Load a working example")}
                      </button>
                      <a
                        className="primary-button full"
                        href={`#/exercises/${
                          lesson.exerciseIds[0] || exercises[0].id
                        }`}
                        onClick={(e) => {
                          if (isUnmodifiedLeftClick(e)) {
                            e.preventDefault();
                            loadExercise(lesson.exerciseIds[0] || exercises[0].id);
                          }
                        }}
                      >
                        {t("Thực hành chủ đề này", "Practice this topic")}
                        <ChevronRight size={16} aria-hidden="true" />
                      </a>
                    </>
                  ) : (
                    <>
                      <span className="eyebrow">WORKBENCH</span>
                      <h2>
                        {t(
                          "Ý tưởng thành mạch.",
                          "Turn an idea into a circuit.",
                        )}
                      </h2>
                      <p>
                        {t(
                          'Sửa thiết kế và testbench, sau đó chạy mô phỏng. Dùng $dumpfile("dump.vcd") và $dumpvars để tạo waveform.',
                          'Edit the design and testbench, then simulate. Use $dumpfile("dump.vcd") and $dumpvars to capture waveforms.',
                        )}
                      </p>
                      <label className="field-label" htmlFor="example">
                        {t("Bắt đầu từ mạch mẫu", "Start from an example")}
                      </label>
                      <select
                        id="example"
                        value={selectedExample}
                        disabled={busy}
                        onChange={(e) => {
                          const id = e.target.value;
                          const item = examples.find((x) => x.id === id);
                          if (item) {
                            setSelectedExample(id);
                            setDesign(item.design);
                            setTb(item.testbench);
                            setEditorTab("design");
                            setVcd("");
                            setNetlist(null);
                            setSvg("");
                            setError("");
                            setStatus("");
                            setLog("");
                            setEditorVisible(true);
                          }
                        }}
                      >
                        <option value="" disabled>
                          {t("Chọn mạch mẫu", "Choose an example")}
                        </option>
                        {examples.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.title[lang]}
                          </option>
                        ))}
                      </select>
                      <div className="hint-box">
                        <h3>{t("Đọc kết quả", "Read the results")}</h3>
                        <p>
                          {t(
                            "Waveform biểu diễn tín hiệu theo thời gian. Synthesis chuyển RTL thành mạng cell logic. Số cell là kết quả tổng hợp tổng quát, chưa phải diện tích silicon.",
                            "Waveforms show signals over time. Synthesis transforms RTL into logic cells. Generic cell counts do not estimate silicon area.",
                          )}
                        </p>
                      </div>
                    </>
                  )}
                </section>

                <section className="workbench panel">
                  <div className="editor-toolbar">
                    <div className="tabs">
                      <button
                        type="button"
                        className={editorTab === "design" ? "selected" : ""}
                        onClick={() => setEditorTab("design")}
                      >
                        design.sv
                      </button>
                      {view !== "exercises" && (
                        <button
                          type="button"
                          className={editorTab === "tb" ? "selected" : ""}
                          onClick={() => setEditorTab("tb")}
                        >
                          testbench.sv
                        </button>
                      )}
                    </div>
                    <div className="editor-tools">
                      <button
                        type="button"
                        className="icon-button"
                        onClick={share}
                        aria-label={t("Chia sẻ code", "Share code")}
                      >
                        <Share2 size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={busy}
                        onClick={() => {
                          if (view === "exercises") {
                            setExerciseDrafts((prev) => {
                              const next = { ...prev };
                              delete next[exerciseId];
                              return next;
                            });
                          } else {
                            setSelectedExample("");
                            setDesign(initial.design);
                            setTb(initial.testbench);
                          }
                          setEditorTab("design");
                          setVcd("");
                          setNetlist(null);
                          setSvg("");
                          setError("");
                          setStatus("");
                          setLog("");
                        }}
                        aria-label={t("Khôi phục code mẫu", "Reset code")}
                      >
                        <RotateCcw size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div ref={editorContainer}>
                    {showEditor ? (
                      <Editor
                        value={editorTab === "design" ? activeDesign : tb}
                        onChange={
                          editorTab === "design" ? updateActiveDesign : setTb
                        }
                        label={
                          editorTab === "design"
                            ? "Verilog design editor"
                            : "Verilog testbench editor"
                        }
                        dark={dark}
                        errorLine={
                          Number(error.match(/(?:\.sv|\.v):(\d+)/)?.[1]) ||
                          undefined
                        }
                      />
                    ) : (
                      <div className="editor-loading">
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => setEditorVisible(true)}
                        >
                          {t("Mở trình soạn thảo", "Open code editor")}
                        </button>
                      </div>
                    )}
                  </div>
                  {lint.length > 0 && (
                    <div className="lint-message">{lint.join(" ")}</div>
                  )}
                  <div className="run-toolbar">
                    <span className="language-label">SystemVerilog 2012</span>
                    <div>
                      {busy ? (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => {
                            stop();
                            setStatus(t("Đã dừng", "Stopped"));
                          }}
                        >
                          {t("Dừng", "Stop")}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="secondary-button"
                            title={t(
                              "Tổng hợp RTL thành các cell logic",
                              "Synthesize RTL into logic cells",
                            )}
                            onClick={() => run("synthesize")}
                          >
                            <Layers size={15} aria-hidden="true" />
                            {t("Tổng hợp · Synthesize", "Synthesize")}
                          </button>
                          <button
                            type="button"
                            className="primary-button"
                            title={t(
                              "Chạy testbench và xem tín hiệu · Ctrl+Enter",
                              "Run testbench and inspect signals · Ctrl+Enter",
                            )}
                            onClick={() => run("simulate")}
                          >
                            <Play size={15} aria-hidden="true" />
                            {t("Mô phỏng · Simulate", "Simulate")}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="result-tabs tabs">
                    <button
                      type="button"
                      title={t(
                        "Waveform: tín hiệu thay đổi theo thời gian",
                        "Waveform: signals over time",
                      )}
                      className={resultTab === "wave" ? "selected" : ""}
                      onClick={() => setResultTab("wave")}
                    >
                      Waveform
                    </button>
                    <button
                      type="button"
                      title={t(
                        "Sơ đồ các cell sau tổng hợp RTL",
                        "Logic cells after RTL synthesis",
                      )}
                      className={resultTab === "circuit" ? "selected" : ""}
                      onClick={() => setResultTab("circuit")}
                    >
                      {t("Sơ đồ mạch", "Circuit")}
                    </button>
                    <button
                      type="button"
                      title={t(
                        "Netlist: danh sách cell và kết nối",
                        "Netlist: cells and connections",
                      )}
                      className={resultTab === "netlist" ? "selected" : ""}
                      onClick={() => setResultTab("netlist")}
                    >
                      Netlist
                    </button>
                    <button
                      type="button"
                      title={t(
                        "Log: thông báo chi tiết của công cụ",
                        "Log: detailed engine messages",
                      )}
                      className={resultTab === "log" ? "selected" : ""}
                      onClick={() => setResultTab("log")}
                    >
                      <Terminal size={13} aria-hidden="true" /> Log
                    </button>
                  </div>
                  <div
                    className="run-status"
                    role="status"
                    aria-live="polite"
                  >
                    {busy && (
                      <span className="loading-skeleton" aria-hidden="true" />
                    )}
                    {status}
                  </div>
                  {error && (
                    <div role="alert" className="error-box">
                      <strong>
                        {t("Chưa chạy được thiết kế", "Unable to run design")}
                      </strong>
                      <p>
                        {t(
                          "Kiểm tra dòng được báo lỗi, dấu chấm phẩy và cặp begin/end. Sửa lỗi đầu tiên rồi chạy lại.",
                          "Check the reported line, semicolons and begin/end pairs. Fix the first error and run again.",
                        )}
                      </p>
                      {error}
                      <p>
                        {t(
                          "Kiểm tra tên module, cổng kết nối và cú pháp tại dòng báo lỗi.",
                          "Check module names, port connections and syntax at the reported line.",
                        )}
                      </p>
                    </div>
                  )}
                  <div className="result-body">
                    {resultTab === "wave" &&
                      (waveform ? (
                        <>
                          <div className="wave-meta">
                            {waveform.timescale} · {waveform.endTime} ticks{" "}
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => {
                                const link = document.createElement("a");
                                link.href = URL.createObjectURL(
                                  new Blob([vcd], { type: "text/plain" }),
                                );
                                link.download = "dump.vcd";
                                link.click();
                                setTimeout(
                                  () => URL.revokeObjectURL(link.href),
                                  1000,
                                );
                              }}
                            >
                              ↓ VCD
                            </button>
                          </div>
                          <div className="wave-scroll">
                            <svg
                              viewBox={`0 0 760 ${waveform.signals.slice(0, 24).length * 38 + 30}`}
                              role="img"
                              aria-label="Simulation waveform"
                            >
                              <g className="wave-grid">
                                {[0, 1, 2, 3, 4, 5].map((i) => (
                                  <g key={i}>
                                    <line
                                      x1={170 + i * 112}
                                      x2={170 + i * 112}
                                      y1="20"
                                      y2="100%"
                                    />
                                    <text x={170 + i * 112} y="12">
                                      {Math.round((waveform.endTime * i) / 5)}
                                    </text>
                                  </g>
                                ))}
                              </g>
                              {waveform.signals
                                .slice(0, 24)
                                .map((signal, index) => (
                                  <g
                                    key={signal.name + "-" + index}
                                    transform={`translate(0,${index * 38 + 30})`}
                                  >
                                    <text
                                      x="8"
                                      y="17"
                                      className="signal-name"
                                    >
                                      {signal.name.slice(-23)}
                                    </text>
                                    {signal.changes
                                      .slice(0, 2000)
                                      .map((change, i) => {
                                        const x =
                                          170 +
                                          (change.time /
                                            Math.max(waveform.endTime, 1)) *
                                            560;
                                        const end =
                                          170 +
                                          ((signal.changes[i + 1]?.time ??
                                            waveform.endTime) /
                                            Math.max(waveform.endTime, 1)) *
                                            560;
                                        const y =
                                          change.value === "1" ? 3 : 23;
                                        return signal.width === 1 ? (
                                          <path
                                            key={i}
                                            className={
                                              /[xz]/i.test(change.value)
                                                ? "wave-unknown"
                                                : "wave-line"
                                            }
                                            d={`M${x},${i ? (signal.changes[i - 1].value === "1" ? 3 : 23) : y} V${y} H${end}`}
                                          />
                                        ) : (
                                          <g key={i}>
                                            <path
                                              className="wave-line"
                                              d={`M${x},13 l4,-10 H${Math.max(x + 4, end - 4)} l4,10 l-4,10 H${x + 4} Z`}
                                            />
                                            {end - x > 24 && (
                                              <text
                                                x={x + 7}
                                                y="17"
                                                className="bus-value"
                                              >
                                                {/[xz]/i.test(change.value)
                                                  ? change.value
                                                  : parseInt(
                                                      change.value,
                                                      2,
                                                    ).toString(16)}
                                              </text>
                                            )}
                                          </g>
                                        );
                                      })}
                                  </g>
                                ))}
                            </svg>
                          </div>
                        </>
                      ) : (
                        <div className="empty-state">
                          <TimingDiagram />
                          <h3>
                            {t(
                              "Mạch của bạn sẽ hoạt động thế nào?",
                              "How will your circuit behave?",
                            )}
                          </h3>
                          <p>
                            {t(
                              "1. Chọn mạch mẫu → 2. Viết hoặc sửa code → 3. Bấm Mô phỏng (Ctrl+Enter).",
                              "1. Choose an example → 2. Edit code → 3. Simulate (Ctrl+Enter).",
                            )}
                          </p>
                        </div>
                      ))}
                    {resultTab === "circuit" &&
                      (netlist ? (
                        <>
                          <div className="cell-stats">
                            <strong>{cells.length} cells</strong>
                            {Object.entries(cellCounts).map(([name, count]) => (
                              <span key={name}>
                                {name} × {count}
                              </span>
                            ))}
                          </div>
                          {svg ? (
                            <iframe
                              className="schematic"
                              title={t(
                                "Sơ đồ mạch tổng hợp",
                                "Synthesized circuit schematic",
                              )}
                              sandbox=""
                              srcDoc={`<!doctype html><html><body style="margin:0;padding:16px;background:white">${svg}</body></html>`}
                            />
                          ) : (
                            <p>{t("Đang vẽ sơ đồ…", "Drawing circuit…")}</p>
                          )}
                        </>
                      ) : (
                        <div className="empty-state">
                          <Layers aria-hidden="true" />
                          <p>
                            {t(
                              "Bấm Synthesize để xem sơ đồ và thống kê cell.",
                              "Press Synthesize to view the circuit and cell statistics.",
                            )}
                          </p>
                        </div>
                      ))}
                    {resultTab === "netlist" && (
                      <pre>
                        {netlist
                          ? JSON.stringify(netlist, null, 2)
                          : t("Chưa có netlist.", "No netlist yet.")}
                      </pre>
                    )}
                    {resultTab === "log" && (
                      <pre>
                        {log ||
                          t(
                            "Log công cụ sẽ xuất hiện ở đây.",
                            "Engine logs will appear here.",
                          )}
                      </pre>
                    )}
                  </div>
                </section>
              </div>
            </section>
          )}

          {view === "examples" && (
            <ExamplesView
              examples={examples}
              lang={lang}
              onOpenExample={(e) => {
                setSelectedExample(e.id);
                setDesign(e.design);
                setTb(e.testbench);
                setEditorTab("design");
                setVcd("");
                setNetlist(null);
                setSvg("");
                setError("");
                setStatus("");
                setLog("");
                setEditorVisible(true);
                window.location.hash = "#/lab";
              }}
            />
          )}

          {view === "resources" && <ResourcesView lang={lang} />}

          {view === "credits" && <CreditsView lang={lang} />}

          <AppFooter lang={lang} />
        </main>
      </div>
    </div>
  );
}
