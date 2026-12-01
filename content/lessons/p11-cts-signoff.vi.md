# P11: Giới thiệu CTS và Signoff

## Mục tiêu

Hiểu vai trò của **Clock Tree Synthesis (CTS)** trong phân phối clock, nắm quy trình **Signoff** cuối flow (STA đa góc, DRC, LVS) và liên kết với [Setup, hold và critical path](#/learn/setup-hold) cùng [DRC, LVS và portfolio tái lập](#/learn/verification-signoff).

## Trực giác

Hãy hình dung dàn nhạc hàng nghìn người ngồi khắp sân vận động chờ nhịp từ nhạc trưởng. Nếu không đặt loa lặp phân nhánh đều, hàng đầu nghe sớm hơn hẳn hàng cuối. **CTS** dựng cây buffer lặp cân xứng để mọi flip-flop nhận cạnh clock đồng đều, còn **Signoff** là buổi tổng kiểm định cả nhịp timing lẫn chuẩn an toàn hình học trước khi đúc chip.

## Khái niệm

Trong **Placement**, clock tạm coi như lý tưởng. Sang **CTS**, công cụ chèn cây buffer/inverter từ chân nguồn clock tới mọi chân `CLK` của flip-flop:

- **Clock Skew & Latency:** Thời gian truyền từ gốc đến FF là *latency*, còn độ lệch giữa FF đến sớm nhất và muộn nhất là **`clock skew`**. Skew lớn ăn trực tiếp vào biên an toàn của [Setup và Hold](#/learn/setup-hold): clock nhận sớm thu hẹp cửa sổ setup, clock nhận trễ dễ gây lỗi hold.
- **Chi phí diện tích & công suất:** Cây clock tăng mật độ Placement, tiêu tốn công suất động mỗi chu kỳ (gắn với [PPA](#/learn/ppa)) và chiếm rãnh định tuyến tốt.

Sau CTS và Routing là **Signoff**:

1. **Trích xuất RC & STA đa góc:** Đo ký sinh thật (`SPEF`) của dây và kiểm Setup/Hold trên nhiều góc PVT (nhanh/chậm, nóng/lạnh).
2. **Kiểm tra vật lý (`DRC` & `LVS`):** So từng đa giác đồng theo luật xưởng (`DRC`) và đối chiếu netlist trích xuất khớp netlist gốc (`LVS`), lưu hồ sơ theo [DRC, LVS và portfolio tái lập](#/learn/verification-signoff).

## Lab tương tác

Dùng mô hình tuyến tính bên dưới để quan sát cách độ dài dây sau Routing đẩy **Setup Slack** sang âm, buộc flow chạy lặp ECO trước khi đóng Signoff:

[[lab:flow-loop]]

## Sai lầm thường gặp

- Xem nhẹ kiểm tra **hold** sau CTS ở góc nhanh (*fast corner*).
- Ép clock skew về đúng `0` bằng cây buffer quá dày gây tốn công suất và tắc nghẽn routing.
- Chỉ kiểm STA ở điều kiện danh định (*typical*) rồi coi như đã đạt Signoff.

## Tự kiểm tra

1. Mục tiêu chính của CTS là gì?

   > **Đáp án:** Xây cây buffer cân bằng đưa clock tới mọi flip-flop với `skew` nhỏ và cạnh xung dốc rõ.

2. Clock skew ảnh hưởng tới những kiểm tra timing nào?

   > **Đáp án:** Cả **setup** (FF nhận sớm) và **hold** (FF nhận trễ).

3. Vì sao timing thay đổi sau CTS so với vừa xong Placement?

   > **Đáp án:** Clock không còn lý tưởng (`skew > 0`) và buffer clock chèn thêm làm dịch chỗ cell cùng dây dữ liệu.

4. Ba kiểm tra cốt lõi của giai đoạn Signoff là gì?

   > **Đáp án:** Signoff `STA` đa góc trên RC trích xuất, `DRC` hình học và `LVS` đối chiếu mạch.

## Khác gì flow thật

OpenROAD/OpenLane dùng TritonCTS cân tải điện dung thật từ thư viện `.lib` và chạy OpenSTA trên nhiều góc PVT thực tế trước khi cấp phép GDSII.

## Đọc thêm

- [Setup, hold và critical path](#/learn/setup-hold)
- [DRC, LVS và portfolio tái lập](#/learn/verification-signoff)
- [Cell library và đánh đổi PPA](#/learn/ppa) · [OpenROAD TritonCTS Docs](https://openroad.readthedocs.io/en/latest/main/README.html)
