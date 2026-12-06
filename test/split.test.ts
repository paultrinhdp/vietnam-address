import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { convertAddress } from "../src/index.js";
import { oldDistrictByCode, oldProvinceByCode, oldWardByCode } from "../src/data.js";

describe("split legacy wards", () => {
  it("uses the street to pick the new ward (address from a 2026 business registration)", () => {
    const r = convertAddress("Số 117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội");
    expect(r.status).toBe("resolved_by_street");
    expect(r.address).toBe("Số 117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội");
    expect(r.matchedStreet).toBe("tran duy hung");
  });

  it("stays ambiguous, with scores, when the street runs along the new boundary", () => {
    const r = convertAddress("Ngõ 5 Láng Hạ, Phường Láng Hạ, Quận Đống Đa, Hà Nội");
    expect(r.status).toBe("ambiguous");
    expect(r.address).toBeUndefined();
    expect(r.candidates[0]!.score).toBeLessThan(0.8);
  });

  it("keeps accuracy on held-out OSM addresses (regression guard)", () => {
    const { cases } = JSON.parse(readFileSync(new URL("./fixtures/osm-eval.json", import.meta.url), "utf8")) as {
      cases: { oldWard: string; street: string; expected: string }[];
    };
    let right = 0;
    let wrong = 0;
    for (const c of cases) {
      const w = oldWardByCode.get(c.oldWard)!;
      const d = oldDistrictByCode.get(w.districtCode!)!;
      const p = oldProvinceByCode.get(w.provinceCode!)!;
      const r = convertAddress(`${c.street}, ${w.name}, ${d.name}, ${p.name}`);
      if (r.ward) r.ward.code === c.expected ? right++ : wrong++;
    }
    expect(right / cases.length).toBeGreaterThan(0.75);
    expect(wrong / cases.length).toBeLessThan(0.05);
  });
});
