# Đóng góp / Contributing

## Báo địa chỉ đổi sai

Mở [issue](https://github.com/paultrinhdp/diachi-moi/issues) và ghi:

- địa chỉ cũ bạn nhập,
- kết quả `diachi-moi` trả về (`npx diachi-moi --json "..."`),
- phường/xã mới đúng và nguồn bạn biết (giấy tờ, thông báo của phường, ...).

Nếu nguyên nhân là tên phố hoặc ranh giới còn thiếu trên OpenStreetMap, sửa trên [openstreetmap.org](https://www.openstreetmap.org) là cách tốt nhất: lần dựng dữ liệu sau sẽ tự cập nhật.

## Phát triển

```bash
npm install
npm test          # unit test + kiểm tra độ chính xác trên test/fixtures/osm-eval.json
npm run bench     # so sánh với vietnam-address-kit
```

Dựng lại dữ liệu:

```bash
npm run build:admin                          # data/admin.json từ data-src/
pip install osmium shapely
python scripts/build_streets.py vietnam-250101.osm.pbf vietnam-latest.osm.pbf
```

Hai file `.osm.pbf` tải từ <https://download.geofabrik.de/asia/>.

## Phát hành (maintainer)

```bash
npm version patch && git push --follow-tags
```

`npm version` tạo commit và tag `vX.Y.Z`; đẩy tag lên sẽ chạy `.github/workflows/release.yml`: kiểm tra tag khớp `package.json`,
bỏ qua nếu phiên bản đã có trên npm, chạy typecheck + test + build rồi `npm publish` qua
[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (không lưu token, có provenance).
