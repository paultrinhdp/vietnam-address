import {
  allDistrictIndex,
  districtIndexFor,
  newWardIndexFor,
  oldProvinceByCode,
  oldWardIndexForDistrict,
  oldWardIndexForProvince,
  provinceByCode,
  provinceIndex,
  type NameIndex,
  type Unit,
  type UnitType,
} from "./data.js";
import { tokenize, type Token } from "./text.js";

type Level = "province" | "district" | "ward";

// Type words people put before a name, folded. Longest first.
const PREFIXES: Record<Level, [string[], UnitType[]][]> = {
  province: [
    [["thanh", "pho"], ["city"]],
    [["tinh"], ["province"]],
    [["tp"], ["city"]],
  ],
  district: [
    [["thanh", "pho"], ["city"]],
    [["thi", "xa"], ["town"]],
    [["quan"], ["urban_district"]],
    [["huyen"], ["district"]],
    [["tp"], ["city"]],
    [["tx"], ["town"]],
    [["q"], ["urban_district"]],
    [["h"], ["district"]],
  ],
  ward: [
    [["thi", "tran"], ["town"]],
    [["dac", "khu"], ["special_zone"]],
    [["phuong"], ["ward"]],
    [["xa"], ["commune"]],
    [["tt"], ["town"]],
    [["p"], ["ward"]],
    [["x"], ["commune"]],
  ],
};

interface Match {
  unit: Unit;
  /** First token index, including a type prefix if present. */
  from: number;
  /** Token count of the name itself. */
  len: number;
  /** Types implied by the prefix, if any. */
  prefixTypes?: UnitType[];
}

const COUNTRY = [["viet", "nam"], ["vietnam"], ["vn"]];

function eqAt(tokens: Token[], at: number, key: string[]): boolean {
  if (at < 0 || at + key.length > tokens.length) return false;
  const seg = tokens[at]!.seg;
  return key.every((k, i) => tokens[at + i]!.t === k && tokens[at + i]!.seg === seg);
}

function prefixBefore(tokens: Token[], at: number, level: Level): { len: number; types: UnitType[] } | undefined {
  for (const [p, types] of PREFIXES[level]) if (eqAt(tokens, at - p.length, p)) return { len: p.length, types };
  return undefined;
}

/** Every unit in `idx` whose name ends exactly at token `end` (exclusive). */
function matchesEndingAt(tokens: Token[], end: number, idx: NameIndex, level: Level): Match[] {
  if (end <= 0) return [];
  const out: Match[] = [];
  for (const e of idx.get(tokens[end - 1]!.t) ?? []) {
    const at = end - e.key.length;
    if (!eqAt(tokens, at, e.key)) continue;
    const prefix = prefixBefore(tokens, at, level);
    // A bare number ("12") only counts as "Phường 12" / "Quận 12" after a type word.
    if (/^\d+$/.test(e.key.join("")) && !prefix && keyLenOfName(e.unit) > e.key.length) continue;
    out.push({ unit: e.unit, from: at - (prefix?.len ?? 0), len: e.key.length, prefixTypes: prefix?.types });
  }
  // Longest name wins; then a prefix that agrees with the unit type.
  const score = (m: Match) => m.len * 10 + (m.prefixTypes?.includes(m.unit.type) ? 1 : 0);
  const best = Math.max(...out.map(score));
  return out.filter((m) => score(m) === best);
}

const keyLenOfName = (u: Unit) => tokenize(u.name).length;

export type AddressFormat = "legacy" | "current" | "unknown";

export interface ParsedAddress {
  input: string;
  /** Everything before the ward: house number, street, building. */
  street: string;
  format: AddressFormat;
  province?: Unit;
  /** Legacy district (only in legacy-format addresses). */
  district?: Unit;
  /** Legacy ward for legacy addresses, current ward for current ones. */
  ward?: Unit;
  /** Set when more than one ward fits the text. */
  wardCandidates?: Unit[];
}

/**
 * Parse a Vietnamese address written in the legacy (province / district / ward)
 * or current (province / ward) format. Accepts text without diacritics,
 * abbreviations such as "P.", "Q1", "TX", "TP HCM", and missing commas.
 */
export function parseAddress(input: string): ParsedAddress {
  const tokens = tokenize(input);
  let end = tokens.length;
  for (const c of COUNTRY) if (eqAt(tokens, end - c.length, c)) end -= c.length;

  const res: ParsedAddress = { input, street: "", format: "unknown" };
  const pm = matchesEndingAt(tokens, end, provinceIndex, "province");
  const prov = pm[0];
  if (prov) {
    res.province = prov.unit;
    end = prov.from;
  }

  const finish = (wardFrom: number) => {
    res.street = streetText(input, tokens, wardFrom);
    return res;
  };

  // Legacy: ... ward, district, province
  const districtMatches = matchesEndingAt(
    tokens,
    end,
    prov ? districtIndexFor(prov.unit.code) : allDistrictIndex(0),
    "district",
  ).filter((m) => !hasWardPrefix(tokens, m));

  const legacy: { d: Match; w: Match[] }[] = [];
  for (const d of districtMatches) {
    const w = matchesEndingAt(tokens, d.from, oldWardIndexForDistrict(d.unit.code), "ward");
    // Without a ward, only trust the district if it carried a district-type prefix.
    if (w.length || d.prefixTypes) legacy.push({ d, w });
  }
  // Prefer the reading that also found a ward.
  const withWard = legacy.filter((x) => x.w.length);
  const pick = withWard.length ? withWard : legacy;
  if (pick.length === 1) {
    const { d, w } = pick[0]!;
    res.format = "legacy";
    res.district = d.unit;
    res.province ??= oldProvinceByCode.get(d.unit.provinceCode!);
    if (w.length === 1) res.ward = w[0]!.unit;
    else if (w.length > 1) res.wardCandidates = w.map((x) => x.unit);
    return finish(w[0]?.from ?? d.from);
  }

  if (!prov) return finish(end);

  // Current: ... ward, province
  const cur = provinceByCode.has(prov.unit.code)
    ? matchesEndingAt(tokens, end, newWardIndexFor(prov.unit.code), "ward")
    : [];
  if (cur.length) {
    res.format = "current";
    res.province = provinceByCode.get(prov.unit.code);
    if (cur.length === 1) res.ward = cur[0]!.unit;
    else res.wardCandidates = cur.map((x) => x.unit);
    return finish(cur[0]!.from);
  }

  // Legacy address with the district left out.
  const ow = matchesEndingAt(tokens, end, oldWardIndexForProvince(prov.unit.code), "ward");
  if (ow.length) {
    res.format = "legacy";
    if (ow.length === 1) res.ward = ow[0]!.unit;
    else res.wardCandidates = ow.map((x) => x.unit);
    return finish(ow[0]!.from);
  }
  return finish(end);
}

/** "Phường Cầu Giấy" names a ward even though Cầu Giấy is also a legacy district. */
function hasWardPrefix(tokens: Token[], m: Match): boolean {
  return !m.prefixTypes && !!prefixBefore(tokens, m.from, "ward");
}

function streetText(input: string, tokens: Token[], from: number): string {
  if (from <= 0) return "";
  const cut = from < tokens.length ? tokens[from]!.start : input.length;
  return input
    .slice(0, cut)
    .replace(/[\s,;|.\-–]+$/u, "")
    .trim();
}
