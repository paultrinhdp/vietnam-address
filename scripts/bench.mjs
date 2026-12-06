// Accuracy on split legacy wards: vietnam-address-2025 vs vietnam-address-kit.
// Cases: held-out OSM address points (see scripts/build_streets.py), written as legacy addresses.
import { readFileSync } from "node:fs";
import { convertAddressText } from "vietnam-address-kit";
import { convertAddress } from "../dist/src/index.js";
import { oldDistrictByCode, oldProvinceByCode, oldWardByCode } from "../dist/src/data.js";

const WORD = {
  urban_district: "Quận", district: "Huyện", town: "Thị xã", city: "Thành phố", province: "Tỉnh",
};
const WARD_WORD = { ward: "Phường", commune: "Xã", town: "Thị trấn" };
const named = (u, w) => (/^(Quận|Phường) \d+$/.test(u.name) ? u.name : `${w[u.type]} ${u.name}`);

const { meta, cases } = JSON.parse(readFileSync(new URL("../test/fixtures/osm-eval.json", import.meta.url), "utf8"));

const ours= { right: 0, wrong: 0, undecided: 0 };
const kit= { right: 0, wrong: 0, undecided: 0 };
const kitFirst= { right: 0, wrong: 0, undecided: 0 };
const add = (t, got, want) => (got === undefined ? t.undecided++ : got === want ? t.right++ : t.wrong++);

for (const c of cases) {
  const w = oldWardByCode.get(c.oldWard);
  const d = oldDistrictByCode.get(w.districtCode);
  const p = oldProvinceByCode.get(w.provinceCode);
  const text = `${c.street}, ${named(w, WARD_WORD)}, ${named(d, WORD)}, ${p.name}`;

  const r = convertAddress(text);
  add(ours, r.ward?.code, c.expected);

  const k = convertAddressText(text);
  add(kit, k.success ? k.newAddress?.wardCode : undefined, c.expected);
  add(kitFirst, k.newAddress?.wardCode ?? k.candidates?.[0]?.newWardCode, c.expected);
}

const pct = (n) => ((100 * n) / cases.length).toFixed(1).padStart(5) + "%";
const row = (name, t) => `| ${name} | ${pct(t.right)} | ${pct(t.wrong)} | ${pct(t.undecided)} |`;
console.log(`${cases.length} held-out OSM addresses in legacy wards that were split (${meta.extracts.join(" + ")})\n`);
console.log("| | correct | wrong | no answer |\n|---|---:|---:|---:|");
console.log(row("vietnam-address-2025", ours));
console.log(row("vietnam-address-kit", kit));
console.log(row("vietnam-address-kit, first candidate", kitFirst));
