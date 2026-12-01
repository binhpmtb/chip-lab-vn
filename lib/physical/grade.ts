import { checkMacros, type FloorplanRow, type Macro, type MacroViolation } from "./floorplan";
import { hpwl, overlapArea } from "./hpwl";
import { evaluateFlowLoopTiming } from "./flowLoop";
import type { Design, Point, Rect } from "./types";

export const PHYSICAL_PROGRESS_KEY = "chiplab-physical-progress";
export const PHYSICAL_PROGRESS_EVENT = "chiplab-physical-progress-changed";

export interface FloorplanGradeState {
  achievedUtilization: number;
  violations?: ReadonlyArray<MacroViolation>;
  core?: Rect;
  macros?: ReadonlyArray<Macro>;
}

export interface FloorplanGradeResult {
  passed: boolean;
  reasons: string[];
}

export interface PhysicalProgressRecord {
  completed: string[];
  updatedAt?: string;
}

const MIN_TARGET_UTIL = 0.6;
const MAX_TARGET_UTIL = 0.7;
const EPS = 1e-9;

/**
 * Grades the Floorplan challenge:
 * - Achieved utilization must be between 60% and 70% inclusive.
 * - Macro placement must have zero violations (no overlap/halo overlap, no out-of-core).
 */
export function gradeFloorplan(
  state: FloorplanGradeState,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult {
  const reasons: string[] = [];
  const util = state.achievedUtilization;
  const pct = Number.isFinite(util) ? (util * 100).toFixed(1) : "0.0";

  if (!Number.isFinite(util) || util < MIN_TARGET_UTIL - EPS) {
    reasons.push(
      lang === "vi"
        ? `Utilization thực tế (${pct}%) thấp hơn mức tối thiểu 60%. Hãy tăng thanh trượt utilization.`
        : `Achieved utilization (${pct}%) is below 60%. Increase the target utilization slider.`,
    );
  } else if (util > MAX_TARGET_UTIL + EPS) {
    reasons.push(
      lang === "vi"
        ? `Utilization thực tế (${pct}%) vượt quá 70%. Hãy giảm thanh trượt utilization để chừa khoảng trống routing.`
        : `Achieved utilization (${pct}%) exceeds 70%. Lower the target utilization slider to leave routing room.`,
    );
  }

  const violations =
    state.violations ??
    (state.core && state.macros ? checkMacros(state.core, state.macros) : []);

  if (violations.length > 0) {
    reasons.push(
      lang === "vi"
        ? `Còn ${violations.length} vi phạm vị trí macro (chồng lấn halo hoặc vượt ra ngoài vùng core).`
        : `${violations.length} macro placement violation(s) remain (halo overlap or outside core boundary).`,
    );
  }

  return {
    passed: reasons.length === 0,
    reasons,
  };
}

export interface RoutingGradeState {
  totalNets: number;
  routedNets: number;
  unroutedNets?: ReadonlyArray<string>;
  totalOverflow: number;
  shortCount?: number;
  spacingCount?: number;
  enforceSpacing?: boolean;
}

export interface RoutingGradeResult {
  passed: boolean;
  reasons: string[];
}

/**
 * Grades the Routing challenge:
 * - 100% of nets are routed.
 * - GCell total overflow equals 0.
 * - Zero DRC shorts (and zero spacing violations when enforceSpacing is enabled).
 * Accepts any valid solution regardless of algorithm or manual wiring path.
 */
export function gradeRouting(
  state: RoutingGradeState,
  lang: "vi" | "en" = "vi",
): RoutingGradeResult {
  const reasons: string[] = [];
  const totalNets = Math.max(0, Math.floor(state.totalNets));
  const routedNets = Math.max(0, Math.floor(state.routedNets));
  const unroutedCount =
    state.unroutedNets !== undefined
      ? state.unroutedNets.length
      : Math.max(0, totalNets - routedNets);

  if (totalNets === 0) {
    reasons.push(
      lang === "vi"
        ? "Chưa có net nào trong bản đồ định tuyến."
        : "No nets present in the routing problem.",
    );
  } else if (routedNets < totalNets || unroutedCount > 0) {
    reasons.push(
      lang === "vi"
        ? `Mới định tuyến được ${routedNets}/${totalNets} net (còn ${unroutedCount} net chưa nối xong).`
        : `Only ${routedNets}/${totalNets} nets routed (${unroutedCount} net(s) remain unrouted).`,
    );
  }

  if (!Number.isFinite(state.totalOverflow) || state.totalOverflow > 0) {
    reasons.push(
      lang === "vi"
        ? `Còn overflow = ${state.totalOverflow} tại các GCell tắc nghẽn; cần đạt overflow = 0.`
        : `Remaining GCell overflow is ${state.totalOverflow}; target is overflow = 0.`,
    );
  }

  if ((state.shortCount ?? 0) > 0) {
    reasons.push(
      lang === "vi"
        ? `Phát hiện ${state.shortCount} lỗi chạm chập (short) giữa các net trên cùng lớp.`
        : `${state.shortCount} short violation(s) detected between nets on the same layer.`,
    );
  }

  if (state.enforceSpacing && (state.spacingCount ?? 0) > 0) {
    reasons.push(
      lang === "vi"
        ? `Phát hiện ${state.spacingCount} vi phạm khoảng cách tối thiểu trên cùng lớp.`
        : `${state.spacingCount} minimum-spacing violation(s) detected on the same layer.`,
    );
  }

  return {
    passed: reasons.length === 0,
    reasons,
  };
}

/* -------------------------------------------------------------------------- */
/* Condition-based Physical Design Self-Grading Exercises                      */
/* -------------------------------------------------------------------------- */

export interface SizingGradeInput {
  totalCellArea: number;
  margin: number;
  coreW: number;
  coreH: number;
  dieW: number;
  dieH: number;
  minUtil?: number;
  maxUtil?: number;
  minAspect?: number;
  maxAspect?: number;
}

export function gradeSizingExercise(
  input: SizingGradeInput,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult {
  const reasons: string[] = [];
  const minUtil = input.minUtil ?? 0.6;
  const maxUtil = input.maxUtil ?? 0.7;
  const minAspect = input.minAspect ?? 0.75;
  const maxAspect = input.maxAspect ?? 1.35;

  if (
    !Number.isFinite(input.coreW) ||
    !Number.isFinite(input.coreH) ||
    input.coreW <= 0 ||
    input.coreH <= 0
  ) {
    return {
      passed: false,
      reasons: [
        lang === "vi"
          ? "Kích thước Core phải là số dương."
          : "Core width and height must be positive numbers.",
      ],
    };
  }

  const coreArea = input.coreW * input.coreH;
  const actualUtil = input.totalCellArea / coreArea;
  const utilPct = (actualUtil * 100).toFixed(1);
  if (actualUtil < minUtil - EPS || actualUtil > maxUtil + EPS) {
    reasons.push(
      lang === "vi"
        ? `Utilization = ${utilPct}% ngoài dải ${(minUtil * 100).toFixed(0)}–${(maxUtil * 100).toFixed(0)}%.`
        : `Utilization = ${utilPct}% is outside ${(minUtil * 100).toFixed(0)}–${(maxUtil * 100).toFixed(0)}%.`,
    );
  }

  const aspect = input.coreW / input.coreH;
  if (aspect < minAspect - EPS || aspect > maxAspect + EPS) {
    reasons.push(
      lang === "vi"
        ? `Aspect ratio Core (${aspect.toFixed(2)}) phải nằm trong [${minAspect}, ${maxAspect}].`
        : `Core aspect ratio (${aspect.toFixed(2)}) must stay inside [${minAspect}, ${maxAspect}].`,
    );
  }

  if (
    !Number.isFinite(input.dieW) ||
    !Number.isFinite(input.dieH) ||
    input.dieW + EPS < input.coreW + 2 * input.margin ||
    input.dieH + EPS < input.coreH + 2 * input.margin
  ) {
    reasons.push(
      lang === "vi"
        ? `Die phải ≥ Core + 2×margin (tối thiểu ${(input.coreW + 2 * input.margin).toFixed(1)} × ${(input.coreH + 2 * input.margin).toFixed(1)}).`
        : `Die must be ≥ Core + 2×margin (at least ${(input.coreW + 2 * input.margin).toFixed(1)} × ${(input.coreH + 2 * input.margin).toFixed(1)}).`,
    );
  }

  return { passed: reasons.length === 0, reasons };
}

export function gradeMacroExercise(
  core: Rect,
  macros: ReadonlyArray<Macro>,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult {
  const violations = checkMacros(core, macros);
  if (violations.length === 0) {
    return { passed: true, reasons: [] };
  }
  return {
    passed: false,
    reasons: [
      lang === "vi"
        ? `Còn ${violations.length} vi phạm vị trí macro/halo (${violations[0].message}).`
        : `${violations.length} macro/halo violation(s) remain (${violations[0].message}).`,
    ],
  };
}

export interface HpwlLayoutGradeInput {
  design: Design;
  positions: Record<string, Point>;
  core: Rect;
  maxHpwl: number;
  siteW?: number;
  rowH?: number;
}

export function gradeHpwlLayoutExercise(
  input: HpwlLayoutGradeInput,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult {
  const reasons: string[] = [];
  const siteW = input.siteW ?? 1;
  const rowH = input.rowH ?? 1;

  for (const cell of input.design.cells) {
    const pos = input.positions[cell.id];
    if (
      !pos ||
      pos.x < input.core.x - EPS ||
      pos.y < input.core.y - EPS ||
      pos.x + cell.width * siteW > input.core.x + input.core.width + EPS ||
      pos.y + cell.height * rowH > input.core.y + input.core.height + EPS
    ) {
      reasons.push(
        lang === "vi"
          ? `Cell ${cell.name} nằm ngoài vùng Core.`
          : `Cell ${cell.name} lies outside the Core boundary.`,
      );
      break;
    }
  }

  const ov = overlapArea(input.design, input.positions, { siteW, rowH });
  if (ov > EPS) {
    reasons.push(
      lang === "vi"
        ? `Diện tích chồng lấn vẫn là ${ov.toFixed(2)} (cần = 0).`
        : `Overlap area is still ${ov.toFixed(2)} (must be 0).`,
    );
  }

  const wire = hpwl(input.design, input.positions);
  if (wire > input.maxHpwl + EPS) {
    reasons.push(
      lang === "vi"
        ? `Tổng HPWL = ${wire.toFixed(2)} vượt quá ngưỡng mục tiêu ${input.maxHpwl.toFixed(2)}.`
        : `Total HPWL = ${wire.toFixed(2)} exceeds target ≤ ${input.maxHpwl.toFixed(2)}.`,
    );
  }

  return { passed: reasons.length === 0, reasons };
}

export interface PlacementHpwlGradeInput {
  design: Design;
  positions: Record<string, Point>;
  core: Rect;
  baselineHpwl: number;
  minReductionPct: number;
  siteW?: number;
  rowH?: number;
}

export function gradePlacementHpwlExercise(
  input: PlacementHpwlGradeInput,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult & { currentHpwl: number; reductionPct: number } {
  const reasons: string[] = [];
  const siteW = input.siteW ?? 1;
  const rowH = input.rowH ?? 4;

  for (const cell of input.design.cells) {
    const pos = input.positions[cell.id];
    if (
      !pos ||
      pos.x < input.core.x - EPS ||
      pos.y < input.core.y - EPS ||
      pos.x + cell.width * siteW > input.core.x + input.core.width + EPS ||
      pos.y + cell.height * rowH > input.core.y + input.core.height + EPS
    ) {
      reasons.push(
        lang === "vi"
          ? `Cell ${cell.name} vượt khỏi ranh giới Core.`
          : `Cell ${cell.name} lies outside the Core boundary.`,
      );
      break;
    }
  }

  const currentHpwl = hpwl(input.design, input.positions);
  const reductionPct =
    input.baselineHpwl > EPS
      ? ((input.baselineHpwl - currentHpwl) / input.baselineHpwl) * 100
      : 0;

  if (reductionPct + 1e-6 < input.minReductionPct) {
    reasons.push(
      lang === "vi"
        ? `Mức giảm HPWL mới đạt ${reductionPct.toFixed(1)}% (cần tối thiểu ${input.minReductionPct}%).`
        : `HPWL reduction is ${reductionPct.toFixed(1)}% (requires at least ${input.minReductionPct}%).`,
    );
  }

  return {
    passed: reasons.length === 0,
    reasons,
    currentHpwl,
    reductionPct,
  };
}

export interface LegalizeGradeInput {
  design: Design;
  positions: Record<string, Point>;
  rows: ReadonlyArray<FloorplanRow>;
  siteW?: number;
  rowH?: number;
}

export function gradeLegalizeExercise(
  input: LegalizeGradeInput,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult {
  const reasons: string[] = [];
  const siteW = input.siteW ?? 1;
  const rowH = input.rowH ?? 4;

  const ov = overlapArea(input.design, input.positions, { siteW, rowH });
  if (ov > EPS) {
    reasons.push(
      lang === "vi"
        ? `Vẫn còn chồng lấn cell (${ov.toFixed(1)} đơn vị²); hãy chạy Legalize.`
        : `Cells still overlap (${ov.toFixed(1)} sq units); run Legalize.`,
    );
  }

  const rowMap = new Map(input.rows.map((r) => [r.rect.y, r]));
  let misaligned = 0;
  for (const cell of input.design.cells) {
    const pos = input.positions[cell.id];
    const row = pos ? rowMap.get(pos.y) : undefined;
    if (!pos || !row) {
      misaligned++;
      continue;
    }
    const siteOffset = (pos.x - row.rect.x) / siteW;
    const onSite = Math.abs(siteOffset - Math.round(siteOffset)) < 1e-6;
    const inRow =
      pos.x >= row.rect.x - EPS &&
      pos.x + cell.width * siteW <= row.rect.x + row.rect.width + EPS;
    if (!onSite || !inRow) {
      misaligned++;
    }
  }

  if (misaligned > 0) {
    reasons.push(
      lang === "vi"
        ? `Còn ${misaligned} cell chưa nằm đúng hàng hoặc lưới site.`
        : `${misaligned} cell(s) are not aligned to valid rows and integer sites.`,
    );
  }

  return { passed: reasons.length === 0, reasons };
}

export interface NetOrderGradeState extends RoutingGradeState {
  ripUpIterationsUsed: number;
  maxAllowedRipUp?: number;
}

export function gradeNetOrderExercise(
  state: NetOrderGradeState,
  lang: "vi" | "en" = "vi",
): RoutingGradeResult {
  const base = gradeRouting(state, lang);
  const reasons = [...base.reasons];
  const maxRipUp = state.maxAllowedRipUp ?? 0;

  if (state.ripUpIterationsUsed > maxRipUp) {
    reasons.push(
      lang === "vi"
        ? `Bài này khóa tối đa ${maxRipUp} vòng rip-up; hãy dùng thứ tự net phù hợp.`
        : `This challenge allows at most ${maxRipUp} rip-up round(s); choose an effective net order.`,
    );
  }

  return { passed: reasons.length === 0, reasons };
}

export interface FlowLoopGradeInput {
  wireLengthUm: number;
  clockPeriodNs: number;
  logicDelayNs: number;
  setupTimeNs: number;
  maxClockPeriodNs?: number;
}

export function gradeFlowLoopExercise(
  input: FlowLoopGradeInput,
  lang: "vi" | "en" = "vi",
): FloorplanGradeResult & { slackNs: number } {
  const reasons: string[] = [];
  const maxClk = input.maxClockPeriodNs ?? 10.5;
  const timing = evaluateFlowLoopTiming({
    wireLengthUm: input.wireLengthUm,
    clockPeriodNs: input.clockPeriodNs,
    logicDelayNs: input.logicDelayNs,
    setupTimeNs: input.setupTimeNs,
  });

  if (input.clockPeriodNs > maxClk + EPS) {
    reasons.push(
      lang === "vi"
        ? `Chu kỳ clock (${input.clockPeriodNs.toFixed(1)} ns) vượt giới hạn cho phép ${maxClk.toFixed(1)} ns.`
        : `Clock period (${input.clockPeriodNs.toFixed(1)} ns) exceeds the ${maxClk.toFixed(1)} ns ceiling.`,
    );
  }

  if (timing.slackNs < -1e-9) {
    reasons.push(
      lang === "vi"
        ? `Setup Slack = ${timing.slackNs.toFixed(2)} ns vẫn âm; hãy rút ngắn độ dài dây nối.`
        : `Setup Slack = ${timing.slackNs.toFixed(2)} ns is still negative; shorten the wire length.`,
    );
  }

  return {
    passed: reasons.length === 0,
    reasons,
    slackNs: timing.slackNs,
  };
}

/* -------------------------------------------------------------------------- */
/* Safe Progress Storage, Export & Import                                     */
/* -------------------------------------------------------------------------- */

/**
 * Safely parses stored Physical Design challenge progress from localStorage.
 * Recovers cleanly to an empty list if JSON or structure is corrupted.
 */
export function readPhysicalProgress(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from(
        new Set(parsed.filter((item): item is string => typeof item === "string" && item.length > 0)),
      );
    }
    if (parsed && typeof parsed === "object" && "completed" in parsed) {
      const completed = (parsed as { completed?: unknown }).completed;
      if (Array.isArray(completed)) {
        return Array.from(
          new Set(
            completed.filter(
              (item): item is string => typeof item === "string" && item.length > 0,
            ),
          ),
        );
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function serializePhysicalProgress(completed: ReadonlyArray<string>): string {
  const clean = Array.from(
    new Set(completed.filter((item) => typeof item === "string" && item.length > 0)),
  );
  const record: PhysicalProgressRecord = { completed: clean };
  return JSON.stringify(record);
}

export function savePhysicalProgress(
  completed: ReadonlyArray<string>,
  storage?: Pick<Storage, "setItem"> | null,
  lang: "vi" | "en" = "vi",
): { ok: boolean; error?: string } {
  const targetStorage =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null;

  if (!targetStorage) {
    return {
      ok: false,
      error:
        lang === "vi"
          ? "Không truy cập được localStorage trên môi trường hiện tại."
          : "localStorage is unavailable in the current environment.",
    };
  }

  try {
    targetStorage.setItem(PHYSICAL_PROGRESS_KEY, serializePhysicalProgress(completed));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(PHYSICAL_PROGRESS_EVENT));
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        lang === "vi"
          ? "Không lưu được tiến độ Physical vào localStorage (bộ nhớ trình duyệt bị chặn hoặc đầy)."
          : "Could not save Physical progress to localStorage (storage blocked or full).",
    };
  }
}

export function exportPhysicalProgressJson(completed: ReadonlyArray<string>): string {
  const clean = Array.from(
    new Set(completed.filter((item) => typeof item === "string" && item.length > 0)),
  );
  const record: PhysicalProgressRecord = {
    completed: clean,
    updatedAt: new Date().toISOString(),
  };
  return JSON.stringify(record, null, 2);
}

export function importPhysicalProgressJson(
  raw: string,
  lang: "vi" | "en" = "vi",
): { ok: boolean; completed?: string[]; error?: string } {
  if (!raw || !raw.trim()) {
    return {
      ok: false,
      error:
        lang === "vi"
          ? "Nội dung JSON trống."
          : "JSON input is empty.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error:
        lang === "vi"
          ? "JSON không hợp lệ — vui lòng kiểm tra cú pháp."
          : "Invalid JSON — please check syntax.",
    };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    "completed" in parsed &&
    Array.isArray((parsed as { completed?: unknown }).completed)
  ) {
    items = (parsed as { completed: unknown[] }).completed;
  }

  if (!items) {
    return {
      ok: false,
      error:
        lang === "vi"
          ? "JSON phải là mảng string hoặc đối tượng có trường \"completed\": [...]."
          : "JSON must be a string array or an object with a \"completed\": [...] array.",
    };
  }

  const valid = Array.from(
    new Set(
      items.filter((x): x is string => typeof x === "string" && x.trim().length > 0),
    ),
  );
  return { ok: true, completed: valid };
}

