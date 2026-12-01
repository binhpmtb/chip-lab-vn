# P5: Chân I/O và Lưới Cấp Nguồn (Khái niệm)

## Mục tiêu

Hiểu nguyên tắc bố trí **chân I/O** dọc bốn cạnh `die`, vai trò neo của chân I/O khi placement, và cấu trúc khái niệm của **lưới cấp nguồn (PDN)** gồm rings, stripes và rails.

## Trực giác

Nếu `core` là sàn nhà xưởng, **chân I/O** giống cửa xuất nhập hàng trên tường rào (`die edge`), còn **lưới nguồn** (`VDD`/`VSS`) giống hệ thống điện chạy vòng quanh sân rồi chia nhánh xương cá qua mái xưởng. Đặt cửa đúng hướng giúp rút ngắn vận chuyển; lưới điện phân bố đều giúp giảm sụt áp.

## Khái niệm

Tín hiệu ra vào chip đi qua **chân I/O** gắn dọc bốn cạnh trái, phải, trên, dưới của biên `die`. Khi đặt cell tự động, chân I/O đóng vai trò **điểm neo cố định**: cell nối trực tiếp với chân nào sẽ bị kéo về cạnh tương ứng. Nhóm các chân bus liên quan cạnh nhau giúp giảm độ dài dây và tránh bó dây cắt chéo toàn chip.

Song song với tín hiệu, mọi cell cần nguồn `VDD` và đất `VSS` ổn định. Ở mức khái niệm, **lưới cấp nguồn** gồm ba tầng:

- **Vòng nguồn (Power Rings):** Cặp đường `VDD`/`VSS` bản rộng chạy khép kín bao quanh `core` trong phần `margin`.
- **Dải nguồn (Power Stripes):** Các dải chạy song song bắc ngang qua `core` trên lớp kim loại trên, nối vào rings ở hai đầu để đưa điện đều vào vùng giữa.
- **Thanh nguồn hàng (Rails):** Thanh cấp nguồn dọc mép mỗi hàng standard cell, lấy điện từ stripes cho từng cổng.

Vì stripes dùng chung tài nguyên kim loại, thiết kế cần cân bằng giữa mật độ lưới (hạn chế sụt áp `IR-drop`) và rãnh trống cho routing tín hiệu.

## Lab tương tác

Trong Floorplan Lab dưới đây, bật **Lớp nguồn minh họa (Rings/Stripes)** để xem vòng nguồn và dải nguồn khái niệm, đồng thời kéo các chân `clk`, `rst`, `in`, `out` dọc bốn cạnh die (hoặc nhấn `Tab` chọn chân và dùng mũi tên).

[[lab:floorplan]]

## Sai lầm thường gặp

- Dồn quá nhiều chân I/O vào một góc nhỏ tạo điểm nghẽn dây ngay tại biên core.
- Đặt `margin` quá hẹp khiến không đủ chỗ cho vòng nguồn bao quanh core.
- Xem sơ đồ lưới 2D khái niệm như thiết kế PDN hoàn chỉnh: flow thật cần tính dòng đỉnh và phân tích `IR-drop` theo công nghệ.

## Tự kiểm tra

1. Chân I/O đóng vai trò gì trong bước placement?

   > **Đáp án:** Làm điểm neo cố định ở biên die, kéo các cell liên quan về đúng phía và giúp bộ tối ưu không co cụm mạch về một điểm.

2. **Power rings** khác **power stripes** ở điểm nào?

   > **Đáp án:** Rings chạy vòng quanh chu vi ngoài core, còn stripes bắc ngang qua phần ruột core để dẫn nguồn vào sâu bên trong.

3. Vì sao không vẽ power stripes thật dày trên mọi lớp kim loại?

   > **Đáp án:** Stripes chiếm rãnh kim loại; quá dày sẽ lấy mất chỗ đi dây tín hiệu và gây tắc nghẽn routing.

4. Chân I/O được gắn dọc theo ranh giới nào?

   > **Đáp án:** Bốn cạnh biên của vùng `die` bao quanh `core`.

## Đọc thêm

- [OpenROAD — PDN & Pin Placement](https://openroad.readthedocs.io/)
- [OpenLane 2 — Power Distribution Network](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
