import { test } from "node:test";
import assert from "node:assert/strict";
import {
  gradeFloorplan,
  readPhysicalProgress,
  serializePhysicalProgress,
} from "../lib/physical/grade";
import {
  encodeFloorplanState,
  decodeFloorplanState,
  extractFloorplanStateFromHash,
} from "../lib/physical/floorplanState";

test("gradeFloorplan passes when utilization is within 60-70% and there are no macro violations", () => {
  const pass60 = gradeFloorplan({ achievedUtilization: 0.6, violations: [] });
  const pass65 = gradeFloorplan({ achievedUtilization: 0.65, violations: [] });
  const pass70 = gradeFloorplan({ achievedUtilization: 0.7, violations: [] });

  assert.equal(pass60.passed, true);
  assert.deepEqual(pass60.reasons, []);
  assert.equal(pass65.passed, true);
  assert.equal(pass70.passed, true);
});

test("gradeFloorplan rejects utilization outside 60-70% and macro violations with descriptive reasons", () => {
  const tooLow = gradeFloorplan(
    {
      achievedUtilization: 0.52,
      core: { x: 8, y: 8, width: 50, height: 50 },
      macros: [],
    },
    "en",
  );
  assert.equal(tooLow.passed, false);
  assert.equal(tooLow.reasons.length, 1);
  assert.match(tooLow.reasons[0], /52\.0%.*below 60%/);

  const tooHighWithMacro = gradeFloorplan(
    {
      achievedUtilization: 0.78,
      core: { x: 8, y: 8, width: 40, height: 40 },
      macros: [{ id: "M1", x: 45, y: 10, w: 10, h: 10, halo: 2 }],
    },
    "vi",
  );
  assert.equal(tooHighWithMacro.passed, false);
  assert.equal(tooHighWithMacro.reasons.length, 2);
  assert.match(tooHighWithMacro.reasons[0], /78\.0%.*70%/);
  assert.match(tooHighWithMacro.reasons[1], /1 vi phạm/);
});

test("readPhysicalProgress recovers safely from malformed or corrupted localStorage strings", () => {
  assert.deepEqual(readPhysicalProgress(null), []);
  assert.deepEqual(readPhysicalProgress(""), []);
  assert.deepEqual(readPhysicalProgress("{corrupted_json"), []);
  assert.deepEqual(readPhysicalProgress("42"), []);
  assert.deepEqual(readPhysicalProgress('{"completed": [123, "", "floorplan", "floorplan"]}'), [
    "floorplan",
  ]);
  assert.deepEqual(readPhysicalProgress('["floorplan", null, "placement"]'), [
    "floorplan",
    "placement",
  ]);

  const encoded = serializePhysicalProgress(["floorplan", "floorplan"]);
  assert.deepEqual(readPhysicalProgress(encoded), ["floorplan"]);
});

test("encodeFloorplanState and decodeFloorplanState round-trip parameters, macros, and pins via hash", () => {
  const sample = {
    source: "generated" as const,
    cellCount: 96,
    utilization: 0.65,
    aspectRatio: 1.2,
    margin: 10,
    showRows: true,
    showPower: true,
    macros: [{ id: "M1", x: 14, y: 16, w: 10, h: 8, halo: 2 }],
    pins: [{ id: "clk", name: "clk", x: 0, y: 30 }],
  };

  const token = encodeFloorplanState(sample);
  const hash = `#/physical/floorplan?s=${token}`;
  assert.equal(extractFloorplanStateFromHash(hash), token);

  const decoded = decodeFloorplanState(token);
  assert.ok(decoded);
  assert.equal(decoded.source, "generated");
  assert.equal(decoded.cellCount, 96);
  assert.equal(decoded.utilization, 0.65);
  assert.equal(decoded.aspectRatio, 1.2);
  assert.equal(decoded.margin, 10);
  assert.equal(decoded.showRows, true);
  assert.equal(decoded.showPower, true);
  assert.deepEqual(decoded.macros, sample.macros);
  assert.deepEqual(decoded.pins, sample.pins);

  assert.equal(decodeFloorplanState("%%%not-valid-base64%%%"), null);
});
