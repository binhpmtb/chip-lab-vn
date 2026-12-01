export interface FlowLoopInput {
  /** Illustrative wire length L (µm) on the critical register-to-register path. */
  wireLengthUm: number;
  /** Clock period T_clk (ns). Default: 10.0 ns. */
  clockPeriodNs?: number;
  /** Combined register clock-to-Q + combinational cell delay T_logic (ns). Default: 6.4 ns. */
  logicDelayNs?: number;
  /** Receiving flip-flop setup requirement T_setup (ns). Default: 0.6 ns. */
  setupTimeNs?: number;
  /** Base interconnect/via overhead T_wire0 (ns). Default: 0.4 ns. */
  baseWireDelayNs?: number;
  /** Linear wire-delay slope k_wire (ns per 1000 µm). Default: 2.5 ns / 1000 µm. */
  wireDelayPer1000UmNs?: number;
}

export interface FlowLoopResult {
  wireLengthUm: number;
  clockPeriodNs: number;
  logicDelayNs: number;
  setupTimeNs: number;
  baseWireDelayNs: number;
  wireDelayPer1000UmNs: number;
  wireDelayNs: number;
  arrivalTimeNs: number;
  requiredTimeNs: number;
  slackNs: number;
  maxCleanWireLengthUm: number;
  passed: boolean;
  loopTarget: "signoff" | "placement" | "floorplan";
  formulaText: string;
}

export const DEFAULT_FLOW_LOOP_CONSTANTS = {
  clockPeriodNs: 10.0,
  logicDelayNs: 6.4,
  setupTimeNs: 0.6,
  baseWireDelayNs: 0.4,
  wireDelayPer1000UmNs: 2.5,
} as const;

/**
 * Computes arrival time, required time, and setup slack from wire length
 * using an illustrative linear wire-delay model:
 *
 *   T_wire(L) = T_wire0 + k_wire * (L / 1000)
 *   T_arrival = T_logic + T_wire(L)
 *   T_required = T_clk - T_setup
 *   Slack = T_required - T_arrival
 *
 * Educational model only; real signoff uses Elmore / CCS RC extraction and multi-corner STA.
 */
export function evaluateFlowLoopTiming(input: FlowLoopInput): FlowLoopResult {
  const wireLengthUm = Math.max(0, input.wireLengthUm);
  const clockPeriodNs = Math.max(1, input.clockPeriodNs ?? DEFAULT_FLOW_LOOP_CONSTANTS.clockPeriodNs);
  const logicDelayNs = Math.max(0, input.logicDelayNs ?? DEFAULT_FLOW_LOOP_CONSTANTS.logicDelayNs);
  const setupTimeNs = Math.max(0, input.setupTimeNs ?? DEFAULT_FLOW_LOOP_CONSTANTS.setupTimeNs);
  const baseWireDelayNs = Math.max(
    0,
    input.baseWireDelayNs ?? DEFAULT_FLOW_LOOP_CONSTANTS.baseWireDelayNs,
  );
  const wireDelayPer1000UmNs = Math.max(
    0.001,
    input.wireDelayPer1000UmNs ?? DEFAULT_FLOW_LOOP_CONSTANTS.wireDelayPer1000UmNs,
  );

  const wireDelayNs = baseWireDelayNs + (wireLengthUm / 1000) * wireDelayPer1000UmNs;
  const arrivalTimeNs = logicDelayNs + wireDelayNs;
  const requiredTimeNs = clockPeriodNs - setupTimeNs;
  const slackNs = requiredTimeNs - arrivalTimeNs;

  const remainingWireBudget = requiredTimeNs - logicDelayNs - baseWireDelayNs;
  const maxCleanWireLengthUm = Math.max(
    0,
    (remainingWireBudget / wireDelayPer1000UmNs) * 1000,
  );

  const passed = slackNs >= -1e-9;
  const loopTarget: FlowLoopResult["loopTarget"] = passed
    ? "signoff"
    : slackNs >= -1.0
      ? "placement"
      : "floorplan";

  return {
    wireLengthUm,
    clockPeriodNs,
    logicDelayNs,
    setupTimeNs,
    baseWireDelayNs,
    wireDelayPer1000UmNs,
    wireDelayNs,
    arrivalTimeNs,
    requiredTimeNs,
    slackNs,
    maxCleanWireLengthUm,
    passed,
    loopTarget,
    formulaText: `T_wire = ${baseWireDelayNs.toFixed(2)} + ${wireDelayPer1000UmNs.toFixed(2)} * (L / 1000); Slack = (${clockPeriodNs.toFixed(2)} - ${setupTimeNs.toFixed(2)}) - (${logicDelayNs.toFixed(2)} + T_wire)`,
  };
}
