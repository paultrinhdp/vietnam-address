# Phát hành lên npm

Gói `diachi-moi` được đăng lên npm tự động bằng GitHub Actions qua
[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC). Repo không lưu npm token nào;
mỗi bản phát hành có chữ ký provenance trên [Sigstore](https://search.sigstore.dev/).

## Phát hành một phiên bản mới

```bash
npm version patch          # hoặc minor / major
git push --follow-tags
```

`npm version` sửa `package.json` + `package-lock.json`, tạo commit `X.Y.Z` và tag `vX.Y.Z`.
Đẩy tag lên GitHub sẽ chạy [`.github/workflows/release.yml`](../.github/workflows/release.yml):

1. kiểm tra tag khớp `version` trong `package.json`;
2. bỏ qua nếu phiên bản đó đã có trên npm (ví dụ đã đăng tay);
3. `npm ci`, rồi `npm publish` — `prepublishOnly` chạy typecheck, test và build trước khi đăng.

Theo dõi ở tab [Actions](https://github.com/paultrinhdp/diachi-moi/actions/workflows/release.yml).
Vài phút sau phiên bản mới xuất hiện trên <https://www.npmjs.com/package/diachi-moi>.

Chọn số phiên bản theo [semver](https://semver.org/lang/vi/):

| Thay đổi | Lệnh |
|---|---|
| Sửa lỗi, cập nhật dữ liệu, tài liệu | `npm version patch` |
| Thêm tính năng, không phá API cũ | `npm version minor` |
| Đổi API (tên hàm, kiểu trả về, `status`) | `npm version major` |

## Thiết lập một lần (đã làm)

### Tài khoản npm và 2FA

npm chỉ cho đăng gói khi tài khoản bật xác thực hai lớp:

- Bật tại `https://www.npmjs.com/settings/<user>/tfa`, chế độ **auth-and-writes**.
- Trang web npm hiện ưu tiên **security key / passkey**; có thể không thấy lựa chọn ứng dụng OTP. Với security key thì không có mã OTP để nhập — khi `npm login` hoặc `npm publish` chạy trên máy, npm in ra một đường dẫn `https://www.npmjs.com/auth/cli/...`; nhấn ENTER để mở trình duyệt rồi chạm security key.
- Nên đăng ký thêm **một khóa dự phòng** (security key thứ hai hoặc passkey trên điện thoại) và lưu **mã khôi phục**.
- Kiểm tra: `npm profile get` → dòng `two-factor auth: auth-and-writes`.

### Trusted Publisher

Trên `https://www.npmjs.com/package/diachi-moi/access`, mục **Trusted Publisher → GitHub Actions**:

| Trường | Giá trị |
|---|---|
| Organization or user | `paultrinhdp` |
| Repository | `diachi-moi` |
| Workflow filename | `release.yml` |
| Environment | (để trống) |

Workflow cần `permissions: id-token: write` và npm ≥ 11.5.1 (Node 24 đã có sẵn).
Nếu thông tin trên không khớp chính xác với lần chạy workflow, npm trả về **E404**.

## Đăng tay từ máy (dự phòng)

```bash
npm login                          # một lần; xác thực trên trình duyệt
npm version patch
npm publish --access public        # xác thực bằng security key
git push --follow-tags             # workflow sẽ thấy phiên bản đã có và bỏ qua
```

## Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
|---|---|---|
| `ENEEDAUTH ... need auth` | Máy chưa đăng nhập npm | `npm login` |
| `403 ... Two-factor authentication ... is required to publish` | Tài khoản chưa bật 2FA | Bật 2FA (xem trên), kiểm tra bằng `npm profile get` |
| `403 ... cannot publish over the previously published versions` | Số phiên bản đã tồn tại — npm không cho đăng đè | `npm version patch` để lên số mới |
| `409 ... Cannot publish over previously staged version` | Phiên bản vừa đăng tay, npm còn đang xử lý | Không cần làm gì; workflow coi là thành công |
| `404 Not Found` khi đăng từ Actions | Cấu hình Trusted Publisher không khớp owner/repo/tên workflow | Sửa lại trên trang Access của gói |
| `npm warn publish ... script name was cleaned` | Đường dẫn `bin` có `./` thừa | `npm pkg fix` rồi commit |

Gỡ một phiên bản chỉ được trong 72 giờ đầu (`npm unpublish diachi-moi@X.Y.Z`), và số phiên bản đó
không dùng lại được. Thường nên `npm deprecate diachi-moi@X.Y.Z "lý do"` rồi phát hành bản sửa.
