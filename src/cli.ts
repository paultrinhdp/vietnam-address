#!/usr/bin/env node
import { createInterface } from "node:readline";
import { convertAddress, type ConvertResult } from "./index.js";

const HELP = `diachi-moi — đổi địa chỉ cũ (63 tỉnh, 3 cấp) sang địa chỉ mới (34 tỉnh, 2 cấp)

Cách dùng:
  diachi-moi "117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội"
  cat danh-sach.txt | diachi-moi            # mỗi dòng một địa chỉ, in ra TSV
  diachi-moi --json "..."                   # in kết quả đầy đủ dạng JSON
`;

const args = process.argv.slice(2);
const json = args.includes("--json");
const rest = args.filter((a) => !a.startsWith("--"));

if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(HELP);
} else if (rest.length) {
  for (const a of rest) print(convertAddress(a));
} else if (!process.stdin.isTTY) {
  const rl = createInterface({ input: process.stdin });
  if (!json) process.stdout.write("input\tstatus\tnew_address\tcandidates\n");
  for await (const line of rl) if (line.trim()) print(convertAddress(line.trim()), true);
} else {
  process.stdout.write(HELP);
}

function print(r: ConvertResult, tsv = false) {
  if (json) {
    const { parsed, ...rest } = r;
    process.stdout.write(JSON.stringify({ ...rest, parsed: { format: parsed.format } }) + "\n");
    return;
  }
  const cands = r.candidates.map((c) => `${c.ward.name} (${Math.round(c.score * 100)}%)`).join("; ");
  if (tsv) {
    process.stdout.write([r.input, r.status, r.address ?? "", cands].join("\t") + "\n");
  } else {
    process.stdout.write(`${r.status}: ${r.address ?? "-"}\n`);
    if (r.status === "ambiguous" || r.status === "resolved_by_street") process.stdout.write(`  ứng viên: ${cands}\n`);
  }
}
