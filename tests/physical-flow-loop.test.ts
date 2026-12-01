import test from "node:test";
import assert from "node:assert/strict";
import { evaluateFlowLoopTiming, DEFAULT_FLOW_LOOP_CONSTANTS } from "../lib/physical/flowLoop";

test("evaluateFlowLoopTiming computes exact linear wire delay, arrival, required time, and slack", () => {
  // With defaults: T_clk=10.0, T_setup=0.6 -> T_req=9.4
  // T_logic=6.4, T_wire0=0.4, k_wire=2.5 ns / 1000 um
  // At L = 800 um: T_wire = 0.4 + 2.5 * 0.8 = 2.4 ns -> T_arr = 8.8 ns -> Slack = +0.6 ns
  const clean = evaluateFlowLoopTiming({ wireLengthUm: 800 });
  assert.ok(Math.abs(clean.wireDelayNs - 2.4) < 1e-9);
  assert.ok(Math.abs(clean.arrivalTimeNs - 8.8) < 1e-9);
  assert.ok(Math.abs(clean.requiredTimeNs - 9.4) < 1e-9);
  assert.ok(Math.abs(clean.slackNs - 0.6) < 1e-9);
  assert.equal(clean.passed, true);
  assert.equal(clean.loopTarget, "signoff");

  // Break-even wirelength = (9.4 - 6.4 - 0.4) / 2.5 * 1000 = 1040 um
  assert.ok(Math.abs(clean.maxCleanWireLengthUm - 1040) < 1e-6);

  // Moderate negative slack: L = 1200 um -> T_wire = 3.4 -> T_arr = 9.8 -> Slack = -0.4 ns -> placement loop
  const moderate = evaluateFlowLoopTiming({ wireLengthUm: 1200 });
  assert.ok(Math.abs(moderate.slackNs - (-0.4)) < 1e-9);
  assert.equal(moderate.passed, false);
  assert.equal(moderate.loopTarget, "placement");

  // Severe negative slack: L = 1800 um -> T_wire = 4.9 -> T_arr = 11.3 -> Slack = -1.9 ns -> floorplan loop
  const severe = evaluateFlowLoopTiming({ wireLengthUm: 1800 });
  assert.ok(Math.abs(severe.slackNs - (-1.9)) < 1e-9);
  assert.equal(severe.passed, false);
  assert.equal(severe.loopTarget, "floorplan");

  assert.equal(DEFAULT_FLOW_LOOP_CONSTANTS.clockPeriodNs, 10.0);
});
