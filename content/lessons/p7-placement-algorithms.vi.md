# P7: Global → Legalization → Detailed và Force-Directed vs Simulated Annealing

## Mục tiêu

Nắm quy trình ba giai đoạn **Global → Legalization → Detailed**, phân biệt **Force-Directed** với **Simulated Annealing**, và liên hệ tới [PPA](#/learn/ppa).

## Trực giác

Xếp standard cell giống bày gian hàng hội chợ: ban đầu gom nhóm theo khu vực trên mặt bằng (Global), tiếp theo xếp thẳng từng gian vào đúng dãy ô quy định để không lấn chỗ (Legalization), cuối cùng đổi chỗ vài gian cạnh nhau để khách đi ngắn nhất (Detailed).

## Khái niệm

Quy trình placement gồm ba bước nối tiếp:

1. **Global Placement:** đặt cell theo tọa độ liên tục trong vùng `core`, cho phép chồng lấn nhẹ để tối ưu dây toàn cục.
2. **Legalization:** hít cell vào hàng `rowH` và lưới `siteW`, đưa chồng lấn về `0` mà giữ thứ tự `x` tương đối và dịch chuyển ít nhất.
3. **Detailed Placement:** dịch hoặc hoán đổi cục bộ trong hàng hay hàng kề để giảm thêm vài phần trăm HPWL.

Hai thuật toán minh họa hai chiến lược tìm kiếm:

- **Force-Directed / Quadratic:** coi mỗi net như lò xo kéo cell về trọng tâm pin nối chung (neo ở chân I/O), xen kẽ bước đẩy tách chồng. Thuật toán chạy nhanh, ổn định theo hướng dốc nhưng dễ dừng tại cực tiểu địa phương.
- **Simulated Annealing (SA):** thử dời hoặc đổi chỗ hai cell ngẫu nhiên theo nhiệt độ `T` giảm dần (`T ← α·T`). Khi `T` cao, SA nhận cả bước tăng `Cost` với xác suất `exp(-ΔCost / T)` để thoát bẫy địa phương, rồi nguội dần để tinh chỉnh.

Vị trí cell cuối ảnh hưởng trực tiếp tải dây của [Setup, hold và critical path](#/learn/setup-hold) và kết quả [PPA](#/learn/ppa).

## Lab tương tác

Placement Lab dưới đây mở sẵn chế độ **So sánh Force vs SA** trên mạch `24 cell`, `seed = 7`. Hãy quan sát hai bố cục song song, đổi **Seed**, bật/tắt **Legalize** để xem độ dịch chuyển, hoặc chuyển về một thuật toán để tua từng vòng lặp.

[[lab:placement:p7]]

## Sai lầm thường gặp

- Bỏ qua Legalization trước routing làm cell lệch hàng và còn chồng lấn vật lý.
- Hạ nhiệt độ SA quá nhanh (`α` nhỏ hoặc ít vòng) khiến mạch đóng băng sớm ở nghiệm kém.
- Cho rằng một thuật toán luôn thắng tuyệt đối trên mọi netlist và seed.

## Tự kiểm tra

1. Thứ tự ba giai đoạn placement chuẩn là gì?

   > **Đáp án:** Global Placement → Legalization → Detailed Placement.

2. Bước Legalization phải đảm bảo điều kiện nào?

   > **Đáp án:** Cell nằm đúng hàng và lưới site trong core, `Overlap = 0`, giữ thứ tự tương đối và ít dịch chuyển.

3. Vì sao Simulated Annealing chấp nhận bước tăng `Cost` ở đầu quá trình?

   > **Đáp án:** Để vượt khỏi cực tiểu địa phương khi `T` cao trước khi hội tụ lúc nguội dần.

4. Chân I/O biên có tác dụng gì trong Force-Directed?

   > **Đáp án:** Tạo điểm neo cố định ở biên để mạch không co cụm về tâm.

## Khác gì flow thật

Với mạch hàng triệu cell, SA quá chậm nên công cụ công nghiệp dùng analytical global placement (tối ưu mật độ trơn), legalizer kiểu Abacus và detailed placement chuyên dụng.

## Đọc thêm

- [OpenROAD — RePlAce & DPO Docs](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — Detailed Placement](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
