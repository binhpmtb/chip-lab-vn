"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Plus, RotateCw, Share2, Trash2 } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { PHYSICAL_LABS } from "@/lib/physical/labs";
import { generateGridDesign } from "@/lib/physical/generators";
import {
  checkMacros,
  computeFloorplan,
  snapPinsToEdge,
  type DieEdge,
  type IoPinInput,
  type Macro,
} from "@/lib/physical/floorplan";
import {
  PHYSICAL_PROGRESS_KEY,
  gradeFloorplan,
  readPhysicalProgress,
  serializePhysicalProgress,
} from "@/lib/physical/grade";
import {
  decodeFloorplanState,
  encodeFloorplanState,
  extractFloorplanStateFromHash,
} from "@/lib/physical/floorplanState";
import { netlistToDesign, type YosysNetlist } from "@/lib/physical/netlistToDesign";
import type { Design } from "@/lib/physical/types";
import LabShell from "./LabShell";
import FloorplanCanvas from "./FloorplanCanvas";

const spec = PHYSICAL_LABS.find((item) => item.id === "floorplan")!;

const SITE_W = 1;
const ROW_H = 4;

const CELL_PRESETS: ReadonlyArray<{ count: number; rows: number; cols: number }> = [
  { count: 12, rows: 3, cols: 4 },
  { count: 24, rows: 4, cols: 6 },
  { count: 48, rows: 6, cols: 8 },
  { count: 72, rows: 6, cols: 12 },
  { count: 96, rows: 8, cols: 12 },
  { count: 144, rows: 12, cols: 12 },
];

const DEFAULT_PINS: ReadonlyArray<IoPinInput> = [
  { id: "clk", name: "clk", x: 0, y: 20, edge: "left" },
  { id: "rst", name: "rst", x: 0, y: 10, edge: "left" },
  { id: "in", name: "in", x: 20, y: 0, edge: "bottom" },
  { id: "out", name: "out", x: 100, y: 20, edge: "right" },
];

type DesignSource = "generated" | "user";

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export default function FloorplanLab({
  lang,
  embedded = false,
}: {
  lang: Lang;
  embedded?: boolean;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  const [source, setSource] = useState<DesignSource>("generated");
  const [cellCount, setCellCount] = useState<number>(24);
  const [utilization, setUtilization] = useState<number>(0.6);
  const [aspectRatio, setAspectRatio] = useState<number>(1.0);
  const [margin, setMargin] = useState<number>(8);
  const [showRows, setShowRows] = useState<boolean>(true);
  const [showPower, setShowPower] = useState<boolean>(false);

  // Macro controls state
  const [macros, setMacros] = useState<Macro[]>([]);
  const [selectedMacroId, setSelectedMacroId] = useState<string | null>(null);
  const [newMacroW, setNewMacroW] = useState<number>(8);
  const [newMacroH, setNewMacroH] = useState<number>(8);
  const [newMacroHalo, setNewMacroHalo] = useState<number>(2);

  // I/O Pins state
  const [rawPins, setRawPins] = useState<IoPinInput[]>(() => [...DEFAULT_PINS]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  // User RTL source & Yosys worker state
  const [savedCode, setSavedCode] = useState<string>("");
  const [userDesign, setUserDesign] = useState<Design | null>(null);
  const [synthBusy, setSynthBusy] = useState<boolean>(false);
  const [synthStatus, setSynthStatus] = useState<string>("");
  const [synthError, setSynthError] = useState<string>("");

  // Share & progress state
  const [shareFeedback, setShareFeedback] = useState<string>("");
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopWorker = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setSynthBusy(false);
  }, []);

  useEffect(() => {
    return () => stopWorker();
  }, [stopWorker]);

  const readSavedCode = useCallback(() => {
    try {
      const code = localStorage.getItem("chiplab-design") ?? "";
      setSavedCode(code);
      return code;
    } catch {
      setSavedCode("");
      return "";
    }
  }, []);

  const runUserSynthesis = useCallback(
    (codeOverride?: string) => {
      const targetCode = codeOverride ?? readSavedCode();
      setSynthError("");

      if (!targetCode.trim()) {
        setUserDesign(null);
        setSynthStatus("");
        setSynthError(
          t(
            'Chưa có thiết kế lưu trong Playground (localStorage "chiplab-design"). Hãy mở Playground viết mạch rồi quay lại.',
            'No saved design found in Playground (localStorage "chiplab-design"). Open Playground first to save your RTL.',
          ),
        );
        return;
      }

      stopWorker();
      setSynthBusy(true);
      setSynthStatus(t("Đang tải Yosys WASM…", "Loading Yosys WASM…"));

      const worker = new Worker("/engine/worker.js", { type: "module" });
      workerRef.current = worker;

      timerRef.current = setTimeout(() => {
        stopWorker();
        setSynthStatus("");
        setSynthError(
          t(
            "Tổng hợp quá 90 giây nên đã dừng.",
            "Synthesis stopped after 90 seconds.",
          ),
        );
      }, 90000);

      worker.onerror = (event) => {
        stopWorker();
        setSynthStatus("");
        setSynthError(event.message || "Worker error");
      };

      worker.onmessage = (event) => {
        const data = event.data;
        if (data.type === "progress") {
          setSynthStatus(data.message);
          return;
        }
        stopWorker();
        setSynthStatus("");
        if (data.type === "error") {
          setSynthError(
            data.message || t("Không tổng hợp được code.", "Unable to synthesize code."),
          );
          return;
        }
        if (data.netlist) {
          const converted = netlistToDesign(data.netlist as YosysNetlist);
          setUserDesign(converted);
          setSynthStatus(
            t(
              `Đã tổng hợp ${converted.cells.length} cell từ "${converted.name}".`,
              `Synthesized ${converted.cells.length} cells from "${converted.name}".`,
            ),
          );
        }
      };

      worker.postMessage({
        action: "synthesize",
        design: targetCode,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readSavedCode, stopWorker, lang],
  );

  const applyStateFromHash = useCallback(
    (codeOverride?: string) => {
      const token = extractFloorplanStateFromHash(window.location.hash);
      if (!token) return;
      const decoded = decodeFloorplanState(token);
      if (!decoded) return;
      if (decoded.source) setSource(decoded.source);
      if (decoded.cellCount) setCellCount(decoded.cellCount);
      if (typeof decoded.utilization === "number")
        setUtilization(decoded.utilization);
      if (typeof decoded.aspectRatio === "number")
        setAspectRatio(decoded.aspectRatio);
      if (typeof decoded.margin === "number") setMargin(decoded.margin);
      if (typeof decoded.showRows === "boolean") setShowRows(decoded.showRows);
      if (typeof decoded.showPower === "boolean")
        setShowPower(decoded.showPower);
      if (decoded.macros) {
        setMacros(decoded.macros);
        setSelectedMacroId(decoded.macros[0]?.id ?? null);
      }
      if (decoded.pins && decoded.pins.length > 0) {
        setRawPins(decoded.pins);
      }
      const code = codeOverride ?? readSavedCode();
      if (decoded.source === "user" && code.trim()) {
        runUserSynthesis(code);
      }
    },
    [readSavedCode, runUserSynthesis],
  );

  // Hydrate saved progress, Playground code, and optional shared hash state
  useEffect(() => {
    try {
      setCompletedChallenges(
        readPhysicalProgress(localStorage.getItem(PHYSICAL_PROGRESS_KEY)),
      );
    } catch {
      setCompletedChallenges([]);
    }

    const code = readSavedCode();
    applyStateFromHash(code);
    setHydrated(true);

    const onHashChange = () => applyStateFromHash();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const generatedDesign = useMemo(() => {
    const preset =
      CELL_PRESETS.find((p) => p.count === cellCount) ?? CELL_PRESETS[1];
    return generateGridDesign({
      rows: preset.rows,
      cols: preset.cols,
      seed: 42,
      locality: 0.8,
    });
  }, [cellCount]);

  const activeDesign =
    source === "user" && userDesign ? userDesign : generatedDesign;

  const totalCellArea = useMemo(() => {
    const area = activeDesign.cells.reduce(
      (sum, c) => sum + c.width * SITE_W * c.height * ROW_H,
      0,
    );
    return Math.max(area, SITE_W * ROW_H);
  }, [activeDesign]);

  const floorplan = useMemo(
    () =>
      computeFloorplan({
        totalCellArea,
        utilization,
        aspectRatio,
        margin,
        siteW: SITE_W,
        rowH: ROW_H,
      }),
    [totalCellArea, utilization, aspectRatio, margin],
  );

  const snappedPins = useMemo(
    () => snapPinsToEdge(rawPins, floorplan.die),
    [rawPins, floorplan.die],
  );

  const macroViolations = useMemo(
    () => checkMacros(floorplan.core, macros),
    [floorplan.core, macros],
  );

  const gradeResult = useMemo(
    () =>
      gradeFloorplan(
        {
          achievedUtilization: floorplan.achievedUtilization,
          violations: macroViolations,
        },
        lang,
      ),
    [floorplan.achievedUtilization, macroViolations, lang],
  );

  // Persist challenge completion safely
  useEffect(() => {
    if (!hydrated || !gradeResult.passed) return;
    setCompletedChallenges((prev) => {
      if (prev.includes("floorplan")) return prev;
      const next = [...prev, "floorplan"];
      try {
        localStorage.setItem(
          PHYSICAL_PROGRESS_KEY,
          serializePhysicalProgress(next),
        );
      } catch {}
      return next;
    });
  }, [hydrated, gradeResult.passed]);

  // Sync state to URL hash cleanly for sharing without triggering hashchange reload
  useEffect(() => {
    if (!hydrated) return;
    if (!window.location.hash.startsWith("#/physical/floorplan")) return;
    const token = encodeFloorplanState({
      source,
      cellCount,
      utilization,
      aspectRatio,
      margin,
      showRows,
      showPower,
      macros,
      pins: snappedPins,
    });
    const targetHash = `#/physical/floorplan?s=${token}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, "", targetHash);
    }
  }, [
    hydrated,
    source,
    cellCount,
    utilization,
    aspectRatio,
    margin,
    showRows,
    showPower,
    macros,
    snappedPins,
  ]);

  const handleSelectSource = (next: DesignSource) => {
    setSource(next);
    if (next === "user") {
      const code = readSavedCode();
      if (!userDesign && code.trim()) {
        runUserSynthesis(code);
      } else if (!code.trim()) {
        setSynthError(
          t(
            'Chưa có code lưu trong localStorage "chiplab-design". Hãy viết RTL ở Playground trước.',
            'No code found in localStorage "chiplab-design". Save RTL in Playground first.',
          ),
        );
      }
    } else {
      setSynthError("");
    }
  };

  const handleAddMacro = () => {
    const w = Math.round(clampNumber(newMacroW, 2, 64));
    const h = Math.round(clampNumber(newMacroH, 2, 64));
    const halo = Math.round(clampNumber(newMacroHalo, 0, 16));

    const usedNums = macros
      .map((m) => Number(m.id.replace(/^M/, "")))
      .filter((n) => Number.isInteger(n) && n > 0);
    const nextNum = usedNums.length > 0 ? Math.max(...usedNums) + 1 : 1;
    const id = `M${nextNum}`;

    const offsetStep = ((nextNum - 1) % 4) * 3;
    const x = Math.round(
      clampNumber(
        floorplan.core.x + 2 + offsetStep,
        0,
        Math.max(0, floorplan.die.width - w),
      ),
    );
    const y = Math.round(
      clampNumber(
        floorplan.core.y + 2 + offsetStep,
        0,
        Math.max(0, floorplan.die.height - h),
      ),
    );

    const added: Macro = { id, x, y, w, h, halo };
    setMacros((prev) => [...prev, added]);
    setSelectedMacroId(id);
  };

  const handleMoveMacro = useCallback(
    (id: string, x: number, y: number) => {
      setMacros((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                x: Math.round(clampNumber(x, -20, floorplan.die.width + 20)),
                y: Math.round(clampNumber(y, -20, floorplan.die.height + 20)),
              }
            : m,
        ),
      );
    },
    [floorplan.die.width, floorplan.die.height],
  );

  const handleRotateMacro = useCallback((id: string) => {
    setMacros((prev) =>
      prev.map((m) => (m.id === id ? { ...m, w: m.h, h: m.w } : m)),
    );
  }, []);

  const handleUpdateSelectedHalo = (haloVal: number) => {
    if (!selectedMacroId) return;
    const cleanHalo = Math.round(clampNumber(haloVal, 0, 16));
    setMacros((prev) =>
      prev.map((m) =>
        m.id === selectedMacroId ? { ...m, halo: cleanHalo } : m,
      ),
    );
  };

  const handleDeleteSelectedMacro = () => {
    if (!selectedMacroId) return;
    setMacros((prev) => {
      const next = prev.filter((m) => m.id !== selectedMacroId);
      setSelectedMacroId(next[0]?.id ?? null);
      return next;
    });
  };

  const handleMovePin = useCallback(
    (id: string, x: number, y: number, edge?: DieEdge) => {
      setRawPins((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const snapped = snapPinsToEdge(
            [{ id: p.id, name: p.name, x, y, ...(edge ? { edge } : {}) }],
            floorplan.die,
          )[0];
          return snapped;
        }),
      );
    },
    [floorplan.die],
  );

  const handleCopyShareUrl = async () => {
    try {
      const token = encodeFloorplanState({
        source,
        cellCount,
        utilization,
        aspectRatio,
        margin,
        showRows,
        showPower,
        macros,
        pins: snappedPins,
      });
      const url = `${window.location.origin}/#/physical/floorplan?s=${token}`;
      await navigator.clipboard.writeText(url);
      setShareFeedback(
        t("Đã sao chép link cấu hình Floorplan.", "Floorplan link copied."),
      );
    } catch {
      setShareFeedback(
        t(
          "Không truy cập được clipboard — hãy sao chép trực tiếp từ thanh địa chỉ.",
          "Clipboard unavailable — copy the URL directly from the address bar.",
        ),
      );
    }
  };

  const selectedMacro = macros.find((m) => m.id === selectedMacroId) ?? null;

  return (
    <LabShell
      lang={lang}
      index={spec.index}
      title={spec.title[lang]}
      summary={spec.summary[lang]}
      embedded={embedded}
      controls={
        <div className="pd-fp-controls">
          <div className="pd-control-group">
            <span className="pd-control-label">
              {t("Nguồn thiết kế", "Design source")}
            </span>
            <div
              className="pd-source-toggle"
              role="group"
              aria-label={t("Chọn nguồn thiết kế", "Choose design source")}
            >
              <button
                type="button"
                className={
                  source === "generated" ? "pd-toggle-btn active" : "pd-toggle-btn"
                }
                aria-pressed={source === "generated"}
                onClick={() => handleSelectSource("generated")}
              >
                {t("Mạch sinh sẵn", "Generated circuit")}
              </button>
              <button
                type="button"
                className={
                  source === "user" ? "pd-toggle-btn active" : "pd-toggle-btn"
                }
                aria-pressed={source === "user"}
                onClick={() => handleSelectSource("user")}
              >
                {t("Từ code của tôi", "From my code")}
              </button>
            </div>
          </div>

          {source === "generated" ? (
            <div className="pd-control">
              <label htmlFor="pd-fp-cell-count">
                {t("Số cell mẫu", "Sample cell count")}
              </label>
              <select
                id="pd-fp-cell-count"
                value={cellCount}
                onChange={(e) => setCellCount(Number(e.target.value))}
              >
                {CELL_PRESETS.map((preset) => (
                  <option key={preset.count} value={preset.count}>
                    {preset.count} cells ({preset.rows}×{preset.cols})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="pd-user-source-box">
              <div className="pd-user-source-actions">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={synthBusy}
                  onClick={() => runUserSynthesis()}
                >
                  {synthBusy
                    ? t("Đang tổng hợp…", "Synthesizing…")
                    : t("Tổng hợp lại từ Playground", "Re-synthesize from Playground")}
                </button>
              </div>
              {synthStatus && (
                <p className="pd-synth-status" role="status" aria-live="polite">
                  {synthStatus}
                </p>
              )}
              {synthError && (
                <div className="pd-synth-error" role="alert">
                  <p>{synthError}</p>
                  {!savedCode.trim() && (
                    <a href="#/lab" className="pd-inline-link">
                      {t("Mở Playground →", "Open Playground →")}
                    </a>
                  )}
                </div>
              )}
              {userDesign && userDesign.warnings.length > 0 && (
                <p className="pd-synth-warning">
                  {t(
                    `Cảnh báo ánh xạ (${userDesign.warnings.length}): ${userDesign.warnings[0]}`,
                    `Mapping warnings (${userDesign.warnings.length}): ${userDesign.warnings[0]}`,
                  )}
                </p>
              )}
            </div>
          )}

          <div className="pd-control">
            <div className="pd-control-head">
              <label htmlFor="pd-fp-util-range">
                {t("Mật độ mục tiêu (Utilization)", "Target utilization")}
              </label>
              <input
                id="pd-fp-util-num"
                type="number"
                min={0.2}
                max={0.9}
                step={0.05}
                value={utilization}
                aria-label={t("Giá trị utilization", "Utilization value")}
                onChange={(e) =>
                  setUtilization(
                    Number(clampNumber(Number(e.target.value), 0.2, 0.9).toFixed(2)),
                  )
                }
              />
            </div>
            <input
              id="pd-fp-util-range"
              type="range"
              min={0.2}
              max={0.9}
              step={0.05}
              value={utilization}
              onChange={(e) => setUtilization(Number(e.target.value))}
            />
          </div>

          <div className="pd-control">
            <div className="pd-control-head">
              <label htmlFor="pd-fp-ar-range">
                {t("Tỷ lệ khung (Aspect ratio W/H)", "Aspect ratio (W/H)")}
              </label>
              <input
                id="pd-fp-ar-num"
                type="number"
                min={0.5}
                max={2.0}
                step={0.1}
                value={aspectRatio}
                aria-label={t("Giá trị aspect ratio", "Aspect ratio value")}
                onChange={(e) =>
                  setAspectRatio(
                    Number(clampNumber(Number(e.target.value), 0.5, 2.0).toFixed(1)),
                  )
                }
              />
            </div>
            <input
              id="pd-fp-ar-range"
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={aspectRatio}
              onChange={(e) => setAspectRatio(Number(e.target.value))}
            />
          </div>

          <div className="pd-control">
            <div className="pd-control-head">
              <label htmlFor="pd-fp-margin-range">
                {t("Khoảng lề die (Margin)", "Die margin")}
              </label>
              <input
                id="pd-fp-margin-num"
                type="number"
                min={0}
                max={24}
                step={1}
                value={margin}
                aria-label={t("Giá trị margin", "Margin value")}
                onChange={(e) =>
                  setMargin(Math.round(clampNumber(Number(e.target.value), 0, 24)))
                }
              />
            </div>
            <input
              id="pd-fp-margin-range"
              type="range"
              min={0}
              max={24}
              step={1}
              value={margin}
              onChange={(e) => setMargin(Number(e.target.value))}
            />
          </div>

          <div className="pd-control-group">
            <label className="pd-checkbox-row" htmlFor="pd-fp-show-rows">
              <input
                id="pd-fp-show-rows"
                type="checkbox"
                checked={showRows}
                onChange={(e) => setShowRows(e.target.checked)}
              />
              <span>{t("Hiển thị hàng standard cell", "Show standard-cell rows")}</span>
            </label>

            <label className="pd-checkbox-row" htmlFor="pd-fp-show-power">
              <input
                id="pd-fp-show-power"
                type="checkbox"
                checked={showPower}
                onChange={(e) => setShowPower(e.target.checked)}
              />
              <span>
                {t(
                  "Hiển thị lớp nguồn (rings / stripes)",
                  "Show conceptual power grid (rings / stripes)",
                )}
              </span>
            </label>
            {showPower && (
              <p className="pd-inline-note">
                {t(
                  "Ghi chú: Đây là sơ đồ khái niệm vòng & sọc nguồn VDD/VSS, không mô phỏng điện trở lưới nguồn hay IR-drop.",
                  "Note: Conceptual VDD/VSS ring & stripe overlay only — no IR-drop or EM simulation.",
                )}
              </p>
            )}
          </div>

          {/* Macro builder & editor */}
          <div className="pd-macro-box">
            <span className="pd-control-label">
              {t("Khối Macro (SRAM / IP)", "Macro blocks (SRAM / IP)")}
            </span>
            <div className="pd-macro-inputs">
              <label className="pd-mini-field">
                <span>{t("Rộng", "W")}</span>
                <input
                  id="pd-macro-w"
                  type="number"
                  min={2}
                  max={64}
                  value={newMacroW}
                  onChange={(e) => setNewMacroW(Number(e.target.value))}
                />
              </label>
              <label className="pd-mini-field">
                <span>{t("Cao", "H")}</span>
                <input
                  id="pd-macro-h"
                  type="number"
                  min={2}
                  max={64}
                  value={newMacroH}
                  onChange={(e) => setNewMacroH(Number(e.target.value))}
                />
              </label>
              <label className="pd-mini-field">
                <span>Halo</span>
                <input
                  id="pd-macro-halo"
                  type="number"
                  min={0}
                  max={16}
                  value={newMacroHalo}
                  onChange={(e) => setNewMacroHalo(Number(e.target.value))}
                />
              </label>
            </div>
            <button
              type="button"
              id="pd-add-macro-btn"
              className="secondary-button pd-full-btn"
              onClick={handleAddMacro}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t("Thêm macro", "Add macro")}</span>
            </button>

            {selectedMacro && (
              <div className="pd-selected-macro">
                <div className="pd-selected-macro-head">
                  <strong>
                    {selectedMacro.id} ({selectedMacro.w}×{selectedMacro.h}) · (
                    {selectedMacro.x}, {selectedMacro.y})
                  </strong>
                </div>
                <div className="pd-control-head">
                  <label htmlFor="pd-selected-halo">
                    {t(`Halo của ${selectedMacro.id}`, `${selectedMacro.id} halo`)}
                  </label>
                  <input
                    id="pd-selected-halo"
                    type="number"
                    min={0}
                    max={16}
                    value={selectedMacro.halo}
                    onChange={(e) =>
                      handleUpdateSelectedHalo(Number(e.target.value))
                    }
                  />
                </div>
                <div className="pd-selected-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => handleRotateMacro(selectedMacro.id)}
                  >
                    <RotateCw size={15} aria-hidden="true" />
                    <span>{t("Xoay (R)", "Rotate (R)")}</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={handleDeleteSelectedMacro}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>{t("Xóa", "Remove")}</span>
                  </button>
                </div>
              </div>
            )}

            <p className="pd-inline-note">
              {t(
                "Chuột/cảm ứng: kéo macro hoặc chân I/O trên hình. Bàn phím: Tab chọn phần tử, Mũi tên dời 1 site, Shift+Mũi tên dời 5, R xoay macro.",
                "Pointer/touch: drag macros or I/O pins on canvas. Keyboard: Tab to focus, Arrow keys move 1 site, Shift+Arrow move 5, R rotates macro.",
              )}
            </p>
          </div>

          <div className="pd-share-box">
            <button
              type="button"
              id="pd-share-fp-btn"
              className="secondary-button pd-full-btn"
              onClick={handleCopyShareUrl}
            >
              <Share2 size={16} aria-hidden="true" />
              <span>{t("Chia sẻ cấu hình qua URL", "Copy shareable URL")}</span>
            </button>
            {shareFeedback && (
              <p className="pd-inline-note" role="status" aria-live="polite">
                {shareFeedback}
              </p>
            )}
          </div>
        </div>
      }
      metrics={
        <div className="pd-metrics-stack">
          {/* Challenge evaluation card */}
          <div
            className={
              gradeResult.passed
                ? "pd-challenge-box is-pass"
                : "pd-challenge-box is-pending"
            }
            role="status"
            aria-live="polite"
          >
            <div className="pd-challenge-head">
              <strong>
                {t(
                  "Thử thách: Utilization 60–70% & 0 vi phạm macro",
                  "Challenge: 60–70% utilization & 0 macro violations",
                )}
              </strong>
              <span className="pd-challenge-status">
                {gradeResult.passed ? (
                  <>
                    <Check size={15} aria-hidden="true" />
                    <span>{t("Đạt", "Passed")}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>{t("Chưa đạt", "Not yet")}</span>
                  </>
                )}
              </span>
            </div>

            {!gradeResult.passed && gradeResult.reasons.length > 0 && (
              <ul className="pd-challenge-reasons">
                {gradeResult.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}

            {completedChallenges.includes("floorplan") && (
              <p className="pd-progress-saved">
                {t(
                  "✓ Đã ghi nhận hoàn thành thử thách Floorplan trên thiết bị.",
                  "✓ Floorplan challenge completion saved on this device.",
                )}
              </p>
            )}
          </div>

          <div className="pd-table-wrap">
            <table className="pd-table">
              <thead>
                <tr>
                  <th>{t("Thông số", "Metric")}</th>
                  <th>{t("Giá trị", "Value")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{t("Thiết kế đang xét", "Active design")}</td>
                  <td>
                    {activeDesign.name} ({activeDesign.cells.length} cells)
                  </td>
                </tr>
                <tr>
                  <td>{t("Tổng diện tích cell", "Total cell area")}</td>
                  <td>
                    {totalCellArea} {t("đv²", "sq.u")}
                  </td>
                </tr>
                <tr>
                  <td>{t("Utilization thực tế", "Achieved utilization")}</td>
                  <td>{(floorplan.achievedUtilization * 100).toFixed(1)}%</td>
                </tr>
                <tr>
                  <td>{t("Kích thước Core (W × H)", "Core size (W × H)")}</td>
                  <td>
                    {floorplan.core.width} × {floorplan.core.height} ({floorplan.coreArea}{" "}
                    {t("đv²", "sq.u")})
                  </td>
                </tr>
                <tr>
                  <td>{t("Kích thước Die (W × H)", "Die size (W × H)")}</td>
                  <td>
                    {floorplan.die.width} × {floorplan.die.height} ({floorplan.dieArea}{" "}
                    {t("đv²", "sq.u")})
                  </td>
                </tr>
                <tr>
                  <td>{t("Số hàng standard cell", "Standard-cell rows")}</td>
                  <td>
                    {floorplan.rowCount} ({floorplan.siteCount} sites/
                    {t("hàng", "row")})
                  </td>
                </tr>
                <tr>
                  <td>{t("Macro / Chân I/O", "Macros / I/O pins")}</td>
                  <td>
                    {macros.length} macro · {snappedPins.length} pins
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Violations text summary */}
          <div className="pd-violations-panel">
            <h3>
              {t(
                `Kiểm tra vi phạm macro (${macroViolations.length})`,
                `Macro rule checks (${macroViolations.length})`,
              )}
            </h3>
            {macroViolations.length === 0 ? (
              <p className="pd-violation-clean">
                {macros.length === 0
                  ? t("Chưa đặt macro.", "No macros placed yet.")
                  : t(
                      "✓ Tất cả macro nằm gọn trong core và không chồng vùng halo.",
                      "✓ All macros are inside the core without halo overlaps.",
                    )}
              </p>
            ) : (
              <ul className="pd-violation-list">
                {macroViolations.map((v, idx) => (
                  <li key={`${v.type}-${v.macroId}-${v.otherMacroId ?? idx}`}>
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>
                      {v.type === "out-of-core"
                        ? t(
                            `Macro ${v.macroId} vượt ra ngoài biên core.`,
                            `Macro ${v.macroId} extends outside the core boundary.`,
                          )
                        : v.type === "overlap"
                          ? t(
                              `Macro ${v.macroId} và ${v.otherMacroId} chồng lấn (tính cả halo).`,
                              `Macros ${v.macroId} and ${v.otherMacroId} overlap (including halos).`,
                            )
                          : v.message}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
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
      <FloorplanCanvas
        lang={lang}
        floorplan={floorplan}
        showRows={showRows}
        showPower={showPower}
        siteW={SITE_W}
        rowH={ROW_H}
        macros={macros}
        violations={macroViolations}
        selectedMacroId={selectedMacroId}
        onSelectMacro={setSelectedMacroId}
        onMoveMacro={handleMoveMacro}
        onRotateMacro={handleRotateMacro}
        pins={snappedPins}
        selectedPinId={selectedPinId}
        onSelectPin={setSelectedPinId}
        onMovePin={handleMovePin}
      />
    </LabShell>
  );
}
