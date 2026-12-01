# P2: Standard Cell, Hàng, Site, Lớp kim loại và Via

## Mục tiêu

Hiểu hình học chuẩn hóa của **standard cell** (chiều cao đồng nhất, bội số `site`, ray nguồn), lưới hàng (`row`) trong core và nguyên tắc hướng đi dây trên lớp kim loại (`M1..Mn`) cùng `via`.

## Trực giác

Nếu mỗi cổng logic có hình dáng tùy ý, ghép hàng triệu cổng lên silicon sẽ hỗn loạn. Vì vậy thư viện quy chuẩn mọi viên gạch logic cao bằng đúng một tầng (`rowH`) và rộng bằng số nguyên lần bước cột (`siteW`), xếp thành từng dãy chung ray điện đỉnh/đáy. Phía trên là các tầng cầu vượt kim loại phân làn ngang/dọc xen kẽ giúp dây không va chạm.

## Khái niệm

Thiết kế vật lý số vận hành trên hai hệ lưới chính:

- **Standard cell, Hàng (`row`) và `site`:** Vùng `core` chia thành các dải ngang cao `rowH`, mỗi dải gồm nhiều cột rộng `siteW`. Mọi standard cell (`INV`, `NAND2`, `DFF`) cao `1×rowH` và rộng là bội nguyên của `siteW` để ghép khít nối tiếp ray nguồn **VDD/VSS**. Chân nối (`pin`) của cell thường mở ở lớp `M1`.
- **Lớp kim loại và Via:** Dây tín hiệu chạy trên nhiều tầng kim loại (`M1..M4+`) theo **hướng ưu tiên xen kẽ**: lớp lẻ (`M1`, `M3`) ưu tiên **ngang**, lớp chẵn (`M2`, `M4`) ưu tiên **dọc**. Khi đổi hướng, dây chuyển tầng thẳng đứng qua trụ dẫn **`via`**.

Phân tầng vuông góc cho phép các net cắt qua đầu nhau mà vẫn cách điện. Chỉ khi hai net chiếm trùng ô trên cùng lớp mới gây lỗi **short**, hoặc đi sát quá ngưỡng cho phép mới vi phạm **DRC spacing**. Xem cách chia hàng ở [P3: Die, Core và Utilization](#/learn/p3-floorplan-sizing) và thử đi dây ở [Routing Lab](#/physical/routing).

## Lab tương tác

Bấm vào **Floorplan**, **Placement** và **Routing** trong sơ đồ để xem cách lưới hàng/site và tầng kim loại nối tiếp nhau, hoặc mở [Floorplan Lab](#/physical/floorplan) và [Routing Lab](#/physical/routing):

[[lab:flow-diagram]]

## Sai lầm thường gặp

- Xoay ngang standard cell 90° làm lệch chiều cao `rowH` và đứt/chập ray nguồn VDD/VSS.
- Tưởng `via` miễn phí; thực ra `via` chiếm chỗ tầng kề, tăng điện trở và chi phí định tuyến.
- Cho dây chạy sai hướng ưu tiên kéo dài trên `M1`, chắn đường thoát chân của cell cạnh bên.

## Tự kiểm tra

1. Vì sao standard cell phải cùng chiều cao `rowH` và rộng bội số `siteW`?

   > **Đáp án:** Để mọi cell hít chuẩn vào lưới hàng/site, không chồng lấn và dùng chung ray nguồn VDD/VSS dọc hàng.

2. Lớp kim loại lẻ (`M1`, `M3`) và chẵn (`M2`, `M4`) ưu tiên hướng nào?

   > **Đáp án:** Lớp lẻ ưu tiên chạy ngang; lớp chẵn ưu tiên chạy dọc.

3. `Via` dùng để làm gì và ảnh hưởng thế nào tới kết quả route?

   > **Đáp án:** `Via` nối dây giữa hai lớp kề; `viaCost` cao làm bộ định tuyến hạn chế nhảy tầng, còn hợp lý giúp bám đúng hướng ưu tiên.

4. Hai net khác nhau chiếm cùng ô `(x, y)` trên cùng lớp `M2` gây ra lỗi gì?

   > **Đáp án:** Gây lỗi chạm chập (`short`) làm hai tín hiệu nối tắt.

## Đọc thêm

- [OpenROAD — Rows & Routing Directions](https://openroad.readthedocs.io/en/latest/main/README.html)
- [SKY130 Cell Library Docs](https://skywater-pdk.readthedocs.io/)
- [Cell library và đánh đổi PPA](#/learn/ppa)
