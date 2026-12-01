"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Play,
  RotateCw,
} from "lucide-react";
import type { Lang } from "@/lib/navigation";
import rawExercises from "@/content/physical-exercises.json";
import {
  checkMacros,
  computeFloorplan,
  type Macro,
} from "@/lib/physical/floorplan";
import { generateGridDesign } from "@/lib/physical/generators";
import { hpwl, overlapArea } from "@/lib/physical/hpwl";
import { legalize } from "@/lib/physical/legalize";
import { placeAnneal } from "@/lib/physical/placeAnneal";
import { placeForce } from "@/lib/physical/placeForce";
import { placeRandom } from "@/lib/physical/placeRandom";
import {
  createRoutingGrid,
  drcBasic,
  routeAll,
  type NetOrderStrategy,
  type RouteResult,
} from "@/lib/physical/router";
import { buildPresetProblem, ROUTING_PRESETS } from "@/lib/physical/routingPresets";
import { evaluateFlowLoopTiming } from "@/lib/physical/flowLoop";
import {
  gradeFloorplan,
  gradeFlowLoopExercise,
  gradeHpwlLayoutExercise,
  gradeLegalizeExercise,
  gradeMacroExercise,
  gradeNetOrderExercise,
  gradePlacementHpwlExercise,
  gradeRouting,
  gradeSizingExercise,
  type FloorplanGradeResult,
} from "@/lib/physical/grade";
import type { Design, Point, Rect } from "@/lib/physical/types";

export interface PhysicalExerciseSpec {
  id: string;
  order: number;
  stage: string;
  type: string;
  title: { vi: string; en: string };
  prompt: { vi: string; en: string };
  hint: { vi: string; en: string };
  params: Record<string, unknown>;
}

export const PHYSICAL_EXERCISES = rawExercises as ReadonlyArray<PhysicalExerciseSpec>;

const CHAIN3_DESIGN: Design = {
  name: "chain3",
  warnings: [],
  cells: [
    {
      id: "c0",
      name: "c0",
      type: "INV",
      width: 2,
      height: 1,
      pins: [
        {
          id: "c0.Y",
          cellId: "c0",
          name: "Y",
          direction: "output",
          offset: { x: 1.5, y: 0.5 },
          netId: "n0",
        },
      ],
    },
    {
      id: "c1",
      name: "c1",
      type: "INV",
      width: 2,
      height: 1,
      pins: [
        {
          id: "c1.A",
          cellId: "c1",
          name: "A",
          direction: "input",
          offset: { x: 0.5, y: 0.5 },
          netId: "n0",
        },
        {
          id: "c1.Y",
          cellId: "c1",
          name: "Y",
          direction: "output",
          offset: { x: 1.5, y: 0.5 },
          netId: "n1",
        },
      ],
    },
    {
      id: "c2",
      name: "c2",
      type: "INV",
      width: 2,
      height: 1,
      pins: [
        {
          id: "c2.A",
          cellId: "c2",
          name: "A",
          direction: "input",
          offset: { x: 0.5, y: 0.5 },
          netId: "n1",
        },
      ],
    },
  ],
  nets: [
    { id: "n0", name: "n0", pinIds: ["c0.Y", "c1.A"] },
    { id: "n1", name: "n1", pinIds: ["c1.Y", "c2.A"] },
  ],
};

function toMacros(rawList: unknown): Macro[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((m) => {
    const obj = m as Record<string, unknown>;
    return {
      id: String(obj.id ?? "M0"),
      x: Number(obj.x ?? 8),
      y: Number(obj.y ?? 8),
      w: Number(obj.width ?? obj.w ?? 12),
      h: Number(obj.height ?? obj.h ?? 10),
      halo: Number(obj.halo ?? 2),
    };
  });
}

export default function PhysicalExercisesPanel({
  lang,
  completedIds,
  onMarkCompleted,
}: {
  lang: Lang;
  completedIds: ReadonlyArray<string>;
  onMarkCompleted: (exerciseId: string) => void;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const completedSet = new Set(completedIds);

  const [selectedId, setSelectedId] = useState<string>(PHYSICAL_EXERCISES[0].id);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, FloorplanGradeResult>>({});

  const ex =
    PHYSICAL_EXERCISES.find((e) => e.id === selectedId) ?? PHYSICAL_EXERCISES[0];

  /* --- Exercise 1: Sizing state --- */
  const [coreW, setCoreW] = useState(40);
  const [coreH, setCoreH] = useState(40);
  const [dieW, setDieW] = useState(52);
  const [dieH, setDieH] = useState(52);

  /* --- Exercise 2: Macro placement state --- */
  const ex2Core = (ex.id === "ex-macro"
    ? (ex.params.core as Rect)
    : (PHYSICAL_EXERCISES[1].params.core as Rect)) ?? {
    x: 6,
    y: 6,
    width: 64,
    height: 48,
  };
  const [ex2Macros, setEx2Macros] = useState<Macro[]>(() =>
    toMacros(PHYSICAL_EXERCISES[1].params.initialMacros),
  );

  /* --- Exercise 3: Floorplan challenge state --- */
  const [ex3Util, setEx3Util] = useState(0.82);
  const [ex3Macros, setEx3Macros] = useState<Macro[]>(() =>
    toMacros(PHYSICAL_EXERCISES[2].params.initialMacros),
  );
  const ex3Fp = useMemo(
    () =>
      computeFloorplan({
        totalCellArea: 1920,
        utilization: ex3Util,
        aspectRatio: 1.2,
        margin: 6,
        siteW: 1,
        rowH: 4,
      }),
    [ex3Util],
  );

  /* --- Exercise 4: HPWL 3-cell layout --- */
  const [ex4Pos, setEx4Pos] = useState<Record<string, Point>>({
    c0: { x: 0, y: 0 },
    c1: { x: 8, y: 5 },
    c2: { x: 0, y: 5 },
  });

  /* --- Exercise 5 & 6 shared 24-cell fixture --- */
  const ex5Fixture = useMemo(() => {
    const design = generateGridDesign({ rows: 4, cols: 6, seed: 42 });
    const totalArea = design.cells.reduce(
      (sum, c) => sum + c.width * 1 * c.height * 4,
      0,
    );
    const fp = computeFloorplan({
      totalCellArea: totalArea,
      utilization: 0.65,
      aspectRatio: 1.0,
      margin: 8,
      siteW: 1,
      rowH: 4,
    });
    const randPos = placeRandom(design, fp.core, { seed: 7, siteW: 1, rowH: 4 });
    const randHpwl = hpwl(design, randPos);
    return { design, fp, randPos, randHpwl };
  }, []);

  const [ex5Algo, setEx5Algo] = useState<"random" | "force" | "anneal">("random");
  const [ex5Seed, setEx5Seed] = useState(7);
  const [ex5Iterations, setEx5Iterations] = useState(35);
  const [ex5Temp, setEx5Temp] = useState(120);
  const [ex5Pos, setEx5Pos] = useState<Record<string, Point>>(
    () => ex5Fixture.randPos,
  );

  /* --- Exercise 6: Legalize state --- */
  const ex6Global = useMemo(
    () =>
      placeForce(ex5Fixture.design, ex5Fixture.fp.core, {
        seed: 7,
        siteW: 1,
        rowH: 4,
        iterations: 35,
      }).positions,
    [ex5Fixture],
  );
  const [ex6Legalized, setEx6Legalized] = useState(false);
  const ex6ActivePos = useMemo(
    () =>
      ex6Legalized
        ? legalize(ex5Fixture.design, ex6Global, ex5Fixture.fp.rows, {
            siteW: 1,
            rowH: 4,
          })
        : ex6Global,
    [ex6Legalized, ex5Fixture, ex6Global],
  );

  /* --- Exercise 7: Routing 100% + Overflow = 0 --- */
  const bottleneckPreset = useMemo(
    () => ROUTING_PRESETS.find((p) => p.id === "hard-bottleneck") ?? ROUTING_PRESETS[2],
    [],
  );
  const [ex7Algo, setEx7Algo] = useState<"bfs" | "astar">("astar");
  const [ex7Order, setEx7Order] = useState<NetOrderStrategy>("input");
  const [ex7RipUp, setEx7RipUp] = useState(0);
  const [ex7ViaCost, setEx7ViaCost] = useState(2);
  const [ex7RouteRes, setEx7RouteRes] = useState(() => {
    const p = buildPresetProblem(bottleneckPreset);
    return routeAll(p.nets, p.grid, {
      algorithm: "astar",
      order: "input",
      maxIterations: 1,
      seed: 11,
      gcellSize: p.gcellSize,
    });
  });

  /* --- Exercise 8: Net ordering 1-pass --- */
  const [ex8Order, setEx8Order] = useState<NetOrderStrategy>("input");
  const [ex8ViaCost, setEx8ViaCost] = useState(2);
  const [ex8WrongCost, setEx8WrongCost] = useState(3);
  const [ex8RouteRes, setEx8RouteRes] = useState(() => {
    const p = buildPresetProblem(bottleneckPreset);
    return routeAll(p.nets, p.grid, {
      algorithm: "astar",
      order: "input",
      maxIterations: 1,
      seed: 11,
      gcellSize: p.gcellSize,
    });
  });

  /* --- Exercise 9: DRC Cleanup (minSpacing = 2) --- */
  const [ex9Layer, setEx9Layer] = useState<1 | 3>(1);
  const [ex9TrackY, setEx9TrackY] = useState(3);
  const drcGrid = useMemo(
    () => createRoutingGrid({ width: 6, height: 5, layers: 4 }),
    [],
  );
  const drcRoutes = useMemo((): Record<string, RouteResult> => {
    const segA = {
      layer: 1,
      from: { x: 0, y: 2 },
      to: { x: 5, y: 2 },
      direction: "horizontal" as const,
      preferred: true,
      length: 5,
      cost: 5,
    };
    const busBSegments: RouteResult["segments"] = [
      {
        layer: ex9Layer,
        from: { x: 0, y: ex9TrackY },
        to: { x: 5, y: ex9TrackY },
        direction: "horizontal",
        preferred: true,
        length: 5,
        cost: 5,
      },
    ];
    if (ex9TrackY !== 3) {
      busBSegments.push(
        {
          layer: 2,
          from: { x: 0, y: 3 },
          to: { x: 0, y: ex9TrackY },
          direction: "vertical",
          preferred: true,
          length: Math.abs(ex9TrackY - 3),
          cost: Math.abs(ex9TrackY - 3),
        },
        {
          layer: 2,
          from: { x: 5, y: 3 },
          to: { x: 5, y: ex9TrackY },
          direction: "vertical",
          preferred: true,
          length: Math.abs(ex9TrackY - 3),
          cost: Math.abs(ex9TrackY - 3),
        },
      );
    }
    return {
      bus_a: {
        routed: true,
        algorithm: "astar",
        segments: [segA],
        vias: [],
        pathPoints: [],
        cost: 5,
        expandedNodes: 5,
        pinCount: 2,
      },
      bus_b: {
        routed: true,
        algorithm: "astar",
        segments: busBSegments,
        vias:
          ex9Layer === 3
            ? [
                { x: 0, y: 3, fromLayer: 1, toLayer: 3, cost: 4 },
                { x: 5, y: 3, fromLayer: 1, toLayer: 3, cost: 4 },
              ]
            : [],
        pathPoints: [],
        cost: 5,
        expandedNodes: 5,
        pinCount: 2,
      },
    };
  }, [ex9Layer, ex9TrackY]);
  const ex9Drc = useMemo(
    () => drcBasic(drcRoutes, drcGrid, { minSpacing: 2 }),
    [drcRoutes, drcGrid],
  );

  /* --- Exercise 10: Timing loop closure --- */
  const [ex10WireUm, setEx10WireUm] = useState(1250);
  const [ex10ClkNs, setEx10ClkNs] = useState(10.0);
  const ex10Timing = useMemo(
    () =>
      evaluateFlowLoopTiming({
        wireLengthUm: ex10WireUm,
        clockPeriodNs: ex10ClkNs,
        logicDelayNs: 6.8,
        setupTimeNs: 0.6,
      }),
    [ex10WireUm, ex10ClkNs],
  );

  const recordGrade = (id: string, res: FloorplanGradeResult) => {
    setFeedback((prev) => ({ ...prev, [id]: res }));
    if (res.passed) {
      onMarkCompleted(id);
    }
  };

  const runExerciseCheck = () => {
    switch (ex.id) {
      case "ex-sizing": {
        const res = gradeSizingExercise(
          { totalCellArea: 1800, margin: 6, coreW, coreH, dieW, dieH },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
      case "ex-macro": {
        recordGrade(ex.id, gradeMacroExercise(ex2Core, ex2Macros, lang));
        break;
      }
      case "ex-floorplan-util": {
        recordGrade(
          ex.id,
          gradeFloorplan(
            {
              achievedUtilization: ex3Fp.achievedUtilization,
              core: ex3Fp.core,
              macros: ex3Macros,
            },
            lang,
          ),
        );
        break;
      }
      case "ex-hpwl-layout": {
        recordGrade(
          ex.id,
          gradeHpwlLayoutExercise(
            {
              design: CHAIN3_DESIGN,
              positions: ex4Pos,
              core: { x: 0, y: 0, width: 10, height: 6 },
              maxHpwl: 9.0,
            },
            lang,
          ),
        );
        break;
      }
      case "ex-placement-vs-random": {
        let nextPos = ex5Pos;
        if (ex5Algo === "random") {
          nextPos = placeRandom(ex5Fixture.design, ex5Fixture.fp.core, {
            seed: ex5Seed,
            siteW: 1,
            rowH: 4,
          });
        } else if (ex5Algo === "force") {
          nextPos = placeForce(ex5Fixture.design, ex5Fixture.fp.core, {
            seed: ex5Seed,
            siteW: 1,
            rowH: 4,
            iterations: ex5Iterations,
          }).positions;
        } else {
          nextPos = placeAnneal(ex5Fixture.design, ex5Fixture.fp.core, {
            seed: ex5Seed,
            siteW: 1,
            rowH: 4,
            initialTemp: ex5Temp,
            coolingRate: 0.94,
            iterations: Math.max(80, ex5Iterations),
          }).positions;
        }
        setEx5Pos(nextPos);
        const res = gradePlacementHpwlExercise(
          {
            design: ex5Fixture.design,
            positions: nextPos,
            core: ex5Fixture.fp.core,
            baselineHpwl: ex5Fixture.randHpwl,
            minReductionPct: 30,
            siteW: 1,
            rowH: 4,
          },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
      case "ex-legalize": {
        const res = gradeLegalizeExercise(
          {
            design: ex5Fixture.design,
            positions: ex6ActivePos,
            rows: ex5Fixture.fp.rows,
            siteW: 1,
            rowH: 4,
          },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
      case "ex-routing-100": {
        const prob = buildPresetProblem(bottleneckPreset, { viaCost: ex7ViaCost });
        const run = routeAll(prob.nets, prob.grid, {
          algorithm: ex7Algo,
          order: ex7Order,
          maxIterations: ex7RipUp + 1,
          seed: 11,
          gcellSize: prob.gcellSize,
        });
        setEx7RouteRes(run);
        const drc = drcBasic(run.routes, prob.grid);
        const res = gradeRouting(
          {
            totalNets: prob.nets.length,
            routedNets: prob.nets.length - run.unroutedNets.length,
            unroutedNets: run.unroutedNets,
            totalOverflow: run.totalOverflow,
            shortCount: drc.shortCount,
          },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
      case "ex-net-order": {
        const prob = buildPresetProblem(bottleneckPreset, {
          viaCost: ex8ViaCost,
          wrongWayCost: ex8WrongCost,
        });
        const run = routeAll(prob.nets, prob.grid, {
          algorithm: "astar",
          order: ex8Order,
          maxIterations: 1,
          seed: 11,
          gcellSize: prob.gcellSize,
        });
        setEx8RouteRes(run);
        const drc = drcBasic(run.routes, prob.grid);
        const res = gradeNetOrderExercise(
          {
            totalNets: prob.nets.length,
            routedNets: prob.nets.length - run.unroutedNets.length,
            unroutedNets: run.unroutedNets,
            totalOverflow: run.totalOverflow,
            shortCount: drc.shortCount,
            ripUpIterationsUsed: 0,
            maxAllowedRipUp: 0,
          },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
      case "ex-drc-cleanup": {
        const res = gradeRouting(
          {
            totalNets: 2,
            routedNets: 2,
            totalOverflow: 0,
            shortCount: ex9Drc.shortCount,
            spacingCount: ex9Drc.spacingCount,
            enforceSpacing: true,
          },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
      case "ex-timing-loop": {
        const res = gradeFlowLoopExercise(
          {
            wireLengthUm: ex10WireUm,
            clockPeriodNs: ex10ClkNs,
            logicDelayNs: 6.8,
            setupTimeNs: 0.6,
            maxClockPeriodNs: 10.5,
          },
          lang,
        );
        recordGrade(ex.id, res);
        break;
      }
    }
  };

  const currentFeedback = feedback[ex.id];
  const passedCount = PHYSICAL_EXERCISES.filter((item) =>
    completedSet.has(item.id),
  ).length;

  return (
    <section
      className="pd-exercises-section"
      aria-label={t(
        "Bài tập tự chấm Physical Design",
        "Self-grading Physical Design exercises",
      )}
      data-testid="physical-exercises-panel"
    >
      <div className="pd-ex-head">
        <div>
          <span className="section-index">§3 · SELF-CHECK EXERCISES</span>
          <h2>
            {t(
              "Bài tập tự chấm Physical Design",
              "Self-Grading Physical Design Exercises",
            )}{" "}
            ({passedCount}/{PHYSICAL_EXERCISES.length})
          </h2>
          <p className="pd-summary">
            {t(
              "Mỗi bài kiểm tra theo điều kiện vật lý/hình học (nhiều lời giải hợp lệ đều được chấp nhận) bằng grade.ts.",
              "Every exercise grades against physical and geometric conditions (multiple valid solutions accepted) via grade.ts.",
            )}
          </p>
        </div>
      </div>

      <div className="pd-ex-layout">
        <div
          className="pd-ex-list"
          role="tablist"
          aria-label={t("Danh sách bài tập Physical", "Physical exercise list")}
        >
          {PHYSICAL_EXERCISES.map((item) => {
            const done = completedSet.has(item.id);
            const active = item.id === ex.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                data-testid={`pd-ex-tab-${item.id}`}
                aria-selected={active}
                className={[
                  "pd-ex-tab",
                  active ? "is-active" : "",
                  done ? "is-done" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => {
                  setSelectedId(item.id);
                  setShowHint(false);
                }}
              >
                <span className="pd-ex-status-mark" aria-hidden="true">
                  {done ? "✓" : String(item.order).padStart(2, "0")}
                </span>
                <span>{item.title[lang]}</span>
              </button>
            );
          })}
        </div>

        <div className="pd-ex-workspace panel" data-testid="pd-ex-workspace">
          <div className="pd-ex-title-row">
            <h3>{ex.title[lang]}</h3>
            {completedSet.has(ex.id) && (
              <span className="pd-fd-done-badge">
                <CheckCircle2 size={14} aria-hidden="true" />
                {t("Đã đạt", "Passed")}
              </span>
            )}
          </div>
          <p className="pd-ex-prompt">{ex.prompt[lang]}</p>

          {/* Interactive Body by Exercise ID */}
          {ex.id === "ex-sizing" && (
            <div className="pd-ex-body">
              <div className="pd-ex-grid-4">
                <label className="pd-mini-field">
                  <span>Core W</span>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={coreW}
                    data-testid="ex-sizing-core-w"
                    onChange={(e) => setCoreW(Number(e.target.value) || 0)}
                  />
                </label>
                <label className="pd-mini-field">
                  <span>Core H</span>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={coreH}
                    data-testid="ex-sizing-core-h"
                    onChange={(e) => setCoreH(Number(e.target.value) || 0)}
                  />
                </label>
                <label className="pd-mini-field">
                  <span>Die W</span>
                  <input
                    type="number"
                    min={10}
                    max={250}
                    value={dieW}
                    data-testid="ex-sizing-die-w"
                    onChange={(e) => setDieW(Number(e.target.value) || 0)}
                  />
                </label>
                <label className="pd-mini-field">
                  <span>Die H</span>
                  <input
                    type="number"
                    min={10}
                    max={250}
                    value={dieH}
                    data-testid="ex-sizing-die-h"
                    onChange={(e) => setDieH(Number(e.target.value) || 0)}
                  />
                </label>
              </div>
              <p className="pd-inline-note">
                {t("Utilization thực tế hiện tại:", "Live achieved utilization:")}{" "}
                <strong>
                  {coreW * coreH > 0
                    ? `${((1800 / (coreW * coreH)) * 100).toFixed(1)}%`
                    : "—"}
                </strong>{" "}
                · Aspect:{" "}
                <strong>{coreH > 0 ? (coreW / coreH).toFixed(2) : "—"}</strong>
              </p>
            </div>
          )}

          {ex.id === "ex-macro" && (
            <div className="pd-ex-body">
              <svg
                className="pd-ex-mini-svg"
                viewBox="0 0 76 60"
                role="img"
                aria-label={t("Vùng Core và 3 macro", "Core area and 3 macros")}
              >
                <rect x={0} y={0} width={76} height={60} className="pd-fp-die" />
                <rect
                  x={ex2Core.x}
                  y={ex2Core.y}
                  width={ex2Core.width}
                  height={ex2Core.height}
                  className="pd-fp-core-outline"
                />
                {ex2Macros.map((m) => {
                  const v = checkMacros(ex2Core, ex2Macros).some(
                    (vi) => vi.macroId === m.id || vi.otherMacroId === m.id,
                  );
                  return (
                    <g
                      key={m.id}
                      className={
                        v ? "pd-fp-macro-group is-violation" : "pd-fp-macro-group"
                      }
                    >
                      <rect
                        x={m.x - m.halo}
                        y={m.y - m.halo}
                        width={m.w + 2 * m.halo}
                        height={m.h + 2 * m.halo}
                        className="pd-fp-macro-halo"
                      />
                      <rect
                        x={m.x}
                        y={m.y}
                        width={m.w}
                        height={m.h}
                        className="pd-fp-macro-body"
                      />
                      <text
                        x={m.x + m.w / 2}
                        y={m.y + m.h / 2 + 2}
                        className="pd-fp-macro-label"
                      >
                        {m.id}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="pd-ex-macro-rows">
                {ex2Macros.map((m, idx) => (
                  <div key={m.id} className="pd-ex-macro-row">
                    <strong>
                      {m.id} ({m.w}×{m.h}, halo {m.halo})
                    </strong>
                    <label className="pd-mini-field">
                      <span>x</span>
                      <input
                        type="number"
                        value={m.x}
                        data-testid={`ex-macro-${m.id}-x`}
                        onChange={(e) => {
                          const nx = Number(e.target.value) || 0;
                          setEx2Macros((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, x: nx } : item,
                            ),
                          );
                        }}
                      />
                    </label>
                    <label className="pd-mini-field">
                      <span>y</span>
                      <input
                        type="number"
                        value={m.y}
                        data-testid={`ex-macro-${m.id}-y`}
                        onChange={(e) => {
                          const ny = Number(e.target.value) || 0;
                          setEx2Macros((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, y: ny } : item,
                            ),
                          );
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() =>
                        setEx2Macros((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, w: item.h, h: item.w }
                              : item,
                          ),
                        )
                      }
                    >
                      <RotateCw size={14} aria-hidden="true" /> 90°
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {ex.id === "ex-floorplan-util" && (
            <div className="pd-ex-body">
              <div className="pd-control">
                <div className="pd-control-head">
                  <label htmlFor="ex3-util">
                    {t("Target Utilization", "Target Utilization")}
                  </label>
                  <span className="pd-inline-val">
                    {Math.round(ex3Util * 100)}% →{" "}
                    {t("Thực tế", "Achieved")}:{" "}
                    {(ex3Fp.achievedUtilization * 100).toFixed(1)}%
                  </span>
                </div>
                <input
                  id="ex3-util"
                  type="range"
                  min={0.4}
                  max={0.9}
                  step={0.01}
                  value={ex3Util}
                  onChange={(e) => setEx3Util(Number(e.target.value))}
                />
              </div>
              <p className="pd-inline-note">
                Core: ({ex3Fp.core.x}, {ex3Fp.core.y}),{" "}
                {ex3Fp.core.width.toFixed(1)}×{ex3Fp.core.height.toFixed(1)}
              </p>
              <div className="pd-ex-macro-rows">
                {ex3Macros.map((m, idx) => (
                  <div key={m.id} className="pd-ex-macro-row">
                    <strong>
                      {m.id} ({m.w}×{m.h}, halo {m.halo})
                    </strong>
                    <label className="pd-mini-field">
                      <span>x</span>
                      <input
                        type="number"
                        value={m.x}
                        onChange={(e) => {
                          const nx = Number(e.target.value) || 0;
                          setEx3Macros((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, x: nx } : item,
                            ),
                          );
                        }}
                      />
                    </label>
                    <label className="pd-mini-field">
                      <span>y</span>
                      <input
                        type="number"
                        value={m.y}
                        onChange={(e) => {
                          const ny = Number(e.target.value) || 0;
                          setEx3Macros((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, y: ny } : item,
                            ),
                          );
                        }}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {ex.id === "ex-hpwl-layout" && (
            <div className="pd-ex-body">
              <div className="pd-ex-macro-rows">
                {CHAIN3_DESIGN.cells.map((cell) => {
                  const pos = ex4Pos[cell.id];
                  return (
                    <div key={cell.id} className="pd-ex-macro-row">
                      <strong>{cell.id} (2×1)</strong>
                      <label className="pd-mini-field">
                        <span>x (0..8)</span>
                        <input
                          type="number"
                          min={0}
                          max={8}
                          value={pos.x}
                          onChange={(e) =>
                            setEx4Pos((prev) => ({
                              ...prev,
                              [cell.id]: {
                                ...prev[cell.id],
                                x: Number(e.target.value) || 0,
                              },
                            }))
                          }
                        />
                      </label>
                      <label className="pd-mini-field">
                        <span>y (0..5)</span>
                        <input
                          type="number"
                          min={0}
                          max={5}
                          value={pos.y}
                          onChange={(e) =>
                            setEx4Pos((prev) => ({
                              ...prev,
                              [cell.id]: {
                                ...prev[cell.id],
                                y: Number(e.target.value) || 0,
                              },
                            }))
                          }
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
              <p className="pd-inline-note">
                HPWL:{" "}
                <strong>{hpwl(CHAIN3_DESIGN, ex4Pos).toFixed(2)}</strong> ·
                Overlap:{" "}
                <strong>
                  {overlapArea(CHAIN3_DESIGN, ex4Pos, {
                    siteW: 1,
                    rowH: 1,
                  }).toFixed(2)}
                </strong>
              </p>
            </div>
          )}

          {ex.id === "ex-placement-vs-random" && (
            <div className="pd-ex-body">
              <div className="pd-rt-two-col">
                <label className="pd-control">
                  <span>{t("Thuật toán", "Algorithm")}</span>
                  <select
                    value={ex5Algo}
                    onChange={(e) =>
                      setEx5Algo(
                        e.target.value as "random" | "force" | "anneal",
                      )
                    }
                  >
                    <option value="random">PlaceRandom</option>
                    <option value="force">Force-Directed</option>
                    <option value="anneal">Simulated Annealing</option>
                  </select>
                </label>
                <label className="pd-mini-field">
                  <span>Seed</span>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={ex5Seed}
                    onChange={(e) => setEx5Seed(Number(e.target.value) || 1)}
                  />
                </label>
                <label className="pd-mini-field">
                  <span>{t("Số vòng", "Iterations")}</span>
                  <input
                    type="number"
                    min={5}
                    max={250}
                    value={ex5Iterations}
                    onChange={(e) =>
                      setEx5Iterations(Math.max(5, Number(e.target.value) || 35))
                    }
                  />
                </label>
                {ex5Algo === "anneal" && (
                  <label className="pd-mini-field">
                    <span>T0 (SA)</span>
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={ex5Temp}
                      onChange={(e) =>
                        setEx5Temp(Math.max(10, Number(e.target.value) || 120))
                      }
                    />
                  </label>
                )}
              </div>
              <p className="pd-inline-note">
                Baseline Random HPWL:{" "}
                <strong>{ex5Fixture.randHpwl.toFixed(1)}</strong> ·{" "}
                {t("Mục tiêu", "Target")} ≤{" "}
                <strong>{(ex5Fixture.randHpwl * 0.7).toFixed(1)}</strong> (−30%) ·{" "}
                {t("Hiện tại", "Current")}:{" "}
                <strong>{hpwl(ex5Fixture.design, ex5Pos).toFixed(1)}</strong>
              </p>
            </div>
          )}

          {ex.id === "ex-legalize" && (
            <div className="pd-ex-body">
              <div className="pd-rt-inline-actions">
                <button
                  type="button"
                  className={ex6Legalized ? "secondary-button" : "primary-button"}
                  onClick={() => setEx6Legalized((v) => !v)}
                >
                  {ex6Legalized
                    ? t("Quay lại Global (chồng lấn)", "Revert to Global (overlapped)")
                    : t("Chạy Legalize vào hàng/site", "Run Legalize onto rows/sites")}
                </button>
              </div>
              <p className="pd-inline-note">
                Overlap Area:{" "}
                <strong>
                  {overlapArea(ex5Fixture.design, ex6ActivePos, {
                    siteW: 1,
                    rowH: 4,
                  }).toFixed(2)}
                </strong>{" "}
                · HPWL:{" "}
                <strong>{hpwl(ex5Fixture.design, ex6ActivePos).toFixed(1)}</strong>
              </p>
            </div>
          )}

          {ex.id === "ex-routing-100" && (
            <div className="pd-ex-body">
              <div className="pd-rt-two-col">
                <label className="pd-control">
                  <span>{t("Thuật toán", "Algorithm")}</span>
                  <select
                    value={ex7Algo}
                    onChange={(e) =>
                      setEx7Algo(e.target.value as "bfs" | "astar")
                    }
                  >
                    <option value="bfs">Lee BFS</option>
                    <option value="astar">A*</option>
                  </select>
                </label>
                <label className="pd-control">
                  <span>{t("Thứ tự net", "Net order")}</span>
                  <select
                    value={ex7Order}
                    onChange={(e) =>
                      setEx7Order(e.target.value as NetOrderStrategy)
                    }
                  >
                    <option value="input">Input order</option>
                    <option value="short-first">Short-first</option>
                    <option value="long-first">Long-first</option>
                    <option value="fanout-first">Fanout-first</option>
                  </select>
                </label>
                <label className="pd-mini-field">
                  <span>{t("Vòng rip-up", "Rip-up rounds")}</span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={ex7RipUp}
                    onChange={(e) =>
                      setEx7RipUp(Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </label>
                <label className="pd-mini-field">
                  <span>Via cost</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={ex7ViaCost}
                    onChange={(e) =>
                      setEx7ViaCost(Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </label>
              </div>
              <p className="pd-inline-note">
                Routed:{" "}
                <strong>
                  {bottleneckPreset.nets.length -
                    ex7RouteRes.unroutedNets.length}
                  /{bottleneckPreset.nets.length}
                </strong>{" "}
                · Overflow: <strong>{ex7RouteRes.totalOverflow}</strong>
              </p>
            </div>
          )}

          {ex.id === "ex-net-order" && (
            <div className="pd-ex-body">
              <div className="pd-rt-two-col">
                <label className="pd-control">
                  <span>{t("Thứ tự net (1 lượt)", "Net order (1-pass)")}</span>
                  <select
                    value={ex8Order}
                    onChange={(e) =>
                      setEx8Order(e.target.value as NetOrderStrategy)
                    }
                  >
                    <option value="input">Input order</option>
                    <option value="short-first">Short-first</option>
                    <option value="long-first">Long-first</option>
                    <option value="fanout-first">Fanout-first</option>
                  </select>
                </label>
                <label className="pd-mini-field">
                  <span>Via cost</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={ex8ViaCost}
                    onChange={(e) =>
                      setEx8ViaCost(Math.max(0, Number(e.target.value) || 0))
                    }
                  />
                </label>
                <label className="pd-mini-field">
                  <span>Wrong-way cost</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={ex8WrongCost}
                    onChange={(e) =>
                      setEx8WrongCost(Math.max(1, Number(e.target.value) || 1))
                    }
                  />
                </label>
              </div>
              <p className="pd-inline-note">
                Rip-up = 0 (1 pass) · Routed:{" "}
                <strong>
                  {bottleneckPreset.nets.length -
                    ex8RouteRes.unroutedNets.length}
                  /{bottleneckPreset.nets.length}
                </strong>{" "}
                · Overflow: <strong>{ex8RouteRes.totalOverflow}</strong>
              </p>
            </div>
          )}

          {ex.id === "ex-drc-cleanup" && (
            <div className="pd-ex-body">
              <div className="pd-rt-two-col">
                <label className="pd-control">
                  <span>{t("Lớp kim loại của bus_b", "Metal layer for bus_b")}</span>
                  <select
                    value={ex9Layer}
                    onChange={(e) =>
                      setEx9Layer(Number(e.target.value) as 1 | 3)
                    }
                  >
                    <option value={1}>M1 ({t("cùng lớp bus_a", "same as bus_a")})</option>
                    <option value={3}>M3 ({t("qua via lên tầng trên", "via bridge to M3")})</option>
                  </select>
                </label>
                <label className="pd-control">
                  <span>{t("Rãnh y của bus_b", "Track y for bus_b")}</span>
                  <select
                    value={ex9TrackY}
                    onChange={(e) => setEx9TrackY(Number(e.target.value))}
                  >
                    <option value={3}>y = 3 ({t("kề bus_a y=2", "adjacent to bus_a y=2")})</option>
                    <option value={4}>y = 4 ({t("cách bus_a 2 ô", "2 tracks away")})</option>
                    <option value={0}>y = 0 ({t("cách bus_a 2 ô", "2 tracks away")})</option>
                  </select>
                </label>
              </div>
              <p className="pd-inline-note">
                DRC Shorts: <strong>{ex9Drc.shortCount}</strong> · DRC Spacing
                (minSpacing = 2): <strong>{ex9Drc.spacingCount}</strong>
              </p>
            </div>
          )}

          {ex.id === "ex-timing-loop" && (
            <div className="pd-ex-body">
              <div className="pd-control">
                <div className="pd-control-head">
                  <label htmlFor="ex10-wire">
                    {t("Độ dài dây L (µm)", "Wire length L (µm)")}
                  </label>
                  <span className="pd-inline-val">{ex10WireUm} µm</span>
                </div>
                <input
                  id="ex10-wire"
                  type="range"
                  min={200}
                  max={1800}
                  step={20}
                  value={ex10WireUm}
                  onChange={(e) => setEx10WireUm(Number(e.target.value))}
                />
              </div>
              <div className="pd-control">
                <div className="pd-control-head">
                  <label htmlFor="ex10-clk">
                    {t("T_clk (tối đa 10.5 ns)", "T_clk (max 10.5 ns)")}
                  </label>
                  <span className="pd-inline-val">{ex10ClkNs.toFixed(1)} ns</span>
                </div>
                <input
                  id="ex10-clk"
                  type="range"
                  min={9.0}
                  max={11.5}
                  step={0.1}
                  value={ex10ClkNs}
                  onChange={(e) => setEx10ClkNs(Number(e.target.value))}
                />
              </div>
              <p className="pd-inline-note">
                Setup Slack:{" "}
                <strong className={ex10Timing.passed ? "is-pass" : "is-fail"}>
                  {ex10Timing.slackNs >= 0 ? "+" : ""}
                  {ex10Timing.slackNs.toFixed(2)} ns
                </strong>
              </p>
            </div>
          )}

          <div className="pd-ex-actions">
            <button
              type="button"
              className="primary-button"
              data-testid="pd-ex-check-btn"
              onClick={runExerciseCheck}
            >
              <Play size={14} aria-hidden="true" />
              <span>{t("Kiểm tra & tự chấm", "Check & Grade")}</span>
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowHint((v) => !v)}
            >
              <HelpCircle size={14} aria-hidden="true" />
              <span>{showHint ? t("Ẩn gợi ý", "Hide hint") : t("Mở gợi ý", "Show hint")}</span>
            </button>
          </div>

          {showHint && (
            <p className="pd-preset-banner">{ex.hint[lang]}</p>
          )}

          {currentFeedback && (
            <div
              className={
                currentFeedback.passed
                  ? "pd-challenge-box is-pass"
                  : "pd-challenge-box is-pending"
              }
              role="status"
              data-testid="pd-ex-feedback"
            >
              <div className="pd-challenge-head">
                <span className="pd-challenge-status">
                  {currentFeedback.passed ? (
                    <CheckCircle2 size={16} aria-hidden="true" />
                  ) : (
                    <AlertTriangle size={16} aria-hidden="true" />
                  )}
                  {currentFeedback.passed
                    ? t("Đạt yêu cầu! Đã lưu tiến độ.", "Passed! Progress saved.")
                    : t("Chưa đạt điều kiện:", "Conditions not yet met:")}
                </span>
              </div>
              {currentFeedback.reasons.length > 0 && (
                <ul className="pd-challenge-reasons">
                  {currentFeedback.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
