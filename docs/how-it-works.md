# Cách hoạt động

## Bài toán

Từ 1/7/2025, 10.033 đơn vị cấp xã được sắp xếp lại thành 3.321, và cấp huyện bị bỏ. Bảng chuyển đổi
chính thức (Quyết định 19/2025/QĐ-TTg, các Nghị quyết của UBTVQH, bảng đối chiếu của Cục Thống kê) cho
biết mỗi xã cũ đi về đâu:

| Loại | Số xã cũ | Xử lý |
|---|---:|---|
| Nhập nguyên vào một xã mới (hoặc giữ nguyên, đổi tên) | ~9.600 | tra bảng → `exact` |
| **Bị chia** cho 2–5 xã mới ("nhập một phần") | **441** | cần biết địa chỉ nằm ở phần nào |

441 xã bị chia: 369 chia đôi, 54 chia ba, 17 chia bốn, 1 chia năm; 198 ở Hà Nội, 37 ở Hải Phòng,
34 ở Hải Dương cũ, 31 ở TP.HCM.

## 1. Đọc địa chỉ — `src/parse.ts`

Địa chỉ được tách thành các từ đã bỏ dấu (`src/text.ts`), giữ vị trí trong chuỗi gốc để trả lại phần
số nhà/phố nguyên văn. Sau đó đọc **từ phải sang trái**:

1. bỏ `Việt Nam` / `VN` ở cuối;
2. **tỉnh** — chỉ so ở cuối chuỗi, nên `12 Nguyễn Huệ, ..., TP HCM` không bị hiểu thành tỉnh Huế.
   Nhận cả 63 tỉnh cũ, 34 tỉnh mới và tên tắt (`HN`, `HCM`, `TPHCM`, `SG`, `BRVT`, `hanoi`, ...);
3. **quận/huyện cũ** trong tỉnh đó (nếu thiếu tỉnh: tìm trên cả nước, chỉ nhận khi duy nhất);
4. **phường/xã cũ** trong quận đó, kể cả tên trước đợt sắp xếp 2024 (`formerNames`);
5. không có quận → thử **xã mới** của tỉnh (địa chỉ đã ở dạng mới → `already_current`), rồi xã cũ trong tỉnh.

Phần còn lại bên trái là số nhà, tên phố.

Tiền tố loại đơn vị là tuỳ chọn và giúp phân biệt: `Phường|P|F`, `Xã|X`, `Thị trấn|TT`, `Quận|Q`,
`Huyện|H`, `Thị xã|TX`, `Thành phố|TP`, `Tỉnh`. Dạng dính số (`Q1`, `P12`, `F12`) được tách ra; số
`01` = `1`. Một con số đứng một mình (`12`) chỉ được hiểu là `Phường 12` khi có tiền tố đi trước.
`Phường Cầu Giấy` là phường (mới), không phải quận Cầu Giấy cũ. `Quận 2`, `Quận 9` → TP Thủ Đức.

## 2. Đổi sang xã mới — `src/convert.ts`

- Xã cũ có đúng một xã mới → `exact`.
- Xã cũ bị chia → tìm tên phố trong **chỉ mục phố** của xã đó:
  - khớp tên phố **dài nhất**; không để `Láng` khớp vào `Láng Hạ`;
  - phố có ≥ 80% chiều dài nằm trong một xã mới → `resolved_by_street`;
  - phố chạy qua ranh giới mới và có khoảng số nhà không chồng lấn → dùng **số nhà**
    (số cuối cùng đứng trước tên phố: `Số 12 ngõ 34 Trần Duy Hưng` → 34, vị trí ngõ trên phố);
  - còn lại → `ambiguous`, kèm `candidates` có `score` (tỉ lệ chiều dài phố trong từng xã).

## 3. Chỉ mục phố — `scripts/build_streets.py`

Dựng từ hai bản OpenStreetMap của Geofabrik:

| File | Dùng để |
|---|---|
| `vietnam-250101.osm.pbf` (1/1/2025) | ranh giới **xã cũ** (`admin_level=8`, trong quận `6`, tỉnh `4`) |
| `vietnam-latest.osm.pbf` | ranh giới **xã mới** (`admin_level=6`) và **tên phố** hiện tại |

Các bước:

1. Ghép ranh giới OSM với mã chính thức theo (tỉnh, quận, tên đã bỏ dấu và tiền tố).
   Kết quả lần dựng 6/12/2026: 315/441 xã bị chia có ranh giới cũ; 3.233/3.321 xã mới có ranh giới.
2. Với mỗi xã cũ bị chia S và mỗi xã mới N mà nó chia vào: lấy **mảnh S ∩ N**
   (thiếu ranh giới cũ thì dùng cả N — kém chính xác hơn).
3. Mỗi tuyến đường có tên (`highway=*` + `name`): cộng chiều dài nằm trong từng mảnh.
   Bỏ tiền tố `Đường|Phố|Đại lộ`; bỏ ngõ/ngách/hẻm đánh số (trùng khắp nơi); bỏ phần chạm ranh giới < 2%.
4. Điểm địa chỉ OSM (`addr:street` + `addr:housenumber`) có **id chẵn** dùng để học khoảng số nhà cho
   các phố chạy qua ranh giới; điểm **id lẻ** được giữ lại để đo độ chính xác (`test/fixtures/osm-eval.json`).

Kết quả: `data/streets.json` (~380 KB) — 431/441 xã bị chia, 10.675 cặp (xã, phố), 64 khoảng số nhà.

Dựng lại:

```bash
pip install osmium shapely
python scripts/build_streets.py vietnam-250101.osm.pbf vietnam-latest.osm.pbf   # ~5 phút, ~1,5 GB RAM
```

## Dữ liệu hành chính — `scripts/build-admin.mjs`

`data/admin.json` (~690 KB) được nén từ `data-src/*.json` của
[vietnam-address-kit](https://github.com/zindont/vietnam-address-kit) (MIT, commit `f584592`),
và kiểm tra đủ 34 tỉnh, 3.321 xã mới, mọi mã trong bảng chuyển đổi đều tồn tại.
Giấy phép dữ liệu: [LICENSE-DATA.md](../LICENSE-DATA.md).
