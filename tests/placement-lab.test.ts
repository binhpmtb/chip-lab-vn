import test from "node:test";
import assert from "node:assert/strict";
import { computeFloorplan } from "../lib/physical/floorplan";
import { generateGridDesign } from "../lib/physical/generators";
import { hpwl, overlapArea } from "../lib/physical/hpwl";
import { legalize } from "../lib/physical/legalize";
import { placeAnneal } from "../lib/physical/placeAnneal";
import { placeForce } from "../lib/physical/placeForce";
import {
  PLACEMENT_PRESETS,
  computeDensityBins,
  computeNetBoundingBoxes,
  computeTimingProxySummary,
} from "../lib/physical/placementLab";
import type { Design, Rect } from "../lib/physical/types";

test("PLACEMENT_PRESETS defines distinct suggested configs for P6, P7 compare mode, and P8", () => {
  assert.equal(PLACEMENT_PRESETS["p6-hpwl"].showBoundingBoxes, true);
  assert.equal(PLACEMENT_PRESETS["p6-hpwl"].legalizeEnabled, false);

  assert.equal(PLACEMENT_PRESETS["p7-compare"].algorithm, "compare");
  assert.equal(PLACEMENT_PRESETS["p7-compare"].legalizeEnabled, true);

  assert.equal(PLACEMENT_PRESETS["p8-congestion"].showDensityMap, true);
  assert.equal(PLACEMENT_PRESETS["p8-congestion"].highlightLongNets, true);
  assert.ok(PLACEMENT_PRESETS["p8-congestion"].utilization >= 0.75);
});

test("computeDensityBins measures exact cell area coverage and net crossings", () => {
  const design: Design = {
    name: "bin-check",
    warnings: [],
    cells: [
      {
        id: "c0",
        name: "u0",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c0.Y", cellId: "c0", name: "Y", direction: "output", offset: { x: 1, y: 1 } }],
      },
      {
        id: "c1",
        name: "u1",
        type: "INV",
        width: 2,
        height: 1,
        pins: [{ id: "c1.A", cellId: "c1", name: "A", direction: "input", offset: { x: 1, y: 1 } }],
      },
    ],
    nets: [{ id: "n0", name: "w0", pinIds: ["c0.Y", "c1.A"] }],
  };
  const core: Rect = { x: 0, y: 0, width: 8, height: 8 };
  const positions = {
    c0: { x: 0, y: 0 }, // occupies [0,2]x[0,4] = area 8 inside bottom-left 4x4 bin (area 16 -> 0.5)
    c1: { x: 6, y: 4 }, // occupies [6,8]x[4,8] = area 8 inside top-right 4x4 bin (area 16 -> 0.5)
  };

  const analysis = computeDensityBins(design, positions, core, {
    cols: 2,
    rows: 2,
    siteW: 1,
    rowH: 4,
    congestionThreshold: 0.45,
  });

  assert.equal(analysis.bins.length, 4);
  assert.equal(analysis.maxDensity, 0.5);
  assert.equal(analysis.overflowBins, 2);
  // Net n0 spans (1,1) -> (7,5), touching all 4 quadrant bins
  for (const bin of analysis.bins) {
    assert.equal(bin.netCrossings, 1);
  }
});

test("computeNetBoundingBoxes and computeTimingProxySummary sort nets descending by HPWL", () => {
  const design = generateGridDesign({ rows: 4, cols: 6, seed: 7 });
  const siteW = 1;
  const rowH = 4;
  const totalArea = design.cells.reduce((s, c) => s + c.width * siteW * c.height * rowH, 0);
  const fp = computeFloorplan({
    totalCellArea: totalArea,
    utilization: 0.65,
    aspectRatio: 1,
    margin: 6,
    siteW,
    rowH,
  });

  const forceRes = placeForce(design, fp.core, { seed: 7, siteW, rowH });
  const legForce = legalize(design, forceRes.positions, fp.rows, { siteW, rowH });
  assert.equal(overlapArea(design, legForce, { siteW, rowH }), 0);

  const annealRes = placeAnneal(design, fp.core, { seed: 7, siteW, rowH });
  const legAnneal = legalize(design, annealRes.positions, fp.rows, { siteW, rowH });
  assert.equal(overlapArea(design, legAnneal, { siteW, rowH }), 0);

  const boxes = computeNetBoundingBoxes(design, legForce);
  assert.ok(boxes.length > 0);
  for (let i = 1; i < boxes.length; i++) {
    assert.ok(boxes[i - 1].hpwl >= boxes[i].hpwl);
  }

  const proxy = computeTimingProxySummary(design, legForce, 3);
  assert.equal(proxy.maxNetHpwl, boxes[0].hpwl);
  assert.equal(proxy.topLongNets.length, Math.min(3, boxes.length));
  assert.ok(hpwl(design, legForce) > 0);
});
