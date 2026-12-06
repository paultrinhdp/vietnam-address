import { describe, expect, it } from "vitest";
import { convertAddress, parseAddress } from "../src/index.js";

const p = (s: string) => {
  const r = parseAddress(s);
  return [r.format, r.ward?.name, r.district?.name, r.province?.name, r.street];
};

describe("parseAddress", () => {
  it("reads a full legacy address with diacritics", () => {
    expect(p("Số 117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội")).toEqual([
      "legacy", "Trung Hòa", "Cầu Giấy", "Hà Nội", "Số 117 Trần Duy Hưng",
    ]);
  });

  it("reads text without diacritics or commas", () => {
    expect(p("117 tran duy hung trung hoa cau giay ha noi")).toEqual([
      "legacy", "Trung Hòa", "Cầu Giấy", "Hà Nội", "117 tran duy hung",
    ]);
  });

  it("does not mistake a street named after a province for the province", () => {
    // "Nguyễn Huệ" contains "Huế"; the province is the last part.
    expect(p("12 Nguyen Hue, P Ben Nghe, Q1, TP HCM")).toEqual([
      "legacy", "Bến Nghé", "Quận 1", "Hồ Chí Minh", "12 Nguyen Hue",
    ]);
  });

  it("understands P., Q., HN", () => {
    expect(p("P.Dich Vong Hau, Q.Cau Giay, HN").slice(0, 4)).toEqual(["legacy", "Dịch Vọng Hậu", "Cầu Giấy", "Hà Nội"]);
  });

  it("understands numbered wards: F12, phường 01, P.25", () => {
    expect(p("F12, Q.Gò Vấp, TP.HCM").slice(1, 3)).toEqual(["Phường 12", "Gò Vấp"]);
    expect(p("phường 01 quận 3 tp hcm").slice(1, 3)).toEqual(["Phường 1", "Quận 3"]);
    expect(p("P.25, Q.Bình Thạnh, Hồ Chí Minh").slice(1, 3)).toEqual(["Phường 25", "Bình Thạnh"]);
  });

  it("finds the province from the district when the province is missing", () => {
    expect(p("Phường Dịch Vọng Hậu, Quận Cầu Giấy").slice(0, 4)).toEqual(["legacy", "Dịch Vọng Hậu", "Cầu Giấy", "Hà Nội"]);
  });

  it("maps Quận 9 to TP Thủ Đức", () => {
    expect(p("đường 15, long bình, quận 9, hcm").slice(1, 3)).toEqual(["Long Bình", "Thủ Đức"]);
  });

  it("recognises a current two-level address", () => {
    expect(p("14-15A Charmvit, 117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội")).toEqual([
      "current", "Yên Hòa", undefined, "Hà Nội", "14-15A Charmvit, 117 Trần Duy Hưng",
    ]);
  });

  it("treats 'Phường Cầu Giấy' as a ward, not the old district", () => {
    expect(p("Phường Cầu Giấy, Hà Nội").slice(0, 3)).toEqual(["current", "Cầu Giấy", undefined]);
  });

  it("ignores a trailing country name", () => {
    expect(p("Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh, Việt Nam").slice(1, 4)).toEqual(["Bến Nghé", "Quận 1", "Hồ Chí Minh"]);
  });
});

describe("convertAddress", () => {
  it("converts a ward merged whole", () => {
    const r = convertAddress("12 Nguyen Hue, P Ben Nghe, Q1, TP HCM");
    expect(r.status).toBe("exact");
    expect(r.address).toBe("12 Nguyen Hue, Phường Sài Gòn, Thành phố Hồ Chí Minh");
  });

  it("converts across a province merger", () => {
    const r = convertAddress("Phường Lộc Thọ, TP Nha Trang, Khánh Hòa");
    expect(r.address).toBe("Phường Nha Trang, Tỉnh Khánh Hòa");
  });

  it("passes current addresses through", () => {
    const r = convertAddress("Phường Yên Hòa, Thành phố Hà Nội");
    expect(r.status).toBe("already_current");
  });

  it("lists every candidate for a split ward without a street", () => {
    const r = convertAddress("Phường Trung Hòa, Quận Cầu Giấy, Hà Nội");
    expect(r.status).toBe("ambiguous");
    expect(r.candidates.map((c) => c.ward.name).sort()).toEqual(["Thanh Xuân", "Yên Hòa", "Đại Mỗ"]);
    expect(r.address).toBeUndefined();
  });

  it("reports not_found for text it cannot read", () => {
    expect(convertAddress("hello world").status).toBe("not_found");
  });
});
