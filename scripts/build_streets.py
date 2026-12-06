"""Build data/streets.json: for every legacy ward that was split between several new
wards, which new ward each named street runs through (and, where a street crosses the
new boundary, which house numbers fall on each side).

Inputs are two OpenStreetMap extracts of Vietnam from Geofabrik:
  - a pre-reform one with the legacy wards (vietnam-250101.osm.pbf, 1 Jan 2025)
  - a current one with the 2025 wards and today's streets (vietnam-latest.osm.pbf)

    python scripts/build_streets.py vietnam-250101.osm.pbf vietnam-latest.osm.pbf

Also writes test/fixtures/osm-eval.json: held-out OSM address points (old ward, street,
house number, the new ward the point lies in) used by `npm run bench`.

The output data is derived from OpenStreetMap and licensed under the ODbL (LICENSE-DATA.md).
Requires: pip install osmium shapely
"""

from __future__ import annotations

import json
import random
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

import osmium
from shapely import wkb as shp_wkb
from shapely.geometry import Point
from shapely.prepared import prep
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent.parent
ROAD_CLASSES = {
    "motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential",
    "living_street", "service", "pedestrian", "road", "track", "footway", "path",
    "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
}
PROV_PREFIX = re.compile(r"^(tinh|thanh pho)\s+")
DIST_PREFIX = re.compile(r"^(quan|huyen|thi xa|thanh pho)\s+")
WARD_PREFIX = re.compile(r"^(phuong|xa|dac khu|thi tran)\s+")
STREET_PREFIX = re.compile(r"^(duong|pho|dai lo)\s+")
# Numbered alleys ("Ngõ 5") repeat on every street; they cannot pick a ward.
SKIP_STREET = re.compile(r"^(ngo|ngach|hem|kiet)\b")
MIN_SHARE = 0.02      # ignore slivers where a street only grazes a ward
DECIDED = 0.8         # share above which the street alone decides the ward
EVAL_SAMPLE = 6000    # held-out address points written for the benchmark


def fold(s: str) -> str:
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.replace("đ", "d").replace("Đ", "d").lower()
    s = re.sub(r"[^\w]+", " ", s).strip()
    return " ".join(str(int(t)) if t.isdigit() else t for t in s.split())


def street_key(name: str) -> str | None:
    k = STREET_PREFIX.sub("", fold(name))
    if not k or SKIP_STREET.match(k) or k.isdigit() or len(k) < 3:
        return None
    return k


def house_number(s: str) -> int | None:
    """Leading number of a simple house number: "117" -> 117, "14A" -> 14. Ranges/alleys -> None."""
    m = re.fullmatch(r"\s*(?:số\s*)?(\d{1,4})\s*[a-zA-Z]?\s*", s, flags=re.IGNORECASE)
    return int(m.group(1)) if m else None


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def admin_areas(pbf: str, levels: set[str]):
    """{level: [(name, geometry)]} for boundary=administrative areas built from relations."""
    wkbf = osmium.geom.WKBFactory()
    out = defaultdict(list)
    fp = osmium.FileProcessor(pbf).with_areas(osmium.filter.TagFilter(("boundary", "administrative")))
    for obj in fp:
        if not obj.is_area() or obj.from_way():
            continue
        lvl, name = obj.tags.get("admin_level"), obj.tags.get("name")
        if lvl not in levels or not name:
            continue
        try:
            geom = shp_wkb.loads(wkbf.create_multipolygon(obj), hex=True)
        except Exception:
            continue
        if not geom.is_valid:
            geom = geom.buffer(0)
        out[lvl].append((name, geom))
    return out


def containing(geoms: list[tuple[str | None, object]], pt) -> str | None:
    for code, g in geoms:
        if code and g.contains(pt):
            return code
    return None


def main(old_pbf: str, new_pbf: str) -> None:
    admin = json.loads((ROOT / "data" / "admin.json").read_text())
    split = {o: n for o, n in admin["map"].items() if not o.startswith("d:") and len(n) > 1}
    needed_new = {c for n in split.values() for c in n}
    log(f"{len(split)} split legacy wards -> {len(needed_new)} candidate new wards")

    # --- legacy ward polygons (province 4 / district 6 / commune 8) ---
    old_prov = {fold(r[1]): r[0] for r in admin["oldProvinces"]}
    old_dist = {(r[3], DIST_PREFIX.sub("", fold(r[1]))): r[0] for r in admin["oldDistricts"]}
    old_ward = defaultdict(list)
    for r in admin["oldWards"]:
        old_ward[(r[3], fold(r[1]))].append(r[0])
    A = admin_areas(old_pbf, {"4", "6", "8"})
    log(f"old OSM: {len(A['4'])} provinces, {len(A['6'])} districts, {len(A['8'])} communes")
    provs = [(old_prov.get(PROV_PREFIX.sub("", fold(n))), prep(g)) for n, g in A["4"]]
    dists = []
    for n, g in A["6"]:
        p = containing(provs, g.representative_point())
        dists.append((old_dist.get((p, DIST_PREFIX.sub("", fold(n)))), prep(g)))
    old_geom = {}
    for n, g in A["8"]:
        d = containing(dists, g.representative_point())
        codes = old_ward.get((d, WARD_PREFIX.sub("", fold(n))), [])
        if len(codes) == 1 and codes[0] in split:
            old_geom.setdefault(codes[0], g)
    log(f"legacy geometry for {len(old_geom)}/{len(split)} split wards")
    del A

    # --- current ward polygons ---
    new_prov = {fold(r[1]): r[0] for r in admin["provinces"]}
    new_ward = defaultdict(list)
    for r in admin["wards"]:
        new_ward[(r[3], fold(r[1]))].append(r[0])
    B = admin_areas(new_pbf, {"4", "6", "8"})
    log(f"new OSM: {len(B['4'])} provinces, {len(B['6'])} level-6, {len(B['8'])} level-8")
    provs = [(new_prov.get(PROV_PREFIX.sub("", fold(n))), prep(g)) for n, g in B["4"]]
    new_geom = {}
    for lvl in ("6", "8"):
        for n, g in B[lvl]:
            p = containing(provs, g.representative_point())
            codes = new_ward.get((p, WARD_PREFIX.sub("", fold(n))), [])
            if len(codes) == 1:
                new_geom.setdefault(codes[0], g)
    log(f"current geometry for {len(new_geom)}/{len(admin['wards'])} wards, "
        f"{len(needed_new & new_geom.keys())}/{len(needed_new)} candidates")
    del B

    # --- pieces: (legacy ward ∩ new ward) for every split ---
    pieces, piece_ids = [], []   # geometry, (old, new)
    exact_old = set()
    for old, news in split.items():
        og = old_geom.get(old)
        for n in news:
            ng = new_geom.get(n)
            if ng is None:
                continue
            g = ng if og is None else og.intersection(ng)
            if not g.is_empty and g.area > 0:
                pieces.append(g)
                piece_ids.append((old, n))
        if og is not None:
            exact_old.add(old)
    tree = STRtree(pieces)
    prepped = [prep(g) for g in pieces]
    log(f"{len(pieces)} ward pieces")

    # --- streets and address points from the current extract ---
    wkbf = osmium.geom.WKBFactory()
    length = defaultdict(lambda: defaultdict(float))       # (old, key) -> new -> length
    points = []                                             # (old, new, key, raw street, number, osm id)
    fp = (osmium.FileProcessor(new_pbf).with_locations()
          .with_filter(osmium.filter.KeyFilter("highway", "addr:street")))
    for obj in fp:
        tags = obj.tags
        if "addr:street" in tags and "addr:housenumber" in tags and (obj.is_node() or obj.is_way()):
            key = street_key(tags["addr:street"])
            num = house_number(tags["addr:housenumber"])
            if key and num is not None:
                try:
                    if obj.is_node():
                        pt = Point(obj.location.lon, obj.location.lat)
                    else:
                        pt = shp_wkb.loads(wkbf.create_linestring(obj), hex=True).centroid
                except Exception:
                    pt = None
                if pt is not None:
                    for i in tree.query(pt):
                        if prepped[i].contains(pt):
                            o, n = piece_ids[i]
                            points.append((o, n, key, tags["addr:street"], tags["addr:housenumber"], num, obj.id))
        if obj.is_way() and tags.get("highway") in ROAD_CLASSES and "name" in tags:
            key = street_key(tags["name"])
            if not key:
                continue
            try:
                line = shp_wkb.loads(wkbf.create_linestring(obj), hex=True)
            except Exception:
                continue
            for i in tree.query(line):
                if prepped[i].intersects(line):
                    inside = line.intersection(pieces[i]).length
                    if inside > 0:
                        o, n = piece_ids[i]
                        length[(o, key)][n] += inside
    log(f"{len(length)} (ward, street) pairs, {len(points)} address points in split wards")

    # --- hold out half of the address points (by OSM id) for evaluation ---
    train = [p for p in points if p[6] % 2 == 0]
    # Only score points whose legacy ward has a real pre-reform boundary; elsewhere the
    # "legacy ward" of a point is only a guess from the new ward and would flatter the result.
    test = [p for p in points if p[6] % 2 == 1 and p[0] in exact_old]

    # house-number ranges per (old, key, new) from training points
    nums = defaultdict(lambda: defaultdict(list))
    for o, n, key, _, _, num, _ in train:
        nums[(o, key)][n].append(num)

    out: dict[str, dict] = {}
    n_ranges = 0
    for (o, key), per in length.items():
        total = sum(per.values())
        shares = sorted(((n, v / total) for n, v in per.items() if v / total >= MIN_SHARE), key=lambda x: -x[1])
        if not shares:
            continue
        entry = [[n, round(s, 2)] for n, s in shares]
        if len(shares) > 1 and shares[0][1] < DECIDED and (o, key) in nums:
            # Ranges only where they don't overlap; otherwise house numbers can't decide.
            rng = {n: (min(v), max(v)) for n, v in nums[(o, key)].items() if len(v) >= 2}
            spans = sorted(rng.items(), key=lambda x: x[1][0])
            if len(spans) > 1 and all(a[1][1] < b[1][0] for a, b in zip(spans, spans[1:])):
                for e in entry:
                    if e[0] in rng:
                        e.extend(rng[e[0]])
                        n_ranges += 1
        out.setdefault(o, {})[key] = entry

    meta = {
        "source": "© OpenStreetMap contributors, https://www.openstreetmap.org/copyright",
        "license": "ODbL-1.0",
        "extracts": [Path(old_pbf).name, Path(new_pbf).name],
        "splitWards": len(split),
        "indexedWards": len(out),
        "wardsWithLegacyGeometry": len(exact_old),
    }
    (ROOT / "data" / "streets.json").write_text(
        json.dumps({"meta": meta, "wards": {k: dict(sorted(v.items())) for k, v in sorted(out.items())}},
                   ensure_ascii=False, separators=(",", ":")))
    log(f"streets.json: {len(out)}/{len(split)} split wards, {sum(len(v) for v in out.values())} streets, "
        f"{n_ranges} house-number ranges")

    random.seed(2025)
    sample = random.sample(test, min(EVAL_SAMPLE, len(test)))
    ev = [{"oldWard": o, "street": f"{raw_num} {raw_street}", "expected": n} for o, n, _, raw_street, raw_num, _, _ in sample]
    (ROOT / "test" / "fixtures").mkdir(parents=True, exist_ok=True)
    (ROOT / "test" / "fixtures" / "osm-eval.json").write_text(json.dumps(
        {"meta": {**meta, "note": "Held-out OSM address points (odd OSM ids) inside split legacy wards that have a pre-reform boundary in OSM."},
         "cases": ev}, ensure_ascii=False, indent=0))
    log(f"osm-eval.json: {len(ev)} held-out cases (from {len(test)})")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
