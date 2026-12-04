// Transformação reprodutível da peça «fecundidade das gerações de 1950 e 1970» (preparada a 2026-12-04 para a edição seguinte).
// Uso: node tools/prepare-fecundidade-geracoes.mjs
// Lê raw/fecundidade-hfd/* e escreve site/data/datasets/fecundidade-geracoes-1950-1970/data.json; copia os brutos para .../raw/.
// Renderizador genérico: dumbbell (assets/js/charts.js).
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw", "fecundidade-hfd");
const OUT = path.join(ROOT, "site", "data", "datasets");
const ID = "fecundidade-geracoes-1950-1970";

const r2 = (x) => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-9) / 100; // arredondamento ao meio para longe do zero
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const h = lines[0].split(",");
  return lines.slice(1).map((l) => { const r = l.split(","); return Object.fromEntries(h.map((k, i) => [k, r[i]])); });
}
const C = parseCSV(fs.readFileSync(path.join(RAW, "owid_hfd_cohort_total.csv"), "utf8"));
const P = parseCSV(fs.readFileSync(path.join(RAW, "owid_hfd_period_total.csv"), "utf8"));

const PT = {
  Austria: "Áustria", Belgium: "Bélgica", Bulgaria: "Bulgária", Canada: "Canadá", Czechia: "Chéquia", Denmark: "Dinamarca",
  "England and Wales": "Inglaterra e País de Gales", Estonia: "Estónia", Finland: "Finlândia", France: "França", Hungary: "Hungria",
  Iceland: "Islândia", Italy: "Itália", Japan: "Japão", Lithuania: "Lituânia", Netherlands: "Países Baixos", Portugal: "Portugal",
  Scotland: "Escócia", Spain: "Espanha", Sweden: "Suécia", Switzerland: "Suíça", "United States": "Estados Unidos",
};
const SHORT = { "Inglaterra e País de Gales": "Ingl. e P. Gales", "Estados Unidos": "EUA" };
const ccf = (c, y) => { const r = C.find((o) => o.country === c && +o.cohort === y && o.ccf !== ""); return r ? +r.ccf : null; };
const A = 1950, B = 1970, Y0 = 1985, Y1 = 2014; // anos em que a geração de 1970 tinha 15 a 44 anos

const rows = [];
for (const c of [...new Set(C.map((o) => o.country))]) {
  const a = ccf(c, A), b = ccf(c, B);
  if (a == null || b == null) continue;
  const per = P.filter((o) => o.country === c && o.tfr !== "" && +o.year >= Y0 && +o.year <= Y1);
  const min = per.reduce((m, o) => (+o.tfr < +m.tfr ? o : m));
  rows.push({ country: c, label: PT[c], short: SHORT[PT[c]], a, b, c: +min.tfr, cYear: +min.year, nYears: per.length, ...(c === "Portugal" ? { highlight: true } : {}) });
}
const by = Object.fromEntries(rows.map((r) => [r.country, r]));
const d = (k) => r2(by[k].b - by[k].a);
const gap = (k) => r2(by[k].b - by[k].c);

// Cobertura
assert(rows.length === 22 && rows.every((r) => r.label), "22 países com descendência final das gerações de 1950 e de 1970, todos com nome em português");
assert(rows.every((r) => r.nYears === 30), "índice sintético anual em todos os 30 anos de 1985 a 2014, em todos os países");
const notIn = [...new Set(C.map((o) => o.country))].filter((c) => !by[c]);
assert(notIn.length === 14, `14 populações da base ficam de fora por não terem as duas gerações: ${notIn.join(", ")}`);
assert(rows.filter((r) => ["Canada", "Japan", "United States"].includes(r.country)).length === 3 && rows.length - 3 === 19, "19 populações europeias (Inglaterra e País de Gales e Escócia em separado) e 3 fora da Europa (Canadá, Japão, EUA)");

// Números do título, da conclusão e do texto
assert(by.Spain.a === 2.151 && by.Spain.b === 1.476 && d("Spain") === -0.68, "Espanha: 2,15 (1950) → 1,48 (1970), −0,68 filhos por mulher");
assert(by.Sweden.a === 2.009 && by.Sweden.b === 1.999 && d("Sweden") === -0.01, "Suécia: 2,01 → 2,00, −0,01");
assert(by.Japan.a === 1.971 && by.Japan.b === 1.47 && d("Japan") === -0.5, "Japão: 1,97 → 1,47, −0,50");
assert(by.Italy.a === 1.92 && by.Italy.b === 1.487 && d("Italy") === -0.43, "Itália: 1,92 → 1,49, −0,43");
assert(by.Portugal.a === 2.093 && by.Portugal.b === 1.692 && d("Portugal") === -0.4, "Portugal: 2,09 → 1,69, −0,40");
assert(by.France.b === 2.005 && by.Denmark.b === 1.971 && by["United States"].b === 2.137 && by.Iceland.b === 2.286, "geração de 1970: França 2,01; Dinamarca 1,97; EUA 2,14; Islândia 2,29");
const sorted = [...rows].sort((p, q) => (p.b - p.a) - (q.b - q.a));
assert(sorted.slice(0, 5).map((r) => r.country).join(",") === "Spain,Japan,Italy,Iceland,Portugal", "maiores quedas: Espanha, Japão, Itália, Islândia, Portugal (5.º)");
assert(rows.filter((r) => r.b < r.a).length === 19 && rows.filter((r) => r.b > r.a).map((r) => r.country).sort().join(",") === "Denmark,Finland,United States", "19 quedas; sobem Dinamarca, Finlândia e EUA");
assert(rows.filter((r) => r.b - r.a > -0.15).length === 11, "11 países com variação inferior a 0,15 filhos (em valor absoluto ou subida)");
const ranked = [...rows].sort((p, q) => p.b - q.b);
assert(ranked.slice(0, 3).map((r) => r.country).join(",") === "Japan,Spain,Italy" && r2(ranked[0].b) === 1.47 && r2(ranked[2].b) === 1.49, "geração de 1970 mais baixa: Japão 1,47, Espanha 1,48, Itália 1,49");
assert(rows.filter((r) => r.b >= 2.1).map((r) => r.country).sort().join(",") === "Iceland,United States", "só a Islândia e os EUA com a geração de 1970 acima de 2,1");
assert(rows.filter((r) => r.a >= 2.1).length === 4, "4 países (Islândia, Espanha, França, Chéquia) com a geração de 1950 em 2,1 ou mais");

// Mínimo anual (adiamento)
assert(by.Czechia.c === 1.139 && by.Czechia.cYear === 1999 && by.Czechia.b === 1.881 && gap("Czechia") === 0.74, "Chéquia: mínimo anual 1,14 (1999); geração de 1970 1,88; diferença 0,74");
assert(by.Spain.c === 1.124 && by.Spain.cYear === 1998 && gap("Spain") === 0.35, "Espanha: mínimo anual 1,12 (1998); diferença 0,35");
assert(by.Portugal.c === 1.213 && by.Portugal.cYear === 2013 && gap("Portugal") === 0.48, "Portugal: mínimo anual 1,21 (2013); diferença 0,48");
assert(by.Bulgaria.c === 1.122 && by.Bulgaria.cYear === 1997 && by.Bulgaria.b === 1.682, "Bulgária: mínimo 1,12 (1997); geração de 1970 1,68");
assert(by.Hungary.c === 1.25 && gap("Hungary") === 0.62 && by.Estonia.c === 1.272 && gap("Estonia") === 0.6, "Hungria 1,25 → 1,87 (+0,62); Estónia 1,27 → 1,87 (+0,60)");
assert(rows.every((r) => r.c < r.b), "em todos os países, o mínimo anual de 1985–2014 fica abaixo da descendência da geração de 1970");
assert(rows.filter((r) => r.b - r.c >= 0.5).map((r) => r.country).sort().join(",") === "Bulgaria,Czechia,Denmark,Estonia,Hungary,Lithuania", "6 países com o mínimo anual 0,5 filhos ou mais abaixo da geração de 1970: Bulgária, Chéquia, Dinamarca, Estónia, Hungria, Lituânia");
assert(Math.min(...rows.map((r) => r.b - r.c)) > 0.2 && r2(Math.min(...rows.map((r) => r.b - r.c))) === 0.21, "diferença mínima 0,21 (Japão)");

const summary = {
  countries: rows.length, spainDrop: d("Spain"), swedenDrop: d("Sweden"), ptA: by.Portugal.a, ptB: by.Portugal.b, ptMin: by.Portugal.c, ptMinYear: by.Portugal.cYear,
  czB: by.Czechia.b, czMin: by.Czechia.c, czMinYear: by.Czechia.cYear,
};
const data = {
  config: {
    aLabel: "Geração de 1950", bLabel: "Geração de 1970", cLabel: "Mínimo anual 1985–2014", unit: "", decimals: 2, domain: [1, 2.8],
    ref: 2.1, refLabel: "Substituição: 2,1", itemLabel: "país", labelWidth: 170, labelWidthNarrow: 96,
    sorts: [["b", "Geração de 1970"], ["delta", "Variação desde 1950"]],
    howToRead: "Cada linha é um país: filhos por mulher que as mulheres nascidas em 1950 (ponto cinzento) e em 1970 (ponto azul) tiveram ao longo da vida. O círculo vazio é o valor mais baixo do índice sintético anual entre 1985 e 2014, os anos em que a geração de 1970 tinha entre 15 e 44 anos. Portugal está a terracota; a linha tracejada marca 2,1 filhos.",
  },
  summary,
  rows: rows.map(({ country, nYears, cYear, ...r }) => ({ ...r, note: `Mínimo anual em ${cYear}` })).sort((p, q) => q.b - p.b),
};
if (!process.exitCode) {
  const dir = path.join(OUT, ID);
  fs.mkdirSync(path.join(dir, "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data, null, 1));
  for (const f of fs.readdirSync(RAW)) fs.copyFileSync(path.join(RAW, f), path.join(dir, "raw", f));
  console.log("escrito:", path.relative(ROOT, dir));
}
