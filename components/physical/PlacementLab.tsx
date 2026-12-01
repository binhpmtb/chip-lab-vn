"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { computeFloorplan, snapPinsToEdge, type IoPinInput } from "@/lib/physical/floorplan";
import { generateGridDesign } from "@/lib/physical/generators";
import { hpwl, overlapArea } from "@/lib/physical/hpwl";
import { PHYSICAL_LABS } from "@/lib/physical/labs";
import { legalize } from "@/lib/physical/legalize";
import { netlistToDesign, type YosysNetlist } from "@/lib/physical/netlistToDesign";
import { placeAnneal } from "@/lib/physical/placeAnneal";
import { placeForce } from "@/lib/physical/placeForce";
import {
  PLACEMENT_PRESETS,
  computeDensityBins,
  computeNetBoundingBoxes,
  computeTimingProxySummary,
  type PlacementAlgorithmMode,
  type PlacementPresetId,
} from "@/lib/physical/placementLab";
import { placeRandom } from "@/lib/physical/placeRandom";
import { PLACEMENT_EXPORT_KEY } from "@/lib/physical/routingPresets";
import type { Design, Point } from "@/lib/physical/types";
import LabShell from "./LabShell";
import PlacementCanvas from "./PlacementCanvas";

const spec = PHYSICAL_LABS.find((item) => item.id === "placement")!;

const SITE_W = 1;
const ROW_H = 4;

const CELL_PRESETS: ReadonlyArray<{ count: number; rows: number; cols: number }> = [
  { count: 24, rows: 4, cols: 6 },
  { count: 48, rows: 6, cols: 8 },
  { count: 72, rows: 6, cols: 12 },
];

type DesignSource = "generated" | "user";

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function meanDisplacement(
  design: Design,
  before: Readonly<Record<string, Point>>,
  after: Readonly<Record<string, Point>>,
): number {
  if (design.cells.length === 0) return 0;
  let sum = 0;
  for (const cell of design.cells) {
    const a = before[cell.id];
    const b = after[cell.id];
    if (a && b) {
      sum += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    }
  }
  return sum / design.cells.length;
}

export default function PlacementLab({
  lang,
  initialPreset = "standalone",
  embedded = false,
}: {
  lang: Lang;
  initialPreset?: PlacementPresetId;
  embedded?: boolean;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const preset = PLACEMENT_PRESETS[initialPreset] ?? PLACEMENT_PRESETS.standalone;

  const [source, setSource] = useState<DesignSource>("generated");
  const [cellCount, setCellCount] = useState<number>(preset.cellCount);
  const [utilization, setUtilization] = useState<number>(preset.utilization);
  const [seed, setSeed] = useState<number>(preset.seed);
  const [algorithm, setAlgorithm] = useState<PlacementAlgorithmMode>(preset.algorithm);

  // Algorithm parameters
  const [forceIters, setForceIters] = useState<number>(35);
  const [annealTemp, setAnnealTemp] = useState<number>(120);
  const [annealCool, setAnnealCool] = useState<number>(0.94);
  const [annealIters, setAnnealIters] = useState<number>(120);

  // Stages & visualization overlays
  const [legalizeEnabled, setLegalizeEnabled] = useState<boolean>(preset.legalizeEnabled);
  const [showRows, setShowRows] = useState<boolean>(preset.showRows);
  const [showNets, setShowNets] = useState<boolean>(preset.showNets);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState<boolean>(preset.showBoundingBoxes);
  const [showDensityMap, setShowDensityMap] = useState<boolean>(preset.showDensityMap);
  const [highlightLongNets, setHighlightLongNets] = useState<boolean>(preset.highlightLongNets);

  // Playback scrubbers
  const [forceFrameIdx, setForceFrameIdx] = useState<number | null>(null);
  const [annealSnapIdx, setAnnealSnapIdx] = useState<number | null>(null);

  // Selection & export
  const [selectedNetId, setSelectedNetId] = useState<string | null>(null);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string>("");

  // User RTL source synthesis
  const [userDesign, setUserDesign] = useState<Design | null>(null);
  const [synthBusy, setSynthBusy] = useState<boolean>(false);
  const [synthStatus, setSynthStatus] = useState<string>("");
  const [synthError, setSynthError] = useState<string>("");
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

  useEffect(() => () => stopWorker(), [stopWorker]);

  const applyPreset = (id: PlacementPresetId) => {
    const p = PLACEMENT_PRESETS[id];
    setAlgorithm(p.algorithm);
    setCellCount(p.cellCount);
    setUtilization(p.utilization);
    setSeed(p.seed);
    setLegalizeEnabled(p.legalizeEnabled);
    setShowRows(p.showRows);
    setShowNets(p.showNets);
    setShowBoundingBoxes(p.showBoundingBoxes);
    setShowDensityMap(p.showDensityMap);
    setHighlightLongNets(p.highlightLongNets);
    setForceFrameIdx(null);
    setAnnealSnapIdx(null);
    setExportMessage("");
  };

  const runUserSynthesis = () => {
    let targetCode = "";
    try {
      targetCode = localStorage.getItem("chiplab-design") ?? "";
    } catch {
      targetCode = "";
    }
    setSynthError("");
    if (!targetCode.trim()) {
      setUserDesign(null);
      setSynthError(
        t(
          'Chưa có mạch trong Playground (localStorage "chiplab-design"). Hãy mở Playground viết RTL trước.',
          'No saved RTL in Playground (localStorage "chiplab-design"). Open Playground first.',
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
      setSynthError(t("Tổng hợp quá 90 giây nên đã dừng.", "Synthesis timed out after 90s."));
    }, 90000);
    worker.onerror = (ev) => {
      stopWorker();
      setSynthStatus("");
      setSynthError(ev.message || "Worker error");
    };
    worker.onmessage = (ev) => {
      const data = ev.data;
      if (data.type === "progress") {
        setSynthStatus(data.message);
        return;
      }
      stopWorker();
      setSynthStatus("");
      if (data.type === "error") {
        setSynthError(data.message || t("Không tổng hợp được code.", "Synthesis failed."));
        return;
      }
      if (data.netlist) {
        const converted = netlistToDesign(data.netlist as YosysNetlist);
        setUserDesign(converted);
        setSynthStatus(
          t(
            `Đã nạp ${converted.cells.length} cell từ "${converted.name}".`,
            `Loaded ${converted.cells.length} cells from "${converted.name}".`,
          ),
        );
      }
    };
    worker.postMessage({ action: "synthesize", design: targetCode });
  };

  const generatedDesign = useMemo(() => {
    const p = CELL_PRESETS.find((x) => x.count === cellCount) ?? CELL_PRESETS[0];
    return generateGridDesign({
      rows: p.rows,
      cols: p.cols,
      seed,
      locality: 0.8,
      radius: 2,
    });
  }, [cellCount, seed]);

  const design = source === "user" && userDesign ? userDesign : generatedDesign;

  const totalCellArea = useMemo(
    () =>
      design.cells.reduce(
        (sum, c) => sum + c.width * SITE_W * c.height * ROW_H,
        0,
      ),
    [design],
  );

  const floorplan = useMemo(
    () =>
      computeFloorplan({
        totalCellArea: Math.max(totalCellArea, SITE_W * ROW_H),
        utilization,
        aspectRatio: 1.0,
        margin: 6,
        siteW: SITE_W,
        rowH: ROW_H,
      }),
    [totalCellArea, utilization],
  );

  const ioPins = useMemo(() => {
    const { die } = floorplan;
    const raw: IoPinInput[] = [
      { id: "clk", name: "clk", x: 0, y: die.height * 0.72, edge: "left" },
      { id: "in", name: "in", x: 0, y: die.height * 0.35, edge: "left" },
      { id: "out", name: "out", x: die.width, y: die.height * 0.5, edge: "right" },
    ];
    return snapPinsToEdge(raw, die);
  }, [floorplan]);

  const randomPositions = useMemo(
    () => placeRandom(design, floorplan.core, { seed, siteW: SITE_W, rowH: ROW_H }),
    [design, floorplan.core, seed],
  );

  const forceResult = useMemo(
    () =>
      placeForce(design, floorplan.core, {
        iterations: forceIters,
        seed,
        siteW: SITE_W,
        rowH: ROW_H,
        ioPins,
      }),
    [design, floorplan.core, forceIters, seed, ioPins],
  );

  const annealResult = useMemo(
    () =>
      placeAnneal(design, floorplan.core, {
        initialTemp: annealTemp,
        coolingRate: annealCool,
        iterations: annealIters,
        seed,
        siteW: SITE_W,
        rowH: ROW_H,
        snapshotInterval: Math.max(1, Math.floor(annealIters / 20)),
      }),
    [design, floorplan.core, annealTemp, annealCool, annealIters, seed],
  );

  const activeForceFrame = clamp(
    forceFrameIdx ?? forceResult.history.length - 1,
    0,
    Math.max(0, forceResult.history.length - 1),
  );
  const activeAnnealSnap = clamp(
    annealSnapIdx ?? annealResult.snapshots.length - 1,
    0,
    Math.max(0, annealResult.snapshots.length - 1),
  );

  const forceGlobalPos = forceResult.history[activeForceFrame] ?? forceResult.positions;
  const annealGlobalPos =
    annealResult.snapshots[activeAnnealSnap]?.positions ?? annealResult.positions;

  const forceFinalPos = useMemo(
    () =>
      legalizeEnabled
        ? legalize(design, forceGlobalPos, floorplan.rows, { siteW: SITE_W, rowH: ROW_H })
        : forceGlobalPos,
    [design, forceGlobalPos, floorplan.rows, legalizeEnabled],
  );

  const annealFinalPos = useMemo(
    () =>
      legalizeEnabled
        ? legalize(design, annealGlobalPos, floorplan.rows, { siteW: SITE_W, rowH: ROW_H })
        : annealGlobalPos,
    [design, annealGlobalPos, floorplan.rows, legalizeEnabled],
  );

  const randomFinalPos = useMemo(
    () =>
      legalizeEnabled
        ? legalize(design, randomPositions, floorplan.rows, { siteW: SITE_W, rowH: ROW_H })
        : randomPositions,
    [design, randomPositions, floorplan.rows, legalizeEnabled],
  );

  const primaryPos =
    algorithm === "random"
      ? randomFinalPos
      : algorithm === "anneal"
        ? annealFinalPos
        : forceFinalPos;
  const primaryGlobalPos =
    algorithm === "random"
      ? randomPositions
      : algorithm === "anneal"
        ? annealGlobalPos
        : forceGlobalPos;

  const primaryStats = useMemo(() => {
    const globalHpwl = hpwl(design, primaryGlobalPos);
    const finalHpwl = hpwl(design, primaryPos);
    const globalOv = overlapArea(design, primaryGlobalPos, { siteW: SITE_W, rowH: ROW_H });
    const finalOv = overlapArea(design, primaryPos, { siteW: SITE_W, rowH: ROW_H });
    const disp = meanDisplacement(design, primaryGlobalPos, primaryPos);
    const density = computeDensityBins(design, primaryPos, floorplan.core, {
      cols: 4,
      rows: 4,
      siteW: SITE_W,
      rowH: ROW_H,
      congestionThreshold: 0.85,
    });
    const netBoxes = computeNetBoundingBoxes(design, primaryPos);
    const timingProxy = computeTimingProxySummary(design, primaryPos, 3);
    const randomHpwlVal = hpwl(design, randomPositions);
    return {
      randomHpwlVal,
      globalHpwl,
      finalHpwl,
      globalOv,
      finalOv,
      disp,
      density,
      netBoxes,
      timingProxy,
    };
  }, [design, primaryGlobalPos, primaryPos, floorplan.core, randomPositions]);

  const compareStats = useMemo(() => {
    const fBoxes = computeNetBoundingBoxes(design, forceFinalPos);
    const aBoxes = computeNetBoundingBoxes(design, annealFinalPos);
    const fDensity = computeDensityBins(design, forceFinalPos, floorplan.core, {
      cols: 4,
      rows: 4,
      siteW: SITE_W,
      rowH: ROW_H,
      congestionThreshold: 0.85,
    });
    const aDensity = computeDensityBins(design, annealFinalPos, floorplan.core, {
      cols: 4,
      rows: 4,
      siteW: SITE_W,
      rowH: ROW_H,
      congestionThreshold: 0.85,
    });
    return {
      forceHpwl: hpwl(design, forceFinalPos),
      forceGlobalHpwl: hpwl(design, forceGlobalPos),
      forceOv: overlapArea(design, forceFinalPos, { siteW: SITE_W, rowH: ROW_H }),
      forceDisp: meanDisplacement(design, forceGlobalPos, forceFinalPos),
      forceBoxes: fBoxes,
      forceDensity: fDensity,
      annealHpwl: hpwl(design, annealFinalPos),
      annealGlobalHpwl: hpwl(design, annealGlobalPos),
      annealOv: overlapArea(design, annealFinalPos, { siteW: SITE_W, rowH: ROW_H }),
      annealDisp: meanDisplacement(design, annealGlobalPos, annealFinalPos),
      annealBoxes: aBoxes,
      annealDensity: aDensity,
    };
  }, [design, forceFinalPos, forceGlobalPos, annealFinalPos, annealGlobalPos, floorplan.core]);

  const primaryLongNetIds = useMemo(
    () => new Set(primaryStats.timingProxy.topLongNets.map((b) => b.netId)),
    [primaryStats.timingProxy.topLongNets],
  );

  const exportToRouting = () => {
    try {
      const payload = {
        design,
        positions: primaryPos,
        core: floorplan.core,
        siteW: SITE_W,
        rowH: ROW_H,
      };
      localStorage.setItem(PLACEMENT_EXPORT_KEY, JSON.stringify(payload));
      setExportMessage(
        t(
          "Đã lưu kết quả Placement. Mở Routing Lab và chọn bản đồ 'Từ Placement Lab'.",
          "Placement saved. Open Routing Lab and select 'From Placement Lab'.",
        ),
      );
    } catch {
      setExportMessage(
        t("Không ghi được localStorage trên trình duyệt.", "Unable to save to localStorage."),
      );
    }
  };

  // Convergence curve SVG points (for Force or Anneal)
  const sparkPoints = useMemo(() => {
    const series =
      algorithm === "anneal" ? annealResult.hpwlHistory : forceResult.hpwlHistory;
    if (series.length < 2) return "";
    const minV = Math.min(...series);
    const maxV = Math.max(...series);
    const span = Math.max(1e-6, maxV - minV);
    return series
      .map((val, idx) => {
        const x = 8 + (idx / (series.length - 1)) * 244;
        const y = 52 - ((val - minV) / span) * 40;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [algorithm, annealResult.hpwlHistory, forceResult.hpwlHistory]);

  return (
    <LabShell
      lang={lang}
      index={spec.index}
      title={spec.title[lang]}
      summary={spec.summary[lang]}
      embedded={embedded}
      controls={
        <div className="pd-fp-controls">
          {initialPreset !== "standalone" && (
            <p className="pd-preset-banner" data-testid="placement-preset-note">
              {preset.note[lang]}
            </p>
          )}

          <div className="pd-control-group">
            <span className="pd-control-label">{t("Nguồn thiết kế", "Design source")}</span>
            <div className="pd-source-toggle" role="group" aria-label={t("Nguồn thiết kế", "Design source")}>
              <button
                type="button"
                className={source === "generated" ? "pd-toggle-btn active" : "pd-toggle-btn"}
                aria-pressed={source === "generated"}
                onClick={() => setSource("generated")}
              >
                {t("Mạch sinh sẵn", "Generated")}
              </button>
              <button
                type="button"
                className={source === "user" ? "pd-toggle-btn active" : "pd-toggle-btn"}
                aria-pressed={source === "user"}
                onClick={() => {
                  setSource("user");
                  if (!userDesign) runUserSynthesis();
                }}
              >
                {t("Từ code của tôi", "From my RTL")}
              </button>
            </div>
          </div>

          {source === "generated" ? (
            <div className="pd-rt-two-col">
              <div className="pd-control">
                <label htmlFor="pl-cells">{t("Số cell", "Cell count")}</label>
                <select
                  id="pl-cells"
                  value={cellCount}
                  onChange={(e) => {
                    setCellCount(Number(e.target.value));
                    setForceFrameIdx(null);
                    setAnnealSnapIdx(null);
                  }}
                >
                  {CELL_PRESETS.map((p) => (
                    <option key={p.count} value={p.count}>
                      {p.count} cells ({p.rows}×{p.cols})
                    </option>
                  ))}
                </select>
              </div>
              <div className="pd-control">
                <label htmlFor="pl-seed">{t("Seed", "Seed")}</label>
                <input
                  id="pl-seed"
                  type="number"
                  min={1}
                  max={999}
                  value={seed}
                  onChange={(e) => setSeed(clamp(Number(e.target.value), 1, 999))}
                />
              </div>
            </div>
          ) : (
            <div className="pd-user-source-box">
              <button
                type="button"
                className="secondary-button"
                disabled={synthBusy}
                onClick={runUserSynthesis}
              >
                {synthBusy ? t("Đang tổng hợp…", "Synthesizing…") : t("Tổng hợp lại RTL", "Re-synthesize RTL")}
              </button>
              {synthStatus && <p className="pd-synth-status">{synthStatus}</p>}
              {synthError && <p className="pd-synth-error">{synthError}</p>}
            </div>
          )}

          <div className="pd-control">
            <div className="pd-control-head">
              <label htmlFor="pl-util">{t("Utilization mục tiêu", "Target utilization")}</label>
              <span className="pd-inline-val">{Math.round(utilization * 100)}%</span>
            </div>
            <input
              id="pl-util"
              type="range"
              min={0.45}
              max={0.85}
              step={0.05}
              value={utilization}
              onChange={(e) => setUtilization(Number(e.target.value))}
            />
          </div>

          <div className="pd-control-group">
            <span className="pd-control-label">{t("Thuật toán Placement", "Placement algorithm")}</span>
            <div className="pd-rt-layer-btn-grid" role="group" aria-label={t("Thuật toán", "Algorithm")}>
              {(
                [
                  ["random", t("Ngẫu nhiên", "Random")],
                  ["force", "Force-Directed"],
                  ["anneal", "Sim. Annealing"],
                  ["compare", t("So sánh Force vs SA", "Compare Force vs SA")],
                ] as const
              ).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  className={algorithm === modeId ? "pd-toggle-btn active" : "pd-toggle-btn"}
                  aria-pressed={algorithm === modeId}
                  onClick={() => {
                    setAlgorithm(modeId);
                    setForceFrameIdx(null);
                    setAnnealSnapIdx(null);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {(algorithm === "force" || algorithm === "compare") && (
            <div className="pd-control">
              <div className="pd-control-head">
                <label htmlFor="pl-force-iter">
                  {t("Số vòng Force-Directed", "Force-Directed iterations")}
                </label>
                <span className="pd-inline-val">{forceIters}</span>
              </div>
              <input
                id="pl-force-iter"
                type="range"
                min={5}
                max={60}
                step={5}
                value={forceIters}
                onChange={(e) => {
                  setForceIters(Number(e.target.value));
                  setForceFrameIdx(null);
                }}
              />
              {algorithm === "force" && forceResult.history.length > 1 && (
                <>
                  <div className="pd-control-head">
                    <label htmlFor="pl-force-scrub">
                      {t("Tua vòng Force", "Scrub Force round")}
                    </label>
                    <span className="pd-inline-val">
                      {activeForceFrame}/{forceResult.history.length - 1}
                    </span>
                  </div>
                  <input
                    id="pl-force-scrub"
                    type="range"
                    min={0}
                    max={forceResult.history.length - 1}
                    step={1}
                    value={activeForceFrame}
                    onChange={(e) => setForceFrameIdx(Number(e.target.value))}
                  />
                </>
              )}
            </div>
          )}

          {(algorithm === "anneal" || algorithm === "compare") && (
            <div className="pd-control">
              <div className="pd-rt-two-col">
                <label className="pd-mini-field">
                  {t("Nhiệt độ đầu T0", "Initial temp T0")}
                  <input
                    type="number"
                    min={10}
                    max={500}
                    step={10}
                    value={annealTemp}
                    onChange={(e) => setAnnealTemp(clamp(Number(e.target.value), 10, 500))}
                  />
                </label>
                <label className="pd-mini-field">
                  {t("Hệ số nguội α", "Cooling α")}
                  <input
                    type="number"
                    min={0.8}
                    max={0.99}
                    step={0.01}
                    value={annealCool}
                    onChange={(e) => setAnnealCool(clamp(Number(e.target.value), 0.8, 0.99))}
                  />
                </label>
              </div>
              <div className="pd-control-head">
                <label htmlFor="pl-sa-iter">{t("Số vòng SA", "SA iterations")}</label>
                <span className="pd-inline-val">{annealIters}</span>
              </div>
              <input
                id="pl-sa-iter"
                type="range"
                min={30}
                max={200}
                step={10}
                value={annealIters}
                onChange={(e) => {
                  setAnnealIters(Number(e.target.value));
                  setAnnealSnapIdx(null);
                }}
              />
              {algorithm === "anneal" && annealResult.snapshots.length > 1 && (
                <>
                  <div className="pd-control-head">
                    <label htmlFor="pl-sa-scrub">
                      {t("Tua snapshot SA", "Scrub SA snapshot")}
                    </label>
                    <span className="pd-inline-val">
                      R{annealResult.snapshots[activeAnnealSnap]?.round ?? 0}
                    </span>
                  </div>
                  <input
                    id="pl-sa-scrub"
                    type="range"
                    min={0}
                    max={annealResult.snapshots.length - 1}
                    step={1}
                    value={activeAnnealSnap}
                    onChange={(e) => setAnnealSnapIdx(Number(e.target.value))}
                  />
                </>
              )}
            </div>
          )}

          <div className="pd-control-group">
            <span className="pd-control-label">{t("Giai đoạn & lớp hiển thị", "Stage & overlays")}</span>
            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={legalizeEnabled}
                onChange={(e) => setLegalizeEnabled(e.target.checked)}
              />
              {t("Áp dụng Legalize (hít vào hàng/site)", "Apply Legalize (snap to rows/sites)")}
            </label>
            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={showRows}
                onChange={(e) => setShowRows(e.target.checked)}
              />
              {t("Hiển thị hàng standard cell", "Show standard-cell rows")}
            </label>
            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={showNets}
                onChange={(e) => setShowNets(e.target.checked)}
              />
              {t("Hiển thị dây kết nối net", "Show net connections")}
            </label>
            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={showBoundingBoxes}
                onChange={(e) => setShowBoundingBoxes(e.target.checked)}
              />
              {t("Khung bao HPWL từng net", "Show net HPWL bounding box")}
            </label>
            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={showDensityMap}
                onChange={(e) => setShowDensityMap(e.target.checked)}
              />
              {t("Bản đồ mật độ / tắc nghẽn bin", "Bin density / congestion map")}
            </label>
            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={highlightLongNets}
                onChange={(e) => setHighlightLongNets(e.target.checked)}
              />
              {t("Tô nổi net dài nhất (proxy timing)", "Highlight longest nets (timing proxy)")}
            </label>
          </div>

          <div className="pd-rt-inline-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => applyPreset(initialPreset)}
            >
              <RotateCcw size={15} aria-hidden="true" />
              {t("Khôi phục cấu hình", "Reset preset")}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={exportToRouting}
            >
              <ArrowRight size={15} aria-hidden="true" />
              {t("Xuất sang Routing Lab", "Export to Routing Lab")}
            </button>
          </div>
          {exportMessage && (
            <p className="pd-progress-saved" role="status">
              <Check size={14} aria-hidden="true" /> {exportMessage}
            </p>
          )}
        </div>
      }
      metrics={
        <div className="pd-metrics-stack">
          {algorithm === "compare" ? (
            <div className="pd-table-wrap">
              <table className="pd-table" data-testid="placement-compare-table">
                <thead>
                  <tr>
                    <th>{t("Chỉ số", "Metric")}</th>
                    <th>Force-Directed</th>
                    <th>Sim. Annealing</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t("HPWL Global", "Global HPWL")}</td>
                    <td data-testid="cmp-force-global">{compareStats.forceGlobalHpwl.toFixed(1)}</td>
                    <td data-testid="cmp-anneal-global">{compareStats.annealGlobalHpwl.toFixed(1)}</td>
                  </tr>
                  <tr>
                    <td>{t("HPWL hiện tại", "Current HPWL")}</td>
                    <td data-testid="cmp-force-hpwl">{compareStats.forceHpwl.toFixed(1)}</td>
                    <td data-testid="cmp-anneal-hpwl">{compareStats.annealHpwl.toFixed(1)}</td>
                  </tr>
                  <tr>
                    <td>{t("Diện tích chồng (Overlap)", "Overlap area")}</td>
                    <td data-testid="cmp-force-overlap">{compareStats.forceOv.toFixed(1)}</td>
                    <td data-testid="cmp-anneal-overlap">{compareStats.annealOv.toFixed(1)}</td>
                  </tr>
                  <tr>
                    <td>{t("Dịch chuyển Legalize TB", "Mean legalize disp.")}</td>
                    <td>{compareStats.forceDisp.toFixed(2)}</td>
                    <td>{compareStats.annealDisp.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td>{t("Bin mật độ cao (>=85%)", "Hot bins (>=85%)")}</td>
                    <td>{compareStats.forceDensity.overflowBins}</td>
                    <td>{compareStats.annealDensity.overflowBins}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <>
              <div className="pd-table-wrap">
                <table className="pd-table">
                  <tbody>
                    <tr>
                      <th>{t("Số cell / số net", "Cells / nets")}</th>
                      <td data-testid="pl-design-counts">
                        {design.cells.length} / {design.nets.length}
                      </td>
                    </tr>
                    <tr>
                      <th>{t("HPWL ngẫu nhiên (mốc)", "Random baseline HPWL")}</th>
                      <td data-testid="pl-random-hpwl">{primaryStats.randomHpwlVal.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <th>{t("HPWL trước Legalize", "Pre-legalize HPWL")}</th>
                      <td data-testid="pl-global-hpwl">{primaryStats.globalHpwl.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <th>{t("HPWL hiện tại", "Current HPWL")}</th>
                      <td data-testid="pl-final-hpwl">{primaryStats.finalHpwl.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <th>{t("Overlap trước / sau", "Overlap before / after")}</th>
                      <td data-testid="pl-overlap">
                        {primaryStats.globalOv.toFixed(1)} → {primaryStats.finalOv.toFixed(1)}
                      </td>
                    </tr>
                    <tr>
                      <th>{t("Dịch chuyển TB", "Mean displacement")}</th>
                      <td>{primaryStats.disp.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <th>{t("Mật độ bin tối đa", "Peak bin density")}</th>
                      <td data-testid="pl-peak-density">
                        {Math.round(primaryStats.density.maxDensity * 100)}% ({primaryStats.density.overflowBins}{" "}
                        {t("bin nóng", "hot")})
                      </td>
                    </tr>
                    <tr>
                      <th>{t("Net dài nhất (proxy timing)", "Longest net (timing proxy)")}</th>
                      <td data-testid="pl-longest-net">
                        {primaryStats.timingProxy.maxNetHpwl.toFixed(1)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {(algorithm === "force" || algorithm === "anneal") && sparkPoints && (
                <div className="pd-violations-panel">
                  <h3>
                    {algorithm === "force"
                      ? t("Quỹ đạo HPWL (Force-Directed)", "HPWL trajectory (Force-Directed)")
                      : t("Quỹ đạo HPWL (Simulated Annealing)", "HPWL trajectory (Simulated Annealing)")}
                  </h3>
                  <svg
                    viewBox="0 0 260 60"
                    className="pd-pl-sparkline"
                    role="img"
                    aria-label={t("Biểu đồ hội tụ HPWL theo vòng", "HPWL convergence chart")}
                  >
                    <polyline
                      fill="none"
                      stroke="#123a55"
                      strokeWidth="2"
                      points={sparkPoints}
                    />
                  </svg>
                </div>
              )}
            </>
          )}

          {primaryStats.timingProxy.topLongNets.length > 0 && (
            <div className="pd-violations-panel">
              <h3>{t("Top net dài nhất (bấm để xem HPWL)", "Longest nets (click to inspect)")}</h3>
              <div className="pd-pl-net-chips">
                {primaryStats.timingProxy.topLongNets.map((box) => (
                  <button
                    key={box.netId}
                    type="button"
                    className={
                      selectedNetId === box.netId
                        ? "pd-toggle-btn active"
                        : "pd-toggle-btn"
                    }
                    onClick={() => {
                      setSelectedNetId(box.netId);
                      setShowBoundingBoxes(true);
                    }}
                  >
                    {box.netName}: {box.hpwl.toFixed(1)}
                  </button>
                ))}
              </div>
              <p className="pd-inline-note">
                {t(
                  "Lưu ý giáo dục: HPWL dài nhất chỉ là thước đo độ dài dây ước lượng, không thay thế STA với thư viện Liberty.",
                  "Educational note: longest HPWL is a wirelength proxy, not real Liberty-backed STA delay.",
                )}
              </p>
            </div>
          )}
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
      {algorithm === "compare" ? (
        <div className="pd-pl-compare-grid" data-testid="placement-compare-view">
          <PlacementCanvas
            lang={lang}
            compact
            title={`Force-Directed · HPWL ${compareStats.forceHpwl.toFixed(1)}`}
            floorplan={floorplan}
            design={design}
            positions={forceFinalPos}
            ioPins={ioPins}
            siteW={SITE_W}
            rowH={ROW_H}
            showRows={showRows}
            showNets={showNets}
            showBoundingBoxes={showBoundingBoxes}
            showDensityMap={showDensityMap}
            highlightLongNets={highlightLongNets}
            densityAnalysis={compareStats.forceDensity}
            netBoxes={compareStats.forceBoxes}
            longNetIds={new Set(compareStats.forceBoxes.slice(0, 3).map((b) => b.netId))}
            selectedNetId={selectedNetId}
            onSelectNet={setSelectedNetId}
            selectedCellId={selectedCellId}
            onSelectCell={setSelectedCellId}
          />
          <PlacementCanvas
            lang={lang}
            compact
            title={`Simulated Annealing · HPWL ${compareStats.annealHpwl.toFixed(1)}`}
            floorplan={floorplan}
            design={design}
            positions={annealFinalPos}
            ioPins={ioPins}
            siteW={SITE_W}
            rowH={ROW_H}
            showRows={showRows}
            showNets={showNets}
            showBoundingBoxes={showBoundingBoxes}
            showDensityMap={showDensityMap}
            highlightLongNets={highlightLongNets}
            densityAnalysis={compareStats.annealDensity}
            netBoxes={compareStats.annealBoxes}
            longNetIds={new Set(compareStats.annealBoxes.slice(0, 3).map((b) => b.netId))}
            selectedNetId={selectedNetId}
            onSelectNet={setSelectedNetId}
            selectedCellId={selectedCellId}
            onSelectCell={setSelectedCellId}
          />
        </div>
      ) : (
        <PlacementCanvas
          lang={lang}
          floorplan={floorplan}
          design={design}
          positions={primaryPos}
          ioPins={ioPins}
          siteW={SITE_W}
          rowH={ROW_H}
          showRows={showRows}
          showNets={showNets}
          showBoundingBoxes={showBoundingBoxes}
          showDensityMap={showDensityMap}
          highlightLongNets={highlightLongNets}
          densityAnalysis={primaryStats.density}
          netBoxes={primaryStats.netBoxes}
          longNetIds={primaryLongNetIds}
          selectedNetId={selectedNetId}
          onSelectNet={setSelectedNetId}
          selectedCellId={selectedCellId}
          onSelectCell={setSelectedCellId}
        />
      )}

      <div className="pd-fp-legend" aria-label={t("Chú giải Placement", "Placement legend")}>
        <span>
          <i className="pd-swatch pl-cell" aria-hidden="true" />
          {t("Standard cell", "Standard cell")}
        </span>
        <span>
          <i className="pd-swatch violation" aria-hidden="true" />
          {t("Cell bị chồng (chưa legalize)", "Overlapping cell")}
        </span>
        <span>
          <i className="pd-swatch pl-bbox" aria-hidden="true" />
          {t("Khung bao HPWL", "HPWL bounding box")}
        </span>
        <span>
          <i className="pd-swatch power" aria-hidden="true" />
          {t("Chân I/O neo biên", "Anchored I/O pin")}
        </span>
      </div>
    </LabShell>
  );
}
