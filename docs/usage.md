# Usage guide

- [Install](#install)
- [Quick start](#quick-start)
- [Statuses and how to handle them](#statuses-and-how-to-handle-them)
- [The result object](#the-result-object)
- [Handling ambiguous results](#handling-ambiguous-results)
- [Batch conversion](#batch-conversion)
- [Command line](#command-line)
- [Parsing without converting](#parsing-without-converting)
- [Browsers and bundlers](#browsers-and-bundlers)
- [Performance](#performance)
- [Migrating from `diachi-moi`](#migrating-from-diachi-moi)

## Install

```bash
npm install vietnam-address-2025
```

Requires Node.js 20.10 or newer. The package is ESM-only and ships its own TypeScript types.
From CommonJS, load it with `const { convertAddress } = await import("vietnam-address-2025")`.

## Quick start

```ts
import { convertAddress } from "vietnam-address-2025";

const r = convertAddress("Số 117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội");

r.status;         // "resolved_by_street"
r.address;        // "Số 117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội"
r.ward;           // { code: "00175", name: "Yên Hòa", type: "ward", provinceCode: "01" }
r.province;       // { code: "01", name: "Hà Nội", type: "city" }
r.street;         // "Số 117 Trần Duy Hưng"  (kept exactly as written)
r.matchedStreet;  // "tran duy hung"
```

Input can be written loosely — without diacritics, with abbreviations, without commas:

```ts
convertAddress("12 Nguyen Hue, P Ben Nghe, Q1, TP HCM").address;
// "12 Nguyen Hue, Phường Sài Gòn, Thành phố Hồ Chí Minh"

convertAddress("F12, Q.Gò Vấp, TP.HCM").address;
// "Phường An Hội Tây, Thành phố Hồ Chí Minh"

convertAddress("Phường Lộc Thọ, TP Nha Trang, Khánh Hòa").address;
// "Phường Nha Trang, Tỉnh Khánh Hòa"
```

## Statuses and how to handle them

| `status` | What happened | `address` / `ward` set? | What to do |
|---|---|---|---|
| `exact` | The legacy ward was merged whole into one new ward | yes | Use it |
| `resolved_by_street` | The legacy ward was split; the street (or house number) picked the new ward | yes | Use it; optionally show "converted using the street name" |
| `ambiguous` | The legacy ward was split and the input does not settle it | no | Let the user choose from `candidates`, or ask for the street — see below |
| `already_current` | The input is already in the 2025 two-level format | yes | Nothing to convert |
| `not_found` | Province, district or ward not recognised | no | Ask the user to check the address |

A typical switch:

```ts
const r = convertAddress(input);
switch (r.status) {
  case "exact":
  case "resolved_by_street":
  case "already_current":
    save(r.address!);
    break;
  case "ambiguous":
    askUserToChoose(r.candidates);
    break;
  case "not_found":
    askUserToCheck(input);
    break;
}
```

## The result object

```ts
interface ConvertResult {
  input: string;
  status: "exact" | "resolved_by_street" | "ambiguous" | "already_current" | "not_found";
  street: string;            // house number / street / building part, as written
  address?: string;          // full new address
  ward?: Unit;               // new ward (2025)
  province?: Unit;           // new province (2025)
  candidates: Candidate[];   // every new ward the legacy ward went into, best first
  matchedStreet?: string;    // street key that decided a split ward
  matchedHouseNumber?: number; // house number used when the street crosses the new boundary
  parsed: ParsedAddress;     // what was read from the input (legacy ward, district, province)
}

interface Candidate {
  ward: Unit;
  province: Unit;
  score: number; // 0–1, see below
}

interface Unit {
  code: string;          // official code: 2 digits for provinces, 3 for districts, 5 for wards
  name: string;          // "Yên Hòa", "Hà Nội", "Quận 1"
  type: "province" | "city" | "district" | "urban_district" | "town"
      | "ward" | "commune" | "special_zone";
  provinceCode?: string;
  districtCode?: string; // legacy wards only
  formerNames?: string[];
}
```

Ward and province codes are the official codes (Decision 19/2025/QĐ-TTg). Store the codes rather than
the names if you need to join with other datasets.

`score` on candidates:

- `exact`: the single candidate has score 1.
- split ward with a known street: the share of that street's length inside the legacy ward that lies
  in each new ward (a street fully inside one new ward → 1 and 0s).
- split ward without a usable street: `1 / number of candidates`.

`resolved_by_street` is returned when the best share is at least 0.8, or when a house-number range
decides it.

## Handling ambiguous results

`ambiguous` means the legacy ward was split and the input does not contain a street the index knows
(or the street runs along the new boundary). The library deliberately does not guess.

```ts
const r = convertAddress("Phường Láng Hạ, Quận Đống Đa, Hà Nội");
r.status;     // "ambiguous"
r.candidates.map((c) => [c.ward.name, c.score]);
// [["Giảng Võ", 0.33], ["Láng", 0.33], ["Đống Đa", 0.33]]
```

Options, from best to worst:

1. **Ask for the street.** Adding the street often resolves it:
   `convertAddress("117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội")` → `resolved_by_street`.
2. **Let the user choose** from `candidates` (only these new wards are possible).
3. **Take the top candidate** only if a wrong ward is acceptable for your use — and flag it.

## Batch conversion

```ts
import { readFileSync, writeFileSync } from "node:fs";
import { convertAddress } from "vietnam-address-2025";

const lines = readFileSync("addresses.txt", "utf8").split("\n").filter(Boolean);
const rows = lines.map((line) => {
  const r = convertAddress(line);
  return [line, r.status, r.address ?? "", r.ward?.code ?? "", r.candidates.map((c) => c.ward.name).join(" | ")];
});
writeFileSync("result.tsv", rows.map((r) => r.join("\t")).join("\n"));
```

The data loads once (about 50 ms) and each call takes well under a millisecond, so a million rows run
in about a minute on a laptop.

## Command line

```bash
npx vietnam-address-2025 "117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội"
# resolved_by_street: 117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội
#   candidates: Yên Hòa (100%); Thanh Xuân (0%); Đại Mỗ (0%)
```

One address per line on standard input gives tab-separated output with a header:

```bash
cat addresses.txt | npx vietnam-address-2025 > result.tsv
```

```
input	status	new_address	candidates
Phường Lộc Thọ, TP Nha Trang, Khánh Hòa	exact	Phường Nha Trang, Tỉnh Khánh Hòa	Nha Trang (100%)
Phường Láng Hạ, Đống Đa, Hà Nội	ambiguous		Giảng Võ (33%); Láng (33%); Đống Đa (33%)
```

`--json` prints one JSON object per input (JSON Lines), with the same fields as `ConvertResult`.

## Parsing without converting

```ts
import { parseAddress } from "vietnam-address-2025";

parseAddress("P.Dich Vong Hau, Q.Cau Giay, HN");
// {
//   format: "legacy",
//   street: "",
//   ward:     { code: "00167", name: "Dịch Vọng Hậu", type: "ward", ... },
//   district: { code: "005",   name: "Cầu Giấy", type: "urban_district", ... },
//   province: { code: "01",    name: "Hà Nội", type: "city" },
// }
```

`format` is `"legacy"` (province / district / ward), `"current"` (province / ward) or `"unknown"`.
When more than one ward matches the text, `ward` is empty and `wardCandidates` lists them.

What the parser understands:

| Input | Read as |
|---|---|
| `tran duy hung trung hoa cau giay ha noi` | no diacritics, no commas |
| `P.`, `P`, `F`, `Phường` · `X.`, `Xã` · `TT`, `Thị trấn` | ward / commune / township |
| `Q1`, `Q.1`, `Quận 1` · `H.`, `Huyện` · `TX`, `Thị xã` · `TP`, `Thành phố` | district level |
| `HN`, `HCM`, `TPHCM`, `TP.HCM`, `SG`, `Sài Gòn`, `BRVT`, `hanoi` | province |
| `phường 01` | `Phường 1` |
| `Quận 2`, `Quận 9` | TP Thủ Đức (merged in 2021) |
| `..., Việt Nam` / `VN` | ignored |

Addresses are read right to left: province first, then district, then ward. A street named after a
province (`Nguyễn Huệ`, `Huế`) is therefore not mistaken for the province.

`fold(text)` is exported too: it removes diacritics and lowercases (`"Phường Đống Đa"` → `"phuong dong da"`).

## Browsers and bundlers

The package works in browsers through any bundler that supports JSON imports (Vite, webpack 5,
esbuild, Rollup with the JSON plugin). The bundled data is about 1.1 MB, roughly 210 KB gzipped.
For a page that only converts occasionally, consider calling it from a server endpoint or loading it
lazily:

```ts
const { convertAddress } = await import("vietnam-address-2025");
```

## Performance

Measured on a laptop with Node.js 22:

| | |
|---|---|
| First import (loads and indexes the data) | ~50 ms |
| `convertAddress` per call | ~0.04 ms |
| Heap after loading | ~17 MB (grows a little as per-province indexes are built on first use) |

## Migrating from `diachi-moi`

`diachi-moi` 0.1.x is the same library under its previous name. Replace the dependency and the import:

```bash
npm uninstall diachi-moi && npm install vietnam-address-2025
```

```diff
- import { convertAddress } from "diachi-moi";
+ import { convertAddress } from "vietnam-address-2025";
```

The CLI command is now `vietnam-address-2025`. The API, statuses and result fields are unchanged.
