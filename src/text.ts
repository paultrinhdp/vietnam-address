/** Remove Vietnamese diacritics, lowercase, and map đ → d. */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

export interface Token {
  /** Folded token text, e.g. "phuong", "12", "cau". */
  t: string;
  /** Offsets of the token in the original string. */
  start: number;
  end: number;
  /** Index of the comma-separated segment the token belongs to. */
  seg: number;
}

// Glued forms people type: "Q1", "P12", "F12", "Q.1" (the dot is handled as a separator).
const GLUED = /^(q|p|f|h|x|tx|tp|tt)(\d+)$/;
// "tphcm", "tpHCM", "tp.hcm" -> tp + hcm
const GLUED_TP = /^(tp)([a-z]{2,})$/;

/** Split an address into folded word tokens, keeping original offsets. */
export function tokenize(input: string): Token[] {
  const out: Token[] = [];
  const re = /[\p{L}\p{N}]+|[,;\n|]/gu;
  let seg = 0;
  for (let m = re.exec(input); m; m = re.exec(input)) {
    const raw = m[0];
    if (/^[,;\n|]$/.test(raw)) {
      seg++;
      continue;
    }
    const start = m.index;
    const end = start + raw.length;
    const f = fold(raw);
    const g = GLUED.exec(f) ?? GLUED_TP.exec(f);
    if (g) {
      const cut = start + g[1]!.length;
      out.push({ t: g[1] === "f" ? "p" : g[1]!, start, end: cut, seg });
      out.push({ t: normNum(g[2]!), start: cut, end, seg });
    } else {
      out.push({ t: normNum(f), start, end, seg });
    }
  }
  return out;
}

function normNum(t: string): string {
  return /^\d+$/.test(t) ? String(Number(t)) : t;
}

/** Folded, number-normalized token list for a name. */
export function keyOf(name: string): string[] {
  return tokenize(name).map((x) => x.t);
}
