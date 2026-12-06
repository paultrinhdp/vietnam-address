import { provinceByCode, streetIndex, wardByCode, wardMap, type StreetEntry, type Unit } from "./data.js";
import { parseAddress, type ParsedAddress } from "./parse.js";
import { keyOf } from "./text.js";

export type ConvertStatus =
  /** The old ward maps to exactly one new ward. */
  | "exact"
  /** The old ward was split; the street name picked the new ward. */
  | "resolved_by_street"
  /** The old ward was split and the street did not settle it; see `candidates`. */
  | "ambiguous"
  /** The input is already in the current two-level format. */
  | "already_current"
  /** Province, district or ward could not be recognised. */
  | "not_found";

export interface Candidate {
  ward: Unit;
  province: Unit;
  /** 0–1. For split wards: share of the street's length inside this ward, or 1/n without a street. */
  score: number;
}

export interface ConvertResult {
  input: string;
  status: ConvertStatus;
  street: string;
  parsed: ParsedAddress;
  /** The new ward and province, when one could be chosen. */
  ward?: Unit;
  province?: Unit;
  /** Full new address, e.g. "117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội". */
  address?: string;
  /** All new wards the old ward was merged into, best first. */
  candidates: Candidate[];
  /** Street key from the index that decided a split ward, if any. */
  matchedStreet?: string;
  /** House number used when the street itself crosses the new ward boundary. */
  matchedHouseNumber?: number;
}

const WARD_WORD: Record<string, string> = { ward: "Phường", commune: "Xã", special_zone: "Đặc khu" };
const PROVINCE_WORD: Record<string, string> = { city: "Thành phố", province: "Tỉnh" };

export const withType = (u: Unit): string => `${(WARD_WORD[u.type] ?? PROVINCE_WORD[u.type])!} ${u.name}`;

const fmt = (street: string, ward: Unit, province: Unit) =>
  [street, withType(ward), withType(province)].filter(Boolean).join(", ");

/** Convert a legacy (63-province, three-level) address to the 2025 two-level format. */
export function convertAddress(input: string): ConvertResult {
  const parsed = parseAddress(input);
  const base = { input, street: parsed.street, parsed, candidates: [] as Candidate[] };

  if (parsed.format === "current" && parsed.ward && parsed.province) {
    return { ...base, status: "already_current", ward: parsed.ward, province: parsed.province, address: fmt(parsed.street, parsed.ward, parsed.province) };
  }
  const old = parsed.ward;
  if (!old) {
    // District-wide conversions (Bạch Long Vĩ, Cồn Cỏ, ...).
    const codes = parsed.district ? wardMap["d:" + parsed.district.code] : undefined;
    if (codes?.length === 1) return pick(base, codes, 1, "exact");
    return { ...base, status: "not_found" };
  }

  const codes = wardMap[old.code] ?? [];
  if (codes.length === 0) return { ...base, status: "not_found" };
  if (codes.length === 1) return pick(base, codes, 1, "exact");

  // Split ward: score candidates by street.
  const hit = lookupStreet(old.code, parsed.street);
  if (hit) {
    // A street that crosses the new boundary: try the house-number ranges.
    if (hit.number !== undefined) {
      const inRange = hit.entries.filter((e) => e[2] !== undefined && hit.number! >= e[2] && hit.number! <= e[3]!);
      if (inRange.length === 1 && hit.entries.some((e) => e[2] !== undefined && e !== inRange[0])) {
        const code = inRange[0]![0];
        const r = pick(base, [code, ...codes.filter((c) => c !== code)], 1, "resolved_by_street", new Map([[code, 1]]));
        r.matchedStreet = hit.key;
        r.matchedHouseNumber = hit.number;
        return r;
      }
    }
    const scores = new Map(hit.entries.map((e) => [e[0], e[1]] as const));
    const ordered = [...codes].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
    const top = scores.get(ordered[0]!) ?? 0;
    const status = top >= 0.8 ? "resolved_by_street" : "ambiguous";
    const r = pick(base, ordered, top, status, scores);
    r.matchedStreet = hit.key;
    return r;
  }
  return pick(base, codes, 1 / codes.length, "ambiguous");
}

function pick(
  base: Omit<ConvertResult, "status">,
  codes: string[],
  topScore: number,
  status: ConvertStatus,
  scores?: Map<string, number>,
): ConvertResult {
  const candidates = codes.map((c) => {
    const ward = wardByCode.get(c)!;
    return { ward, province: provinceByCode.get(ward.provinceCode!)!, score: scores ? (scores.get(c) ?? 0) : topScore };
  });
  const r: ConvertResult = { ...base, status, candidates };
  if (status === "exact" || status === "resolved_by_street") {
    r.ward = candidates[0]!.ward;
    r.province = candidates[0]!.province;
    r.address = fmt(base.street, r.ward, r.province);
  }
  return r;
}

/**
 * Find the indexed street named in `street`. Prefers the longest street name,
 * and among equals one that ends the text ("Ngõ 5 Láng Hạ" -> "lang ha", not "lang").
 */
function lookupStreet(oldWardCode: string, street: string): { key: string; entries: StreetEntry[]; number?: number } | undefined {
  const idx = streetIndex[oldWardCode];
  if (!idx || !street) return undefined;
  const toks = keyOf(street);
  let best: { key: string; len: number; atEnd: boolean; at: number } | undefined;
  for (const key of Object.keys(idx)) {
    const k = key.split(" ");
    for (let i = 0; i + k.length <= toks.length; i++) {
      if (!k.every((t, j) => toks[i + j] === t)) continue;
      // Don't let "lang" match the start of "lang ha".
      const next = toks[i + k.length];
      if (next !== undefined && /^[a-z]+$/.test(next) && !STOP.has(next)) continue;
      const atEnd = i + k.length === toks.length;
      if (!best || k.length > best.len || (k.length === best.len && atEnd && !best.atEnd)) best = { key, len: k.length, atEnd, at: i };
    }
  }
  if (!best) return undefined;
  // House number: the last number before the street name ("Số 12 ngõ 34 Trần Duy Hưng" -> 34,
  // the alley's position on the street).
  const nums = toks.slice(0, best.at).filter((t) => /^\d+$/.test(t));
  const number = nums.length ? Number(nums[nums.length - 1]) : undefined;
  return { key: best.key, entries: idx[best.key]!, number };
}

// Words that may follow a street name without being part of it.
const STOP = new Set(["so", "ngo", "ngach", "hem", "kiet", "toa", "nha", "tang", "can", "ho", "phong", "lo", "khu", "to", "cum", "thon", "xom", "ap", "duong", "pho"]);
