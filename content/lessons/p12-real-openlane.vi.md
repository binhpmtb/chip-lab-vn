# P12: Chạy Flow thật với OpenLane / OpenROAD và Đọc Log

## Mục tiêu

Nắm cấu hình tối thiểu để chạy RTL thật qua **OpenLane 2 / OpenROAD** (PDK SKY130), biết dùng checklist đọc báo cáo từng bước và phân biệt rõ *mô phỏng giáo dục* với *báo cáo chạy thật*.

## Trực giác

Lab trên trình duyệt giống buồng lái mô phỏng giúp hiểu trực tiếp quy luật placement, routing và timing. Khi làm chip thật, bạn cần bộ hồ sơ kỹ thuật (`config.json`, `SKY130` PDK, `OpenLane 2` Docker) và kiểm tra cẩn thận từng báo cáo thay vì chỉ nhìn kết quả cuối.

## Khái niệm

Một dự án OpenLane 2 tái lập được (xem [DRC, LVS và portfolio tái lập](#/learn/verification-signoff)) gồm ba phần:

1. **RTL đã kiểm chứng (`src/top.v`):** Mô phỏng sạch chức năng, không còn `X` hay latch ngoài ý muốn.
2. **Cấu hình `config.json`:** Khai báo `DESIGN_NAME`, `VERILOG_FILES`, `CLOCK_PORT`, `CLOCK_PERIOD` và `FP_CORE_UTIL`.
3. **PDK chuẩn (`sky130A`):** Cung cấp file vật lý `LEF`, timing `.lib` và tập luật `DRC`/`LVS`.

Lệnh `openlane --dockerized config.json` lần lượt gọi **Yosys**, **OpenROAD** (Floorplan, Placement, CTS, Routing, OpenSTA), **Magic/KLayout** (`DRC` & GDSII) và **Netgen** (`LVS`). Nguyên tắc bắt buộc: **không bao giờ tự điền số liệu chưa chạy thật**; mọi chỉ số WNS, TNS, diện tích hay DRC phải trích xuất từ log thực tế kèm lệnh chạy.

## Lab tương tác

Khung bên dưới kiểm tra xem repository đã đính kèm kết quả thật hay chưa và cung cấp checklist rà soát log theo hướng dẫn trong `docs/PD-REAL-RUN.md`:

[[lab:real-report]]

## Sai lầm thường gặp

- Lấy số liệu PPA của mạch khác chép sang báo cáo thiết kế hiện tại.
- Thấy flow tạo ra file GDSII mà bỏ qua `WNS < 0` ở Signoff STA hay lỗi còn sót trong log TritonRoute DRC.
- Đổi `CLOCK_PERIOD` hoặc bản PDK mà không lưu kèm `config.json` làm mất khả năng tái lập.

## Tự kiểm tra

1. Tệp `config.json` tối thiểu của OpenLane cần những trường nào?

   > **Đáp án:** `DESIGN_NAME`, `VERILOG_FILES`, `CLOCK_PORT`, `CLOCK_PERIOD` và mục tiêu floorplan như `FP_CORE_UTIL`.

2. Công cụ nào phụ trách đặt/nối dây và công cụ nào kiểm LVS trong OpenLane?

   > **Đáp án:** **OpenROAD** triển khai vật lý và OpenSTA phân tích timing; **Netgen** đối chiếu `LVS` (Magic/KLayout kiểm `DRC`).

3. Vì sao không được lấy số liệu lab trình duyệt làm kết quả tape-out?

   > **Đáp án:** Lab trình duyệt chỉ mô phỏng khái niệm đơn giản, thiếu thông số ký sinh RC và luật chế tạo thật của PDK.

4. Khi log báo `WNS < 0` sau Routing, cần kiểm gì đầu tiên?

   > **Đáp án:** Mở báo cáo Signoff STA xem critical path bị nghẽn do logic sâu, dây vòng ở Placement/Routing hay chu kỳ clock quá gắt.

## Đọc thêm

- [OpenLane 2 Getting Started](https://openlane2.readthedocs.io/en/latest/getting_started/newcomers/index.html)
- [OpenROAD Documentation](https://openroad.readthedocs.io/en/latest/main/README.html)
- [DRC, LVS và portfolio tái lập](#/learn/verification-signoff) · Xem tệp `docs/PD-REAL-RUN.md`.
