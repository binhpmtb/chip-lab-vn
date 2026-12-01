# P4: Vị trí Macro, Halo và Tác động Congestion

## Mục tiêu

Hiểu vai trò **hard macro** trong floorplan, lý do giữ vùng đệm **halo**, hai quy tắc hình học cơ bản và tác động của vị trí macro lên độ dài dây cùng tắc nghẽn (`congestion`).

## Trực giác

Hãy tưởng tượng nhà kho chứa vài container cố định (`macro`) xen giữa nhiều kệ nhỏ (`standard cells`). Nếu đặt hai container sát nhau chỉ hở khe hẹp, xe nâng khó xoay xở và phải vòng xa. Trên chip, khe hẹp và vật cản giữa core cũng làm dây kim loại tắc nghẽn tương tự.

## Khái niệm

**Macro** là khối kích thước lớn đóng gói sẵn (như SRAM, ROM, IP cứng) cao hơn nhiều hàng standard cell và thường chiếm các lớp kim loại dưới bên trong thân khối.

Quanh mỗi macro, người thiết kế đặt vùng giữ chỗ gọi là **halo** (keepout margin):

- Standard cell không được xếp đè lên thân macro hay halo, giúp chừa khoảng trống cho pin thoát dây và tuân thủ luật vật lý biên khối.
- Mọi macro (tính cả halo) phải nằm hoàn toàn trong vùng `core` và không được giao nhau với halo của macro khác.

Vị trí macro ảnh hưởng trực tiếp hai bước sau:

- **Độ dài dây (HPWL):** Macro đặt chắn ngang giữa core buộc dây tín hiệu đi vòng qua thân khối, tăng trễ đường truyền.
- **Tắc nghẽn (Congestion):** Hai macro đặt quá gần tạo khe hẹp khiến hàng loạt dây thoát pin tranh nhau ít rãnh kim loại, gây `GCell overflow`. Thông lệ tốt là xếp macro dọc rìa core, quay mặt có pin hướng vào vùng logic trung tâm liền mạch.

## Lab tương tác

Trong Floorplan Lab dưới đây, nhấn **Thêm macro**, chỉnh kích thước và `halo`, kéo bằng chuột hoặc dùng bàn phím (`Tab` chọn macro, mũi tên dời vị trí, `Shift+Mũi tên` bước lớn, `R` xoay). Thử tạo lỗi chồng halo rồi xếp gọn vào rìa core để đạt thử thách.

[[lab:floorplan]]

## Sai lầm thường gặp

- Đặt macro giữa core làm vùng standard cell bị chia cắt thành nhiều mảng rời rạc.
- Đặt hai macro sát nhau bỏ qua `halo`, làm pin bị bịt đường thoát dây.
- Xoay ngược macro khiến mặt pin quay ra biên die thay vì hướng vào logic liên kết.

## Tự kiểm tra

1. `Halo` quanh macro dùng để làm gì?

   > **Đáp án:** Giữ vành đai trống quanh macro để standard cell không che chân pin, chừa đường thoát dây và đảm bảo khoảng cách biên.

2. Vì sao thường đặt macro dọc rìa core thay vì chắn giữa core?

   > **Đáp án:** Giữ vùng standard cell ở giữa liền mạch và tránh buộc dây tín hiệu đi vòng xa.

3. Hai kiểm tra hình học bắt buộc cho vị trí macro là gì?

   > **Đáp án:** Mọi macro (gồm cả halo) nằm gọn trong `core` và không chồng lấn lẫn nhau.

4. Khe quá hẹp giữa hai macro gây hậu quả gì khi routing?

   > **Đáp án:** Dây thoát pin dồn vào quá ít rãnh kim loại, gây tắc nghẽn và tăng `GCell overflow`.

## Đọc thêm

- [OpenROAD — Macro Placement](https://openroad.readthedocs.io/)
- [OpenLane 2 — Macros](https://openlane2.readthedocs.io/)
- [Yosys — Memory Mapping](https://yosyshq.readthedocs.io/projects/yosys/en/latest/)
