# P8: Placement Hướng Timing và Tránh Nghẽn Định Tuyến

## Mục tiêu

Hiểu vì sao **HPWL nhỏ nhất chưa đủ**, nắm tư duy **timing-driven** (liên kết [Setup, hold và critical path](#/learn/setup-hold)) và **congestion-aware** (liên kết [PPA](#/learn/ppa)).

## Trực giác

Nếu mọi cửa hàng đông khách cùng chen vào một ngã tư để rút ngắn đường chim bay, giao thông sẽ tắc cứng dù tổng chiều dài rất nhỏ. Trên chip, kéo quá nhiều cell vào một góc nhỏ dễ làm cạn rãnh kim loại hoặc kéo dài một đường găng khiến clock lấy mẫu trễ.

## Khái niệm

Placer chỉ tối ưu tổng HPWL coi mọi net ngang nhau và chỉ nhìn diện tích cell, gây ra hai điểm mù:

1. **Timing-driven placement:** Trong [Setup, hold và critical path](#/learn/setup-hold), tần số tối đa bị giới hạn bởi critical path chậm nhất chứ không phải HPWL trung bình. Dây dài làm tăng RC ký sinh và trễ truyền. Do đó công cụ gán **trọng số cao hơn** cho net có slack âm để kéo riêng cụm đó lại gần, chấp nhận các net dư slack dài hơn chút.
2. **Congestion-aware placement:** Dù `Overlap = 0`, một vùng nhỏ tập trung quá nhiều chân pin hoặc nhiều khung bao net đi qua vẫn gây bão hòa rãnh kim loại (congestion). Nếu không giãn bớt, router phía sau gặp `overflow` và phải đi vòng xa, kéo tăng cả trễ lẫn công suất trong [PPA](#/learn/ppa).

Công cụ khắc phục bằng cách chia vùng `core` thành các ô **bin** đo mật độ cục bộ và giãn nhẹ những vùng quá dày.

## Lab tương tác

Placement Lab dưới đây nạp sẵn cấu hình P8: **utilization 78%**, **bản đồ mật độ bin** và **tô nổi net dài nhất** (chỉ là *proxy độ dài dây*, không phải STA thật). Hãy kéo **Target utilization** từ `80%` xuống `60%` để quan sát số bin nóng giảm dần, rồi nhấn **Xuất sang Routing Lab** để thử nối dây.

[[lab:placement:p8]]

## Sai lầm thường gặp

- Ép utilization quá cao mà không kiểm tra congestion khiến routing thất bại.
- Chỉ nhìn tổng HPWL thấp mà bỏ sót một net quá dài trên critical path.
- Nhầm HPWL với trễ timing thực tế vốn phụ thuộc driver, tải và góc PVT.

## Tự kiểm tra

1. Vì sao hai bố cục cùng tổng HPWL nhưng một bố cục vẫn lỗi setup?

   > **Đáp án:** Tổng HPWL có thể che khuất một critical path riêng lẻ bị kéo quá dài, làm dữ liệu tới trễ.

2. Placement đã `Overlap = 0` có chắc chắn route sạch 100% không?

   > **Đáp án:** Không; mật độ pin hoặc số net cắt qua cùng một vùng quá cao vẫn gây tắc nghẽn rãnh kim loại.

3. Placer hướng timing xử lý net trên critical path như thế nào?

   > **Đáp án:** Tăng trọng số lực kéo cho net găng để ưu tiên thu ngắn đường này.

4. Giãn bớt mật độ ở bin nóng giúp ích gì cho Routing?

   > **Đáp án:** Giảm tập trung pin và số dây qua GCell, hạn chế `overflow` và dây đi vòng.

## Khác gì flow thật

Flow thật gắn Static Timing Analysis (STA) từ thư viện Liberty (`.lib`), mô hình trễ RC của dây, ước lượng global routing trong vòng lặp placement và chèn buffer sửa timing, thay cho bin mật độ và proxy HPWL ở đây.

## Đọc thêm

- [OpenROAD — Timing & Routability Placement](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — STA & Congestion](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
