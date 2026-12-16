// Transformação reprodutível dos dados brutos da edição de 2026-12-16.
// Uso: node tools/prepare-2026-12-16.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: lines, dumbbell, columns — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const sum = (a) => a.reduce((p, q) => p + q, 0);
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
  const dir = path.join(OUT, id);
  fs.mkdirSync(path.join(dir, "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data, null, 1));
  for (const f of rawFiles) fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
}
const rawFiles = (dir) => fs.readdirSync(path.join(RAW, dir)).map((f) => path.join(RAW, dir, f));
function parseCSV(text, sep = ",") {
  const lines = text.replace(/^﻿/, "").trim().split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"' && cur === "") q = true; else if (c === sep) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
  const h = split(lines[0]);
  return lines.slice(1).map((l) => { const r = split(l); return Object.fromEntries(h.map((k, i) => [k, r[i]])); });
}
function jsonstat(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const strides = []; let s = 1;
  for (let i = d.id.length - 1; i >= 0; i--) { strides[i] = s; s *= d.size[i]; }
  const key = (c) => {
    let k = 0;
    d.id.forEach((dim, i) => {
      const idx = d.dimension[dim].category.index;
      const code = c[dim] ?? (d.size[i] === 1 ? Object.keys(idx)[0] : undefined);
      if (code === undefined || idx[code] === undefined) throw new Error(`dimensão ${dim}: código ${code} em falta`);
      k += idx[code] * strides[i];
    });
    return String(k);
  };
  const get = (c) => { const v = d.value[key(c)]; return v == null ? null : v; };
  const flag = (c) => (d.status || {})[key(c)] || null;
  return { d, get, flag, updated: d.updated };
}
const SUMMARY = {};
const pt1 = (x) => String(x).replace(".", ",");
const MES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
const DAY = 86400000;
const median = (arr) => { const a = [...arr].sort((p, q) => p - q); const n = a.length; return n === 0 ? null : n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
const EU27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT", "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"];
const NOMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia", EU27_2020: "UE" };

// 1. Empresas que usam IA (10 ou mais pessoas), Eurostat isoc_e_aits, NACE Rev. 2.1, 2021–2026
{
  const J = jsonstat(path.join(RAW, "ia-empresas-2026", "eurostat_isoc_e_aits_2026-12-16.json"));
  const YRS = [2021, 2023, 2024, 2025, 2026];
  const v = (g, y, size = "GE10", tech = "ANY") => J.get({ sizeclas: size, ai_tech: tech, unit: "PC_ENT", geo: g, time: String(y) });
  const fl = (g, y) => J.flag({ sizeclas: "GE10", ai_tech: "ANY", unit: "PC_ENT", geo: g, time: String(y) });
  const complete = ["PT", "EU27_2020", "ES", "DK", "NL", "FI"].every((g) => YRS.every((y) => v(g, y) != null));
  const rank26 = EU27.filter((g) => v(g, 2026) != null).sort((p, q) => v(q, 2026) - v(p, 2026));
  const below26 = EU27.filter((g) => v(g, 2026) < v("PT", 2026));
  const ch = EU27.map((g) => ({ g, d: r1(v(g, 2026) - v(g, 2025)) })).sort((p, q) => q.d - p.d);
  const s = { updated: J.updated, complete, n26: rank26.length,
    pt21: v("PT", 2021), pt23: v("PT", 2023), pt24: v("PT", 2024), pt25: v("PT", 2025), pt26: v("PT", 2026),
    eu21: v("EU27_2020", 2021), eu23: v("EU27_2020", 2023), eu24: v("EU27_2020", 2024), eu25: v("EU27_2020", 2025), eu26: v("EU27_2020", 2026),
    gap21: r1(v("EU27_2020", 2021) - v("PT", 2021)), gap25: r1(v("EU27_2020", 2025) - v("PT", 2025)), gap26: r1(v("EU27_2020", 2026) - v("PT", 2026)),
    dPT: r1(v("PT", 2026) - v("PT", 2025)), dEU: r1(v("EU27_2020", 2026) - v("EU27_2020", 2025)),
    ptRank26: rank26.indexOf("PT") + 1, below26: below26.join(","), top26: rank26.slice(0, 3).map((g) => `${g}:${v(g, 2026)}`).join(","),
    es25: v("ES", 2025), es26: v("ES", 2026), dk26: v("DK", 2026), nl26: v("NL", 2026), fi26: v("FI", 2026), pl26: v("PL", 2026), ro26: v("RO", 2026), el26: v("EL", 2026),
    ptRankChange: ch.findIndex((q) => q.g === "PT") + 1, minChange: `${ch.at(-1).g}:${ch.at(-1).d}`,
    ptBig26: v("PT", 2026, "GE250"), euBig26: v("EU27_2020", 2026, "GE250"), ptSmall26: v("PT", 2026, "10-49"), euSmall26: v("EU27_2020", 2026, "10-49"),
    ptBig25: v("PT", 2025, "GE250"), euBig25: v("EU27_2020", 2025, "GE250"),
    ptNLG26: v("PT", 2026, "GE10", "NLG"), euNLG26: v("EU27_2020", 2026, "GE10", "NLG"), ptTM26: v("PT", 2026, "GE10", "TM"), euTM26: v("EU27_2020", 2026, "GE10", "TM"),
    flagsPT: YRS.map((y) => fl("PT", y)).filter(Boolean).join(","), flagsEU: YRS.map((y) => fl("EU27_2020", y)).filter(Boolean).join(","), nlFlag25: fl("NL", 2025) };
  assert(complete && s.n26 === 27, "ia: séries completas 2021–2026 para PT, UE, ES, DK, NL, FI; 27 Estados-membros com 2026");
  assert(s.eu26 === 32.5 && s.eu25 === 19.9 && s.pt26 === 19.6 && s.pt25 === 11.5, "ia: UE 19,9% (2025) → 32,5% (2026); Portugal 11,5% → 19,6%");
  assert(s.pt21 === 7.2 && s.eu21 === 7.6 && s.gap21 === 0.4 && s.gap25 === 8.4 && s.gap26 === 12.9, "ia: diferença UE–Portugal 0,4 (2021), 8,4 (2025), 12,9 pontos (2026)");
  assert(s.dEU === 12.6 && s.dPT === 8.1 && s.ptRankChange === 24, "ia: subida de 2025 para 2026: UE +12,6, Portugal +8,1 (4.º menor avanço entre 27)");
  assert(s.ptRank26 === 21 && s.below26 === "BG,EL,LV,HU,PL,RO", "ia: Portugal 21.º de 27 em 2026");
  assert(s.dk26 === 58.8 && s.nl26 === 58.8 && s.es26 === 33, "ia: Dinamarca e Países Baixos 58,8%; Espanha 33,0%");
  assert(s.ptSmall26 === 16.3 && s.euSmall26 === 28.8 && s.ptBig26 === 65.5 && s.euBig26 === 70.8, "ia: 10–49 pessoas 16,3% vs 28,8%; 250 ou mais 65,5% vs 70,8%");
  assert(s.flagsPT === "" && s.flagsEU === "" && s.nlFlag25 === "b", "ia: sem marcas para Portugal e UE; quebra nos Países Baixos em 2025");
  console.log("IA", JSON.stringify(s));
  SUMMARY.ia = s;
  write("ia-empresas-ue-2021-2026", {
    rows: YRS.map((y) => ({ x: y, pt: v("PT", y), eu: v("EU27_2020", y), es: v("ES", y), dk: v("DK", y), pl: v("PL", y) })),
    config: { x: { min: 2021, max: 2026, ticks: [2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Ano" },
      y: { label: "Empresas que usam IA (% das empresas)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 60, linTicks: [0, 10, 20, 30, 40, 50, 60] },
      series: [{ key: "pt", label: "Portugal", short: "PT", color: "--accent", width: 3 }, { key: "eu", label: "UE", short: "UE", color: "--ink", width: 2, dash: true },
        { key: "dk", label: "Dinamarca", short: "DK", color: "--accent-2", width: 1.6 }, { key: "es", label: "Espanha", short: "ES", color: "--ink-3", width: 1.6 }, { key: "pl", label: "Polónia", short: "PL", color: "--ink-3", width: 1.2, dash: true }],
      dots: true, labelMargin: [62, 96], shortEndLabels: false,
      refLine: { value: v("EU27_2020", 2025), label: `UE em 2025: ${pt1(v("EU27_2020", 2025))}%`, short: `UE 2025`, at: 2024.4 },
      howToRead: "Cada linha mostra a percentagem de empresas com 10 ou mais pessoas ao serviço que usam pelo menos uma tecnologia de inteligência artificial, como análise de texto, geração de texto ou imagem, reconhecimento de imagem ou aprendizagem automática. O inquérito não perguntou sobre IA em 2022: a linha liga 2021 a 2023. A linha horizontal fina marca o valor da UE em 2025." },
    summary: s,
  }, rawFiles("ia-empresas-2026"));
}

// 2. Taxa tarifária efetiva dos EUA: direitos aduaneiros ÷ importações de bens (BEA, via FRED), trimestral desde 1959
{
  const rd = (f) => Object.fromEntries(parseCSV(fs.readFileSync(path.join(RAW, "tarifas-eua", f), "utf8")).map((q) => [q.observation_date, +Object.values(q)[1]]));
  const D = rd("fred_B235RC1Q027SBEA_2026-12-16.csv"), M = rd("fred_A255RC1Q027SBEA_2026-12-16.csv");
  const keys = Object.keys(D).filter((k) => M[k] != null).sort();
  const Q = (k) => Math.floor((+k.slice(5, 7) - 1) / 3) + 1;
  const rows = keys.map((k) => ({ x: +k.slice(0, 4) + (Q(k) - 1) / 4, label: `${Q(k)}.º trim. ${k.slice(0, 4)}`, k, rate: r2((D[k] / M[k]) * 100), duties: D[k], imports: M[k] }));
  const at = (k) => rows.find((q) => q.k === k);
  const peak = rows.reduce((b, q) => (q.rate > b.rate ? q : b), rows[0]);
  const before25 = rows.filter((q) => q.k < "2025-01-01");
  const maxBefore = before25.reduce((b, q) => (q.rate > b.rate ? q : b), before25[0]);
  const lastQ = rows.at(-1);
  const sinceLast = rows.filter((q) => q.k < "2025-01-01" && q.rate >= lastQ.rate).map((q) => q.k).at(-1);
  const annual = (y) => { const a = rows.filter((q) => q.k.startsWith(String(y))); return a.length === 4 ? r2((sum(a.map((q) => q.duties)) / sum(a.map((q) => q.imports))) * 100) : null; };
  const s = { first: rows[0].k, last: lastQ.k, n: rows.length, q4_24: at("2024-10-01").rate, q1_25: at("2025-01-01").rate, q2_25: at("2025-04-01").rate, q3_25: at("2025-07-01").rate, q4_25: at("2025-10-01").rate,
    q1_26: at("2026-01-01").rate, q2_26: at("2026-04-01").rate, q3_26: lastQ.rate, peak: `${peak.k}:${peak.rate}`, maxBefore: `${maxBefore.k}:${maxBefore.rate}`, lastAtLeastQ3_26: sinceLast,
    y2024: annual(2024), y2023: annual(2023), y1960: annual(1960), y1971: annual(1971), y2000: annual(2000),
    dutQ4_25: D["2025-10-01"], dutQ3_26: D["2026-07-01"], impQ4_25: M["2025-10-01"], impQ3_26: M["2026-07-01"], dutQ4_24: D["2024-10-01"],
    dutDrop: Math.round((1 - D["2026-07-01"] / D["2025-10-01"]) * 100), impRise: Math.round((M["2026-07-01"] / M["2025-10-01"] - 1) * 100), ratio26to24: r1(lastQ.rate / at("2024-10-01").rate) };
  assert(s.first === "1959-01-01" && s.last === "2026-07-01", "tarifas: série trimestral do 1.º trim. 1959 ao 3.º trim. 2026");
  assert(s.q4_24 === 2.68 && s.q4_25 === 11.3 && s.q3_26 === 6.86, "tarifas: 2,7% (4.º trim. 2024), 11,3% (4.º trim. 2025), 6,9% (3.º trim. 2026)");
  assert(s.peak === "2025-10-01:11.3" && s.maxBefore === "1971-10-01:8.67", "tarifas: máximo da série no 4.º trim. 2025; máximo anterior 8,7% no 4.º trim. 1971");
  assert(s.q1_26 > s.q2_26 && s.q2_26 > s.q3_26 && s.q4_25 > s.q1_26, "tarifas: desceu nos três trimestres de 2026");
  assert(s.lastAtLeastQ3_26 === "1975-10-01", "tarifas: nenhum trimestre de 1976 a 2024 com taxa ≥ 6,86%");
  assert(s.ratio26to24 === 2.6 && s.dutDrop === 25 && s.impRise === 24, "tarifas: 2,6 vezes o 4.º trim. 2024; direitos −25% e importações +24% entre o 4.º trim. 2025 e o 3.º trim. 2026");
  console.log("TARIFAS", JSON.stringify(s));
  SUMMARY.tarifas = s;
  const ticks = [1960, 1970, 1980, 1990, 2000, 2010, 2026];
  write("tarifa-efetiva-eua-1959-2026", {
    rows: rows.map(({ x, label, rate, duties, imports }) => ({ x, label, rate, duties, imports })),
    config: { x: { min: 1959, max: 2026.75, ticks, tableLabel: "Trimestre" },
      y: { label: "Direitos aduaneiros ÷ importações de bens (%)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 12, linTicks: [0, 2, 4, 6, 8, 10, 12] },
      series: [{ key: "rate", label: "Taxa tarifária efetiva", short: "Taxa", color: "--accent-2", width: 2.4 }],
      dots: false, labelMargin: [40, 40], shortEndLabels: false,
      shade: [{ from: 2025.0, to: 2026.5, exact: true, label: "2025–26", short: "2025–26" }],
      annotations: [{ x: 2025.75, key: "rate", text: `4.º trim. 2025: ${pt1(at("2025-10-01").rate.toFixed(1))}%`, short: `${pt1(at("2025-10-01").rate.toFixed(1))}%`, anchor: "end", dx: -8, dy: -4 },
        { x: 2026.5, key: "rate", text: `3.º trim. 2026: ${pt1(lastQ.rate.toFixed(1))}%`, short: `${pt1(lastQ.rate.toFixed(1))}%`, anchor: "end", dx: -10, dy: 18 },
        { x: 1971.75, key: "rate", text: "1971: sobretaxa de Nixon", short: "1971", anchor: "start", dx: 6, dy: -6 }],
      howToRead: "A linha divide, em cada trimestre, os direitos aduaneiros cobrados pelo governo federal dos EUA pelo valor dos bens importados. É uma taxa média efetiva: não é a tarifa anunciada, mas o que se pagou de facto, depois de isenções, acordos e mudanças nas compras. A faixa sombreada marca o período das novas tarifas." },
    summary: s,
  }, rawFiles("tarifas-eua"));
}

// 3. Automóveis de passageiros com mais de 20 anos, Eurostat road_eqs_carage, 2015 → 2025
{
  const J = jsonstat(path.join(RAW, "carros-idade", "eurostat_road_eqs_carage_2026-12-16.json"));
  const v = (g, y, a) => J.get({ unit: "NR", age: a, geo: g, time: String(y) });
  const sh = (g, y) => { const t = v(g, y, "TOTAL"), o = v(g, y, "Y_GT20"); return t && o != null ? (o / t) * 100 : null; };
  const sh10 = (g, y) => { const t = v(g, y, "TOTAL"), o = v(g, y, "Y_GT20"), o2 = v(g, y, "Y10-20"); return t && o != null && o2 != null ? ((o + o2) / t) * 100 : null; };
  const sumOK = (g, y) => { const parts = ["Y_LT2", "Y2-5", "Y5-10", "Y10-20", "Y_GT20"].map((a) => v(g, y, a)); return parts.every((p) => p != null) && Math.abs(sum(parts) - v(g, y, "TOTAL")) / v(g, y, "TOTAL") < 0.005; };
  // países da UE com as cinco classes a somar o total em 2015 e em 2025; excluídos: França (quebra em 2025) e Chéquia (zero em 2015)
  const EXCL = { FR: "valor de 2025 incoerente com a série (12,4% em 2024, 8,7% em 2025)", CZ: "classe de mais de 20 anos com zero em 2015" };
  const geos = EU27.filter((g) => !EXCL[g] && sumOK(g, 2015) && sumOK(g, 2025));
  const rows = geos.map((g) => ({ label: NOMES[g], geo: g, highlight: g === "PT", a: r1(sh(g, 2015)), c: r1(sh(g, 2020)), b: r1(sh(g, 2025)) }));
  const byB = [...rows].sort((p, q) => q.b - p.b), byDelta = [...rows].sort((p, q) => (q.b - q.a) - (p.b - p.a));
  const ptYears = []; for (let y = 2013; y <= 2025; y++) ptYears.push(y);
  const s = { n: rows.length, geos: geos.join(","), missing: EU27.filter((g) => !geos.includes(g)).join(","),
    pt13: r1(sh("PT", 2013)), pt15: r1(sh("PT", 2015)), pt20: r1(sh("PT", 2020)), pt25: r1(sh("PT", 2025)), ptOld25: v("PT", 2025, "Y_GT20"), ptOld15: v("PT", 2015, "Y_GT20"), ptOld13: v("PT", 2013, "Y_GT20"), ptTot25: v("PT", 2025, "TOTAL"), ptTot15: v("PT", 2015, "TOTAL"),
    pt10_15: r1(sh10("PT", 2015)), pt10_25: r1(sh10("PT", 2025)), ptNew25: r1((v("PT", 2025, "Y_LT2") / v("PT", 2025, "TOTAL")) * 100), ptNew15: r1((v("PT", 2015, "Y_LT2") / v("PT", 2015, "TOTAL")) * 100),
    ptRankB: byB.findIndex((q) => q.geo === "PT") + 1, ptRankDelta: byDelta.findIndex((q) => q.geo === "PT") + 1, top3: byB.slice(0, 3).map((q) => `${q.geo}:${q.b}`).join(","), topDelta: byDelta.slice(0, 3).map((q) => `${q.geo}:${r1(q.b - q.a)}`).join(","),
    ptDelta: r1(sh("PT", 2025) - sh("PT", 2015)), es15: r1(sh("ES", 2015)), es25: r1(sh("ES", 2025)), de25: r1(sh("DE", 2025)), de15: r1(sh("DE", 2015)), lu25: r1(sh("LU", 2025)), pl25: r1(sh("PL", 2025)), ro25: r1(sh("RO", 2025)),
    medianB: r1(median(rows.map((q) => q.b))), oldGrowthPct: Math.round((v("PT", 2025, "Y_GT20") / v("PT", 2015, "Y_GT20") - 1) * 100), totGrowthPct: Math.round((v("PT", 2025, "TOTAL") / v("PT", 2015, "TOTAL") - 1) * 100),
    ptSeries: ptYears.map((y) => `${y}:${r1(sh("PT", y))}`).join(","), flags: rows.flatMap((q) => [2015, 2020, 2025].flatMap((y) => ["TOTAL", "Y_GT20"].map((a) => J.flag({ unit: "NR", age: a, geo: q.geo, time: String(y) })))).filter(Boolean).length, updated: J.updated };
  assert(s.n === 19 && s.missing === "BG,CZ,IE,EL,FR,IT,RO,SK", "carros: 19 países com classes completas em 2015 e 2025");
  assert(s.pt15 === 15 && s.pt25 === 29.3 && s.ptOld25 === 1854672 && s.ptOld15 === 707336 && s.ptTot25 === 6335516, "carros: Portugal 707 mil (15,0%) em 2015 e 1,85 milhões de 6,34 milhões (29,3%) em 2025");
  assert(s.oldGrowthPct === 162 && s.totGrowthPct === 34, "carros: mais de 20 anos +162%, parque +34%");
  assert(s.ptRankDelta === 3 && s.topDelta.startsWith("HU:") && s.topDelta.split(",")[1].startsWith("FI:"), "carros: terceira maior subida, depois da Hungria e da Finlândia");
  assert(s.ptRankB === 6 && s.top3.startsWith("FI:36.3") && s.de25 === 10.7, "carros: Portugal 6.º; Finlândia 36,3%; Alemanha 10,7%");
  assert(s.pt10_15 === 63.2 && s.pt10_25 === 60.2 && s.ptNew25 === 10.3 && s.ptNew15 === 6.7, "carros: mais de dez anos 63% → 60%; menos de dois anos 6,7% → 10,3%");
  assert(s.ptSeries.includes("2024:28.6"), "carros: 28,6% em 2024 (antes da quebra de série)");
  console.log("CARROS", JSON.stringify(s));
  SUMMARY.carros = s;
  write("carros-mais-20-anos-ue-2015-2025", {
    rows: rows.map(({ label, highlight, a, b, c }) => ({ label, highlight, a, b, c })),
    config: { aLabel: "2015", bLabel: "2025", cLabel: "2020", unit: "%", decimals: 1, domain: [0, 40], itemLabel: "país", tableHeader: "País", labelWidth: 100, labelWidthNarrow: 80,
      sorts: [["b", "Em 2025"], ["delta", "Subida desde 2015 (pontos)"]],
      howToRead: "Cada linha é um país: a percentagem dos automóveis de passageiros registados com mais de 20 anos, a 31 de dezembro. O ponto cinzento é 2015, o anel 2020 e o ponto azul 2025. Portugal está a terracota. Por omissão, os países estão ordenados pelo valor de 2025; o outro botão ordena pela subida desde 2015, em pontos percentuais." },
    summary: s,
  }, rawFiles("carros-idade"));
}

// 4. Espera entre o artigo premiado e o Nobel (física, química, medicina), Li, Yin, Fortunato e Wang (2019), 1901–2016
{
  const text = fs.readFileSync(path.join(RAW, "nobel-espera", "dataverse_DVN-6NJ5RN_prize-winning-paper-record_2026-12-16.csv"), "utf8");
  const R = parseCSV(text);
  const by = new Map();
  for (const q of R) {
    const k = `${q.Field}|${q["Laureate ID"]}|${q["Prize year"]}`;
    const py = +q["Pub year"];
    const o = by.get(k) || { field: q.Field, id: q["Laureate ID"], prize: +q["Prize year"], pub: Infinity, papers: 0 };
    o.pub = Math.min(o.pub, py); o.papers++; by.set(k, o);
  }
  const all = [...by.values()];
  const bad = all.filter((o) => !(o.pub > 1800) || o.prize - o.pub < 0);
  const L = all.filter((o) => !bad.includes(o)).map((o) => ({ ...o, lag: o.prize - o.pub }));
  const FIELDS = { Physics: "phys", Chemistry: "chem", Medicine: "med" };
  const decades = []; for (let d = 1900; d <= 2010; d += 10) decades.push(d);
  const grp = (d, f) => L.filter((o) => o.prize >= d && o.prize < d + 10 && (!f || o.field === f));
  const rows = decades.map((d) => {
    const g = grp(d);
    const row = { cat: d === 2010 ? "2010–16" : `${d}s`.replace("s", "–" + String(d + 9).slice(2)), n: g.length, med: median(g.map((o) => o.lag)), p20: r1((g.filter((o) => o.lag >= 20).length / g.length) * 100), p5: r1((g.filter((o) => o.lag < 10).length / g.length) * 100) };
    for (const [f, k] of Object.entries(FIELDS)) { const gf = grp(d, f); row[`med_${k}`] = gf.length ? median(gf.map((o) => o.lag)) : null; row[`n_${k}`] = gf.length; }
    row.alt = false; return row;
  });
  const pre40 = L.filter((o) => o.prize < 1940), post2000 = L.filter((o) => o.prize >= 2000);
  const longest = [...L].sort((p, q) => q.lag - p.lag).slice(0, 3);
  const s = { records: R.length, laureatePrizes: all.length, bad: bad.length, badIds: bad.map((o) => `${o.id}:${o.prize}:${o.pub}`).join(","), used: L.length, first: Math.min(...L.map((o) => o.prize)), last: Math.max(...L.map((o) => o.prize)),
    medPre40: median(pre40.map((o) => o.lag)), nPre40: pre40.length, medPost2000: median(post2000.map((o) => o.lag)), nPost2000: post2000.length,
    p20pre40: r1((pre40.filter((o) => o.lag >= 20).length / pre40.length) * 100), p20post2000: r1((post2000.filter((o) => o.lag >= 20).length / post2000.length) * 100),
    p10pre40: r1((pre40.filter((o) => o.lag < 10).length / pre40.length) * 100), p10post2000: r1((post2000.filter((o) => o.lag < 10).length / post2000.length) * 100),
    medPhysPost2000: median(post2000.filter((o) => o.field === "Physics").map((o) => o.lag)), medChemPost2000: median(post2000.filter((o) => o.field === "Chemistry").map((o) => o.lag)), medMedPost2000: median(post2000.filter((o) => o.field === "Medicine").map((o) => o.lag)),
    medPhysPre40: median(pre40.filter((o) => o.field === "Physics").map((o) => o.lag)), medChemPre40: median(pre40.filter((o) => o.field === "Chemistry").map((o) => o.lag)), medMedPre40: median(pre40.filter((o) => o.field === "Medicine").map((o) => o.lag)),
    longest: longest.map((o) => `${o.field}:${o.id}:${o.prize}:${o.lag}`).join(","), byDecade: rows.map((q) => `${q.cat}:n${q.n}:med${q.med}:p20 ${q.p20}`).join(" | ") };
  assert(s.records === 874 && s.laureatePrizes === 545 && s.bad === 1 && s.used === 544 && s.first === 1902 && s.last === 2016, "nobel: 874 artigos, 545 laureados-prémio, 1 excluído (Wien), 544 usados, 1902–2016");
  assert(s.medPre40 === 8 && s.medPost2000 === 24, "nobel: espera mediana 8 anos antes de 1940 e 24 de 2000 a 2016");
  assert(s.p10pre40 === 60.7 && s.p10post2000 === 13.1 && s.p20pre40 === 10.7 && s.p20post2000 === 64.6, "nobel: menos de 10 anos 61% → 13%; 20 ou mais 11% → 65%");
  assert(s.medPhysPost2000 === 24 && s.medChemPost2000 === 24 && s.medMedPost2000 === 25 && s.medPhysPre40 === 8 && s.medChemPre40 === 7 && s.medMedPre40 === 8, "nobel: medianas por área (física, química, medicina)");
  assert(rows[0].n === 5 && rows[10].n === 79, "nobel: 5 laureados com dados em 1900–09 e 79 em 2000–09");
  console.log("NOBEL", JSON.stringify(s));
  SUMMARY.nobel = s;
  write("nobel-espera-artigo-premio-1901-2016", {
    rows: rows.map(({ cat, n, med, p20, med_phys, med_chem, med_med, n_phys, n_chem, n_med }) => ({ cat, n, med, p20, med_phys, med_chem, med_med, n_phys, n_chem, n_med })),
    views: [
      { id: "med", label: "Espera mediana", yLabel: "Anos entre o primeiro artigo premiado e o Nobel, mediana por década do prémio (anos)", unit: " anos", decimals: 1, marginLeft: [30, 40], valueLabels: true,
        series: [{ key: "med", label: "Espera mediana (física, química e medicina)", color: "--accent-2" }],
        tipExtra: [{ key: "n", label: "Laureados com dados", suffix: "" }, { key: "med_phys", label: "Física", suffix: " anos" }, { key: "med_chem", label: "Química", suffix: " anos" }, { key: "med_med", label: "Medicina", suffix: " anos" }] },
      { id: "p20", label: "20 anos ou mais", yLabel: "Laureados premiados 20 ou mais anos depois do primeiro artigo premiado, por década do prémio (%)", unit: "%", decimals: 1, marginLeft: [30, 40], valueLabels: true,
        series: [{ key: "p20", label: "Espera de 20 anos ou mais", color: "--accent-2" }],
        tipExtra: [{ key: "n", label: "Laureados com dados", suffix: "" }] }],
    summary: s,
  }, rawFiles("nobel-espera"));
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-16.json"), JSON.stringify(SUMMARY, null, 1));
