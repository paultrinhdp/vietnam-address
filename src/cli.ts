#!/usr/bin/env node
import { createInterface } from "node:readline";
import { convertAddress, type ConvertResult } from "./index.js";

const HELP = `vietnam-address-2025 — convert pre-2025 Vietnamese addresses (63 provinces, 3 levels)
to the current format (34 provinces, 2 levels)

Usage:
  vietnam-address-2025 "117 Trần Duy Hưng, Phường Trung Hòa, Quận Cầu Giấy, Hà Nội"
  cat addresses.txt | vietnam-address-2025          # one address per line, TSV output
  vietnam-address-2025 --json "..."                 # full result as JSON (one object per line)

Options:
  --json      print the full result as JSON
  -h, --help  show this help
`;

const args = process.argv.slice(2);
const json = args.includes("--json");
const rest = args.filter((a) => !a.startsWith("-"));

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
    if (r.status === "ambiguous" || r.status === "resolved_by_street") process.stdout.write(`  candidates: ${cands}\n`);
  }
}
