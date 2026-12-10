// Transformação reprodutível dos dados brutos da edição de 2026-12-10.
// Uso: node tools/prepare-2026-12-10.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: columns, lines, dumbbell — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
  const dir = path.join(OUT, id);
  fs.mkdirSync(path.join(dir, "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data, null, 1));
  for (const f of rawFiles) fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
}
const rawFiles = (dir) => fs.readdirSync(path.join(RAW, dir)).map((f) => path.join(RAW, dir, f));
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"' && cur === "") q = true; else if (c === ",") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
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

const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
const EU27 = Object.keys(NAMES);
const r3 = (x) => Math.round(x * 1000) / 1000;
const sum = (a) => a.reduce((p, q) => p + q, 0);
const SUMMARY = {};

const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

// 1. Crianças com menos de 3 anos em cuidados formais (creche), Eurostat ilc_caindformal (EU-SILC), 2005–2025
{
  const J = jsonstat(path.join(RAW, "creche-menores-3", "eurostat_ilc_caindformal_2026-12-10.json"));
  const T = J.d.dimension.time.category.index, has = (t) => T[String(t)] !== undefined;
  const H = (dur, geo, t) => (has(t) ? J.get({ duration: dur, age: "Y_LT3", geo, time: String(t), unit: "PC" }) : null);
  // em creche = 100 − percentagem sem nenhuma hora de cuidados formais (H0)
  const IN = (geo, t) => { const h0 = H("H0", geo, t); return h0 == null ? null : r1(100 - h0); };
  const rows = []; for (let y = 2005; y <= 2025; y++) rows.push({ x: y, pt: IN("PT", y), es: IN("ES", y), eu: IN("EU27_2020", y) });
  const geos = Object.keys(J.d.dimension.geo.category.index).filter((g) => EU27.includes(g));
  const r25 = geos.map((g) => ({ g, v: IN(g, 2025) })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  const ft25 = geos.map((g) => ({ g, v: H("H_GE30", g, 2025) })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  // coerência: H0 + H1-29 + H_GE30 = 100 (± arredondamento) em Portugal
  const sums = rows.map((r) => r.x).map((y) => r1(H("H0", "PT", y) + H("H1-29", "PT", y) + H("H_GE30", "PT", y)));
  const s = { pt05: IN("PT", 2005), pt19: IN("PT", 2019), pt21: IN("PT", 2021), pt22: IN("PT", 2022), pt23: IN("PT", 2023), pt24: IN("PT", 2024), pt25: IN("PT", 2025),
    eu22: IN("EU27_2020", 2022), eu25: IN("EU27_2020", 2025), es22: IN("ES", 2022), es25: IN("ES", 2025), es05: IN("ES", 2005), eu05: IN("EU27_2020", 2005),
    n25: r25.length, ptRank25: r25.findIndex((q) => q.g === "PT") + 1, above25: r25.slice(0, r25.findIndex((q) => q.g === "PT")).map((q) => `${q.g}:${q.v}`).join(","),
    ptFT25: H("H_GE30", "PT", 2025), ptFT22: H("H_GE30", "PT", 2022), euFT25: H("H_GE30", "EU27_2020", 2025), ftRank25: ft25.findIndex((q) => q.g === "PT") + 1, ftTop: ft25.slice(0, 3).map((q) => `${q.g}:${q.v}`).join(","),
    sumMinMax: `${Math.min(...sums)}-${Math.max(...sums)}`, flagsPT: rows.map((r) => J.flag({ duration: "H0", age: "Y_LT3", geo: "PT", time: String(r.x), unit: "PC" })).filter(Boolean).join(","), flagEU05: J.flag({ duration: "H0", age: "Y_LT3", geo: "EU27_2020", time: "2005", unit: "PC" }), updated: J.updated };
  s.chg = r1(s.pt25 - s.pt22); s.euChg = r1(s.eu25 - s.eu22);
  const dch = geos.map((g) => ({ g, v: IN(g, 2025) != null && IN(g, 2022) != null ? r1(IN(g, 2025) - IN(g, 2022)) : null })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  s.chgRank = dch.findIndex((q) => q.g === "PT") + 1; s.chgTop = dch.slice(0, 4).map((q) => `${q.g}:${q.v}`).join(","); s.esChg = r1(s.es25 - s.es22);
  console.log("CRECHE", JSON.stringify(s));
  SUMMARY.creche = s;
  write("creche-menores-3-anos-portugal-ue-2005-2025", {
    rows,
    config: { x: { min: 2005, max: 2025, ticks: [2005, 2009, 2013, 2017, 2021, 2025], tableLabel: "Ano do inquérito" },
      y: { label: "Crianças com menos de 3 anos em creche ou outros cuidados formais (%)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 70, linTicks: [0, 10, 20, 30, 40, 50, 60, 70] },
      scaleToggle: false, dots: true, gaps: true, labelMargin: [62, 96],
      refLine: { value: 45, label: "Meta da UE para 2030: 45%", short: "Meta UE: 45%", at: 2009 },
      shade: [{ from: 2022.67, to: 2025.5, exact: true, label: "Creches gratuitas (desde set. 2022)", short: "Gratuitas", top: true }],
      series: [
        { key: "pt", label: "Portugal", short: "PT", color: "--accent", width: 2.6 },
        { key: "es", label: "Espanha", short: "ES", color: "--accent-2", width: 1.8 },
        { key: "eu", label: "UE", short: "UE", color: "--ink-3", width: 1.6, dash: true },
      ] },
    summary: s,
  }, rawFiles("creche-menores-3"));
}

// 2. Preços das importações de energia de fora da UE (Eurostat sts_inpi_m), mensal, 2019 – set. 2026
{
  const J = jsonstat(path.join(RAW, "precos-importacao-energia", "eurostat_sts_inpi_m_2026-12-10.json"));
  const months = Object.keys(J.d.dimension.time.category.index).sort();
  const G = (cpa, unit, t) => J.get({ cpa2_1: cpa, unit, time: t, geo: "EU27_2020", indic_bt: "PRC_IMP_NEU", s_adj: "NSA" });
  const E = "CPA_MIG_NRG_X_E", X = "CPA_B_C_X_MIG_NRG";
  const last = [...months].reverse().find((t) => G(E, "PCH_SM", t) != null);
  const sel = months.filter((t) => t >= "2019-01" && t <= last);
  const rows = sel.map((t) => ({ cat: `${MES[+t.slice(5) - 1]} ${t.slice(2, 4)}`, nrg: G(E, "PCH_SM", t), xnrg: G(X, "PCH_SM", t), idx: G(E, "I21", t), alt: t >= "2026-01" || undefined }));
  const yoy = (t) => G(E, "PCH_SM", t), vL = yoy(last);
  const prevHigher = [...months].filter((t) => t < last && yoy(t) != null && yoy(t) >= vL).at(-1);
  const peakIdx = months.filter((t) => G(E, "I21", t) != null).reduce((p, t) => (G(E, "I21", t) > G(E, "I21", p) ? t : p));
  const s = { last, yoyL: vL, prevHigher, prevHigherV: yoy(prevHigher), idxL: G(E, "I21", last), peakIdx, peakV: G(E, "I21", peakIdx), xL: G(X, "PCH_SM", last), feb26: yoy("2026-02"), jan26: yoy("2026-01"),
    mar26: yoy("2026-03"), apr26: yoy("2026-04"), idxFeb26: G(E, "I21", "2026-02"), idx19: G(E, "I21", "2019-12"), maxYoy: Math.max(...months.map(yoy).filter((v) => v != null)), maxYoyM: months.find((t) => yoy(t) === Math.max(...months.map(yoy).filter((v) => v != null))),
    totL: G("CPA_B-D", "PCH_SM", last), xPeak22: Math.max(...months.filter((t) => t.startsWith("2022")).map((t) => G(X, "PCH_SM", t))), updated: J.updated };
  s.belowPeak = r1((1 - s.idxL / s.peakV) * 100); s.sinceFeb = r1((s.idxL / s.idxFeb26 - 1) * 100);
  console.log("ENERGIA", JSON.stringify(s));
  SUMMARY.nrg = s;
  const common = { unit: "%", decimals: 1, marginLeft: [36, 44], valueLabels: false, labelEvery: 12, labelEveryNarrow: 24 };
  write("precos-importacao-energia-ue-2019-2026", {
    rows: rows.map(({ idx, ...r }) => ({ ...r, idx })),
    views: [
      { id: "nrg", label: "Energia", yLabel: "Preços da energia importada de fora da UE: variação face ao mesmo mês do ano anterior (%)", ...common,
        series: [{ key: "nrg", label: "Energia importada", color: "--accent-2", altColor: "--accent-3", altLabel: "2026" }],
        notes: [{ cat: "set. 26", text: "Setembro de 2026: +50,0%", short: "set.: +50%" }, { cat: "abr. 22", text: "Abr. 2022: +143,7%", short: "+143,7%" }] },
      { id: "xnrg", label: "Restante indústria", yLabel: "Preços dos produtos industriais importados de fora da UE, exceto energia: variação face ao mesmo mês do ano anterior (%)", ...common,
        series: [{ key: "xnrg", label: "Produtos industriais, exceto energia", color: "--ink-3", altColor: "--accent-3", altLabel: "2026" }],
        notes: [{ cat: "set. 26", text: "Setembro de 2026: +4,5%", short: "set.: +4,5%" }] },
    ],
    summary: s,
  }, rawFiles("precos-importacao-energia"));
}

// 3. Área ardida no mundo por tipo de terreno e região, 2002–2025 (GWIS, via catálogo da OWID)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "area-ardida-mundo", "owid_catalog_yearly_burned_area.csv"), "utf8"));
  const G = (c, y, k = "all") => { const q = all.find((r) => r.country === c && +r.year === y); return q ? +q[k] : null; };
  const M = (v) => Math.round(v / 1e5) / 10; // milhões de hectares, uma casa decimal
  const years = [...new Set(all.filter((r) => r.country === "World").map((r) => +r.year))].sort((a, b) => a - b);
  assert(years[0] === 2002 && years.at(-1) === 2025 && years.length === 24, "anos 2002–2025");
  const rows = years.map((y) => ({ cat: String(y), forest: M(G("World", y, "forest")), sav: M(G("World", y, "savannas")), grass: M(G("World", y, "shrublands_grasslands")), crop: M(G("World", y, "croplands") + G("World", y, "other")),
    af: M(G("Africa", y)), oc: M(G("Oceania", y)), rest: M(G("World", y) - G("Africa", y) - G("Oceania", y)), tot: M(G("World", y)) }));
  // coerência: tipos de terreno somam o total; continentes somam o total mundial (diferença < 0,5%)
  const tsum = years.map((y) => Math.abs(G("World", y, "forest") + G("World", y, "savannas") + G("World", y, "shrublands_grasslands") + G("World", y, "croplands") + G("World", y, "other") - G("World", y)) / G("World", y));
  const csum = years.map((y) => Math.abs(["Africa", "Asia", "Europe", "North America", "South America", "Oceania"].reduce((p, c) => p + G(c, y), 0) - G("World", y)) / G("World", y));
  const w = years.map((y) => ({ y, v: G("World", y) })), sorted = [...w].sort((a, b) => a.v - b.v);
  const pt = years.map((y) => ({ y, v: G("Portugal", y) })).sort((a, b) => b.v - a.v);
  const d = (k) => G("World", 2025, k) - G("World", 2002, k);
  const s = { w02: M(G("World", 2002)), w25: M(G("World", 2025)), chg: r1((G("World", 2025) / G("World", 2002) - 1) * 100), minY: sorted[0].y, min: M(sorted[0].v), rank25low: sorted.findIndex((q) => q.y === 2025) + 1,
    f02: M(G("World", 2002, "forest")), f25: M(G("World", 2025, "forest")), fMax: Math.max(...years.map((y) => M(G("World", y, "forest")))), fMaxY: years.find((y) => M(G("World", y, "forest")) === Math.max(...years.map((q) => M(G("World", q, "forest"))))),
    savGrassShare: r1(((d("savannas") + d("shrublands_grasslands")) / d("all")) * 100), dropM: M(-d("all")), savGrassDrop: M(-(d("savannas") + d("shrublands_grasslands"))),
    af02: M(G("Africa", 2002)), af25: M(G("Africa", 2025)), afShare25: r1((G("Africa", 2025) / G("World", 2025)) * 100), afDropShare: r1(((G("Africa", 2002) - G("Africa", 2025)) / -d("all")) * 100),
    eu02: M(G("Europe", 2002)), eu25: M(G("Europe", 2025)), sa02: M(G("South America", 2002)), sa25: M(G("South America", 2025)),
    avg0204: M((G("World", 2002) + G("World", 2003) + G("World", 2004)) / 3), avg2325: M((G("World", 2023) + G("World", 2024) + G("World", 2025)) / 3),
    pt25: Math.round(G("Portugal", 2025)), ptRank25: pt.findIndex((q) => q.y === 2025) + 1, ptTop: pt.slice(0, 4).map((q) => `${q.y}:${Math.round(q.v)}`).join(","), es25: Math.round(G("Spain", 2025)),
    tsumMax: Math.max(...tsum), csumMax: Math.max(...csum) };
  s.avgChg = r1((s.avg2325 / s.avg0204 - 1) * 100);
  console.log("FOGO", JSON.stringify(s));
  SUMMARY.fogo = s;
  const common = { unit: " Mha", decimals: 1, marginLeft: [34, 44], valueLabels: false, labelEvery: 4, labelEveryNarrow: 6 };
  write("area-ardida-mundo-2002-2025", {
    rows,
    views: [
      { id: "terreno", label: "Por tipo de terreno", yLabel: "Área ardida no mundo por tipo de terreno (milhões de hectares)", ...common,
        series: [
          { key: "forest", label: "Florestas", color: "--accent-2" },
          { key: "crop", label: "Terrenos agrícolas e outros", color: "--ink-3" },
          { key: "grass", label: "Matos e pastagens", color: "--accent-4" },
          { key: "sav", label: "Savanas", color: "--accent-3" },
        ], notes: [{ cat: "2025", text: "2025: 332,9", short: "332,9" }] },
      { id: "regiao", label: "Por região", yLabel: "Área ardida no mundo por região (milhões de hectares)", ...common,
        series: [
          { key: "rest", label: "Resto do mundo", color: "--ink-3" },
          { key: "oc", label: "Oceânia", color: "--accent-4" },
          { key: "af", label: "África", color: "--accent-3" },
        ], notes: [{ cat: "2025", text: "2025: 332,9", short: "332,9" }] },
    ],
    summary: s,
  }, rawFiles("area-ardida-mundo"));
}

// 4. Mortes nos EUA por grandes grupos de causas, 1900–2024 (NCHS/CDC, via catálogo da OWID)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "causas-morte-eua", "owid_catalog_us_causes_of_death_broad_cause_groups.csv"), "utf8"));
  const K = { inf: "Tuberculosis, pneumonia, influenza, and diarrheal diseases", chr: "Heart disease, cancer, stroke, and diabetes", acc: "Accidents", oth: "All other causes" };
  const G = (k, y, f = "share_of_deaths") => { const q = all.find((r) => r.cause_group === K[k] && +r.year === y); return q ? +q[f] : null; };
  const years = [...new Set(all.map((r) => +r.year))].sort((a, b) => a - b);
  assert(years[0] === 1900 && years.at(-1) === 2024 && years.length === 125, "anos 1900–2024");
  const rows = years.map((y) => ({ x: y, inf: r1(G("inf", y)), chr: r1(G("chr", y)), acc: r1(G("acc", y)), oth: r1(G("oth", y)) }));
  const shareSum = years.map((y) => Math.abs(G("inf", y) + G("chr", y) + G("acc", y) + G("oth", y) - 100));
  const cross = rows.find((r) => r.chr > r.inf).x, lastInfAbove = rows.filter((r) => r.inf > r.chr).at(-1).x;
  const chrMax = rows.reduce((p, q) => (q.chr > p.chr ? q : p));
  const infMax = rows.reduce((p, q) => (q.inf > p.inf ? q : p));
  const s = { inf00: rows[0].inf, chr00: rows[0].chr, inf24: rows.at(-1).inf, chr24: rows.at(-1).chr, oth24: rows.at(-1).oth, acc24: rows.at(-1).acc, oth00: rows[0].oth, cross, chrMax: chrMax.chr, chrMaxY: chrMax.x, infMax: infMax.inf, infMaxY: infMax.x,
    inf50: rows.find((r) => r.x === 1950).inf, chr50: rows.find((r) => r.x === 1950).chr, oth21: rows.find((r) => r.x === 2021).oth, chr21: rows.find((r) => r.x === 2021).chr, oth19: rows.find((r) => r.x === 2019).oth, chr19: rows.find((r) => r.x === 2019).chr,
    lastInfAbove, infBelow5: rows.find((r) => r.inf < 5).x, d00: Math.round(G("inf", 1900, "deaths") + G("chr", 1900, "deaths") + G("acc", 1900, "deaths") + G("oth", 1900, "deaths")), d24: Math.round(G("inf", 2024, "deaths") + G("chr", 2024, "deaths") + G("acc", 2024, "deaths") + G("oth", 2024, "deaths")),
    shareSumMax: Math.max(...shareSum) };
  console.log("CAUSAS", JSON.stringify(s));
  SUMMARY.causas = s;
  write("causas-morte-eua-1900-2024", {
    rows,
    config: { x: { min: 1900, max: 2024, ticks: [1900, 1920, 1940, 1960, 1980, 2000, 2024], tableLabel: "Ano" },
      y: { label: "Mortes nos EUA por grupo de causas (% do total de mortes)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 80, linTicks: [0, 20, 40, 60, 80] },
      scaleToggle: false, dots: false, gaps: true, labelMargin: [80, 112], shortEndLabels: true,
      shade: [{ from: 1918, to: 1918, label: "Gripe de 1918", short: "1918", top: true }],
      series: [
        { key: "chr", label: "Coração, cancro, AVC e diabetes", short: "Crónicas", color: "--accent-2", width: 2.6 },
        { key: "oth", label: "Outras causas", short: "Outras", color: "--ink-3", width: 1.6, dash: true },
        { key: "acc", label: "Acidentes", short: "Acidentes", color: "--accent-4", width: 1.6 },
        { key: "inf", label: "Tuberculose, pneumonia, gripe e diarreias", short: "Infeciosas", color: "--accent-3", width: 2.6 },
      ],
      howToRead: "Cada linha mostra a percentagem de todas as mortes registadas nos EUA nesse ano que se deve a um grupo de causas; os quatro grupos somam 100%. Até 1932, os dados cobrem só os estados com registo de óbitos fiável (dez estados e Washington em 1900). «Outras causas» inclui, entre outras, a COVID-19 e as restantes doenças infeciosas." },
    summary: s,
  }, rawFiles("causas-morte-eua"));
}

// Números citados no texto
{
  const C = SUMMARY.creche, N = SUMMARY.nrg, F = SUMMARY.fogo, M = SUMMARY.causas;
  console.log("--- verificações dos números citados ---");
  assert(C.pt22 === 47.2 && C.pt25 === 57.9 && C.chg === 10.7 && C.eu25 === 40.6 && C.ptRank25 === 6 && C.n25 === 27, "Creche: Portugal 47,2% (2022) → 57,9% (2025); 6.º de 27 na UE; UE 40,6%");
  assert(C.ptFT25 === 54.5 && C.ftRank25 === 3 && C.esChg === 8.2 && C.euChg === 4.7 && C.sumMinMax === "99.9-100.1" && C.flagEU05 === "e", "Tempo inteiro: 54,5%, 3.º da UE; Espanha +8,2 pontos, UE +4,7; categorias somam 100 ± 0,1");
  assert(N.last === "2026-09" && N.yoyL === 50 && N.prevHigher === "2022-10" && N.prevHigherV === 61.2 && N.sinceFeb === 48.6 && N.belowPeak === 28.8 && N.peakIdx === "2022-08", "Energia: +50,0% em set. 2026, maior desde out. 2022 (61,2%); +48,6% desde fevereiro; 28,8% abaixo do máximo de ago. 2022");
  assert(N.idxL === 159.6 && N.idxFeb26 === 107.4 && N.peakV === 224.2 && N.feb26 === -17.8 && N.maxYoy === 143.7 && N.maxYoyM === "2022-04" && N.xL === 4.5, "Índice 159,6 / 107,4 / 224,2; fevereiro -17,8%; abril de 2022 +143,7%; restante indústria +4,5%");
  { const R = JSON.parse(fs.readFileSync(path.join(OUT, "precos-importacao-energia-ue-2019-2026", "data.json"), "utf8")).rows, i0 = R.findIndex((r) => r.cat === "fev. 26");
    const seq = R.slice(i0).map((r) => r.xnrg);
    assert(seq[0] === -0.9 && seq.every((v, i) => i === 0 || v > seq[i - 1]) && seq.length === 8, "Restante indústria: -0,9% em fevereiro e a acelerar todos os meses até setembro"); }
  assert(F.w02 === 463.5 && F.w25 === 332.9 && F.chg === -28.2 && F.minY === 2022 && F.rank25low === 2 && F.savGrassShare === 85.6, "Área ardida: 463,5 → 332,9 Mha (-28,2%); 2.º mais baixo, depois de 2022; savanas e pastagens 85,6% da descida");
  assert(F.f25 === 24.6 && F.f02 === 25.3 && F.fMax === 40.8 && F.fMaxY === 2010 && F.afShare25 === 67.7 && F.pt25 === 266907 && F.ptRank25 === 4 && F.ptTop.startsWith("2017:523553,2003:473923,2005:332485,2025:"), "Florestas 25,3 → 24,6 (máximo 40,8 em 2010); África 67,7%; Portugal 266 907 ha, 4.º desde 2002");
  assert(F.tsumMax < 1e-5 && F.csumMax < 1e-5, "Tipos de terreno e regiões somam o total mundial");
  assert(M.inf00 === 31.4 && M.infMax === 44.8 && M.infMaxY === 1918 && M.inf24 === 1.8 && M.lastInfAbove === 1920 && M.chrMax === 70 && M.chrMaxY === 1979 && M.chr24 === 50.9 && M.oth21 === 46.8, "Causas: infeciosas 31,4% (1900), 44,8% (1918), 1,8% (2024); crónicas à frente desde 1921, 70,0% em 1979, 50,9% em 2024; outras 46,8% em 2021");
  assert(M.shareSumMax < 0.01, "Os quatro grupos somam 100%");
  { const R = JSON.parse(fs.readFileSync(path.join(OUT, "causas-morte-eua-1900-2024", "data.json"), "utf8")).rows;
    assert(R.find((r) => r.x === 2020).oth < 46.8 && R.find((r) => r.x === 2021).oth === 46.8, "Outras causas: máximo da pandemia em 2021 (46,8%)"); }
}
