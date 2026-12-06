import admin from "../data/admin.json" with { type: "json" };
import streets from "../data/streets.json" with { type: "json" };
import { keyOf } from "./text.js";

export type UnitType =
  | "province"
  | "city"
  | "district"
  | "urban_district"
  | "town"
  | "ward"
  | "commune"
  | "special_zone";

const TYPES: UnitType[] = ["province", "city", "district", "urban_district", "town", "ward", "commune", "special_zone"];

export interface Unit {
  code: string;
  name: string;
  type: UnitType;
  /** Province code (for districts and wards). */
  provinceCode?: string;
  /** District code (for legacy wards). */
  districtCode?: string;
  formerNames?: string[];
}

/** Indexed name list: last token -> entries whose key ends with it. */
export interface NameEntry {
  key: string[];
  unit: Unit;
}
export type NameIndex = Map<string, NameEntry[]>;

function addKey(idx: NameIndex, key: string[], unit: Unit) {
  if (!key.length) return;
  const last = key[key.length - 1]!;
  let list = idx.get(last);
  if (!list) idx.set(last, (list = []));
  if (!list.some((e) => e.unit === unit && e.key.join(" ") === key.join(" "))) list.push({ key, unit });
}

// "Quận 1", "Phường 12" -> also index the bare number; the parser only accepts
// a bare-number match when a type prefix ("Q", "P.", "Phường") precedes it.
const NUMBERED = /^(quan|phuong|xa) (\d+)$/;

function index(units: Unit[], extra?: (u: Unit) => string[][]): NameIndex {
  const idx: NameIndex = new Map();
  for (const u of units) {
    const names = [u.name, ...(u.formerNames ?? [])];
    for (const n of names) {
      const k = keyOf(n);
      addKey(idx, k, u);
      const m = NUMBERED.exec(k.join(" "));
      if (m) addKey(idx, [m[2]!], u);
    }
    for (const k of extra?.(u) ?? []) addKey(idx, k, u);
  }
  return idx;
}

type Row = (string | number | string[])[];
const unit = (r: Row, withDistrict: boolean): Unit => {
  const u: Unit = { code: r[0] as string, name: r[1] as string, type: TYPES[r[2] as number]! };
  if (withDistrict) {
    u.districtCode = r[3] as string;
    u.provinceCode = r[4] as string;
    if (r[5]) u.formerNames = r[5] as string[];
  } else if (r[3] !== undefined) {
    u.provinceCode = r[3] as string;
  }
  return u;
};

export const provinces: Unit[] = (admin.provinces as Row[]).map((r) => unit(r, false));
export const wards: Unit[] = (admin.wards as Row[]).map((r) => unit(r, false));
export const oldProvinces: Unit[] = (admin.oldProvinces as Row[]).map((r) => unit(r, false));
export const oldDistricts: Unit[] = (admin.oldDistricts as Row[]).map((r) => unit(r, false));
export const oldWards: Unit[] = (admin.oldWards as Row[]).map((r) => unit(r, true));

/** Old ward code (or "d:<district code>") -> new ward codes. */
export const wardMap = admin.map as Record<string, string[]>;

export const provinceByCode = new Map(provinces.map((p) => [p.code, p]));
export const wardByCode = new Map(wards.map((w) => [w.code, w]));
export const oldProvinceByCode = new Map(oldProvinces.map((p) => [p.code, p]));
export const oldDistrictByCode = new Map(oldDistricts.map((d) => [d.code, d]));
export const oldWardByCode = new Map(oldWards.map((w) => [w.code, w]));

// Common short forms. Keys are folded token strings.
const PROVINCE_ALIASES: Record<string, string> = {
  hn: "01",
  hanoi: "01",
  hcm: "79",
  tphcm: "79",
  hcmc: "79",
  "sai gon": "79",
  saigon: "79",
  sg: "79",
  "ho chi minh city": "79",
  "thua thien hue": "46",
  "tt hue": "46",
  hp: "31",
  brvt: "77",
  "ba ria vung tau": "77",
};

const aliasKeys = (u: Unit): string[][] => {
  const out: string[][] = [];
  for (const [alias, code] of Object.entries(PROVINCE_ALIASES)) if (code === u.code) out.push(alias.split(" "));
  // "hanoi", "danang", "haiphong" written without spaces
  out.push([keyOf(u.name).join("")]);
  return out;
};

/** Legacy (63) and current (34) provinces in one index; codes are shared by surviving provinces. */
export const provinceIndex = index(
  [...oldProvinces, ...provinces.filter((p) => !oldProvinceByCode.has(p.code))],
  aliasKeys,
);

const groupBy = <T>(xs: T[], key: (x: T) => string | undefined) => {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (k === undefined) continue;
    let l = m.get(k);
    if (!l) m.set(k, (l = []));
    l.push(x);
  }
  return m;
};

const lazy = <K, V>(build: (k: K) => V) => {
  const cache = new Map<K, V>();
  return (k: K) => {
    let v = cache.get(k);
    if (v === undefined) cache.set(k, (v = build(k)));
    return v;
  };
};

const oldDistrictsByProvince = groupBy(oldDistricts, (d) => d.provinceCode);
const oldWardsByDistrict = groupBy(oldWards, (w) => w.districtCode);
const oldWardsByProvince = groupBy(oldWards, (w) => w.provinceCode);
const wardsByProvince = groupBy(wards, (w) => w.provinceCode);

// Districts merged before the 2025 reform that people still write.
const DISTRICT_ALIASES: Record<string, string[][]> = {
  "769": [["quan", "2"], ["quan", "9"], ["2"], ["9"], ["thanh", "pho", "thu", "duc"]], // Quận 2, 9, Thủ Đức -> TP Thủ Đức (2021)
};
const districtAliases = (u: Unit) => DISTRICT_ALIASES[u.code] ?? [];

export const districtIndexFor = lazy((provinceCode: string) => index(oldDistrictsByProvince.get(provinceCode) ?? [], districtAliases));
export const allDistrictIndex = lazy((_: 0) => index(oldDistricts, districtAliases));
export const oldWardIndexForDistrict = lazy((districtCode: string) => index(oldWardsByDistrict.get(districtCode) ?? []));
export const oldWardIndexForProvince = lazy((provinceCode: string) => index(oldWardsByProvince.get(provinceCode) ?? []));
export const newWardIndexFor = lazy((provinceCode: string) => index(wardsByProvince.get(provinceCode) ?? []));

/**
 * One new ward a street runs through: [new ward code, share of the street's length inside
 * the legacy ward that falls in this new ward, lowest house number, highest house number].
 * House-number ranges are only present where the street crosses the new boundary.
 */
export type StreetEntry = [string, number, number?, number?];

/** Street index for split wards: old ward code -> street key -> entries, best first. */
export const streetIndex = (streets as unknown as { wards: Record<string, Record<string, StreetEntry[]>> }).wards;
