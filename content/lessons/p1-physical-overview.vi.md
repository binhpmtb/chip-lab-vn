# P1: Bức tranh Physical Design và Vòng phản hồi

## Mục tiêu

Nắm chuỗi chuyển đổi từ netlist sau tổng hợp RTL tới layout (**Floorplan → Placement → CTS → Routing → Signoff**) và hiểu vì sao các bước luôn cần vòng phản hồi.

## Trực giác

Bố trí một chip giống quy hoạch khu công nghiệp từ bản nối dây giữa các xưởng. Khi đặt xưởng xuống đất thật, khoảng cách vật lý tạo thành đường ống dài, gây trễ và nghẽn. Nếu một khu bị chật hay tuyến ống quá tải, bạn buộc phải dời vị trí hoặc nới đất rồi kiểm tra lại toàn hệ thống.

## Khái niệm

Sau bước từ [RTL thành netlist](#/learn/rtl-netlist), **Physical Design** đi qua năm giai đoạn:

1. **Floorplan:** Xác định kích thước `die`/`core`, chia lưới hàng/site, đặt macro kèm `halo`, xếp chân I/O biên và dựng lưới nguồn.
2. **Placement:** Đặt standard cell vào hàng hợp lệ sao cho dây dự báo (`HPWL`) ngắn và mật độ đồng đều.
3. **CTS:** Xây cây buffer cân bằng phân phối xung clock tới mọi flip-flop với `skew` nhỏ.
4. **Routing:** Nối dây kim loại đa lớp `M1..Mn` và `via` để `overflow = 0` và sạch lỗi `DRC`.
5. **Signoff:** Chạy `STA` trên ký sinh RC đa góc, kiểm `DRC`/`LVS` trước khi xuất GDSII.

Vì trễ dây phụ thuộc trực tiếp tọa độ vật lý, quy trình luôn có **vòng phản hồi**. Sau Placement hoặc Routing, chiều dài dây làm tăng điện trở/điện dung ký sinh; nếu **Setup Slack** âm hay còn tắc nghẽn, công cụ phải quay lại nới Floorplan, chạy lại Placement hoặc sửa **ECO**.

## Lab tương tác

Bấm từng khối trên **FlowDiagram** để xem đầu vào, đầu ra, điều kiện lặp lại và liên kết bài học/lab:

[[lab:flow-diagram]]

Kéo thanh **Độ dài dây `L`** trong **FlowLoopLab** để thấy dây dài đẩy `T_arrival` vượt `T_required`, làm **Setup Slack** âm và buộc quay lại Placement hoặc Floorplan:

[[lab:flow-loop]]

## Sai lầm thường gặp

- Nghĩ rằng RTL chạy đúng chức năng là đủ tốc độ mà bỏ qua trễ dây vật lý.
- Chọn utilization quá cao từ Floorplan khiến Routing tắc nghẽn không đóng được timing.
- Cố vá Signoff khi nguyên nhân gốc nằm ở đặt macro hoặc thiếu pipeline RTL.

## Tự kiểm tra

1. Đầu vào trực tiếp của Floorplan là gì?

   > **Đáp án:** Gate-level netlist sau synthesis kèm ràng buộc `SDC` và tham số utilization, aspect ratio, macro.

2. Vì sao Placement và Routing thường phải lặp lại nhiều vòng?

   > **Đáp án:** Độ dài dây và ký sinh RC thực tế thay đổi trễ; slack âm hoặc overflow buộc bố trí lại.

3. Khi Setup Slack âm nặng trên critical path dây dài, hai hướng xử lý phổ biến là gì?

   > **Đáp án:** Gom cell gần hơn khi Placement / nới Floorplan, hoặc thêm tầng pipeline / tăng chu kỳ clock.

4. Vì sao Placement phải chạy trước CTS?

   > **Đáp án:** CTS cần vị trí flip-flop ổn định để dựng cây clock cân bằng.

## Khác gì flow thật

OpenROAD/OpenLane chạy mô hình trễ phi tuyến đa góc PVT từ file Liberty và trích xuất RC thật thay cho công thức tuyến tính minh họa trong trình duyệt.

## Đọc thêm

- [OpenROAD Flow Architecture](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 Overview](https://openlane2.readthedocs.io/)
- [Từ RTL đến netlist](#/learn/rtl-netlist) · [Setup, hold và critical path](#/learn/setup-hold)
