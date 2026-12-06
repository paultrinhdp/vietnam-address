# vietnam-address-2025

**Convert pre-2025 Vietnamese addresses (63 provinces, three levels) to the current format (34 provinces, two levels) — including wards that were split between several new wards.**

[![npm](https://img.shields.io/npm/v/vietnam-address-2025)](https://www.npmjs.com/package/vietnam-address-2025)
[![CI](https://github.com/paultrinhdp/vietnam-address-2025/actions/workflows/ci.yml/badge.svg)](https://github.com/paultrinhdp/vietnam-address-2025/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/vietnam-address-2025)](LICENSE)

```ts
import { convertAddress } from "vietnam-address-2025";

convertAddress("Số 117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội");
// status:  "resolved_by_street"
// address: "Số 117 Trần Duy Hưng, Phường Yên Hòa, Thành phố Hà Nội"
```

> Formerly published as [`diachi-moi`](https://www.npmjs.com/package/diachi-moi) (0.1.x). Same code, new name.

## Why

On 1 July 2025 Vietnam's 10,033 communes and wards were consolidated into 3,321, and the district level was abolished. Most legacy wards were merged whole into one new ward, which a lookup table handles.

**441 legacy wards were split** between two to five new wards (198 of them in Hà Nội). For those, the official conversion table only says "partly merged", so existing libraries either return "ambiguous" or pick one at random.

This library builds an index from OpenStreetMap: it intersects legacy ward boundaries (map of 1 January 2025) with the new ones and records which piece each named street runs through. A street that lies inside one piece decides the ward on its own; for a street that crosses the new boundary, the house number is used.

## Accuracy

Measured on **6,000 held-out OpenStreetMap address points** (house number + street) inside legacy wards that were split. The expected answer is the new ward the point lies in on the map. These points were **not used to build the index** (`npm run bench`, 6 December 2026):

| | Correct | Wrong | No answer |
|---|---:|---:|---:|
| **vietnam-address-2025** | **82.3%** | **1.8%** | 15.9% |
| vietnam-address-kit 1.2.2 | 3.8% | 0.2% | 96.0% |
| vietnam-address-kit, first candidate | 44.8% | 55.2% | 0% |

When unsure (a street running along the new boundary, or a street missing from OSM), the library returns `ambiguous` with scored candidates instead of guessing.

How it was measured, so you can judge it: the index is built from **street geometry**, while the test set is **address points** — different OSM objects; only odd OSM ids are used for testing (even ids train the house-number ranges). Only legacy wards that have a boundary on the 1 January 2025 OSM map are counted (315 of 441). Both index and answers come from OSM, so this is not yet a fully independent measurement — if you have a verified set of old ↔ new addresses, please contribute it to `test/fixtures`.

## Install

```bash
npm install vietnam-address-2025
```

Or run it directly:

```bash
npx vietnam-address-2025 "Phường Láng Hạ, Quận Đống Đa, Hà Nội"
cat addresses.txt | npx vietnam-address-2025 > result.tsv
```

**[Usage guide →](docs/usage.md)** — API, statuses, handling ambiguous results, batch conversion, CLI, bundling.

## API at a glance

### `convertAddress(text): ConvertResult`

| `status` | Meaning |
|---|---|
| `exact` | The legacy ward was merged whole into one new ward |
| `resolved_by_street` | The legacy ward was split; the street (or house number) identified the new ward |
| `ambiguous` | The legacy ward was split and the input does not settle it — see `candidates` (with `score`) |
| `already_current` | The input is already in the current two-level format |
| `not_found` | Province, district or ward could not be recognised |

### `parseAddress(text): ParsedAddress`

Splits an address into street part, ward, district and province. It accepts:

- text without diacritics, any case: `117 tran duy hung trung hoa cau giay ha noi`
- abbreviations: `P.`, `F12`, `Q1`, `Q.Gò Vấp`, `TX`, `TT`, `H.`, `TP.HCM`, `HN`, `SG`, `BRVT`
- missing commas, a missing province (`P.Dich Vong Hau, Q.Cau Giay`), a trailing `Việt Nam`
- names changed before 2025 (Quận 2, Quận 9 → TP Thủ Đức; ward names before the 2024 rearrangement)
- street names that equal a province name (`12 Nguyễn Huệ, P Bến Nghé, Q1, TP HCM` is not read as Huế province)

## Data

| File | Content | Source | License |
|---|---|---|---|
| `data/admin.json` | 63/34 provinces, 698 legacy districts, 10,033 legacy and 3,321 current wards, official conversion table | Decision 19/2025/QĐ-TTg, National Assembly Standing Committee resolutions, General Statistics Office — via [vietnam-address-kit](https://github.com/zindont/vietnam-address-kit) | MIT |
| `data/streets.json` | Street index for the 441 split wards | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | ODbL 1.0 |

Rebuild:

```bash
npm run build:admin
pip install osmium shapely
python scripts/build_streets.py vietnam-250101.osm.pbf vietnam-latest.osm.pbf   # from download.geofabrik.de/asia
npm run bench
```

See [LICENSE-DATA.md](LICENSE-DATA.md).

## Limitations

- The street index is only as complete as OpenStreetMap: a street without a name on OSM cannot be looked up, and the result is `ambiguous` with candidates.
- Numbered alleys (`Ngõ 5`, `Hẻm 12`) are not used as keys because they repeat everywhere; an alley number is read as its position on the main street.
- OSM boundaries are drawn by the community and are not cadastral maps. For legally significant use, verify with the authorities.

## Contributing

Report a wrong conversion in an [issue](https://github.com/paultrinhdp/vietnam-address-2025/issues) with the old address, the result, and the correct new ward. The best root-cause fix is often adding a missing street name or boundary on [OpenStreetMap](https://www.openstreetmap.org); the next data build picks it up. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: MIT. Data: see [LICENSE-DATA.md](LICENSE-DATA.md).
