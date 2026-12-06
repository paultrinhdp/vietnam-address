// Builds data/admin.json, the compact runtime dataset, from data-src/*.json.
// data-src comes from zindont/vietnam-address-kit (MIT), which generates it from
// the official conversion table under Decision 19/2025/QĐ-TTg. See LICENSE-DATA.md.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const load = (f) => JSON.parse(readFileSync(join(root, "data-src", f + ".json"), "utf8"));

const curProv = load("current-provinces");
const curWards = load("current-wards");
const oldProv = load("legacy-provinces");
const oldDist = load("legacy-districts");
const oldWards = load("legacy-wards");
const mappings = load("mappings");

const T = { province: 0, city: 1, district: 2, urban_district: 3, town: 4, ward: 5, commune: 6, special_zone: 7 };
const t = (s) => {
  if (!(s in T)) throw new Error("unknown type " + s);
  return T[s];
};

// oldWardCode -> [newWardCode, ...]; district-wide rows (no oldWardCode) keyed by "d:<code>"
const map = {};
for (const m of mappings) {
  const key = m.oldWardCode ?? "d:" + m.oldDistrictCode;
  (map[key] ??= []);
  if (!map[key].includes(m.newWardCode)) map[key].push(m.newWardCode);
}

const curWardCodes = new Set(curWards.map((w) => w.code));
for (const [k, v] of Object.entries(map)) for (const c of v) if (!curWardCodes.has(c)) throw new Error(`mapping ${k} -> unknown ward ${c}`);

const out = {
  version: 1,
  provinces: curProv.map((p) => [p.code, p.name, t(p.type)]),
  wards: curWards.map((w) => [w.code, w.name, t(w.type), w.provinceCode]),
  oldProvinces: oldProv.map((p) => [p.code, p.name, t(p.type)]),
  oldDistricts: oldDist.map((d) => [d.code, d.name, t(d.type), d.provinceCode]),
  oldWards: oldWards.map((w) => {
    const row = [w.code, w.name, t(w.type), w.districtCode, w.provinceCode];
    if (w.formerNames?.length) row.push(w.formerNames.map((f) => f.name));
    return row;
  }),
  map,
};

if (out.provinces.length !== 34 || out.wards.length !== 3321) throw new Error("official totals mismatch");
writeFileSync(join(root, "data", "admin.json"), JSON.stringify(out));
const split = Object.entries(map).filter(([k, v]) => !k.startsWith("d:") && v.length > 1).length;
console.log(`admin.json: ${out.oldWards.length} old wards, ${out.wards.length} new wards, ${split} split`);
