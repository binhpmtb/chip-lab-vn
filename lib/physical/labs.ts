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
      vi: "Placement & Tối ưu HPWL",
      en: "Placement & HPWL Optimization",
    },
    shortTitle: { vi: "Placement", en: "Placement" },
    summary: {
      vi: "Thử nghiệm đặt cell ngẫu nhiên, Force-Directed và Simulated Annealing, tua lịch sử tối ưu, hợp lệ hóa về hàng/site, xem bản đồ mật độ và xuất sang Routing Lab.",
      en: "Experiment with random, Force-Directed, and Simulated Annealing placement, scrub iteration history, legalize onto rows/sites, inspect density hotspots, and export to Routing Lab.",
    },
    realFlowDiff: {
      vi: [
        "Flow công nghiệp dùng analytical placer quy mô hàng triệu cell (như RePlAce/DREAMPlace) tối ưu mật độ trơn và dây nối thay vì bài toán mẫu vài chục cell ở đây.",
        "Công cụ thật gắn Static Timing Analysis (STA) đọc thư viện Liberty (.lib) và mô hình trễ dây RC để tăng trọng số cho đường critical path thay vì chỉ dùng HPWL dài nhất làm proxy.",
        "Sau hợp lệ hóa, bước Detailed Placement còn hoán đổi cục bộ trong hàng, chèn buffer sửa timing và cân bằng tắc nghẽn theo dự báo global routing.",
      ],
      en: [
        "Industrial flows run analytical placers (such as RePlAce or DREAMPlace) across millions of cells rather than the compact sample circuits shown here.",
        "Production placers couple with Liberty-backed (.lib) Static Timing Analysis and wire RC delay models to weight timing-critical nets rather than using raw HPWL length as a proxy.",
        "After legalization, detailed placement performs local cell swaps, buffer insertion, and congestion-aware spreading guided by global routing estimates.",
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
      vi: "Chạy thử Lee BFS, A* và vòng lặp rip-up & reroute trên lưới kim loại 4 lớp, đọc bản đồ congestion GCell, kiểm tra DRC và tự đi dây bằng tay.",
      en: "Experiment with Lee BFS, A*, and rip-up & reroute loops on a 4-layer metal grid, inspect GCell congestion maps, check DRC spacing, and route nets manually.",
    },
    realFlowDiff: {
      vi: [
        "Công cụ công nghiệp (như TritonRoute / CUGR) chia hàng triệu net thành Global Routing theo ô GCell và Detailed Routing theo từng rãnh track/via chính xác theo LEF/DEF.",
        "Quy trình thật phải kiểm tra hàng trăm luật DRC của PDK (end-of-line spacing, via enclosure, antenna effect, crosstalk coupling) và trích xuất ký sinh RC để chạy Signoff STA.",
        "Phiên bản giáo dục dùng lưới nhỏ 4 lớp và chi phí tùy chỉnh để bạn thấy trực tiếp cơ chế né vật cản, ưu tiên hướng ngang/dọc và gỡ tắc nghẽn bằng rip-up.",
      ],
      en: [
        "Industrial routers (such as TritonRoute / CUGR) split millions of nets across GCell Global Routing and LEF/DEF-exact Detailed Routing on nanometer track pitches.",
        "Production flows also enforce hundreds of PDK DRC rules (end-of-line spacing, via enclosure, antenna rules, crosstalk) and feed RC parasitics into signoff STA.",
        "This educational simulation uses a compact 4-layer grid with tunable costs so you can observe obstacle avoidance, preferred track directions, and rip-up congestion relief firsthand.",
      ],
    },
  },
];
