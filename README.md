# diachi-moi

**Đổi địa chỉ cũ (63 tỉnh, 3 cấp) sang địa chỉ mới (34 tỉnh, 2 cấp) — kể cả khi phường cũ bị chia cho nhiều phường mới.**

Convert pre-2025 Vietnamese addresses to the new two-level format, including the hard case: a legacy ward that was split between several new wards. `diachi-moi` reads the street name (and, if needed, the house number) to decide which new ward the address now belongs to.

[![npm](https://img.shields.io/npm/v/diachi-moi)](https://www.npmjs.com/package/diachi-moi)
[![CI](https://github.com/paultrinhdp/diachi-moi/actions/workflows/ci.yml/badge.svg)](https://github.com/paultrinhdp/diachi-moi/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/diachi-moi)](LICENSE)

```ts
import { convertAddress } from "diachi-moi";

convertAddress("Số 117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội");
// status: "resolved_by_street"
// address: "Số 117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội"
```

## Vì sao cần / Why

Từ 1/7/2025, 10.033 đơn vị cấp xã được sắp xếp lại thành 3.321. Phần lớn được **nhập nguyên** vào một phường/xã mới — tra bảng là xong. Nhưng **441 phường/xã cũ bị chia** cho 2–5 đơn vị mới (198 trong số đó ở Hà Nội). Với các địa chỉ này, bảng chuyển đổi chính thức chỉ nói "nhập một phần", nên các thư viện hiện có trả về "không xác định" hoặc chọn bừa một phường.

`diachi-moi` dựng một chỉ mục từ OpenStreetMap: lấy ranh giới phường cũ (bản đồ 1/1/2025) giao với ranh giới phường mới, rồi xem mỗi tuyến phố nằm trong mảnh nào. Phố nào nằm gọn trong một mảnh thì tên phố đủ để quyết định; phố chạy qua ranh giới thì dùng số nhà.

On 1 July 2025 Vietnam's 10,033 communes and wards were consolidated into 3,321. Most were merged whole, which a lookup table handles. **441 were split** between two to five new units, and for those the official table only says "partly merged". `diachi-moi` intersects legacy and current ward boundaries from OpenStreetMap and records which piece each named street runs through, falling back to house-number ranges where a street crosses the new boundary.

## Độ chính xác / Accuracy

Đo trên **6.000 địa chỉ thật từ OpenStreetMap** (số nhà + tên phố) nằm trong các phường cũ bị chia. Đáp án đúng là phường mới chứa điểm đó trên bản đồ. Các điểm này được **giữ lại, không dùng khi dựng dữ liệu** (`npm run bench`, ngày 6/12/2026):

Measured on 6,000 held-out OpenStreetMap address points inside legacy wards that were split; the expected answer is the new ward the point lies in.

| | Đúng / correct | Sai / wrong | Không trả lời / no answer |
|---|---:|---:|---:|
| **diachi-moi** | **82.3%** | **1.8%** | 15.9% |
| vietnam-address-kit 1.2.2 | 3.8% | 0.2% | 96.0% |
| vietnam-address-kit, lấy ứng viên đầu tiên | 44.8% | 55.2% | 0% |

Khi không chắc (phố chạy dọc ranh giới, phố chưa có trên OSM), `diachi-moi` trả về `ambiguous` kèm danh sách ứng viên có điểm số, thay vì đoán.

Cách đo, nói rõ để bạn tự đánh giá: chỉ mục được dựng từ **hình học tuyến phố**, còn bộ kiểm tra là **các điểm địa chỉ** (khác đối tượng OSM, và chỉ lấy điểm có id lẻ — điểm id chẵn dùng để học khoảng số nhà). Chỉ tính các phường cũ có ranh giới trên bản đồ OSM 1/1/2025 (315/441). Cả hai đều từ OSM nên đây chưa phải phép đo hoàn toàn độc lập — nếu bạn có bộ địa chỉ cũ/mới đã đối chiếu thật, rất mong được đóng góp vào `test/fixtures`.

Chi tiết cách đo và giới hạn: [docs/accuracy.md](docs/accuracy.md). Cách hoạt động: [docs/how-it-works.md](docs/how-it-works.md).

## Cài đặt / Install

```bash
npm install diachi-moi
```

Hoặc chạy thẳng / or run directly:

```bash
npx diachi-moi "Phường Láng Hạ, Quận Đống Đa, Hà Nội"
cat danh-sach.txt | npx diachi-moi > ket-qua.tsv
```

## API

### `convertAddress(text): ConvertResult`

| `status` | Nghĩa |
|---|---|
| `exact` | Phường cũ nhập nguyên vào một phường mới |
| `resolved_by_street` | Phường cũ bị chia; tên phố (hoặc số nhà) xác định được phường mới |
| `ambiguous` | Phường cũ bị chia và chưa đủ thông tin — xem `candidates` (có `score`) |
| `already_current` | Địa chỉ đã ở dạng mới |
| `not_found` | Không nhận ra tỉnh / quận / phường |

```ts
interface ConvertResult {
  status: ConvertStatus;
  address?: string;      // địa chỉ mới đầy đủ
  ward?: Unit;           // phường/xã mới
  province?: Unit;       // tỉnh/thành mới
  street: string;        // phần số nhà, tên phố giữ nguyên như đầu vào
  candidates: { ward: Unit; province: Unit; score: number }[];
  matchedStreet?: string;
  matchedHouseNumber?: number;
  parsed: ParsedAddress;
}
```

### `parseAddress(text): ParsedAddress`

Tách địa chỉ thành số nhà/phố, phường, quận, tỉnh. Nhận được:

- không dấu, viết hoa/thường tuỳ ý: `117 tran duy hung trung hoa cau giay ha noi`
- viết tắt: `P.`, `F12`, `Q1`, `Q.Gò Vấp`, `TX`, `TT`, `H.`, `TP.HCM`, `HN`, `SG`, `BRVT`
- thiếu dấu phẩy, thiếu tỉnh (`P.Dich Vong Hau, Q.Cau Giay`), có thêm `Việt Nam` ở cuối
- tên cũ đã đổi trước 2025 (Quận 2, Quận 9 → TP Thủ Đức; tên phường trước đợt sắp xếp 2024)
- tên phố trùng tên tỉnh (`12 Nguyễn Huệ, P Bến Nghé, Q1, TP HCM` không bị hiểu thành tỉnh Huế)

## Dữ liệu / Data

| File | Nội dung | Nguồn | Giấy phép |
|---|---|---|---|
| `data/admin.json` | 63/34 tỉnh, 698 quận/huyện cũ, 10.033 xã cũ, 3.321 xã mới, bảng chuyển đổi | Quyết định 19/2025/QĐ-TTg, Nghị quyết UBTVQH, Cục Thống kê — qua [vietnam-address-kit](https://github.com/zindont/vietnam-address-kit) | MIT |
| `data/streets.json` | Chỉ mục tên phố cho 441 phường bị chia | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | ODbL 1.0 |

Dựng lại dữ liệu / rebuild:

```bash
npm run build:admin
pip install osmium shapely
python scripts/build_streets.py vietnam-250101.osm.pbf vietnam-latest.osm.pbf   # từ download.geofabrik.de/asia
npm run bench
```

Xem [LICENSE-DATA.md](LICENSE-DATA.md).

## Giới hạn / Limitations

- Chỉ mục phố phụ thuộc độ đầy đủ của OpenStreetMap: phố chưa có tên trên OSM thì chưa tra được, kết quả sẽ là `ambiguous` kèm danh sách ứng viên.
- Ngõ/ngách/hẻm đánh số (`Ngõ 5`) không dùng làm khoá vì trùng khắp nơi; số ngõ được hiểu là vị trí trên phố chính.
- Ranh giới trên OSM là ranh giới do cộng đồng vẽ, không phải bản đồ địa chính. Với việc có giá trị pháp lý, hãy đối chiếu với cơ quan nhà nước.

## Đóng góp / Contributing

Báo địa chỉ bị đổi sai qua [issue](https://github.com/paultrinhdp/diachi-moi/issues) (ghi rõ địa chỉ cũ, kết quả, và phường đúng). Cách tốt nhất để sửa tận gốc là bổ sung tên phố / ranh giới còn thiếu trên [OpenStreetMap](https://www.openstreetmap.org) — lần dựng dữ liệu sau sẽ tự cập nhật.

```bash
npm install
npm test
```

## Tài liệu / Docs

[docs/](docs/README.md): cách hoạt động, độ chính xác, phát hành.

## License

Code: MIT. Data: see [LICENSE-DATA.md](LICENSE-DATA.md).
