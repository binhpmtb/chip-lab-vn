import { checkMacros, type Macro, type MacroViolation } from "./floorplan";
import type { Rect } from "./types";

export const PHYSICAL_PROGRESS_KEY = "chiplab-physical-progress";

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
