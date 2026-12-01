import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  exportPhysicalProgressJson,
  gradeFloorplan,
  gradeFlowLoopExercise,
  gradeHpwlLayoutExercise,
  gradeLegalizeExercise,
  gradeMacroExercise,
  gradeNetOrderExercise,
  gradePlacementHpwlExercise,
  gradeRouting,
  gradeSizingExercise,
  importPhysicalProgressJson,
  readPhysicalProgress,
  savePhysicalProgress,
} from "../lib/physical/grade";
import { computeFloorplan } from "../lib/physical/floorplan";
import { generateGridDesign } from "../lib/physical/generators";
import { hpwl } from "../lib/physical/hpwl";
import { legalize } from "../lib/physical/legalize";
import { placeAnneal } from "../lib/physical/placeAnneal";
import { placeForce } from "../lib/physical/placeForce";
import { placeRandom } from "../lib/physical/placeRandom";
import { createRoutingGrid, drcBasic, routeAll } from "../lib/physical/router";
import { buildPresetProblem, ROUTING_PRESETS } from "../lib/physical/routingPresets";
import type { Design } from "../lib/physical/types";

interface PhysicalExerciseItem {
  id: string;
  order: number;
  stage: string;
  type: string;
  title: { vi: string; en: string };
  prompt: { vi: string; en: string };
  hint: { vi: string; en: string };
  params: Record<string, unknown>;
}

const exercises = JSON.parse(
  readFileSync(join(process.cwd(), "content/physical-exercises.json"), "utf8"),
) as PhysicalExerciseItem[];

test("content/physical-exercises.json defines 10 bilingual self-grading exercises with unique IDs", () => {
  assert.ok(exercises.length >= 8 && exercises.length <= 10);
  const seen = new Set<string>();
  for (const ex of exercises) {
    assert.ok(ex.id && !seen.has(ex.id), `Duplicate or missing id: ${ex.id}`);
    seen.add(ex.id);
    assert.ok(ex.title.vi.trim().length > 0 && ex.title.en.trim().length > 0);
    assert.ok(ex.prompt.vi.trim().length > 0 && ex.prompt.en.trim().length > 0);
    assert.ok(ex.hint.vi.trim().length > 0 && ex.hint.en.trim().length > 0);
  }
});

test("sizing & macro & floorplan condition graders accept multiple valid solutions and reject violations", () => {
  // Sizing accepts both 54x52 and 52x54 (both yield util ~64.1%, die = core + 12)
  assert.equal(
    gradeSizingExercise({
      totalCellArea: 1800,
      margin: 6,
      coreW: 54,
      coreH: 52,
      dieW: 66,
      dieH: 64,
    }).passed,
    true,
  );
  assert.equal(
    gradeSizingExercise({
      totalCellArea: 1800,
      margin: 6,
      coreW: 52,
      coreH: 56,
      dieW: 68,
      dieH: 70,
    }).passed,
    true,
  );
  // Rejects bad utilization or tight die
  const badSize = gradeSizingExercise({
    totalCellArea: 1800,
    margin: 6,
    coreW: 40,
    coreH: 40,
    dieW: 50,
    dieH: 50,
  });
  assert.equal(badSize.passed, false);
  assert.ok(badSize.reasons.length >= 2);

  // Macro placement condition
  const core = { x: 6, y: 6, width: 64, height: 48 };
  assert.equal(
    gradeMacroExercise(core, [
      { id: "M0", x: 10, y: 10, w: 20, h: 14, halo: 3 },
      { id: "M1", x: 38, y: 10, w: 18, h: 12, halo: 3 },
      { id: "M2", x: 10, y: 34, w: 14, h: 10, halo: 2 },
    ]).passed,
    true,
  );
  assert.equal(
    gradeMacroExercise(core, [
      { id: "M0", x: 8, y: 8, w: 20, h: 14, halo: 3 },
      { id: "M1", x: 20, y: 14, w: 18, h: 12, halo: 3 },
    ]).passed,
    false,
  );

  // Floorplan challenge accepts 65% util with clean macros
  const fp = computeFloorplan({
    totalCellArea: 1920,
    utilization: 0.65,
    aspectRatio: 1.2,
    margin: 6,
    siteW: 1,
    rowH: 4,
  });
  assert.equal(
    gradeFloorplan({
      achievedUtilization: fp.achievedUtilization,
      core: fp.core,
      macros: [{ id: "M0", x: fp.core.x + 3, y: fp.core.y + 3, w: 12, h: 10, halo: 2 }],
    }).passed,
    true,
  );
});

test("HPWL layout, >= 30% HPWL vs placeRandom, and legalization graders match reference runs", () => {
  // Exercise 4: compact 3-cell chain inside 10x6 core
  const chainDesign: Design = {
    name: "chain3",
    warnings: [],
    cells: [
      {
        id: "c0",
        name: "u0",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c0.Y", cellId: "c0", name: "Y", direction: "output", offset: { x: 1.5, y: 0.5 }, netId: "n0" }],
      },
      {
        id: "c1",
        name: "u1",
        type: "INV",
        width: 2,
        height: 1,
        pins: [
          { id: "c1.A", cellId: "c1", name: "A", direction: "input", offset: { x: 0.5, y: 0.5 }, netId: "n0" },
          { id: "c1.Y", cellId: "c1", name: "Y", direction: "output", offset: { x: 1.5, y: 0.5 }, netId: "n1" },
        ],
      },
      {
        id: "c2",
        name: "u2",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c2.A", cellId: "c2", name: "A", direction: "input", offset: { x: 0.5, y: 0.5 }, netId: "n1" }],
      },
    ],
    nets: [
      { id: "n0", name: "w0", pinIds: ["c0.Y", "c1.A"] },
      { id: "n1", name: "w1", pinIds: ["c1.Y", "c2.A"] },
    ],
  };

  assert.equal(
    gradeHpwlLayoutExercise({
      design: chainDesign,
      positions: { c0: { x: 1, y: 2 }, c1: { x: 3, y: 2 }, c2: { x: 5, y: 2 } },
      core: { x: 0, y: 0, width: 10, height: 6 },
      maxHpwl: 9.0,
    }).passed,
    true,
  );
  assert.equal(
    gradeHpwlLayoutExercise({
      design: chainDesign,
      positions: { c0: { x: 0, y: 0 }, c1: { x: 8, y: 5 }, c2: { x: 0, y: 5 } },
      core: { x: 0, y: 0, width: 10, height: 6 },
      maxHpwl: 9.0,
    }).passed,
    false,
  );

  // Exercise 5: Verify reference Force and Anneal beats placeRandom by >= 30%
  const ex5 = exercises.find((e) => e.id === "ex-placement-vs-random")!;
  const threshold = Number(ex5.params.minReductionPct);
  const design = generateGridDesign({ rows: 4, cols: 6, seed: 42 });
  const totalArea = design.cells.reduce((s, c) => s + c.width * 1 * c.height * 4, 0);
  const fp = computeFloorplan({
    totalCellArea: totalArea,
    utilization: 0.65,
    aspectRatio: 1.0,
    margin: 8,
    siteW: 1,
    rowH: 4,
  });

  const randPos = placeRandom(design, fp.core, { seed: 7, siteW: 1, rowH: 4 });
  const baselineHpwl = hpwl(design, randPos);
  const forceRes = placeForce(design, fp.core, { seed: 7, siteW: 1, rowH: 4, iterations: 35 });
  const annealRes = placeAnneal(design, fp.core, {
    seed: 7,
    siteW: 1,
    rowH: 4,
    initialTemp: 120,
    coolingRate: 0.94,
    iterations: 120,
  });

  const forceGrade = gradePlacementHpwlExercise({
    design,
    positions: forceRes.positions,
    core: fp.core,
    baselineHpwl,
    minReductionPct: threshold,
    siteW: 1,
    rowH: 4,
  });
  const annealGrade = gradePlacementHpwlExercise({
    design,
    positions: annealRes.positions,
    core: fp.core,
    baselineHpwl,
    minReductionPct: threshold,
    siteW: 1,
    rowH: 4,
  });

  assert.equal(forceGrade.passed, true, `Force reduction ${forceGrade.reductionPct.toFixed(1)}% < ${threshold}%`);
  assert.equal(annealGrade.passed, true, `Anneal reduction ${annealGrade.reductionPct.toFixed(1)}% < ${threshold}%`);
  assert.equal(
    gradePlacementHpwlExercise({
      design,
      positions: randPos,
      core: fp.core,
      baselineHpwl,
      minReductionPct: threshold,
      siteW: 1,
      rowH: 4,
    }).passed,
    false,
  );

  // Exercise 6: Legalize removes overlap and aligns to rows
  assert.equal(
    gradeLegalizeExercise({
      design,
      positions: forceRes.positions,
      rows: fp.rows,
      siteW: 1,
      rowH: 4,
    }).passed,
    false,
  );
  const legPos = legalize(design, forceRes.positions, fp.rows, { siteW: 1, rowH: 4 });
  assert.equal(
    gradeLegalizeExercise({
      design,
      positions: legPos,
      rows: fp.rows,
      siteW: 1,
      rowH: 4,
    }).passed,
    true,
  );
});

test("routing net-order, DRC cleanup, and flow-loop timing graders work deterministically", () => {
  // Hard-bottleneck preset solves cleanly with short-first ordering even with 0 rip-up
  const preset = ROUTING_PRESETS.find((p) => p.id === "hard-bottleneck")!;
  const problem = buildPresetProblem(preset);

  const greedyRes = routeAll(problem.nets, problem.grid, {
    algorithm: "astar",
    order: "input",
    maxIterations: 1,
    seed: 11,
    gcellSize: problem.gcellSize,
  });
  // Greedy input order leaves n_locked blocked or overflow > 0 on 1 pass
  assert.equal(
    gradeNetOrderExercise({
      totalNets: problem.nets.length,
      routedNets: problem.nets.length - greedyRes.unroutedNets.length,
      unroutedNets: greedyRes.unroutedNets,
      totalOverflow: greedyRes.totalOverflow,
      ripUpIterationsUsed: 0,
      maxAllowedRipUp: 0,
    }).passed,
    false,
  );

  const smartOrderRes = routeAll(problem.nets, problem.grid, {
    algorithm: "astar",
    order: "short-first",
    maxIterations: 1,
    seed: 11,
    gcellSize: problem.gcellSize,
  });
  const drc = drcBasic(smartOrderRes.routes, problem.grid);
  assert.equal(
    gradeNetOrderExercise({
      totalNets: problem.nets.length,
      routedNets: problem.nets.length - smartOrderRes.unroutedNets.length,
      unroutedNets: smartOrderRes.unroutedNets,
      totalOverflow: smartOrderRes.totalOverflow,
      shortCount: drc.shortCount,
      ripUpIterationsUsed: 0,
      maxAllowedRipUp: 0,
    }).passed,
    true,
  );

  // Exercise 9: DRC spacing cleanup (two parallel M1 segments at y=2 and y=3 fail minSpacing=2, moving bus_b to M3 passes)
  const drcGrid = createRoutingGrid({ width: 6, height: 5, layers: 4 });
  const badRoutes = {
    bus_a: {
      routed: true,
      algorithm: "astar" as const,
      segments: [{ layer: 1, from: { x: 0, y: 2 }, to: { x: 5, y: 2 }, direction: "horizontal" as const, preferred: true, length: 5, cost: 5 }],
      vias: [],
      pathPoints: [],
      cost: 5,
      expandedNodes: 5,
      pinCount: 2,
    },
    bus_b: {
      routed: true,
      algorithm: "astar" as const,
      segments: [{ layer: 1, from: { x: 0, y: 3 }, to: { x: 5, y: 3 }, direction: "horizontal" as const, preferred: true, length: 5, cost: 5 }],
      vias: [],
      pathPoints: [],
      cost: 5,
      expandedNodes: 5,
      pinCount: 2,
    },
  };
  const badDrc = drcBasic(badRoutes, drcGrid, { minSpacing: 2 });
  assert.equal(
    gradeRouting({
      totalNets: 2,
      routedNets: 2,
      totalOverflow: 0,
      shortCount: badDrc.shortCount,
      spacingCount: badDrc.spacingCount,
      enforceSpacing: true,
    }).passed,
    false,
  );

  const cleanRoutes = {
    ...badRoutes,
    bus_b: {
      ...badRoutes.bus_b,
      segments: [{ layer: 3, from: { x: 0, y: 3 }, to: { x: 5, y: 3 }, direction: "horizontal" as const, preferred: true, length: 5, cost: 5 }],
    },
  };
  const cleanDrc = drcBasic(cleanRoutes, drcGrid, { minSpacing: 2 });
  assert.equal(
    gradeRouting({
      totalNets: 2,
      routedNets: 2,
      totalOverflow: 0,
      shortCount: cleanDrc.shortCount,
      spacingCount: cleanDrc.spacingCount,
      enforceSpacing: true,
    }).passed,
    true,
  );

  // Exercise 10: Timing loop closure
  assert.equal(
    gradeFlowLoopExercise({
      wireLengthUm: 1250,
      clockPeriodNs: 10.0,
      logicDelayNs: 6.8,
      setupTimeNs: 0.6,
    }).passed,
    false,
  );
  assert.equal(
    gradeFlowLoopExercise({
      wireLengthUm: 800,
      clockPeriodNs: 10.0,
      logicDelayNs: 6.8,
      setupTimeNs: 0.6,
    }).passed,
    true,
  );
  // Rejects stretching clock beyond ceiling
  assert.equal(
    gradeFlowLoopExercise({
      wireLengthUm: 1250,
      clockPeriodNs: 12.0,
      logicDelayNs: 6.8,
      setupTimeNs: 0.6,
    }).passed,
    false,
  );
});

test("savePhysicalProgress handles storage errors gracefully and JSON export/import round-trips safely", () => {
  const brokenStorage = {
    setItem() {
      throw new Error("QuotaExceededError");
    },
  };
  const errRes = savePhysicalProgress(["ex-sizing"], brokenStorage, "vi");
  assert.equal(errRes.ok, false);
  assert.ok(errRes.error && errRes.error.includes("localStorage"));

  const okStorage = {
    store: new Map<string, string>(),
    setItem(k: string, v: string) {
      this.store.set(k, v);
    },
  };
  const okRes = savePhysicalProgress(["ex-sizing", "floorplan"], okStorage, "en");
  assert.equal(okRes.ok, true);

  const exported = exportPhysicalProgressJson(["ex-sizing", "floorplan", "ex-sizing"]);
  const imported = importPhysicalProgressJson(exported, "en");
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.completed, ["ex-sizing", "floorplan"]);

  // Legacy array JSON import works too
  const arrImport = importPhysicalProgressJson('["routing", "ex-macro"]', "en");
  assert.equal(arrImport.ok, true);
  assert.deepEqual(arrImport.completed, ["routing", "ex-macro"]);

  // Malformed JSON or invalid structure is rejected cleanly
  assert.equal(importPhysicalProgressJson("{bad", "vi").ok, false);
  assert.equal(importPhysicalProgressJson('{"foo": 1}', "en").ok, false);
  assert.deepEqual(readPhysicalProgress(null), []);
});
