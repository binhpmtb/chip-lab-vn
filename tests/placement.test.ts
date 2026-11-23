import { test } from "node:test";
import assert from "node:assert/strict";
import { hpwl, hpwlPerNet, overlapArea } from "../lib/physical/hpwl";
import { placeRandom } from "../lib/physical/placeRandom";
import { placeForce } from "../lib/physical/placeForce";
import { placeAnneal } from "../lib/physical/placeAnneal";
import { legalize } from "../lib/physical/legalize";
import { computeFloorplan } from "../lib/physical/floorplan";
import { generateGridDesign } from "../lib/physical/generators";
import type { Design, Rect } from "../lib/physical/types";

test("hpwl, hpwlPerNet, and overlapArea match exact hand-calculated values", () => {
  const handDesign: Design = {
    name: "hand-hpwl",
    warnings: [],
    cells: [
      {
        id: "c0",
        name: "u0",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c0.Y", cellId: "c0", name: "Y", direction: "output", offset: { x: 1, y: 0.5 }, netId: "n0" }],
      },
      {
        id: "c1",
        name: "u1",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c1.A", cellId: "c1", name: "A", direction: "input", offset: { x: 0.5, y: 0.5 }, netId: "n0" }],
      },
      {
        id: "c2",
        name: "u2",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c2.A", cellId: "c2", name: "A", direction: "input", offset: { x: 0.5, y: 0.5 }, netId: "n0" }],
      },
    ],
    nets: [
      { id: "n0", name: "w", pinIds: ["c0.Y", "c1.A", "c2.A"] },
    ],
  };

  // Pin world coords:
  // c0.Y = (0 + 1, 0 + 0.5) = (1, 0.5)
  // c1.A = (4 + 0.5, 0 + 0.5) = (4.5, 0.5)
  // c2.A = (1 + 0.5, 3 + 0.5) = (1.5, 3.5)
  // Bounding box: x in [1, 4.5] (dx=3.5), y in [0.5, 3.5] (dy=3.0) => HPWL = 6.5
  // Overlap: c0 is [0,2]x[0,1], c2 is [1,3]x[3,4], c1 is [4,6]x[0,1] -> 0 overlap
  const cleanPositions = {
    c0: { x: 0, y: 0 },
    c1: { x: 4, y: 0 },
    c2: { x: 1, y: 3 },
  };
  assert.deepEqual(hpwlPerNet(handDesign, cleanPositions), { n0: 6.5 });
  assert.equal(hpwl(handDesign, cleanPositions), 6.5);
  assert.equal(overlapArea(handDesign, cleanPositions), 0);

  // Overlapping case: c0=[0,2]x[0,1], c1=[1,3]x[0,1] -> 1x1=1; c2=[1.5,3.5]x[0.5,1.5]
  // Pair (c0,c1): [1,2]x[0,1] = 1.0
  // Pair (c0,c2): [1.5,2]x[0.5,1] = 0.5 * 0.5 = 0.25
  // Pair (c1,c2): [1.5,3]x[0.5,1] = 1.5 * 0.5 = 0.75
  // Total overlap area = 2.0
  const overlappingPositions = {
    c0: { x: 0, y: 0 },
    c1: { x: 1, y: 0 },
    c2: { x: 1.5, y: 0.5 },
  };
  assert.equal(overlapArea(handDesign, overlappingPositions), 2.0);
});

test("placeRandom places every cell deterministically inside core for a given seed", () => {
  const design = generateGridDesign({ rows: 4, cols: 6, seed: 7 });
  const fp = computeFloorplan({
    totalCellArea: design.cells.reduce((sum, c) => sum + c.width * 4, 0),
    utilization: 0.65,
    aspectRatio: 1.0,
    margin: 6,
    siteW: 1,
    rowH: 4,
  });

  const p1 = placeRandom(design, fp.core, { seed: 99, siteW: 1, rowH: 4 });
  const p2 = placeRandom(design, fp.core, { seed: 99, siteW: 1, rowH: 4 });
  const p3 = placeRandom(design, fp.core, { seed: 100, siteW: 1, rowH: 4 });

  assert.deepEqual(p1, p2);
  assert.notDeepEqual(p1, p3);

  for (const cell of design.cells) {
    const pos = p1[cell.id];
    assert.ok(pos);
    assert.ok(pos.x >= fp.core.x && pos.x + cell.width <= fp.core.x + fp.core.width);
    assert.ok(pos.y >= fp.core.y && pos.y + cell.height * 4 <= fp.core.y + fp.core.height);
  }
});

test("legalize eliminates overlaps, snaps cells to rows/sites, preserves per-row x-order, and is reproducible", () => {
  const design = generateGridDesign({ rows: 4, cols: 6, seed: 42 });
  const siteW = 1;
  const rowH = 4;
  const totalArea = design.cells.reduce((sum, c) => sum + c.width * siteW * c.height * rowH, 0);
  const fp = computeFloorplan({
    totalCellArea: totalArea,
    utilization: 0.65,
    aspectRatio: 1.0,
    margin: 8,
    siteW,
    rowH,
  });

  const randomPos = placeRandom(design, fp.core, { seed: 123, siteW, rowH });
  assert.ok(overlapArea(design, randomPos, { siteW, rowH }) > 0);

  const leg1 = legalize(design, randomPos, fp.rows, { siteW, rowH });
  const leg2 = legalize(design, randomPos, fp.rows, { siteW, rowH });

  // Reproducible
  assert.deepEqual(leg1, leg2);

  // Zero overlap after legalization
  assert.equal(overlapArea(design, leg1, { siteW, rowH }), 0);

  const rowMap = new Map(fp.rows.map((r) => [r.rect.y, r]));
  const byRow = new Map<number, Array<{ id: string; origX: number; legX: number }>>();

  for (const cell of design.cells) {
    const pos = leg1[cell.id];
    assert.ok(pos, `Missing legalized position for ${cell.id}`);
    const row = rowMap.get(pos.y);
    assert.ok(row, `Cell ${cell.id} y=${pos.y} is not aligned to any floorplan row`);

    // On integer site grid inside row
    const siteOffset = (pos.x - row.rect.x) / siteW;
    assert.ok(Math.abs(siteOffset - Math.round(siteOffset)) < 1e-9);
    assert.ok(pos.x >= row.rect.x);
    assert.ok(pos.x + cell.width * siteW <= row.rect.x + row.rect.width);

    const list = byRow.get(pos.y) ?? [];
    list.push({ id: cell.id, origX: randomPos[cell.id].x, legX: pos.x });
    byRow.set(pos.y, list);
  }

  // Relative x-order preserved within each row
  for (const cellsInRow of byRow.values()) {
    const sortedByOrig = [...cellsInRow].sort((a, b) => a.origX - b.origX || a.id.localeCompare(b.id));
    for (let i = 1; i < sortedByOrig.length; i++) {
      assert.ok(sortedByOrig[i - 1].legX < sortedByOrig[i].legX);
    }
  }
});

test("placeForce anchors to I/O pins without collapsing to one point and returns full playback history", () => {
  const ioChain: Design = {
    name: "io-chain",
    warnings: [],
    cells: [
      {
        id: "c0",
        name: "u0",
        type: "INV",
        width: 2,
        height: 1,
        pins: [
          { id: "c0.A", cellId: "c0", name: "A", direction: "input", offset: { x: 0.5, y: 0.5 }, netId: "n_in" },
          { id: "c0.Y", cellId: "c0", name: "Y", direction: "output", offset: { x: 1.5, y: 0.5 }, netId: "n_mid" },
        ],
      },
      {
        id: "c1",
        name: "u1",
        type: "INV",
        width: 2,
        height: 1,
        pins: [
          { id: "c1.A", cellId: "c1", name: "A", direction: "input", offset: { x: 0.5, y: 0.5 }, netId: "n_mid" },
          { id: "c1.Y", cellId: "c1", name: "Y", direction: "output", offset: { x: 1.5, y: 0.5 }, netId: "n_out" },
        ],
      },
    ],
    nets: [
      { id: "n_in", name: "in_p", pinIds: ["c0.A"], ioPorts: [{ name: "in_p", direction: "input" }] },
      { id: "n_mid", name: "mid", pinIds: ["c0.Y", "c1.A"] },
      { id: "n_out", name: "out_p", pinIds: ["c1.Y"], ioPorts: [{ name: "out_p", direction: "output" }] },
    ],
  };

  const core: Rect = { x: 0, y: 0, width: 24, height: 10 };
  const res = placeForce(ioChain, core, {
    iterations: 25,
    seed: 5,
    ioPins: [
      { name: "in_p", x: 0, y: 5 },
      { name: "out_p", x: 24, y: 5 },
    ],
  });

  assert.equal(res.history.length, 26);
  assert.equal(res.hpwlHistory.length, 26);
  assert.equal(res.overlapHistory.length, 26);
  // Input-side cell stays left of output-side cell (anchored, not collapsed)
  assert.ok(res.positions.c0.x + 2 < res.positions.c1.x);
});

test("placeForce and placeAnneal beat placeRandom HPWL on fixed generated circuit and are reproducible by seed", () => {
  const design = generateGridDesign({ rows: 4, cols: 6, seed: 42 });
  const siteW = 1;
  const rowH = 4;
  const totalArea = design.cells.reduce((sum, c) => sum + c.width * siteW * c.height * rowH, 0);
  const fp = computeFloorplan({
    totalCellArea: totalArea,
    utilization: 0.65,
    aspectRatio: 1.0,
    margin: 8,
    siteW,
    rowH,
  });

  const seed = 7;
  const randomPos = placeRandom(design, fp.core, { seed, siteW, rowH });
  const randomHpwl = hpwl(design, randomPos);
  const randomOverlap = overlapArea(design, randomPos, { siteW, rowH });

  const force1 = placeForce(design, fp.core, { seed, siteW, rowH });
  const force2 = placeForce(design, fp.core, { seed, siteW, rowH });
  assert.deepEqual(force1, force2);

  const anneal1 = placeAnneal(design, fp.core, {
    initialTemp: 120,
    coolingRate: 0.94,
    iterations: 120,
    seed,
    siteW,
    rowH,
  });
  const anneal2 = placeAnneal(design, fp.core, {
    initialTemp: 120,
    coolingRate: 0.94,
    iterations: 120,
    seed,
    siteW,
    rowH,
  });
  assert.deepEqual(anneal1, anneal2);

  // Different seeds must produce distinct trajectories
  const forceOther = placeForce(design, fp.core, { seed: 99, siteW, rowH });
  assert.notDeepEqual(force1.history[0], forceOther.history[0]);
  const annealOther = placeAnneal(design, fp.core, {
    initialTemp: 120,
    coolingRate: 0.94,
    iterations: 120,
    seed: 99,
    siteW,
    rowH,
  });
  assert.notDeepEqual(anneal1.positions, annealOther.positions);

  // Verify history and snapshots shape + core containment
  assert.equal(force1.history.length, 36);
  assert.equal(anneal1.hpwlHistory.length, 121);
  assert.ok(anneal1.snapshots.length >= 2);
  assert.equal(anneal1.snapshots[0].round, 0);
  assert.equal(anneal1.snapshots[anneal1.snapshots.length - 1].round, 120);

  for (const cell of design.cells) {
    for (const pos of [force1.positions[cell.id], anneal1.positions[cell.id]]) {
      assert.ok(pos.x >= fp.core.x && pos.x + cell.width * siteW <= fp.core.x + fp.core.width + 1e-9);
      assert.ok(pos.y >= fp.core.y && pos.y + cell.height * rowH <= fp.core.y + fp.core.height + 1e-9);
    }
  }

  // Empirical benchmark on seed=7: randomHpwl ≈ 532.4, placeForce ≈ 278.3 (~48% lower), placeAnneal ≈ 306.4 (~42% lower).
  // Require at least 25% HPWL reduction (<= 0.75 * randomHpwl) for a safe margin.
  const forceFinalHpwl = hpwl(design, force1.positions);
  const annealFinalHpwl = hpwl(design, anneal1.positions);
  assert.ok(
    forceFinalHpwl <= randomHpwl * 0.75,
    `Expected placeForce HPWL (${forceFinalHpwl}) <= 75% of placeRandom (${randomHpwl})`,
  );
  assert.ok(
    annealFinalHpwl <= randomHpwl * 0.75,
    `Expected placeAnneal HPWL (${annealFinalHpwl}) <= 75% of placeRandom (${randomHpwl})`,
  );

  // Spreading + overlap penalty should also substantially cut overlap vs random placement
  assert.ok(overlapArea(design, force1.positions, { siteW, rowH }) < randomOverlap * 0.3);
  assert.ok(overlapArea(design, anneal1.positions, { siteW, rowH }) < randomOverlap * 0.2);
});

