# P3: Kích thước Die, Core, Utilization và Aspect Ratio

## Mục tiêu

Phân biệt **die** và **core**, hiểu **utilization** cùng **aspect ratio**, và nắm cách làm tròn kích thước core theo số hàng/site nguyên.

## Trực giác

Hãy xem vùng **core** như sàn làm việc đặt bàn (standard cell), còn **die** là toàn bộ khuôn viên tính cả hành lang biên (`margin`). Không thể kê bàn kín 100% mặt sàn vì cần lối đi cho dây tín hiệu, buffer sửa timing và nguồn. Tỷ lệ mặt sàn bị cell chiếm chỗ chính là `utilization`.

## Khái niệm

Sau tổng hợp RTL, tổng diện tích standard cell là `totalCellArea`. Với mật độ mục tiêu `utilization` thuộc `(0, 1)`, diện tích core tối thiểu cần thiết:

```text
targetCoreArea = totalCellArea / utilization
```

Ví dụ theo đơn vị quy ước: nếu `totalCellArea = 1200` và `utilization = 0.6`, vùng core cần tối thiểu `1200 / 0.6 = 2000` đơn vị.

Từ `targetCoreArea`, **aspect ratio** (`AR = coreHeight / coreWidth`) xác định tỷ lệ khung chữ nhật:

```text
idealWidth  = sqrt(targetCoreArea / AR)
idealHeight = AR * idealWidth
```

- `AR = 1.0` tạo core gần vuông; `AR < 1.0` rộng ngang; `AR > 1.0` cao hẹp.

Vì standard cell xếp trên hàng cao `rowH` và lưới cột rộng `siteW`, công cụ làm tròn lên theo bội nguyên: `coreWidth = ceil(idealWidth / siteW) * siteW` và `coreHeight = ceil(idealHeight / rowH) * rowH`. Do làm tròn lên, `achievedUtilization = totalCellArea / (coreWidth * coreHeight)` thường hơi lệch so với slider. Cộng thêm phần lề xung quanh cho I/O và vòng nguồn: `dieWidth = coreWidth + 2 * margin`, `dieHeight = coreHeight + 2 * margin`.

## Lab tương tác

Trong Floorplan Lab dưới đây, hãy trượt `utilization` từ `0.85` xuống `0.60`, đổi `aspectRatio` từ `0.5` sang `2.0`, bật/tắt hàng cell hoặc nạp code từ Playground. Mục tiêu: đạt **utilization thực tế 60%–70%** để vượt qua thử thách.

[[lab:floorplan]]

## Sai lầm thường gặp

- Đặt `utilization` quá cao (`> 0.85`): thiếu rãnh trống khiến routing tắc nghẽn và phải mở rộng core lại.
- Nhầm diện tích **die** với **core**: `utilization` chỉ tính trên vùng core, không gồm `margin`.
- Quên ảnh hưởng làm tròn `rowH` trên mạch nhỏ: thêm một hàng nguyên có thể làm `achievedUtilization` giảm đáng kể.

## Tự kiểm tra

1. Nếu `totalCellArea = 1500` và `utilization = 0.6`, `targetCoreArea` bằng bao nhiêu?

   > **Đáp án:** `targetCoreArea = 1500 / 0.6 = 2500` đơn vị diện tích.

2. Tăng `aspectRatio` từ `1.0` lên `2.0` (giữ nguyên diện tích), hình dạng core đổi ra sao?

   > **Đáp án:** Chiều cao gấp đôi chiều rộng nên vùng core cao và hẹp hơn.

3. Vì sao không đặt `utilization = 1.0` trong flow thực tế?

   > **Đáp án:** Cần chừa chỗ cho buffer timing, filler cell và rãnh routing; `100%` gây tắc nghẽn nghiêm trọng.

4. Phần `margin` giữa biên core và die thường chứa gì?

   > **Đáp án:** Vòng chân vào/ra (I/O) và vòng cấp nguồn chính (`power rings`).

## Đọc thêm

- [OpenROAD — Initialize Floorplan](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — Floorplan](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
