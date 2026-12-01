# P6: HPWL và Hàm Mục Tiêu trong Placement

## Mục tiêu

Nắm cách ước lượng chiều dài dây bằng **HPWL**, hiểu vì sao hàm mục tiêu cần kết hợp dây nối với phạt chồng lấn, và liên hệ tới [đánh đổi PPA](#/learn/ppa).

## Trực giác

Hãy xem mỗi net như sợi dây chun kéo các standard cell liên quan lại gần nhau. Nếu dồn mọi cell vào một điểm, chiều dài dây bằng `0`, nhưng hai cổng logic không thể nằm chồng cùng chỗ silicon. Do đó placement phải cân bằng hai lực: kéo cell nối chung lại gần và đẩy chúng tách rời.

## Khái niệm

Ở bước Placement, dây kim loại chưa được đi nên công cụ dùng **HPWL (Half-Perimeter Wirelength)** để ước lượng nhanh độ dài từng net:

```text
HPWL(net) = (max_x - min_x) + (max_y - min_y)
```

`(min_x, min_y)` và `(max_x, max_y)` là khung chữ nhật nhỏ nhất bao trọn mọi pin của net. Với net 2 hoặc 3 pin, HPWL trùng độ dài cây Manhattan ngắn nhất; với net 4 pin trở lên, HPWL là cận dưới ước lượng vì chưa tính nhánh rẽ bên trong.

Để tránh mạch co cụm về một điểm, hàm mục tiêu ghép thêm phạt chồng lấn cùng các điểm neo I/O biên:

```text
Cost = HPWL + λ × OverlapArea
```

Hệ số `λ` chỉnh mức ưu tiên: `λ` vừa phải giúp cell tạm chồng nhẹ để dò bố cục tốt, sau đó bước hợp lệ hóa đưa `OverlapArea` về `0`. Giảm HPWL giúp giảm điện dung dây, hỗ trợ timing ở [Setup, hold và critical path](#/learn/setup-hold) và công suất động trong [PPA](#/learn/ppa).

## Lab tương tác

Placement Lab dưới đây mở sẵn cấu hình P6: bật **khung bao HPWL** và tắt **Legalize** để thấy `Overlap`. Hãy đổi từ *Ngẫu nhiên* sang *Force-Directed*, bấm một net để xem khung bao, rồi bật **Áp dụng Legalize** xem `Overlap` về `0`.

[[lab:placement:p6]]

## Sai lầm thường gặp

- Tối ưu HPWL thiếu neo I/O hoặc phạt chồng lấn khiến toàn bộ cell dồn về một tọa độ.
- Đồng nhất HPWL với độ dài dây sau routing khi dây phải đi vòng qua vùng nghẽn.
- So sánh HPWL khi chưa legalize, dễ bị đánh lừa bởi các cell đang đè nhau.

## Tự kiểm tra

1. Net nối ba pin tại `(1, 2)`, `(5, 2)`, `(3, 7)` có HPWL bằng bao nhiêu?

   > **Đáp án:** `(5 - 1) + (7 - 2) = 4 + 5 = 9`.

2. Vì sao cần neo I/O hoặc phạt chồng lấn khi tối ưu HPWL?

   > **Đáp án:** Thiếu lực đẩy hoặc điểm neo, mọi cell sẽ co về một điểm cho HPWL bằng `0` nhưng sai vật lý.

3. Sau khi bật Legalize, `Overlap` và HPWL thay đổi thế nào?

   > **Đáp án:** `Overlap` giảm về `0`, còn HPWL thường nhích tăng nhẹ do cell dịch vào hàng hợp lệ.

4. Với net 5 pin, HPWL là cận trên hay cận dưới của dây Manhattan?

   > **Đáp án:** Cận dưới, vì nửa chu vi bỏ qua các đoạn nhánh nối tới pin phía trong khung.

## Khác gì flow thật

Ở quy mô hàng triệu cell, placer giải tích dùng mật độ trơn (analytical density), bộ ước lượng Steiner nhanh và trọng số trễ dây Liberty thay cho phép tính chồng lấn từng cặp đơn giản ở đây.

## Đọc thêm

- [OpenROAD — Global & Detailed Placement](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — Placement Stage](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
