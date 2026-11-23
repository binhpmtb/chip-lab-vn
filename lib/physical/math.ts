export type MacroLayout = "top-left" | "split-corners" | "bottom-band";

export type FloorplanParams = {
  utilizationPct: number;
  aspectRatio: number;
  haloUm: number;
  macroLayout: MacroLayout;
};

export type Rect = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type FloorplanResult = {
  dieWidthUm: number;
  dieHeightUm: number;
  coreWidthUm: number;
  coreHeightUm: number;
  coreAreaUm2: number;
  stdCellAreaUm2: number;
  macroAreaUm2: number;
  hpwlProxyUm: number;
  congestionRisk: "nominal" | "elevated" | "critical";
  pinCount: number;
  coreRect: Rect;
  macroRects: Rect[];
};

export function computeFloorplan(params: FloorplanParams): FloorplanResult {
  const util = Math.min(85, Math.max(35, params.utilizationPct)) / 100;
  const ar = Math.min(1.6, Math.max(0.6, params.aspectRatio));
  const halo = Math.min(14, Math.max(2, params.haloUm));

  const stdCellAreaUm2 = 18500;
  const macroAreaUm2 = 7200;
  const totalOccupiedArea = stdCellAreaUm2 + macroAreaUm2;
  const coreAreaUm2 = Math.round(totalOccupiedArea / util);
  const coreWidthUm = Math.round(Math.sqrt(coreAreaUm2 * ar));
  const coreHeightUm = Math.round(coreAreaUm2 / coreWidthUm);
  const ioRingUm = 18;
  const dieWidthUm = coreWidthUm + ioRingUm * 2;
  const dieHeightUm = coreHeightUm + ioRingUm * 2;

  const macroW = Math.round(coreWidthUm * 0.28);
  const macroH = Math.round((macroAreaUm2 / 2) / macroW);

  let macroRects: Rect[];
  if (params.macroLayout === "top-left") {
    macroRects = [
      { id: "SRAM_0", x: ioRingUm + halo, y: ioRingUm + halo, width: macroW, height: macroH },
      {
        id: "SRAM_1",
        x: ioRingUm + halo * 2 + macroW,
        y: ioRingUm + halo,
        width: macroW,
        height: macroH,
      },
    ];
  } else if (params.macroLayout === "bottom-band") {
    macroRects = [
      {
        id: "SRAM_0",
        x: ioRingUm + halo,
        y: ioRingUm + coreHeightUm - macroH - halo,
        width: macroW,
        height: macroH,
      },
      {
        id: "SRAM_1",
        x: ioRingUm + coreWidthUm - macroW - halo,
        y: ioRingUm + coreHeightUm - macroH - halo,
        width: macroW,
        height: macroH,
      },
    ];
  } else {
    macroRects = [
      { id: "SRAM_0", x: ioRingUm + halo, y: ioRingUm + halo, width: macroW, height: macroH },
      {
        id: "SRAM_1",
        x: ioRingUm + coreWidthUm - macroW - halo,
        y: ioRingUm + halo,
        width: macroW,
        height: macroH,
      },
    ];
  }

  const aspectPenalty = Math.abs(ar - 1) * 0.14;
  const macroSpreadPenalty = params.macroLayout === "split-corners" ? 0.08 : 0;
  const haloChannelPenalty = halo < 5 ? (5 - halo) * 0.04 : 0;
  const hpwlProxyUm = Math.round(
    (coreWidthUm + coreHeightUm) * 14.5 * (1 + aspectPenalty + macroSpreadPenalty) +
      (1 - util) * 900,
  );

  const effectiveScore = util + haloChannelPenalty + (params.macroLayout === "top-left" ? 0.04 : 0);
  const congestionRisk =
    effectiveScore >= 0.78 ? "critical" : effectiveScore >= 0.66 ? "elevated" : "nominal";

  return {
    dieWidthUm,
    dieHeightUm,
    coreWidthUm,
    coreHeightUm,
    coreAreaUm2,
    stdCellAreaUm2,
    macroAreaUm2,
    hpwlProxyUm,
    congestionRisk,
    pinCount: 48,
    coreRect: {
      id: "core",
      x: ioRingUm,
      y: ioRingUm,
      width: coreWidthUm,
      height: coreHeightUm,
    },
    macroRects,
  };
}

export type PlacementStrategy = "wirelength" | "timing" | "congestion";

export type PlacementParams = {
  strategy: PlacementStrategy;
  maxDensityPct: number;
  bufferBudgetPct: number;
};

export type PlacementBin = {
  row: number;
  col: number;
  densityPct: number;
  routingDemandPct: number;
  overflow: boolean;
};

export type PlacementResult = {
  bins: PlacementBin[];
  peakDensityPct: number;
  overflowBins: number;
  estWirelengthMm: number;
  criticalPathNs: number;
  status: "nominal" | "elevated" | "critical";
};

const BASE_WEIGHTS = [
  [0.62, 0.74, 0.88, 0.85, 0.72, 0.58],
  [0.71, 0.96, 1.15, 1.12, 0.92, 0.67],
  [0.69, 0.94, 1.18, 1.09, 0.89, 0.66],
  [0.55, 0.68, 0.81, 0.79, 0.64, 0.52],
];

export function computePlacement(params: PlacementParams): PlacementResult {
  const cap = Math.min(95, Math.max(55, params.maxDensityPct));
  const bufferScale = 1 + Math.min(25, Math.max(0, params.bufferBudgetPct)) / 100;

  const bins: PlacementBin[] = [];
  let peakDensityPct = 0;
  let overflowBins = 0;

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      let factor = BASE_WEIGHTS[row][col];
      if (params.strategy === "congestion") {
        factor = 0.78 + (factor - 0.78) * 0.48;
      } else if (params.strategy === "timing") {
        factor = factor * (row === 1 || row === 2 ? 1.04 : 0.95);
      }

      const rawDensity = Math.round(cap * factor * 0.86 * bufferScale);
      const densityPct = Math.min(100, rawDensity);
      const routingDemandPct = Math.round(
        densityPct * (params.strategy === "congestion" ? 0.88 : 1.06),
      );
      const overflow = routingDemandPct > 90 || densityPct > cap;

      if (densityPct > peakDensityPct) peakDensityPct = densityPct;
      if (overflow) overflowBins++;

      bins.push({ row, col, densityPct, routingDemandPct, overflow });
    }
  }

  const baseWireMm = params.strategy === "wirelength" ? 11.4 : params.strategy === "timing" ? 12.1 : 13.3;
  const estWirelengthMm = Number(
    (baseWireMm * (1 + (95 - cap) * 0.004) * (1 + params.bufferBudgetPct * 0.003)).toFixed(2),
  );
  const baseCritNs = params.strategy === "timing" ? 2.45 : params.strategy === "wirelength" ? 2.85 : 2.95;
  const criticalPathNs = Number(
    (baseCritNs - params.bufferBudgetPct * 0.018 + overflowBins * 0.06).toFixed(2),
  );

  const status =
    overflowBins >= 4 ? "critical" : overflowBins >= 1 ? "elevated" : "nominal";

  return {
    bins,
    peakDensityPct,
    overflowBins,
    estWirelengthMm,
    criticalPathNs,
    status,
  };
}

export type CtsParams = {
  clockPeriodNs: number;
  treeLevels: number;
  ocvDeratePct: number;
  skewBudgetPs: number;
};

export type CtsCorner = {
  name: "TT (1.8V / 25C)" | "SS (1.6V / 125C)" | "FF (1.95V / -40C)";
  setupSlackPs: number;
  holdSlackPs: number;
  setupPass: boolean;
  holdPass: boolean;
};

export type CtsResult = {
  sinkDelaysPs: number[];
  minLatencyPs: number;
  maxLatencyPs: number;
  skewPs: number;
  skewPass: boolean;
  corners: CtsCorner[];
  overallPass: boolean;
};

export function computeCts(params: CtsParams): CtsResult {
  const periodPs = Math.round(Math.min(10, Math.max(2, params.clockPeriodNs)) * 1000);
  const levels = Math.min(4, Math.max(1, Math.round(params.treeLevels)));
  const derate = Math.min(15, Math.max(0, params.ocvDeratePct)) / 100;
  const skewBudgetPs = Math.min(250, Math.max(30, params.skewBudgetPs));

  const baseInsertion = 160 + levels * 95;
  const mismatchFactor = Math.max(0.03, 0.22 - levels * 0.045);
  const offsets = [-1.0, -0.45, 0.2, 0.75, -0.6, 0.1, 0.9, -0.25];
  const sinkDelaysPs = offsets.map((o) =>
    Math.round(baseInsertion * (1 + o * mismatchFactor + derate * (o > 0 ? 0.5 : -0.4))),
  );

  const minLatencyPs = Math.min(...sinkDelaysPs);
  const maxLatencyPs = Math.max(...sinkDelaysPs);
  const skewPs = maxLatencyPs - minLatencyPs;
  const skewPass = skewPs <= skewBudgetPs;

  const combDelayTT = 2350;
  const tSetup = 180;
  const tHold = 90;
  const minCombDelay = 260;

  const cornerConfigs: Array<{
    name: CtsCorner["name"];
    delayScale: number;
  }> = [
    { name: "TT (1.8V / 25C)", delayScale: 1.0 },
    { name: "SS (1.6V / 125C)", delayScale: 1.32 },
    { name: "FF (1.95V / -40C)", delayScale: 0.76 },
  ];

  const corners: CtsCorner[] = cornerConfigs.map((c) => {
    const setupSlackPs = Math.round(
      periodPs - combDelayTT * c.delayScale - tSetup - skewPs * (1 + derate),
    );
    const holdSlackPs = Math.round(
      minCombDelay * c.delayScale - tHold - skewPs * (0.65 + derate),
    );
    return {
      name: c.name,
      setupSlackPs,
      holdSlackPs,
      setupPass: setupSlackPs >= 0,
      holdPass: holdSlackPs >= 0,
    };
  });

  const overallPass =
    skewPass && corners.every((c) => c.setupPass && c.holdPass);

  return {
    sinkDelaysPs,
    minLatencyPs,
    maxLatencyPs,
    skewPs,
    skewPass,
    corners,
    overallPass,
  };
}

export type SignoffParams = {
  metalWidthNm: number;
  metalSpacingNm: number;
  viaEnclosureNm: number;
  antennaRatio: number;
};

export type DrcRuleCheck = {
  id: string;
  ruleCode: string;
  label: { vi: string; en: string };
  measured: string;
  limit: string;
  pass: boolean;
};

export type SignoffResult = {
  rules: DrcRuleCheck[];
  violationCount: number;
  drcClean: boolean;
  lvsMatched: boolean;
};

export function evaluateSignoffDrc(params: SignoffParams): SignoffResult {
  const rules: DrcRuleCheck[] = [
    {
      id: "m1-width",
      ruleCode: "met1.1",
      label: { vi: "Độ rộng tối thiểu M1", en: "M1 minimum width" },
      measured: `${params.metalWidthNm} nm`,
      limit: ">= 140 nm",
      pass: params.metalWidthNm >= 140,
    },
    {
      id: "m1-space",
      ruleCode: "met1.2",
      label: { vi: "Khoảng cách tối thiểu M1", en: "M1 minimum spacing" },
      measured: `${params.metalSpacingNm} nm`,
      limit: ">= 140 nm",
      pass: params.metalSpacingNm >= 140,
    },
    {
      id: "via-enc",
      ruleCode: "via.4a",
      label: { vi: "Độ phủ kim loại quanh Via", en: "Via metal enclosure" },
      measured: `${params.viaEnclosureNm} nm`,
      limit: ">= 40 nm",
      pass: params.viaEnclosureNm >= 40,
    },
    {
      id: "antenna",
      ruleCode: "ant.1",
      label: { vi: "Tỉ số antenna tối đa", en: "Max antenna area ratio" },
      measured: `${params.antennaRatio}:1`,
      limit: "<= 400:1",
      pass: params.antennaRatio <= 400,
    },
  ];

  const violationCount = rules.filter((r) => !r.pass).length;
  return {
    rules,
    violationCount,
    drcClean: violationCount === 0,
    lvsMatched: true,
  };
}
