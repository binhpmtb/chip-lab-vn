export type PhysicalLabId = "floorplan" | "placement" | "cts" | "signoff";

export type PhysicalLabSpec = {
  id: PhysicalLabId;
  index: string;
  title: { vi: string; en: string };
  shortTitle: { vi: string; en: string };
  summary: { vi: string; en: string };
  commandHint: string;
};

export const PHYSICAL_LAB_IDS: readonly PhysicalLabId[] = [
  "floorplan",
  "placement",
  "cts",
  "signoff",
];

export const DEFAULT_PHYSICAL_LAB_ID: PhysicalLabId = "floorplan";

export const PHYSICAL_LABS: ReadonlyArray<PhysicalLabSpec> = [
  {
    id: "floorplan",
    index: "PD-01",
    title: {
      vi: "Floorplan & Mật độ Core",
      en: "Floorplan & Core Utilization",
    },
    shortTitle: { vi: "Floorplan", en: "Floorplan" },
    summary: {
      vi: "Khảo sát diện tích die/core, vòng đệm halo quanh macro SRAM và đánh đổi giữa utilization với độ dài dây nối.",
      en: "Explore die/core sizing, macro keepout halos, and the tradeoff between core utilization and estimated wirelength.",
    },
    commandHint: "initialize_floorplan -utilization <u%> -aspect_ratio <r>",
  },
  {
    id: "placement",
    index: "PD-02",
    title: {
      vi: "Placement & Điểm nghẽn Routing",
      en: "Placement & Routing Congestion",
    },
    shortTitle: { vi: "Placement", en: "Placement" },
    summary: {
      vi: "So sánh chiến lược đặt standard cell theo wirelength, timing và giảm congestion trên bản đồ mật độ 24 bin.",
      en: "Compare wirelength-driven, timing-driven, and congestion-aware placement strategies on a 24-bin density map.",
    },
    commandHint: "global_placement -density <d> -routability_driven",
  },
  {
    id: "cts",
    index: "PD-03",
    title: {
      vi: "Clock Tree Synthesis & Skew",
      en: "Clock Tree Synthesis & Skew",
    },
    shortTitle: { vi: "CTS & Skew", en: "CTS & Skew" },
    summary: {
      vi: "Phân tích cây phân phối clock H-tree, độ lệch skew giữa các sink và biên độ setup/hold ở 3 góc PVT.",
      en: "Inspect an H-tree clock network, leaf sink skew, and setup/hold slack margins across TT, SS, and FF corners.",
    },
    commandHint: "clock_tree_synthesis -buf_list sky130_fd_sc_hd__clkbuf_4",
  },
  {
    id: "signoff",
    index: "PD-04",
    title: {
      vi: "DRC, LVS & Bằng chứng Signoff",
      en: "DRC, LVS & Reproducible Signoff",
    },
    shortTitle: { vi: "DRC & Signoff", en: "DRC & Signoff" },
    summary: {
      vi: "Kiểm tra luật hình học lớp kim loại (width, spacing, via enclosure, antenna) và đối chiếu LVS trước khi xuất GDSII.",
      en: "Verify metal layer design rules (width, spacing, via enclosure, antenna) and LVS netlist equivalence before GDSII.",
    },
    commandHint: "magic -dnull -noconsole drc_check.tcl && netgen lvs",
  },
];
