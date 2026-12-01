# Hướng dẫn chạy Physical Design Flow thật bằng OpenLane 2 / OpenROAD

Tài liệu này dành cho chủ repository hoặc người học muốn chạy một thiết kế RTL thật qua **OpenLane 2** (bao gồm Yosys, OpenROAD, Magic, Netgen) trên PDK **SKY130** để tạo báo cáo, log và file GDSII thực tế, rồi gắn kết quả thật vào bài **P12 (`p12-real-openlane`)** và bảng `RealRunReportPanel`.

> **Nguyên tắc trung thực dữ liệu:** Các lab trong trình duyệt của ChipLab là *mô phỏng giáo dục*. Không tự suy diễn hay điền số liệu PDK/PPA nếu chưa chạy flow thật trên máy.

---

## 1. Chuẩn bị môi trường (Linux / WSL2 / macOS + Docker)

1. Cài **Docker** và **Python 3.10+**.
2. Cài OpenLane 2 theo tài liệu chính thức:
   - Tham khảo: [OpenLane 2 Documentation — Installation](https://openlane2.readthedocs.io/en/latest/getting_started/newcomers/index.html)
3. Kéo image + PDK SKY130 thông qua `openlane --dockerized` (hoặc cài qua Nix / Volare):

```bash
pip install --upgrade openlane
# Hoặc kiểm tra volare / docker
openlane --version
```

---

## 2. Tạo thiết kế mẫu (ví dụ bộ đếm 4-bit `top`)

Tạo thư mục `runs/counter_sky130/` với hai tệp tối thiểu:

### `src/top.v`

```verilog
module top (
    input  wire       clk,
    input  wire       rst,
    input  wire       en,
    output reg  [3:0] q
);
  always @(posedge clk) begin
    if (rst)
      q <= 4'd0;
    else if (en)
      q <= q + 4'd1;
  end
endmodule
```

### `config.json`

```json
{
  "DESIGN_NAME": "top",
  "VERILOG_FILES": ["dir::src/top.v"],
  "CLOCK_PORT": "clk",
  "CLOCK_PERIOD": 10.0,
  "FP_SIZING": "relative",
  "FP_CORE_UTIL": 45
}
```

---

## 3. Chạy flow và thu thập báo cáo

```bash
openlane --dockerized runs/counter_sky130/config.json
```

Sau khi hoàn tất, mở thư mục `runs/counter_sky130/runs/RUN_<timestamp>/` và kiểm tra từng tệp log / report theo checklist:

| Giai đoạn | Tệp cần đọc | Chỉ số cốt lõi cần kiểm tra |
|---|---|---|
| Synthesis (`*-yosys-synthesis`) | `reports/synthesis/stat.rpt` | Tổng số standard cell, có latch ngoài ý muốn không |
| Floorplan (`*-openroad-floorplan`) | `logs/floorplan.log` | Kích thước Die / Core (µm), utilization thực tế |
| Placement (`*-openroad-globalplacement`, `detailedplacement`) | `logs/placement.log`, `reports/placement/*` | Total overflow, HPWL, displacement sau legalize |
| CTS (`*-openroad-cts`) | `reports/cts/*` | Clock skew (max skew), số clock buffer chèn thêm |
| Routing (`*-openroad-detailedrouting`) | `logs/routing.log`, `reports/routing/drt.drc` | Số lỗi DRC còn lại (yêu cầu = 0), số via |
| Signoff STA (`*-openroad-stapostpnr`) | `reports/signoff/*sta*` | `WNS` (Worst Negative Slack) và `TNS` đa góc PVT |
| DRC / LVS (`*-magic-drc`, `*-netgen-lvs`) | `reports/signoff/drc.rpt`, `lvs.rpt` | DRC clean = 0, Netgen LVS match |

---

## 4. Dán báo cáo thật vào ChipLab

Sau khi tự chạy xong trên máy:

1. Lưu bản ghi tóm tắt (giữ nguyên commit hash RTL, phiên bản OpenLane/OpenROAD, tên PDK `sky130A`, `CLOCK_PERIOD`, `WNS`, `TNS`, tổng wirelength, DRC/LVS count).
2. Điền bản ghi thật vào cấu trúc dữ liệu của `components/physical/RealRunReportPanel.tsx` (hoặc tạo tệp JSON báo cáo đã kiểm chứng được import vào đó) để thay thế trạng thái `"Chưa có báo cáo thật"`.
3. Không quên kèm ảnh chụp GDSII hoặc trích đoạn log thật kèm ngày chạy và lệnh chạy để người học khác tái lập được.
