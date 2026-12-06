# Độ chính xác

```bash
npm run bench
```

## Kết quả (6/12/2026, v0.1.x)

6.000 địa chỉ OpenStreetMap (số nhà + tên phố) nằm trong các xã cũ **bị chia**, viết thành địa chỉ cũ
đầy đủ (`<số> <phố>, Phường X, Quận Y, Tỉnh Z`). Đáp án đúng là xã mới chứa điểm đó trên bản đồ.

| | Đúng | Sai | Không trả lời |
|---|---:|---:|---:|
| **diachi-moi** | **82,3%** | **1,8%** | 15,9% |
| vietnam-address-kit 1.2.2 | 3,8% | 0,2% | 96,0% |
| vietnam-address-kit, lấy ứng viên đầu tiên | 44,8% | 55,2% | 0% |

`test/split.test.ts` chặn hồi quy: đúng > 75%, sai < 5%.

## Bộ phân tích địa chỉ — các ca vietnam-address-kit 1.2.2 trả sai

| Đầu vào | vietnam-address-kit | diachi-moi |
|---|---|---|
| `117 Trần Duy Hưng, P. Trung Hòa, Q. Cầu Giấy, Hà Nội` | `ambiguous` (3 ứng viên) | **Phường Yên Hòa** (theo tên phố) |
| `12 Nguyen Hue, P Ben Nghe, Q1, TP HCM` | nhận nhầm tỉnh **Huế** | Phường Sài Gòn, TP.HCM |
| `P.Dich Vong Hau, Q.Cau Giay, HN` | không đọc được | đọc đúng → `ambiguous` (Nghĩa Đô / Cầu Giấy, không có tên phố) |

## Cách đo — và điều nó chưa chứng minh

- **Tách dữ liệu:** chỉ mục phố dựng từ **hình học tuyến đường**; bộ kiểm tra là **điểm địa chỉ** —
  đối tượng OSM khác. Khoảng số nhà học từ điểm id chẵn, kiểm tra trên điểm id lẻ.
- **Chỉ xã có ranh giới cũ thật:** chỉ tính 315/441 xã cũ có ranh giới trên bản đồ 1/1/2025; với
  126 xã còn lại không biết chắc một điểm từng thuộc xã cũ nào.
- **Cùng một nguồn:** cả chỉ mục và đáp án đều từ OSM, nên lỗi ranh giới trên OSM không bị phát hiện.
  Đây chưa phải phép đo độc lập.
- **Địa chỉ sạch:** đầu vào được tạo từ tên chuẩn; địa chỉ người dùng thật viết tắt, sai chính tả nhiều hơn.

Cần nhất: một bộ địa chỉ **cũ ↔ mới đã đối chiếu thật** (giấy tờ đã cập nhật, thông báo của UBND phường,
...). Nếu bạn có, hãy gửi vào `test/fixtures` qua pull request.

## Giới hạn đã biết

- Phố chưa có tên trên OSM → `ambiguous`.
- Phố chạy đúng dọc ranh giới mới (ví dụ `Láng Hạ` giữa Láng và Đống Đa, 50/50) cần số nhà; khoảng số nhà
  mới có cho 64 phố.
- Ngõ/ngách/hẻm đánh số không dùng làm khoá.
- Ranh giới OSM do cộng đồng vẽ, không phải bản đồ địa chính — việc có giá trị pháp lý cần đối chiếu
  với cơ quan nhà nước.
