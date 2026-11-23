import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeFloorplan,
  checkMacros,
  estimateWireLength,
  snapPinsToEdge,
  type Macro,
} from "../lib/physical/floorplan";
import { generateGridDesign } from "../lib/physical/generators";

test("computeFloorplan meets hand-calculated area, integer rows/sites, and square aspect ratio", () => {
  // Hand calculation:
  // totalCellArea = 10000, utilization = 0.6 -> targetCoreArea = 10000 / 0.6 = 16666.67
  // aspectRatio = 1.0 -> ideal side = sqrt(16666.67) = 129.0994
  // siteW = 1, rowH = 10 -> siteCount = ceil(129.0994 / 1) = 130, rowCount = ceil(129.0994 / 10) = 13
  // core = 130 x 130 = 16900 (>= 16667), die with margin 15 = 160 x 160
  const fp = computeFloorplan({
    totalCellArea: 10000,
    utilization: 0.6,
    aspectRatio: 1.0,
    margin: 15,
    siteW: 1,
    rowH: 10,
  });

  assert.equal(fp.siteCount, 130);
  assert.equal(fp.rowCount, 13);
  assert.equal(fp.rows.length, 13);
  assert.equal(fp.core.width, 130);
  assert.equal(fp.core.height, 130);
  assert.equal(fp.coreArea, 16900);
  assert.ok(fp.coreArea >= 16667);
  assert.equal(fp.achievedAspectRatio, 1.0);
  assert.ok(Math.abs(fp.achievedUtilization - 10000 / 16900) < 1e-9);
  assert.ok(fp.achievedUtilization <= 0.6);

  assert.deepEqual(fp.core, { x: 15, y: 15, width: 130, height: 130 });
  assert.deepEqual(fp.die, { x: 0, y: 0, width: 160, height: 160 });
  assert.deepEqual(fp.rows[0].rect, { x: 15, y: 15, width: 130, height: 10 });
  assert.deepEqual(fp.rows[12].rect, { x: 15, y: 135, width: 130, height: 10 });
});

test("computeFloorplan honors rectangular aspect ratios with integer row/site snapping", () => {
  const fp = computeFloorplan({
    totalCellArea: 2000,
    utilization: 0.5,
    aspectRatio: 2.0,
    margin: 5,
    siteW: 2,
    rowH: 5,
  });

  // target = 4000, aspect = 2 -> idealH = sqrt(2000) = 44.72 -> 9 rows (45), idealW = 89.44 -> 45 sites (90)
  assert.equal(fp.rowCount, 9);
  assert.equal(fp.siteCount, 45);
  assert.equal(fp.core.width, 90);
  assert.equal(fp.core.height, 45);
  assert.equal(fp.achievedAspectRatio, 2.0);
  assert.ok(fp.coreArea >= 4000);
});

test("checkMacros detects out-of-core macros and halo overlaps while allowing touching halos", () => {
  const core = { x: 10, y: 10, width: 100, height: 100 };

  const cleanMacros: Macro[] = [
    { id: "sram0", x: 15, y: 15, w: 30, h: 40, halo: 5 },
    // sram0 halo ends at x = 15 + 30 + 5 = 50; sram1 halo starts at 55 - 5 = 50 (touching, no overlap)
    { id: "sram1", x: 55, y: 15, w: 30, h: 40, halo: 5 },
  ];
  assert.deepEqual(checkMacros(core, cleanMacros), []);

  const violatingMacros: Macro[] = [
    { id: "sram0", x: 15, y: 15, w: 30, h: 40, halo: 5 },
    // overlaps sram0 via keepout halo (53 - 5 = 48 < 50)
    { id: "sram1", x: 53, y: 15, w: 30, h: 40, halo: 5 },
    // extends outside right core boundary (x + w = 115 > 110)
    { id: "sram2", x: 95, y: 70, w: 20, h: 20, halo: 2 },
  ];

  const violations = checkMacros(core, violatingMacros);
  assert.equal(violations.length, 2);
  assert.equal(violations.some((v) => v.type === "overlap" && v.macroId === "sram0" && v.otherMacroId === "sram1"), true);
  assert.equal(violations.some((v) => v.type === "out-of-core" && v.macroId === "sram2"), true);
});

test("snapPinsToEdge clamps and snaps I/O pins onto the nearest die edge", () => {
  const die = { x: 0, y: 0, width: 100, height: 80 };
  const snapped = snapPinsToEdge(
    [
      { id: "clk", x: 3, y: 40 },
      { id: "rst", x: 50, y: 78 },
      { id: "out", x: 120, y: 45 },
      { id: "dbg", x: 60, y: -10 },
    ],
    die,
  );

  assert.deepEqual(
    snapped.map((p) => ({ id: p.id, x: p.x, y: p.y, edge: p.edge })),
    [
      { id: "clk", x: 0, y: 40, edge: "left" },
      { id: "rst", x: 50, y: 80, edge: "top" },
      { id: "out", x: 100, y: 45, edge: "right" },
      { id: "dbg", x: 60, y: 0, edge: "bottom" },
    ],
  );
});

test("estimateWireLength provides labeled rough estimates for both placed and unplaced designs", () => {
  const design = generateGridDesign({ rows: 2, cols: 3, seed: 7 });
  const placedEst = estimateWireLength(design);
  assert.equal(placedEst.method, "placement-hpwl");
  assert.match(placedEst.note, /Ước lượng/i);
  assert.ok(placedEst.totalWirelength > 0);

  const unplaced = {
    ...design,
    cells: design.cells.map((c) => ({ ...c, position: undefined })),
  };
  const areaEst = estimateWireLength(unplaced, {
    x: 0,
    y: 0,
    width: 100,
    height: 100,
  });
  assert.equal(areaEst.method, "area-estimate");
  assert.match(areaEst.note, /Ước lượng/i);
  assert.ok(areaEst.totalWirelength > 0);
});
