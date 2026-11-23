import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blockBox,
  blockCell,
  cellKey,
  computeOverflowMap,
  createRoutingGrid,
  drcBasic,
  getLayerPreferredDirection,
  isCellBlocked,
  routeAll,
  routeNetAStar,
  routeNetBFS,
  type RouteResult,
  type RoutingGrid,
} from "../lib/physical/router";

function assertRouteAvoidsObstacles(grid: RoutingGrid, result: RouteResult): void {
  assert.equal(result.routed, true);
  for (const pt of result.pathPoints) {
    assert.equal(
      isCellBlocked(grid, pt.x, pt.y, pt.layer),
      false,
      `Path point (${pt.x}, ${pt.y}, L${pt.layer}) hits a blocked cell`,
    );
  }
  for (const seg of result.segments) {
    const x0 = Math.min(seg.from.x, seg.to.x);
    const x1 = Math.max(seg.from.x, seg.to.x);
    const y0 = Math.min(seg.from.y, seg.to.y);
    const y1 = Math.max(seg.from.y, seg.to.y);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        assert.equal(
          isCellBlocked(grid, x, y, seg.layer),
          false,
          `Segment passes through blocked cell (${x}, ${y}, L${seg.layer})`,
        );
      }
    }
  }
  for (const via of result.vias) {
    const lo = Math.min(via.fromLayer, via.toLayer);
    const hi = Math.max(via.fromLayer, via.toLayer);
    for (let l = lo; l <= hi; l++) {
      assert.equal(
        isCellBlocked(grid, via.x, via.y, l),
        false,
        `Via at (${via.x}, ${via.y}, L${l}) hits a blocked cell`,
      );
    }
  }
}

test("grid enforces >= 4 layers with odd=horizontal and even=vertical preferred directions", () => {
  const grid = createRoutingGrid({ width: 8, height: 8 });
  assert.ok(grid.layers >= 4);
  assert.equal(getLayerPreferredDirection(1), "horizontal");
  assert.equal(getLayerPreferredDirection(2), "vertical");
  assert.equal(getLayerPreferredDirection(3), "horizontal");
  assert.equal(getLayerPreferredDirection(4), "vertical");
});

test("BFS and A* find identical optimal shortest path on a small grid with uniform weights", () => {
  const grid = createRoutingGrid({
    width: 10,
    height: 10,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 1,
    viaCost: 1,
  });

  const pins = [
    { x: 1, y: 1, layer: 1 },
    { x: 6, y: 5, layer: 3 },
  ];
  // Exact 3D Manhattan distance = |6-1| + |5-1| + |3-1| = 5 + 4 + 2 = 11
  const bfs = routeNetBFS(grid, pins);
  const astar = routeNetAStar(grid, pins);

  assert.equal(bfs.routed, true);
  assert.equal(astar.routed, true);
  assert.equal(bfs.cost, 11);
  assert.equal(astar.cost, 11);
  assert.equal(astar.cost, bfs.cost);
  assert.ok(
    astar.expandedNodes <= bfs.expandedNodes,
    `Expected A* expanded (${astar.expandedNodes}) <= BFS (${bfs.expandedNodes})`,
  );

  const segmentSum = astar.segments.reduce((s, seg) => s + seg.cost, 0);
  const viaSum = astar.vias.reduce((s, v) => s + v.cost, 0);
  assert.equal(segmentSum + viaSum, 11);
});

test("routers avoid blocked cells across single and multi-layer obstacles and detect unreachable pins", () => {
  const grid = createRoutingGrid({
    width: 7,
    height: 7,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 1,
    viaCost: 1,
  });

  // Block a vertical wall across ALL layers except a single opening at (3, 5)
  blockBox(grid, 3, 0, 3, 4);
  blockBox(grid, 3, 6, 3, 6);

  const pins = [
    { x: 1, y: 2, layer: 1 },
    { x: 5, y: 2, layer: 1 },
  ];
  // Shortest detour goes from (1,2) -> (3,5) -> (5,2): |3-1|+|5-2| + |5-3|+|2-5| = 5 + 5 = 10
  const bfs = routeNetBFS(grid, pins);
  const astar = routeNetAStar(grid, pins);

  assert.equal(bfs.cost, 10);
  assert.equal(astar.cost, 10);
  assertRouteAvoidsObstacles(grid, bfs);
  assertRouteAvoidsObstacles(grid, astar);

  // Also test bridging over a lower-layer obstacle by hopping up to layer 3
  const bridgeGrid = createRoutingGrid({
    width: 6,
    height: 3,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 3,
    viaCost: 1,
  });
  blockBox(bridgeGrid, 2, 0, 2, 2, [1, 2]); // block M1 & M2 wall, leaving M3/M4 open
  const bridgeRoute = routeNetAStar(bridgeGrid, [
    { x: 0, y: 1, layer: 1 },
    { x: 4, y: 1, layer: 1 },
  ]);
  assertRouteAvoidsObstacles(bridgeGrid, bridgeRoute);
  assert.ok(bridgeRoute.segments.some((s) => s.layer >= 3));
  // 4 horizontal steps (4*1) + 4 layer hops (1->2->3 and 3->2->1 = 4*1) = 8
  assert.equal(bridgeRoute.cost, 8);

  // Seal the remaining gap at (3, 5) across all layers -> unroutable
  blockCell(grid, 3, 5, 1);
  blockCell(grid, 3, 5, 2);
  blockCell(grid, 3, 5, 3);
  blockCell(grid, 3, 5, 4);
  const blocked = routeNetAStar(grid, pins);
  assert.equal(blocked.routed, false);
  assert.equal(blocked.cost, Infinity);
});

test("routers respect viaCost and wrongWayCost tradeoffs cleanly", () => {
  const pins = [
    { x: 2, y: 1, layer: 1 },
    { x: 2, y: 5, layer: 1 },
  ]; // Purely vertical 4-step span starting/ending on M1 (horizontal-preferred)

  // Case 1: Cheap via (2), expensive wrong-way (5) -> climb to M2 (4*1) + 2 vias (2*2) = 8 < 4*5 (20)
  const cheapViaGrid = createRoutingGrid({
    width: 6,
    height: 7,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 5,
    viaCost: 2,
  });
  const cheapViaBfs = routeNetBFS(cheapViaGrid, pins);
  const cheapViaAstar = routeNetAStar(cheapViaGrid, pins);
  assert.equal(cheapViaBfs.cost, 8);
  assert.equal(cheapViaAstar.cost, 8);
  assert.equal(cheapViaAstar.vias.length, 2);
  assert.equal(cheapViaAstar.segments.length, 1);
  assert.equal(cheapViaAstar.segments[0].layer, 2);
  assert.equal(cheapViaAstar.segments[0].preferred, true);

  // Case 2: Expensive via (10), mild wrong-way (2) -> stay on M1 wrong-way (4*2 = 8) < 4 + 20 (24)
  const costlyViaGrid = createRoutingGrid({
    width: 6,
    height: 7,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 2,
    viaCost: 10,
  });
  const costlyViaBfs = routeNetBFS(costlyViaGrid, pins);
  const costlyViaAstar = routeNetAStar(costlyViaGrid, pins);
  assert.equal(costlyViaBfs.cost, 8);
  assert.equal(costlyViaAstar.cost, 8);
  assert.equal(costlyViaAstar.vias.length, 0);
  assert.equal(costlyViaAstar.segments.length, 1);
  assert.equal(costlyViaAstar.segments[0].layer, 1);
  assert.equal(costlyViaAstar.segments[0].preferred, false);
});

test("multi-pin sequential tree routing connects branches onto existing trunk with optimal uniform cost", () => {
  const grid = createRoutingGrid({
    width: 8,
    height: 8,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 1,
    viaCost: 1,
  });

  // T-shape: P0=(0,0,1) to P1=(4,0,1) gives trunk length 4; P2=(2,3,1) taps at (2,0,1) for +3 -> total cost 7.
  const pins = [
    { x: 0, y: 0, layer: 1 },
    { x: 4, y: 0, layer: 1 },
    { x: 2, y: 3, layer: 1 },
  ];

  const bfs = routeNetBFS(grid, pins);
  const astar = routeNetAStar(grid, pins);

  assert.equal(bfs.routed, true);
  assert.equal(astar.routed, true);
  assert.equal(bfs.cost, 7);
  assert.equal(astar.cost, 7);
  assert.equal(astar.pinCount, 3);
  assert.ok(astar.segments.length >= 2);
  assert.equal(cellKey(2, 3, 1), "2,3,1");
});

test("computeOverflowMap calculates GCell capacity, demand, and overflow accurately", () => {
  const grid = createRoutingGrid({ width: 4, height: 4, layers: 4 });
  // Block 2 cells inside top-left 2x2 GCell (0,0) -> capacity = 2*2*4 - 2 = 14
  blockCell(grid, 0, 0, 4);
  blockCell(grid, 1, 0, 4);

  const syntheticA: RouteResult = {
    routed: true,
    algorithm: "astar",
    segments: [
      {
        layer: 1,
        from: { x: 0, y: 1 },
        to: { x: 1, y: 1 },
        direction: "horizontal",
        preferred: true,
        length: 1,
        cost: 1,
      },
    ],
    vias: [],
    pathPoints: [],
    cost: 1,
    expandedNodes: 1,
    pinCount: 2,
  };
  const syntheticB: RouteResult = {
    routed: true,
    algorithm: "astar",
    segments: [
      {
        layer: 1,
        from: { x: 1, y: 1 },
        to: { x: 3, y: 1 },
        direction: "horizontal",
        preferred: true,
        length: 2,
        cost: 2,
      },
    ],
    vias: [],
    pathPoints: [],
    cost: 2,
    expandedNodes: 1,
    pinCount: 2,
  };

  // Both nets share (1, 1, L1) inside GCell (0,0) -> fine-cell overflow = 1
  const map = computeOverflowMap(grid, { netA: syntheticA, netB: syntheticB }, { gcellSize: 2 });
  assert.equal(map.cols, 2);
  assert.equal(map.rows, 2);
  const g00 = map.gcells.find((g) => g.gx === 0 && g.gy === 0)!;
  assert.equal(g00.capacity, 14);
  assert.equal(g00.demand, 3); // (0,1,L1) once + (1,1,L1) twice
  assert.equal(g00.overflow, 1);
  assert.equal(g00.congestedCells, 1);
  assert.equal(map.totalOverflow, 1);

  // Tight GCell capacity cap triggers region overflow even on disjoint cells
  const tightMap = computeOverflowMap(
    grid,
    { netA: syntheticA },
    { gcellSize: 2, capacityPerGCell: 1 },
  );
  const tightG00 = tightMap.gcells.find((g) => g.gx === 0 && g.gy === 0)!;
  assert.equal(tightG00.demand, 2);
  assert.equal(tightG00.capacity, 1);
  assert.equal(tightG00.overflow, 1);
});

test("routeAll solves a bottleneck challenge map via rip-up/reroute with overflow = 0 and is reproducible by seed", () => {
  // Challenge map (8x6x4): vertical wall at x=3 has two openings:
  // - tight gap at (3,1,L1) only (L2..L4 blocked at (3,1))
  // - alternate gap at (3,4,L1..L4)
  // net_flex (0,1,L1) -> (6,1,L1) greedily uses the straight corridor y=1 through (3,1,L1) in Round 1.
  // net_locked (2,0,L1) -> (4,0,L1) is boxed in at y=0 (L2..L4 blocked, x=1 & x=5 blocked) so its ONLY
  // escape route is down to (2,1,L1) -> (3,1,L1) -> (4,1,L1) -> (4,0,L1).
  // Pass 1 blocks net_locked; rip-up + history cost moves net_flex to (3,4) and solves all nets with overflow = 0!
  const grid = createRoutingGrid({
    width: 8,
    height: 6,
    layers: 4,
    wireCost: 1,
    wrongWayCost: 3,
    viaCost: 2,
  });

  // Wall along x=3 except (3,1,L1) and (3,4,L1..L4)
  blockBox(grid, 3, 0, 3, 0);
  blockBox(grid, 3, 1, 3, 1, [2, 3, 4]);
  blockBox(grid, 3, 2, 3, 3);
  blockBox(grid, 3, 5, 3, 5);
  // Box in net_locked pins (2,0,L1) and (4,0,L1) so they can only go down into y=1 on L1
  blockBox(grid, 1, 0, 1, 0);
  blockBox(grid, 5, 0, 5, 0);
  blockBox(grid, 2, 0, 2, 0, [2, 3, 4]);
  blockBox(grid, 4, 0, 4, 0, [2, 3, 4]);

  const challengeNets = [
    { id: "net_flex", pins: [{ x: 0, y: 1, layer: 1 }, { x: 6, y: 1, layer: 1 }] },
    { id: "net_locked", pins: [{ x: 2, y: 0, layer: 1 }, { x: 4, y: 0, layer: 1 }] },
    { id: "net_cross", pins: [{ x: 6, y: 0, layer: 2 }, { x: 6, y: 5, layer: 2 }] },
    { id: "net_multi", pins: [{ x: 0, y: 5, layer: 1 }, { x: 5, y: 5, layer: 1 }, { x: 4, y: 4, layer: 1 }] },
  ];

  // Sanity check: 1-iteration greedy input-order blocks net_locked
  const greedyOnePass = routeAll(challengeNets, grid, {
    order: "input",
    maxIterations: 1,
    seed: 7,
    gcellSize: 2,
  });
  assert.deepEqual(greedyOnePass.unroutedNets, ["net_locked"]);

  // Multi-round rip-up & reroute with history solves the challenge cleanly with overflow = 0
  const res1 = routeAll(challengeNets, grid, {
    order: "input",
    maxIterations: 10,
    seed: 7,
    gcellSize: 2,
  });
  const res2 = routeAll(challengeNets, grid, {
    order: "input",
    maxIterations: 10,
    seed: 7,
    gcellSize: 2,
  });

  assert.deepEqual(res1, res2);
  assert.deepEqual(res1.unroutedNets, []);
  assert.equal(res1.totalOverflow, 0);
  assert.ok(res1.iterations >= 2);
  assert.ok(res1.totalWirelength > 0);
  assert.ok(res1.totalVias >= 0);

  for (const net of challengeNets) {
    assertRouteAvoidsObstacles(grid, res1.routes[net.id]);
  }
  const drc = drcBasic(res1.routes, grid);
  assert.equal(drc.clean, true);
  assert.equal(drc.shortCount, 0);

  // Check selectable order strategies are deterministic
  const shortOrder = routeAll(challengeNets, grid, {
    order: "short-first",
    maxIterations: 10,
    seed: 7,
  });
  assert.deepEqual(shortOrder.netOrder, ["net_locked", "net_cross", "net_flex", "net_multi"]);
  assert.deepEqual(shortOrder.unroutedNets, []);
  assert.equal(shortOrder.totalOverflow, 0);

  const seedOrder1 = routeAll(challengeNets, grid, { order: "seed", seed: 42, maxIterations: 10 });
  const seedOrder2 = routeAll(challengeNets, grid, { order: "seed", seed: 42, maxIterations: 10 });
  assert.deepEqual(seedOrder1, seedOrder2);
});

test("drcBasic detects exact short and parameterized minimum spacing violations", () => {
  const grid = createRoutingGrid({ width: 6, height: 6, layers: 4 });

  const makeSingleSegRoute = (layer: number, x0: number, y0: number, x1: number, y1: number): RouteResult => ({
    routed: true,
    algorithm: "astar",
    segments: [
      {
        layer,
        from: { x: x0, y: y0 },
        to: { x: x1, y: y1 },
        direction: y0 === y1 ? "horizontal" : "vertical",
        preferred: true,
        length: Math.abs(x1 - x0) + Math.abs(y1 - y0),
        cost: Math.abs(x1 - x0) + Math.abs(y1 - y0),
      },
    ],
    vias: [],
    pathPoints: [],
    cost: 0,
    expandedNodes: 0,
    pinCount: 2,
  });

  // 1. Short case: n1 horizontal at y=2 overlaps n2 vertical at (2, 2) on L1
  const shortReport = drcBasic(
    {
      n1: makeSingleSegRoute(1, 0, 2, 4, 2),
      n2: makeSingleSegRoute(1, 2, 0, 2, 4),
    },
    grid,
  );
  assert.equal(shortReport.clean, false);
  assert.equal(shortReport.shortCount, 1);
  assert.equal(shortReport.violations[0].type, "short");
  assert.equal(shortReport.violations[0].layer, 1);
  assert.deepEqual(shortReport.violations[0].cellA, { x: 2, y: 2 });

  // 2. Same (x, y) crossing on DIFFERENT layers (L1 vs L2) is clean (no short)
  const crossLayerReport = drcBasic(
    {
      n1: makeSingleSegRoute(1, 0, 2, 4, 2),
      n2: makeSingleSegRoute(2, 2, 0, 2, 4),
    },
    grid,
    { minSpacing: 2 },
  );
  assert.equal(crossLayerReport.clean, true);
  assert.equal(crossLayerReport.shortCount, 0);
  assert.equal(crossLayerReport.spacingCount, 0);

  // 3. Parallel adjacent wires on same layer: y=1 and y=2 over x=[1..3] (distance = 1)
  const parallelRoutes = {
    n1: makeSingleSegRoute(1, 1, 1, 3, 1),
    n2: makeSingleSegRoute(1, 1, 2, 3, 2),
  };
  // Legal under minSpacing=1 (no shorts)
  const spacing1 = drcBasic(parallelRoutes, grid, { minSpacing: 1 });
  assert.equal(spacing1.clean, true);
  assert.equal(spacing1.spacingCount, 0);

  // Violates under minSpacing=2 (3 pairs at Manhattan distance 1: x=1,2,3)
  const spacing2 = drcBasic(parallelRoutes, grid, { minSpacing: 2, spacingMetric: "manhattan" });
  assert.equal(spacing2.clean, false);
  assert.equal(spacing2.shortCount, 0);
  assert.equal(spacing2.spacingCount, 3);
  assert.ok(spacing2.violations.every((v) => v.type === "spacing" && v.distance === 1));
});

