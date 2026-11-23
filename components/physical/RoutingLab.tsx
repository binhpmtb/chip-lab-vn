"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Eraser,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  StepForward,
  Undo2,
} from "lucide-react";
import type { Lang } from "@/lib/navigation";
import { PHYSICAL_LABS } from "@/lib/physical/labs";
import {
  PHYSICAL_PROGRESS_KEY,
  gradeRouting,
  readPhysicalProgress,
  serializePhysicalProgress,
} from "@/lib/physical/grade";
import { mulberry32 } from "@/lib/physical/rng";
import {
  cellKey,
  computeOverflowMap,
  drcBasic,
  rasterizeRouteCells,
  routeAll,
  routeNetAStar,
  routeNetBFS,
  type GridPoint3D,
  type NetOrderStrategy,
  type RoutableNet,
  type RoutePin,
  type RouteResult,
} from "@/lib/physical/router";
import {
  PLACEMENT_EXPORT_KEY,
  ROUTING_PRESETS,
  buildPresetProblem,
  createInitialManualState,
  evaluateManualRoute,
  parsePlacementExport,
  validateManualStep,
  type ManualNetState,
  type RoutingProblem,
} from "@/lib/physical/routingPresets";
import LabShell from "./LabShell";
import RoutingCanvas, {
  LAYER_STYLES,
  type PartialManualOverlay,
} from "./RoutingCanvas";

const spec = PHYSICAL_LABS.find((item) => item.id === "routing")!;

type RoutingMode = "auto" | "manual";

interface AutoStepPhase {
  kind: "idle" | "seq" | "ripup" | "done";
  seqIndex: number;
  ripRound: number;
  message: string;
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function netHpwl(pins: ReadonlyArray<RoutePin>): number {
  if (pins.length < 2) return 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pins) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return maxX - minX + (maxY - minY);
}

function computeOrderedNets(
  nets: ReadonlyArray<RoutableNet>,
  order: NetOrderStrategy,
  seed: number,
): RoutableNet[] {
  const indexed = nets.map((net, index) => ({
    net,
    index,
    hpwl: netHpwl(net.pins),
  }));
  if (order === "short-first") {
    return [...indexed].sort((a, b) => a.hpwl - b.hpwl || a.index - b.index).map((e) => e.net);
  }
  if (order === "long-first") {
    return [...indexed].sort((a, b) => b.hpwl - a.hpwl || a.index - b.index).map((e) => e.net);
  }
  if (order === "fanout-first") {
    return [...indexed]
      .sort((a, b) => b.net.pins.length - a.net.pins.length || a.index - b.index)
      .map((e) => e.net);
  }
  if (order === "seed") {
    const rand = mulberry32(seed);
    const arr = indexed.map((e) => e.net);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
  return indexed.map((e) => e.net);
}

export default function RoutingLab({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  // Map selection & parameters
  const [mapId, setMapId] = useState<string>(ROUTING_PRESETS[0].id);
  const [placementRaw, setPlacementRaw] = useState<string | null>(null);
  const [placementError, setPlacementError] = useState<string>("");

  const [mode, setMode] = useState<RoutingMode>("auto");
  const [algorithm, setAlgorithm] = useState<"astar" | "bfs">("astar");
  const [order, setOrder] = useState<NetOrderStrategy>("input");
  const [seed, setSeed] = useState<number>(1);
  const [viaCost, setViaCost] = useState<number>(2);
  const [wrongWayCost, setWrongWayCost] = useState<number>(3);
  const [maxIterations, setMaxIterations] = useState<number>(4);

  // Visualization & DRC toggles
  const [visibleLayers, setVisibleLayers] = useState<boolean[]>([true, true, true, true]);
  const [showOverflow, setShowOverflow] = useState<boolean>(false);
  const [checkSpacing, setCheckSpacing] = useState<boolean>(false);
  const [minSpacing, setMinSpacing] = useState<number>(2);

  // Auto router result & step state
  const [autoRoutes, setAutoRoutes] = useState<Record<string, RouteResult>>({});
  const [autoIterationsUsed, setAutoIterationsUsed] = useState<number>(0);
  const [autoPhase, setAutoPhase] = useState<AutoStepPhase>({
    kind: "idle",
    seqIndex: 0,
    ripRound: 0,
    message: "",
  });

  // Manual hand-routing state
  const [manualStates, setManualStates] = useState<Record<string, ManualNetState>>({});
  const [manualUndo, setManualUndo] = useState<Record<string, ManualNetState[]>>({});
  const [activeManualNetId, setActiveManualNetId] = useState<string>(
    ROUTING_PRESETS[0].nets[0]?.id ?? "",
  );
  const [activeLayer, setActiveLayer] = useState<number>(1);
  const [cursor, setCursor] = useState<GridPoint3D>({
    x: ROUTING_PRESETS[0].nets[0]?.pins[0]?.x ?? 0,
    y: ROUTING_PRESETS[0].nets[0]?.pins[0]?.y ?? 0,
    layer: ROUTING_PRESETS[0].nets[0]?.pins[0]?.layer ?? 1,
  });
  const [manualFeedback, setManualFeedback] = useState<{
    kind: "info" | "error" | "ok";
    text: string;
  } | null>(null);

  // Challenge progress persistence
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState<boolean>(false);

  const readPlacementFromStorage = useCallback(() => {
    try {
      const raw = localStorage.getItem(PLACEMENT_EXPORT_KEY);
      setPlacementRaw(raw);
      return raw;
    } catch {
      setPlacementRaw(null);
      return null;
    }
  }, []);

  useEffect(() => {
    try {
      setCompletedChallenges(
        readPhysicalProgress(localStorage.getItem(PHYSICAL_PROGRESS_KEY)),
      );
    } catch {
      setCompletedChallenges([]);
    }
    readPlacementFromStorage();
    setHydrated(true);
  }, [readPlacementFromStorage]);

  const placementProblem = useMemo(
    () =>
      parsePlacementExport(placementRaw, {
        wireCost: 1,
        wrongWayCost,
        viaCost,
      }),
    [placementRaw, wrongWayCost, viaCost],
  );

  const problem: RoutingProblem = useMemo(() => {
    if (mapId === "placement" && placementProblem) {
      return placementProblem;
    }
    const preset = ROUTING_PRESETS.find((p) => p.id === mapId) ?? ROUTING_PRESETS[0];
    return buildPresetProblem(preset, {
      wireCost: 1,
      wrongWayCost,
      viaCost,
    });
  }, [mapId, placementProblem, wrongWayCost, viaCost]);

  // Reset routing workspace cleanly when problem changes
  const resetWorkspaceForProblem = useCallback(
    (targetProblem: RoutingProblem) => {
      setAutoRoutes({});
      setAutoIterationsUsed(0);
      setAutoPhase({ kind: "idle", seqIndex: 0, ripRound: 0, message: "" });
      const initManual: Record<string, ManualNetState> = {};
      for (const net of targetProblem.nets) {
        initManual[net.id] = createInitialManualState(net);
      }
      setManualStates(initManual);
      setManualUndo({});
      const firstNet = targetProblem.nets[0];
      if (firstNet) {
        setActiveManualNetId(firstNet.id);
        const startTip = initManual[firstNet.id].activeTip;
        setActiveLayer(startTip.layer);
        setCursor(startTip);
      }
      setManualFeedback(null);
    },
    [],
  );

  const handleMapSelect = (nextMapId: string) => {
    setPlacementError("");
    if (nextMapId === "placement") {
      const raw = readPlacementFromStorage();
      const parsed = parsePlacementExport(raw, {
        wireCost: 1,
        wrongWayCost,
        viaCost,
      });
      if (!parsed) {
        setPlacementError(
          t(
            'Chưa tìm thấy kết quả đã lưu từ Placement Lab (localStorage "chiplab-placement-result"). Hãy mở Placement Lab và hoàn tất một bố trí trước, hoặc chọn bản đồ mẫu bên dưới.',
            'No saved Placement Lab result found (localStorage "chiplab-placement-result"). Run Placement Lab first or select a built-in preset below.',
          ),
        );
        return;
      }
      setMapId("placement");
      resetWorkspaceForProblem(parsed);
      return;
    }

    const preset = ROUTING_PRESETS.find((p) => p.id === nextMapId);
    if (!preset) return;
    setMapId(preset.id);
    setViaCost(preset.defaultViaCost);
    setWrongWayCost(preset.defaultWrongWayCost);
    const built = buildPresetProblem(preset, {
      wireCost: 1,
      wrongWayCost: preset.defaultWrongWayCost,
      viaCost: preset.defaultViaCost,
    });
    resetWorkspaceForProblem(built);
  };

  // Auto router actions
  const handleAutoRun = () => {
    const res = routeAll(problem.nets, problem.grid, {
      algorithm,
      order,
      seed,
      viaCost,
      wrongWayCost,
      maxIterations,
      gcellSize: problem.gcellSize,
    });
    setAutoRoutes(res.routes);
    setAutoIterationsUsed(res.iterations);
    setAutoPhase({
      kind: "done",
      seqIndex: problem.nets.length,
      ripRound: res.iterations,
      message:
        res.unroutedNets.length === 0 && res.totalOverflow === 0
          ? t(
              `Hoàn tất trong ${res.iterations} vòng: ${problem.nets.length}/${problem.nets.length} net, overflow = 0.`,
              `Completed in ${res.iterations} round(s): ${problem.nets.length}/${problem.nets.length} nets, overflow = 0.`,
            )
          : t(
              `Sau ${res.iterations} vòng: còn ${res.unroutedNets.length} net chưa nối, overflow = ${res.totalOverflow}.`,
              `After ${res.iterations} round(s): ${res.unroutedNets.length} net(s) unrouted, overflow = ${res.totalOverflow}.`,
            ),
    });
  };

  const handleAutoStep = () => {
    const ordered = computeOrderedNets(problem.nets, order, seed);
    if (ordered.length === 0) return;

    // Phase 1: route nets one by one without rip-up so user watches greedy order effects
    if (autoPhase.kind === "idle" || (autoPhase.kind === "seq" && autoPhase.seqIndex < ordered.length)) {
      const idx = autoPhase.kind === "idle" ? 0 : autoPhase.seqIndex;
      const targetNet = ordered[idx];

      // Block foreign pins & cells occupied by already-routed nets
      const extras: GridPoint3D[] = [];
      const seenExtra = new Set<string>();
      const pushExtra = (pt: GridPoint3D) => {
        const k = cellKey(pt.x, pt.y, pt.layer);
        if (!seenExtra.has(k)) {
          seenExtra.add(k);
          extras.push(pt);
        }
      };

      for (const other of problem.nets) {
        if (other.id === targetNet.id) continue;
        for (const pin of other.pins) {
          pushExtra({
            x: Math.floor(pin.x),
            y: Math.floor(pin.y),
            layer: Math.floor(pin.layer ?? 1),
          });
        }
        const existing = autoRoutes[other.id];
        if (existing?.routed) {
          for (const cell of rasterizeRouteCells(existing, problem.grid)) {
            pushExtra(cell);
          }
        }
      }

      const routeFn = algorithm === "bfs" ? routeNetBFS : routeNetAStar;
      const res = routeFn(problem.grid, targetNet.pins, {
        viaCost,
        wrongWayCost,
        extraObstacles: extras,
      });

      const nextRoutes = { ...autoRoutes, [targetNet.id]: res };
      const nextIdx = idx + 1;
      const ovf = computeOverflowMap(problem.grid, nextRoutes, {
        gcellSize: problem.gcellSize,
      });
      const anyUnrouted = ordered.some(
        (n, i) => i < nextIdx && !nextRoutes[n.id]?.routed,
      );

      setAutoRoutes(nextRoutes);
      setAutoIterationsUsed(1);

      const label = targetNet.name ?? targetNet.id;
      if (nextIdx >= ordered.length && !anyUnrouted && ovf.totalOverflow === 0) {
        setAutoPhase({
          kind: "done",
          seqIndex: nextIdx,
          ripRound: 1,
          message: t(
            `Bước ${nextIdx}/${ordered.length}: Nối xong ${label}. Tất cả net đã nối sạch (overflow = 0).`,
            `Step ${nextIdx}/${ordered.length}: Routed ${label}. All nets routed cleanly (overflow = 0).`,
          ),
        });
      } else {
        setAutoPhase({
          kind: nextIdx >= ordered.length ? "ripup" : "seq",
          seqIndex: nextIdx,
          ripRound: 1,
          message: res.routed
            ? t(
                `Bước ${nextIdx}/${ordered.length}: Đã nối ${label} (cost ${res.cost.toFixed(0)}).`,
                `Step ${nextIdx}/${ordered.length}: Routed ${label} (cost ${res.cost.toFixed(0)}).`,
              )
            : t(
                `Bước ${nextIdx}/${ordered.length}: ${label} bị kẹt ở lượt 1 — bấm Bước tiếp để chạy rip-up & reroute.`,
                `Step ${nextIdx}/${ordered.length}: ${label} blocked on pass 1 — click Step again for rip-up & reroute.`,
              ),
        });
      }
      return;
    }

    // Phase 2: progressive rip-up rounds (2..maxIterations)
    if (autoPhase.kind === "ripup" && autoPhase.ripRound < maxIterations) {
      const nextRound = Math.max(2, autoPhase.ripRound + 1);
      const res = routeAll(problem.nets, problem.grid, {
        algorithm,
        order,
        seed,
        viaCost,
        wrongWayCost,
        maxIterations: nextRound,
        gcellSize: problem.gcellSize,
      });
      setAutoRoutes(res.routes);
      setAutoIterationsUsed(res.iterations);
      const solved = res.unroutedNets.length === 0 && res.totalOverflow === 0;
      setAutoPhase({
        kind: solved || nextRound >= maxIterations ? "done" : "ripup",
        seqIndex: ordered.length,
        ripRound: nextRound,
        message: solved
          ? t(
              `Vòng rip-up ${nextRound}/${maxIterations}: Đã giải hết tắc nghẽn (${ordered.length}/${ordered.length} net, overflow = 0).`,
              `Rip-up round ${nextRound}/${maxIterations}: Resolved congestion (${ordered.length}/${ordered.length} nets, overflow = 0).`,
            )
          : t(
              `Vòng rip-up ${nextRound}/${maxIterations}: còn ${res.unroutedNets.length} net chưa nối, overflow = ${res.totalOverflow}.`,
              `Rip-up round ${nextRound}/${maxIterations}: ${res.unroutedNets.length} unrouted net(s), overflow = ${res.totalOverflow}.`,
            ),
      });
      return;
    }

    setAutoPhase((prev) => ({
      ...prev,
      kind: "done",
      message: t(
        "Đã đi hết số bước/vòng tối đa. Hãy tăng số vòng rip-up hoặc Đặt lại.",
        "Reached maximum iterations. Increase rip-up rounds or Reset.",
      ),
    }));
  };

  const handleReset = () => {
    if (mode === "auto") {
      setAutoRoutes({});
      setAutoIterationsUsed(0);
      setAutoPhase({ kind: "idle", seqIndex: 0, ripRound: 0, message: "" });
    } else {
      const initManual: Record<string, ManualNetState> = {};
      for (const net of problem.nets) {
        initManual[net.id] = createInitialManualState(net);
      }
      setManualStates(initManual);
      setManualUndo({});
      const cur = problem.nets.find((n) => n.id === activeManualNetId) ?? problem.nets[0];
      if (cur) {
        const tip = initManual[cur.id].activeTip;
        setActiveLayer(tip.layer);
        setCursor(tip);
      }
      setManualFeedback({
        kind: "info",
        text: t("Đã xóa toàn bộ dây vẽ tay.", "Cleared all manually drawn wires."),
      });
    }
  };

  // Evaluate manual nets live
  const manualEvaluation = useMemo(() => {
    const routes: Record<string, RouteResult> = {};
    const partials: Record<string, PartialManualOverlay> = {};
    const connectedMap: Record<string, boolean> = {};

    for (const net of problem.nets) {
      const state = manualStates[net.id] ?? createInitialManualState(net);
      const ev = evaluateManualRoute(net, state, problem.grid);
      routes[net.id] = ev.route;
      connectedMap[net.id] = ev.connected;
      partials[net.id] = {
        netId: net.id,
        segments: ev.partialSegments,
        vias: ev.partialVias,
        activeTip: state.activeTip,
      };
    }

    return { routes, partials, connectedMap };
  }, [problem.nets, problem.grid, manualStates]);

  const activeManualNet = useMemo(
    () => problem.nets.find((n) => n.id === activeManualNetId) ?? problem.nets[0],
    [problem.nets, activeManualNetId],
  );

  const currentManualState = useMemo(() => {
    if (!activeManualNet) return undefined;
    return manualStates[activeManualNet.id] ?? createInitialManualState(activeManualNet);
  }, [activeManualNet, manualStates]);

  const handleSelectManualNet = (netId: string) => {
    setActiveManualNetId(netId);
    const net = problem.nets.find((n) => n.id === netId);
    if (!net) return;
    const state = manualStates[netId] ?? createInitialManualState(net);
    setActiveLayer(state.activeTip.layer);
    setCursor(state.activeTip);
    setManualFeedback({
      kind: "info",
      text: t(
        `Đang chọn net ${net.name ?? net.id} (${net.pins.length} pin). Đầu vẽ tại (${state.activeTip.x}, ${state.activeTip.y}) trên M${state.activeTip.layer}.`,
        `Selected net ${net.name ?? net.id} (${net.pins.length} pins). Active tip at (${state.activeTip.x}, ${state.activeTip.y}) on M${state.activeTip.layer}.`,
      ),
    });
  };

  const applyManualTarget = useCallback(
    (target: GridPoint3D) => {
      if (!activeManualNet) return;
      const state = manualStates[activeManualNet.id] ?? createInitialManualState(activeManualNet);
      const validation = validateManualStep(
        problem.grid,
        problem.nets,
        state,
        target,
        lang,
      );

      if (!validation.ok) {
        setManualFeedback({
          kind: "error",
          text: validation.reason ?? t("Bước đi không hợp lệ.", "Invalid routing step."),
        });
        return;
      }

      const added = validation.addedEdges ?? [];
      const nextTip = validation.nextTip ?? state.activeTip;
      if (added.length === 0) {
        setManualFeedback({
          kind: "info",
          text: t(
            `Đầu vẽ đang ở (${nextTip.x}, ${nextTip.y}, M${nextTip.layer}). Chọn ô ngang/dọc tiếp theo để nối dây.`,
            `Tip is at (${nextTip.x}, ${nextTip.y}, M${nextTip.layer}). Choose an orthogonal cell to extend wire.`,
          ),
        });
        return;
      }

      const nextState: ManualNetState = {
        netId: activeManualNet.id,
        edges: [...state.edges, ...added],
        activeTip: nextTip,
      };
      setManualUndo((prev) => ({
        ...prev,
        [activeManualNet.id]: [...(prev[activeManualNet.id] ?? []), state],
      }));
      setManualStates((prev) => ({ ...prev, [activeManualNet.id]: nextState }));
      setActiveLayer(nextTip.layer);
      setCursor(nextTip);

      const ev = evaluateManualRoute(activeManualNet, nextState, problem.grid);
      const label = activeManualNet.name ?? activeManualNet.id;
      if (ev.connected) {
        setManualFeedback({
          kind: "ok",
          text: t(
            `Đã nối thông tất cả ${activeManualNet.pins.length} pin của net ${label}!`,
            `All ${activeManualNet.pins.length} pins of net ${label} are connected!`,
          ),
        });
      } else {
        setManualFeedback({
          kind: "info",
          text: t(
            `Đã kéo ${label} tới (${nextTip.x}, ${nextTip.y}) trên M${nextTip.layer}.`,
            `Extended ${label} to (${nextTip.x}, ${nextTip.y}) on M${nextTip.layer}.`,
          ),
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeManualNet, manualStates, problem.grid, problem.nets, lang],
  );

  const handleManualLayerSwitch = (nextLayer: number) => {
    if (nextLayer < 1 || nextLayer > problem.grid.layers) return;
    if (!activeManualNet) {
      setActiveLayer(nextLayer);
      return;
    }
    const state = manualStates[activeManualNet.id] ?? createInitialManualState(activeManualNet);
    if (state.activeTip.layer === nextLayer) {
      setActiveLayer(nextLayer);
      return;
    }
    applyManualTarget({
      x: state.activeTip.x,
      y: state.activeTip.y,
      layer: nextLayer,
    });
  };

  const handleManualUndo = () => {
    if (!activeManualNet) return;
    const stack = manualUndo[activeManualNet.id] ?? [];
    if (stack.length === 0) return;
    const prevState = stack[stack.length - 1];
    setManualUndo((prev) => ({
      ...prev,
      [activeManualNet.id]: stack.slice(0, -1),
    }));
    setManualStates((prev) => ({ ...prev, [activeManualNet.id]: prevState }));
    setActiveLayer(prevState.activeTip.layer);
    setCursor(prevState.activeTip);
    setManualFeedback({
      kind: "info",
      text: t("Đã hoàn tác bước vẽ gần nhất.", "Undid last manual wire step."),
    });
  };

  const handleManualClearNet = () => {
    if (!activeManualNet) return;
    const fresh = createInitialManualState(activeManualNet);
    setManualStates((prev) => ({ ...prev, [activeManualNet.id]: fresh }));
    setManualUndo((prev) => ({ ...prev, [activeManualNet.id]: [] }));
    setActiveLayer(fresh.activeTip.layer);
    setCursor(fresh.activeTip);
    setManualFeedback({
      kind: "info",
      text: t(
        `Đã xóa dây của net ${activeManualNet.name ?? activeManualNet.id}.`,
        `Cleared wires for net ${activeManualNet.name ?? activeManualNet.id}.`,
      ),
    });
  };

  const displayedRoutes = mode === "auto" ? autoRoutes : manualEvaluation.routes;

  const partialManualOverlay =
    mode === "manual" &&
    activeManualNet &&
    !manualEvaluation.connectedMap[activeManualNet.id]
      ? manualEvaluation.partials[activeManualNet.id] ?? null
      : null;

  // Metrics, overflow & DRC computation
  const overflowMap = useMemo(
    () =>
      computeOverflowMap(problem.grid, displayedRoutes, {
        gcellSize: problem.gcellSize,
      }),
    [problem.grid, displayedRoutes, problem.gcellSize],
  );

  const drcReport = useMemo(
    () =>
      drcBasic(displayedRoutes, problem.grid, {
        minSpacing: checkSpacing ? minSpacing : 1,
        spacingMetric: "manhattan",
      }),
    [displayedRoutes, problem.grid, checkSpacing, minSpacing],
  );

  const summaryStats = useMemo(() => {
    let routedCount = 0;
    const unroutedNames: string[] = [];
    let totalWirelength = 0;
    let totalVias = 0;
    let totalCost = 0;

    for (const net of problem.nets) {
      const r = displayedRoutes[net.id];
      if (r?.routed) {
        routedCount += 1;
        for (const seg of r.segments) {
          totalWirelength += seg.length;
        }
        totalVias += r.vias.length;
        totalCost += r.cost;
      } else {
        unroutedNames.push(net.name ?? net.id);
      }
    }

    return {
      totalNets: problem.nets.length,
      routedCount,
      unroutedNames,
      totalWirelength,
      totalVias,
      totalCost,
    };
  }, [problem.nets, displayedRoutes]);

  const grade = useMemo(
    () =>
      gradeRouting(
        {
          totalNets: summaryStats.totalNets,
          routedNets: summaryStats.routedCount,
          unroutedNets: summaryStats.unroutedNames,
          totalOverflow: overflowMap.totalOverflow,
          shortCount: drcReport.shortCount,
          spacingCount: drcReport.spacingCount,
          enforceSpacing: checkSpacing,
        },
        lang,
      ),
    [
      summaryStats.totalNets,
      summaryStats.routedCount,
      summaryStats.unroutedNames,
      overflowMap.totalOverflow,
      drcReport.shortCount,
      drcReport.spacingCount,
      checkSpacing,
      lang,
    ],
  );

  // Persist "routing" completion into shared progress store
  useEffect(() => {
    if (!hydrated || !grade.passed) return;
    setCompletedChallenges((prev) => {
      if (prev.includes("routing")) return prev;
      const next = [...prev, "routing"];
      try {
        localStorage.setItem(PHYSICAL_PROGRESS_KEY, serializePhysicalProgress(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, [hydrated, grade.passed]);

  const activePresetMeta = ROUTING_PRESETS.find((p) => p.id === problem.id);

  return (
    <LabShell
      lang={lang}
      index={spec.index}
      title={spec.title[lang]}
      summary={spec.summary[lang]}
      controls={
        <div className="pd-fp-controls">
          {/* Map Selector */}
          <div className="pd-control-group">
            <label htmlFor="pd-rt-map" className="pd-control-label">
              {t("Bản đồ thử thách / Nguồn net", "Challenge map / Net source")}
            </label>
            <div className="pd-control">
              <select
                id="pd-rt-map"
                value={mapId}
                onChange={(e) => handleMapSelect(e.target.value)}
              >
                {ROUTING_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.title[lang]} ({preset.difficultyLabel[lang]})
                  </option>
                ))}
                <option value="placement">
                  {placementProblem
                    ? placementProblem.title[lang]
                    : t("Từ Placement Lab (localStorage)", "From Placement Lab (localStorage)")}
                </option>
              </select>
            </div>
            <p className="pd-inline-note">
              {activePresetMeta
                ? activePresetMeta.description[lang]
                : problem.description[lang]}
            </p>

            {placementError && (
              <div className="pd-synth-error" role="alert">
                <p>{placementError}</p>
                <div className="pd-rt-inline-actions">
                  <a className="pd-inline-link" href="#/physical/placement">
                    {t("Mở Placement Lab", "Open Placement Lab")}
                  </a>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => handleMapSelect("placement")}
                  >
                    <RefreshCw size={15} aria-hidden="true" />{" "}
                    {t("Kiểm tra lại", "Check again")}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mode Toggle: Auto vs Manual */}
          <div className="pd-control-group">
            <span className="pd-control-label" id="pd-rt-mode-label">
              {t("Chế độ định tuyến", "Routing mode")}
            </span>
            <div className="pd-source-toggle" role="group" aria-labelledby="pd-rt-mode-label">
              <button
                type="button"
                className={mode === "auto" ? "pd-toggle-btn active" : "pd-toggle-btn"}
                aria-pressed={mode === "auto"}
                onClick={() => setMode("auto")}
              >
                {t("Tự động", "Auto Router")}
              </button>
              <button
                type="button"
                className={mode === "manual" ? "pd-toggle-btn active" : "pd-toggle-btn"}
                aria-pressed={mode === "manual"}
                onClick={() => {
                  setMode("manual");
                  if (activeManualNet) {
                    const st =
                      manualStates[activeManualNet.id] ??
                      createInitialManualState(activeManualNet);
                    setActiveLayer(st.activeTip.layer);
                    setCursor(st.activeTip);
                  }
                }}
              >
                {t("Tự định tuyến tay", "Manual Routing")}
              </button>
            </div>
          </div>

          {mode === "auto" ? (
            <>
              <div className="pd-control">
                <label htmlFor="pd-rt-algo">
                  {t("Thuật toán tìm đường", "Routing algorithm")}
                </label>
                <select
                  id="pd-rt-algo"
                  value={algorithm}
                  onChange={(e) => setAlgorithm(e.target.value as "astar" | "bfs")}
                >
                  <option value="astar">A* (A-star)</option>
                  <option value="bfs">Lee BFS</option>
                </select>
              </div>

              <div className="pd-control">
                <label htmlFor="pd-rt-order">{t("Thứ tự net", "Net order")}</label>
                <select
                  id="pd-rt-order"
                  value={order}
                  onChange={(e) => setOrder(e.target.value as NetOrderStrategy)}
                >
                  <option value="input">{t("Theo danh sách", "Input order")}</option>
                  <option value="short-first">{t("Net ngắn trước", "Shortest net first")}</option>
                  <option value="long-first">{t("Net dài trước", "Longest net first")}</option>
                  <option value="fanout-first">{t("Nhiều chân trước", "Highest fanout first")}</option>
                  <option value="seed">{t("Ngẫu nhiên theo seed", "Seeded random order")}</option>
                </select>
              </div>

              {order === "seed" && (
                <div className="pd-control">
                  <div className="pd-control-head">
                    <label htmlFor="pd-rt-seed">Seed</label>
                    <input
                      id="pd-rt-seed"
                      type="number"
                      min={1}
                      max={9999}
                      step={1}
                      value={seed}
                      onChange={(e) => setSeed(clampInt(Number(e.target.value), 1, 9999))}
                    />
                  </div>
                </div>
              )}

              <div className="pd-macro-inputs">
                <label className="pd-mini-field">
                  <span>{t("Phí via", "Via cost")}</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={1}
                    value={viaCost}
                    onChange={(e) => setViaCost(clampInt(Number(e.target.value), 0, 15))}
                  />
                </label>
                <label className="pd-mini-field">
                  <span>{t("Ngược hướng", "Wrong-way")}</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    step={1}
                    value={wrongWayCost}
                    onChange={(e) =>
                      setWrongWayCost(clampInt(Number(e.target.value), 1, 15))
                    }
                  />
                </label>
                <label className="pd-mini-field">
                  <span>{t("Vòng rip-up", "Rip-up max")}</span>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    step={1}
                    value={maxIterations}
                    onChange={(e) =>
                      setMaxIterations(clampInt(Number(e.target.value), 1, 16))
                    }
                  />
                </label>
              </div>

              <div className="pd-rt-action-bar">
                <button
                  type="button"
                  className="primary-button pd-rt-action-btn"
                  onClick={handleAutoRun}
                  data-testid="routing-run-btn"
                >
                  <Play size={16} aria-hidden="true" />
                  <span>{t("Chạy", "Run")}</span>
                </button>
                <button
                  type="button"
                  className="secondary-button pd-rt-action-btn"
                  onClick={handleAutoStep}
                  data-testid="routing-step-btn"
                >
                  <StepForward size={16} aria-hidden="true" />
                  <span>{t("Bước", "Step")}</span>
                </button>
                <button
                  type="button"
                  className="secondary-button pd-rt-action-btn"
                  onClick={handleReset}
                  data-testid="routing-reset-btn"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>{t("Đặt lại", "Reset")}</span>
                </button>
              </div>

              {autoPhase.message && (
                <p className="pd-synth-status" role="status">
                  {autoPhase.message}
                </p>
              )}
            </>
          ) : (
            /* Manual Hand-Routing Controls */
            <div className="pd-selected-macro" data-testid="manual-routing-panel">
              <div className="pd-control">
                <label htmlFor="pd-rt-manual-net">
                  {t("Chọn net để đi dây", "Select net to wire")}
                </label>
                <select
                  id="pd-rt-manual-net"
                  value={activeManualNet?.id ?? ""}
                  onChange={(e) => handleSelectManualNet(e.target.value)}
                >
                  {problem.nets.map((net) => {
                    const done = manualEvaluation.connectedMap[net.id];
                    return (
                      <option key={net.id} value={net.id}>
                        {(net.name ?? net.id)} ({net.pins.length} pin) —{" "}
                        {done ? t("Đã nối", "Connected") : t("Chưa nối", "Open")}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="pd-control-group">
                <span className="pd-control-label">
                  {t("Lớp kim loại đang vẽ (hoặc phím 1–4)", "Active metal layer (or keys 1–4)")}
                </span>
                <div className="pd-rt-layer-btn-grid">
                  {LAYER_STYLES.slice(0, problem.grid.layers).map((st) => (
                    <button
                      key={st.layer}
                      type="button"
                      className={
                        activeLayer === st.layer
                          ? "pd-toggle-btn active"
                          : "pd-toggle-btn"
                      }
                      aria-pressed={activeLayer === st.layer}
                      onClick={() => handleManualLayerSwitch(st.layer)}
                    >
                      {st.name} ({st.directionLabel[lang]})
                    </button>
                  ))}
                </div>
              </div>

              {currentManualState && (
                <p className="pd-inline-note">
                  {t(
                    `Đầu vẽ: (${currentManualState.activeTip.x}, ${currentManualState.activeTip.y}, M${currentManualState.activeTip.layer}) · Con trỏ: (${cursor.x}, ${cursor.y})`,
                    `Tip: (${currentManualState.activeTip.x}, ${currentManualState.activeTip.y}, M${currentManualState.activeTip.layer}) · Cursor: (${cursor.x}, ${cursor.y})`,
                  )}
                </p>
              )}

              <p className="pd-inline-note">
                {t(
                  "Nhấp ô trên lưới hoặc nhấn vào lưới rồi dùng phím Mũi tên + Enter để nối dây ngang/dọc.",
                  "Click grid cells, or focus the canvas and use Arrow keys + Enter to wire orthogonally.",
                )}
              </p>

              <div className="pd-selected-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleManualUndo}
                  disabled={
                    !activeManualNet ||
                    (manualUndo[activeManualNet.id]?.length ?? 0) === 0
                  }
                >
                  <Undo2 size={15} aria-hidden="true" />
                  <span>{t("Hoàn tác", "Undo")}</span>
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleManualClearNet}
                >
                  <Eraser size={15} aria-hidden="true" />
                  <span>{t("Xóa net này", "Clear net")}</span>
                </button>
              </div>

              <button
                type="button"
                className="secondary-button pd-full-btn"
                onClick={handleReset}
                data-testid="manual-reset-all-btn"
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>{t("Đặt lại tất cả", "Reset all nets")}</span>
              </button>

              {manualFeedback && (
                <div
                  role="status"
                  className={
                    manualFeedback.kind === "error"
                      ? "pd-synth-error"
                      : "pd-synth-status"
                  }
                  data-testid="manual-feedback"
                >
                  {manualFeedback.text}
                </div>
              )}
            </div>
          )}

          {/* Layer Visibility + Overflow + Spacing DRC Check */}
          <div className="pd-macro-box">
            <span className="pd-control-label">
              <Layers size={14} aria-hidden="true" />{" "}
              {t("Hiển thị lớp & kiểm tra DRC", "Layer visibility & DRC overlays")}
            </span>

            <div className="pd-rt-layer-toggles">
              {LAYER_STYLES.slice(0, problem.grid.layers).map((st, idx) => (
                <label key={st.layer} className="pd-checkbox-row">
                  <input
                    type="checkbox"
                    checked={Boolean(visibleLayers[idx])}
                    onChange={(e) => {
                      const next = [...visibleLayers];
                      next[idx] = e.target.checked;
                      setVisibleLayers(next);
                    }}
                  />
                  <svg width="24" height="12" viewBox="0 0 24 12" aria-hidden="true">
                    <line
                      x1="1"
                      y1="6"
                      x2="23"
                      y2="6"
                      stroke={st.color}
                      strokeWidth={3}
                      strokeDasharray={st.dasharray}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>
                    {st.name} ({st.directionLabel[lang]})
                  </span>
                </label>
              ))}
            </div>

            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={showOverflow}
                onChange={(e) => setShowOverflow(e.target.checked)}
              />
              <span>
                {t("Bản đồ Congestion / Overflow theo GCell", "GCell Congestion / Overflow Map")}
              </span>
            </label>

            <label className="pd-checkbox-row">
              <input
                type="checkbox"
                checked={checkSpacing}
                onChange={(e) => setCheckSpacing(e.target.checked)}
              />
              <span>
                {t("Bật kiểm tra khoảng cách tối thiểu (DRC)", "Enable DRC min-spacing check")}
              </span>
            </label>

            {checkSpacing && (
              <div className="pd-control">
                <label htmlFor="pd-rt-spacing">
                  {t("Khoảng cách tối thiểu (Manhattan)", "Min spacing (Manhattan tracks)")}
                </label>
                <select
                  id="pd-rt-spacing"
                  value={minSpacing}
                  onChange={(e) => setMinSpacing(Number(e.target.value))}
                >
                  <option value={1}>1 {t("ô (chỉ kiểm short)", "cell (short only)")}</option>
                  <option value={2}>2 {t("ô (tránh sát cạnh)", "cells (clear adjacent)")}</option>
                  <option value={3}>3 {t("ô (rộng)", "cells (wide spacing)")}</option>
                </select>
              </div>
            )}
          </div>
        </div>
      }
      metrics={
        <div className="pd-metrics-stack">
          {/* Challenge Box */}
          <div
            className={`pd-challenge-box ${grade.passed ? "is-pass" : "is-pending"}`}
            role="status"
            aria-live="polite"
            data-testid="routing-challenge-box"
          >
            <div className="pd-challenge-head">
              <strong>
                {t(
                  "Thử thách: 100% net nối xong, overflow = 0",
                  "Challenge: 100% nets routed, overflow = 0",
                )}
              </strong>
              <span className="pd-challenge-status">
                {grade.passed ? (
                  <>
                    <Check size={16} aria-hidden="true" /> {t("Đạt", "Passed")}
                  </>
                ) : (
                  <>
                    <AlertTriangle size={16} aria-hidden="true" />{" "}
                    {t("Chưa đạt", "In progress")}
                  </>
                )}
              </span>
            </div>
            {grade.reasons.length > 0 && (
              <ul className="pd-challenge-reasons">
                {grade.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )}
            {completedChallenges.includes("routing") && (
              <p className="pd-progress-saved">
                {t(
                  "Đã ghi nhận hoàn thành thử thách Routing vào tiến độ.",
                  "Routing challenge completion saved to local progress.",
                )}
              </p>
            )}
          </div>

          {/* Numeric Metrics Table */}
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
                  <td>{t("Net đã định tuyến", "Routed nets")}</td>
                  <td data-testid="metric-routed-nets">
                    {summaryStats.routedCount} / {summaryStats.totalNets}
                    {summaryStats.unroutedNames.length > 0
                      ? ` (${t("Thiếu", "Unrouted")}: ${summaryStats.unroutedNames.join(", ")})`
                      : ""}
                  </td>
                </tr>
                <tr>
                  <td>{t("Tổng độ dài dây", "Total wirelength")}</td>
                  <td data-testid="metric-wirelength">
                    {summaryStats.totalWirelength} {t("đoạn", "units")}
                  </td>
                </tr>
                <tr>
                  <td>{t("Số via chuyển lớp", "Via count")}</td>
                  <td data-testid="metric-vias">{summaryStats.totalVias}</td>
                </tr>
                <tr>
                  <td>{t("Overflow GCell", "GCell overflow")}</td>
                  <td data-testid="metric-overflow">
                    {overflowMap.totalOverflow} ({t("đỉnh", "max")} {overflowMap.maxOverflow})
                  </td>
                </tr>
                <tr>
                  <td>{t("Vi phạm DRC", "DRC violations")}</td>
                  <td data-testid="metric-drc">
                    {drcReport.shortCount} short · {drcReport.spacingCount} spacing
                  </td>
                </tr>
                {mode === "auto" && (
                  <tr>
                    <td>{t("Số vòng rip-up đã chạy", "Rip-up rounds used")}</td>
                    <td>{autoIterationsUsed}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* DRC Violation Text Panel */}
          <div className="pd-violations-panel" role="region" aria-label="DRC">
            <h3>{t("Chi tiết vi phạm DRC", "DRC violation details")}</h3>
            {drcReport.violations.length === 0 ? (
              <p className="pd-violation-clean">
                {t(
                  "Không có lỗi chạm chập (short) hay vi phạm khoảng cách trên lưới.",
                  "Zero shorts or spacing violations detected on the grid.",
                )}
              </p>
            ) : (
              <ul className="pd-violation-list">
                {drcReport.violations.slice(0, 10).map((v, i) => (
                  <li key={`${v.type}-${v.layer}-${i}`}>
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>
                      [{v.type === "short" ? "SHORT" : "SPACING"} · M{v.layer}] {v.message}
                    </span>
                  </li>
                ))}
                {drcReport.violations.length > 10 && (
                  <li>
                    <span>
                      {t(
                        `…và ${drcReport.violations.length - 10} vi phạm khác.`,
                        `…and ${drcReport.violations.length - 10} more violation(s).`,
                      )}
                    </span>
                  </li>
                )}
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
      <RoutingCanvas
        lang={lang}
        grid={problem.grid}
        nets={problem.nets}
        routes={displayedRoutes}
        visibleLayers={visibleLayers}
        showOverflow={showOverflow}
        overflowMap={overflowMap}
        violations={drcReport.violations}
        manualMode={mode === "manual"}
        activeManualNetId={activeManualNet?.id ?? ""}
        activeLayer={activeLayer}
        manualState={currentManualState}
        partialManual={partialManualOverlay}
        cursor={cursor}
        onCursorMove={setCursor}
        onCellActivate={(x, y) => applyManualTarget({ x, y, layer: activeLayer })}
        onSelectLayer={handleManualLayerSwitch}
      />
    </LabShell>
  );
}
