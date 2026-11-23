import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeRouting } from "../lib/physical/grade";
import { computeFloorplan } from "../lib/physical/floorplan";
import { generateGridDesign } from "../lib/physical/generators";
import { legalize } from "../lib/physical/legalize";
import { placeForce } from "../lib/physical/placeForce";
import { drcBasic, routeAll } from "../lib/physical/router";
import {
  ROUTING_PRESETS,
  buildPresetProblem,
  createInitialManualState,
  evaluateManualRoute,
  parsePlacementExport,
  validateManualStep,
} from "../lib/physical/routingPresets";

test("gradeRouting passes when 100% nets routed, overflow = 0, and 0 shorts regardless of solution", () => {
  const res = gradeRouting({
    totalNets: 5,
    routedNets: 5,
    unroutedNets: [],
    totalOverflow: 0,
    shortCount: 0,
  });
  assert.equal(res.passed, true);
  assert.deepEqual(res.reasons, []);

  // Also passes with non-zero spacing violations unless enforceSpacing is requested
  const withSpacingAllowed = gradeRouting({
    totalNets: 4,
    routedNets: 4,
    totalOverflow: 0,
    shortCount: 0,
    spacingCount: 2,
    enforceSpacing: false,
  });
  assert.equal(withSpacingAllowed.passed, true);
});

test("gradeRouting rejects partial routing, positive overflow, shorts, or enforced spacing failures", () => {
  const partial = gradeRouting(
    { totalNets: 4, routedNets: 3, unroutedNets: ["n2"], totalOverflow: 0, shortCount: 0 },
    "en",
  );
  assert.equal(partial.passed, false);
  assert.ok(partial.reasons.some((r) => r.includes("3/4")));

  const overflow = gradeRouting(
    { totalNets: 4, routedNets: 4, totalOverflow: 2, shortCount: 0 },
    "en",
  );
  assert.equal(overflow.passed, false);
  assert.ok(overflow.reasons.some((r) => r.includes("overflow is 2")));

  const shorted = gradeRouting(
    { totalNets: 4, routedNets: 4, totalOverflow: 0, shortCount: 1 },
    "en",
  );
  assert.equal(shorted.passed, false);
  assert.ok(shorted.reasons.some((r) => r.includes("short")));

  const strictSpacing = gradeRouting(
    {
      totalNets: 4,
      routedNets: 4,
      totalOverflow: 0,
      shortCount: 0,
      spacingCount: 3,
      enforceSpacing: true,
    },
    "en",
  );
  assert.equal(strictSpacing.passed, false);
  assert.ok(strictSpacing.reasons.some((r) => r.includes("spacing")));
});

test("all built-in ROUTING_PRESETS solve cleanly with overflow = 0 and 0 DRC shorts via routeAll", () => {
  for (const preset of ROUTING_PRESETS) {
    const problem = buildPresetProblem(preset);
    const result = routeAll(problem.nets, problem.grid, {
      order: "input",
      maxIterations: 12,
      seed: 7,
      gcellSize: problem.gcellSize,
    });
    assert.deepEqual(result.unroutedNets, [], `Preset ${preset.id} left unrouted nets`);
    assert.equal(result.totalOverflow, 0, `Preset ${preset.id} had overflow ${result.totalOverflow}`);
    const drc = drcBasic(result.routes, problem.grid);
    assert.equal(drc.shortCount, 0, `Preset ${preset.id} had DRC shorts`);

    const grade = gradeRouting({
      totalNets: problem.nets.length,
      routedNets: problem.nets.length - result.unroutedNets.length,
      unroutedNets: result.unroutedNets,
      totalOverflow: result.totalOverflow,
      shortCount: drc.shortCount,
    });
    assert.equal(grade.passed, true);
  }
});

test("parsePlacementExport safely parses Placement Lab output and handles missing/malformed payloads", () => {
  assert.equal(parsePlacementExport(null), null);
  assert.equal(parsePlacementExport("{bad json"), null);

  const design = generateGridDesign({ rows: 3, cols: 4, seed: 11 });
  const fp = computeFloorplan({
    totalCellArea: design.cells.reduce((s, c) => s + c.width * 4, 0),
    utilization: 0.65,
    aspectRatio: 1.0,
    margin: 4,
    siteW: 1,
    rowH: 4,
  });
  const forced = placeForce(design, fp.core, { seed: 11, siteW: 1, rowH: 4 });
  const legalized = legalize(design, forced.positions, fp.rows, { siteW: 1, rowH: 4 });

  const problem = parsePlacementExport(
    JSON.stringify({ design, positions: legalized, core: fp.core, siteW: 1, rowH: 4 }),
  );
  assert.ok(problem);
  assert.equal(problem.isFromPlacement, true);
  assert.ok(problem.nets.length > 0);
  assert.ok(problem.grid.layers >= 4);
});

test("manual hand-routing validates steps, blocks obstacles/diagonals, and completes net connectivity", () => {
  const preset = ROUTING_PRESETS[0];
  const problem = buildPresetProblem(preset);
  const net = problem.nets[0]; // (0,2,L1) -> (7,2,L1) with obstacle at (3,2,L1..L2)
  let state = createInitialManualState(net);

  // Diagonal step (0,2) -> (1,3) is invalid
  const diag = validateManualStep(problem.grid, problem.nets, state, { x: 1, y: 3, layer: 1 }, "en");
  assert.equal(diag.ok, false);

  // Moving into obstacle (3,2,L1) is invalid
  const hitObs = validateManualStep(problem.grid, problem.nets, state, { x: 3, y: 2, layer: 1 }, "en");
  assert.equal(hitObs.ok, false);

  // Valid detour around obstacle: (0,2,1) -> (2,2,1) -> (2,1,1) -> (4,1,1) -> (4,2,1) -> (7,2,1)
  const waypoints = [
    { x: 2, y: 2, layer: 1 },
    { x: 2, y: 1, layer: 1 },
    { x: 4, y: 1, layer: 1 },
    { x: 4, y: 2, layer: 1 },
    { x: 7, y: 2, layer: 1 },
  ];
  for (const wp of waypoints) {
    const step = validateManualStep(problem.grid, problem.nets, state, wp, "en");
    assert.equal(step.ok, true, `Expected valid step to (${wp.x},${wp.y}): ${step.reason}`);
    state = {
      ...state,
      edges: [...state.edges, ...(step.addedEdges ?? [])],
      activeTip: step.nextTip!,
    };
  }

  const evalRes = evaluateManualRoute(net, state, problem.grid);
  assert.equal(evalRes.connected, true);
  assert.equal(evalRes.route.routed, true);
  assert.ok(evalRes.route.segments.length >= 3);
});
