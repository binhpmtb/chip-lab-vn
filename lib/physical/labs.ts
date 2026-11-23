export type PhysicalLabId = "floorplan" | "placement" | "routing";

export type PhysicalFlowStage = {
  id: "netlist" | PhysicalLabId | "cts" | "signoff";
  label: { vi: string; en: string };
  kind: "input" | "lab" | "intro";
  href?: string;
  badge?: { vi: string; en: string };
  note: { vi: string; en: string };
};

export type PhysicalLabSpec = {
  id: PhysicalLabId;
  index: string;
  title: { vi: string; en: string };
  shortTitle: { vi: string; en: string };
  summary: { vi: string; en: string };
  realFlowDiff: {
    vi: string[];
    en: string[];
  };
};

export const PHYSICAL_LAB_IDS: readonly PhysicalLabId[] = [
  "floorplan",
  "placement",
  "routing",
];

export const PHYSICAL_FLOW_STAGES: ReadonlyArray<PhysicalFlowStage> = [
  {
    id: "netlist",
    label: { vi: "Netlist", en: "Netlist" },
    kind: "input",
    note: {
      vi: "Đầu vào sau tổng hợp RTL thành cổng chuẩn (standard cell) và kết nối dây.",
      en: "Input after RTL synthesis: mapped standard cells and logical nets.",
    },
  },
  {
    id: "floorplan",
    label: { vi: "Floorplan", en: "Floorplan" },
    kind: "lab",
    href: "#/physical/floorplan",
    note: {
      vi: "Xác định kích thước die/core, vòng I/O, vị trí macro và lưới nguồn.",
      en: "Defines die/core geometry, I/O ring, macro placement, and power grid.",
    },
  },
  {
    id: "placement",
    label: { vi: "Placement", en: "Placement" },
    kind: "lab",
    href: "#/physical/placement",
    note: {
      vi: "Sắp xếp các standard cell vào hàng hợp lệ để cân bằng độ dài dây và tắc nghẽn.",
      en: "Places standard cells into legal rows balancing wirelength and congestion.",
    },
  },
  {
    id: "cts",
    label: { vi: "CTS", en: "CTS" },
    kind: "intro",
    badge: { vi: "giới thiệu", en: "intro" },
    note: {
      vi: "Tổng hợp cây xung nhịp (Clock Tree Synthesis) phân phối clock đến mọi flip-flop.",
      en: "Clock Tree Synthesis distributes the clock signal to every sequential element.",
    },
  },
  {
    id: "routing",
    label: { vi: "Routing", en: "Routing" },
    kind: "lab",
    href: "#/physical/routing",
    note: {
      vi: "Nối dây kim loại đa lớp (global & detailed routing) tuân thủ khoảng cách tối thiểu.",
      en: "Connects multi-layer metal tracks (global & detailed routing) without shorts.",
    },
  },
  {
    id: "signoff",
    label: { vi: "Signoff", en: "Signoff" },
    kind: "intro",
    badge: { vi: "giới thiệu", en: "intro" },
    note: {
      vi: "Kiểm tra STA đa góc PVT, DRC/LVS toàn chip trước khi xuất file GDSII/OASIS.",
      en: "Full-chip multi-corner STA and DRC/LVS verification prior to GDSII/OASIS tape-out.",
    },
  },
];

export const PHYSICAL_LABS: ReadonlyArray<PhysicalLabSpec> = [
  {
    id: "floorplan",
    index: "PD-01",
    title: {
      vi: "Floorplan & Cấu trúc Die/Core",
      en: "Floorplan & Die/Core Structure",
    },
    shortTitle: { vi: "Floorplan", en: "Floorplan" },
    summary: {
      vi: "Khảo sát cách tỷ lệ sử dụng (utilization), aspect ratio và lề (margin) quyết định kích thước die, vùng core và số hàng standard cell.",
      en: "Explore how target utilization, aspect ratio, and margin shape die size, core area, and standard-cell rows.",
    },
    realFlowDiff: {
      vi: [
        "Công cụ thực tế (như OpenROAD) đọc tệp công nghệ LEF/DEF để lấy kích thước vật lý µm chính xác của từng site và cell chuẩn.",
        "Floorplan thật phải đặt vòng chân I/O (padframe), cố định vị trí các khối nhớ SRAM macro và thiết lập lưới cấp nguồn (PDN) đa lớp kim loại.",
        "Ngoài diện tích hình học, quy trình công nghiệp còn kiểm tra sụt áp IR-drop, mật độ tụ decoupling và quy tắc DRC trước khi bước sang placement.",
        "Mô hình ở đây dùng đơn vị tỷ lệ site/hàng thuần túy để minh họa trực quan đánh đổi diện tích, chưa dùng cho thiết kế sản xuất.",
      ],
      en: [
        "Industrial tools like OpenROAD read technology LEF/DEF files for exact micron pitches of placement sites and standard-cell heights.",
        "A real floorplan also lays out the I/O padframe, places hard SRAM macros with keepout halos, and synthesizes multi-layer power delivery networks (PDN).",
        "Beyond raw geometry, production flows validate IR-drop, electromigration, and manufacturability DRC rules before advancing to placement.",
        "This simulation uses normalized site and row units to isolate area tradeoffs for learning, not for tape-out.",
      ],
    },
  },
  {
    id: "placement",
    index: "PD-02",
    title: {
      vi: "Placement & Mật độ Cell",
      en: "Placement & Cell Density",
    },
    shortTitle: { vi: "Placement", en: "Placement" },
    summary: {
      vi: "Khung lab tương tác minh họa sắp đặt standard cell theo hàng và đánh giá điểm nóng mật độ.",
      en: "Interactive lab shell illustrating standard-cell row placement and density hotspots.",
    },
    realFlowDiff: {
      vi: [
        "Flow thật tối ưu giải tích (RePlAce) kết hợp hợp lệ hóa vị trí (DPO) và chèn buffer sửa timing theo file thư viện Liberty (.lib).",
        "Phiên bản giáo dục dùng kích thước mẫu nhỏ và chưa gắn phân tích Static Timing Analysis (STA) thật.",
      ],
      en: [
        "Real flows combine analytical global placement (e.g. RePlAce), legalization, and Liberty (.lib) timing-driven buffer insertion.",
        "This educational view uses a compact sample netlist without full Liberty-backed STA.",
      ],
    },
  },
  {
    id: "routing",
    index: "PD-03",
    title: {
      vi: "Routing & Lưới Kim Loại",
      en: "Routing & Metal Tracks",
    },
    shortTitle: { vi: "Routing", en: "Routing" },
    summary: {
      vi: "Khung lab tương tác minh họa phân bổ rãnh dây ngang/dọc, via chuyển lớp và tắc nghẽn.",
      en: "Interactive lab shell illustrating horizontal/vertical tracks, layer vias, and congestion.",
    },
    realFlowDiff: {
      vi: [
        "Flow thật chạy Global + Detailed Routing (ví dụ TritonRoute) trên hàng triệu rãnh metal, xử lý crosstalk, antenna và luật DRC của PDK.",
        "Phiên bản giáo dục chỉ trực quan hóa khái niệm lớp dây và rãnh trống ở mức trừu tượng.",
      ],
      en: [
        "Production routers run Global + Detailed Routing (e.g. TritonRoute) across millions of tracks with PDK DRC, crosstalk, and antenna rules.",
        "This educational shell visualizes track capacity and layer transitions at a conceptual level.",
      ],
    },
  },
];
