import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeFloorplan,
  computePlacement,
  computeCts,
  evaluateSignoffDrc,
} from "../lib/physical/math";

test("computeFloorplan reduces core area and increases congestion risk at high utilization", () => {
  const relaxed = computeFloorplan({
    utilizationPct: 45,
    aspectRatio: 1.0,
    haloUm: 8,
    macroLayout: "split-corners",
  });
  const dense = computeFloorplan({
    utilizationPct: 82,
    aspectRatio: 1.0,
    haloUm: 3,
    macroLayout: "top-left",
  });
  assert.ok(dense.coreAreaUm2 < relaxed.coreAreaUm2);
  assert.equal(relaxed.congestionRisk, "nominal");
  assert.equal(dense.congestionRisk, "critical");
  assert.equal(relaxed.macroRects.length, 2);
});

test("computePlacement congestion strategy lowers overflow bins compared to dense wirelength", () => {
  const wl = computePlacement({
    strategy: "wirelength",
    maxDensityPct: 92,
    bufferBudgetPct: 12,
  });
  const cong = computePlacement({
    strategy: "congestion",
    maxDensityPct: 92,
    bufferBudgetPct: 12,
  });
  assert.equal(wl.bins.length, 24);
  assert.ok(cong.overflowBins <= wl.overflowBins);
});

test("computeCts detects setup failure when clock period is too aggressive", () => {
  const passing = computeCts({
    clockPeriodNs: 5.0,
    treeLevels: 3,
    ocvDeratePct: 5,
    skewBudgetPs: 120,
  });
  const failing = computeCts({
    clockPeriodNs: 2.2,
    treeLevels: 1,
    ocvDeratePct: 12,
    skewBudgetPs: 80,
  });
  assert.equal(passing.overallPass, true);
  assert.equal(failing.overallPass, false);
  assert.equal(passing.corners.length, 3);
});

test("evaluateSignoffDrc catches rule violations and passes clean geometry", () => {
  const clean = evaluateSignoffDrc({
    metalWidthNm: 160,
    metalSpacingNm: 160,
    viaEnclosureNm: 50,
    antennaRatio: 280,
  });
  const dirty = evaluateSignoffDrc({
    metalWidthNm: 110,
    metalSpacingNm: 120,
    viaEnclosureNm: 30,
    antennaRatio: 480,
  });
  assert.equal(clean.drcClean, true);
  assert.equal(clean.violationCount, 0);
  assert.equal(dirty.drcClean, false);
  assert.equal(dirty.violationCount, 4);
});
