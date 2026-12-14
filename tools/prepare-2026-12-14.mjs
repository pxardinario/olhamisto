// Transformação reprodutível dos dados brutos da edição de 2026-12-14.
// Uso: node tools/prepare-2026-12-14.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: lines, dumbbell, columns — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const sum = (a) => a.reduce((p, q) => p + q, 0);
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

const SUMMARY = {};
const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
const EU27 = Object.keys(NAMES);
const pt1 = (x) => String(x).replace(".", ",");

// 1. Sarampo nos EUA, casos notificados por ano (Public Health Reports, Census Bureau, CDC; compilação da OWID)
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "sarampo-eua", "owid_measles_long_run_2026-12-14.csv"), "utf8")).map((q) => ({ y: +q.year, c: +q.cases, r: +q.case_rate }));
  const S = R.filter((q) => q.y >= 1944); // série contínua do CDC (MMWR) desde 1944
  const contiguous = S.every((q, i) => i === 0 || q.y - S[i - 1].y === 1);
  const c = (y) => S.find((q) => q.y === y).c, rt = (y) => S.find((q) => q.y === y).r;
  const pre = S.filter((q) => q.y >= 1944 && q.y <= 1962);
  const higherBefore = S.filter((q) => q.y < 2026 && q.c > c(2026)).map((q) => q.y);
  const lastHigher = Math.max(...higherBefore);
  const min = [...S].sort((p, q) => p.c - q.c)[0];
  const since2000 = S.filter((q) => q.y >= 2000 && q.y <= 2024);
  const s = { first: S[0].y, last: S.at(-1).y, n: S.length, contiguous, c26: c(2026), c25: c(2025), c24: c(2024), c19: c(2019), c91: c(1991), c90: c(1990), c62: c(1962), r26: r2(rt(2026)), lastHigher,
    ratio2625: r1(c(2026) / c(2025)), ratio2624: r1(c(2026) / c(2024)), preMean: Math.round(sum(pre.map((q) => q.c)) / pre.length), preMax: Math.max(...pre.map((q) => q.c)), preMaxY: pre.find((q) => q.c === Math.max(...pre.map((z) => z.c))).y,
    min: min.c, minY: min.y, max0024: Math.max(...since2000.map((q) => q.c)), max0024Y: since2000.find((q) => q.c === Math.max(...since2000.map((z) => z.c))).y,
    pctOfPre: r1((c(2026) / (sum(pre.map((q) => q.c)) / pre.length)) * 100), sum2526: c(2025) + c(2026) };
  assert(contiguous, "sarampo: série anual contínua desde 1944");
  assert(s.c26 === 7828 && s.c25 === 2289 && s.c24 === 285, "sarampo: 7 828 casos em 2026, 2 289 em 2025, 285 em 2024");
  assert(s.lastHigher === 1991 && s.c91 === 9643, "sarampo: o último ano com mais casos foi 1991 (9 643)");
  assert(s.ratio2625 === 3.4, "sarampo: 2026 tem 3,4 vezes os casos de 2025");
  assert(s.minY === 2020 && s.min === 13, "sarampo: mínimo de 13 casos em 2020");
  assert(s.preMean === 511757 && s.pctOfPre === 1.5 && s.ratio2624 === 27.5, "sarampo: média de 1944–1962 = 511 757; 2026 = 1,5% dessa média e 27,5 vezes 2024");
  console.log("SARAMPO", JSON.stringify(s));
  SUMMARY.sarampo = s;
  write("sarampo-eua-1944-2026", {
    rows: S.map((q) => ({ x: q.y, label: q.y === 2026 ? "2026 (até 10 de dez.)" : String(q.y), c: q.c })),
    config: { x: { min: 1944, max: 2026, ticks: [1944, 1960, 1980, 2000, 2026], tableLabel: "Ano" },
      y: { label: "Casos de sarampo notificados nos EUA (por ano)", suffix: "", decimals: 0, logDefault: true, logMin: 10, logMax: 1000000, logTicks: [10, 100, 1000, 10000], linMin: 0, linMax: 900000, linTicks: [0, 200000, 400000, 600000, 800000] },
      scaleToggle: true, series: [{ key: "c", label: "Casos notificados", short: "Casos", color: "--accent-2", width: 2.2 }], dots: false,
      shade: [{ from: 1963, to: 1963, label: "1963: primeira vacina", short: "1963: vacina" }, { from: 2000, to: 2000, label: "2000: eliminação", short: "2000" }],
      annotations: [{ x: 2026, key: "c", text: "2026: 7 828 casos", short: "2026: 7 828", anchor: "end", dx: -8, dy: -8, strong: false, logOnly: true },
        { x: 1991, key: "c", text: "1991: 9 643", short: "1991", anchor: "start", dx: 6, dy: -8, logOnly: true }],
      howToRead: "A linha mostra os casos de sarampo confirmados e notificados às autoridades de saúde dos EUA em cada ano. A escala logarítmica, aberta por omissão, dá o mesmo espaço a cada multiplicação por dez (de 100 para 1 000, de 1 000 para 10 000) e deixa ver os anos com poucos casos; a escala linear mostra a dimensão da queda depois da vacina. O valor de 2026 vai até 10 de dezembro." },
    summary: s,
  }, rawFiles("sarampo-eua"));
}

// 2. Professores com 50 ou mais anos, Eurostat educ_uoe_perd01 (ensino básico, 1.º e 2.º ciclos = ISCED 1)
{
  const J = jsonstat(path.join(RAW, "professores-idade-ue", "eurostat_educ_uoe_perd01_2026-12-14.json"));
  const V = (geo, y, lev = "ED1", age = "Y_GE50") => J.get({ isced11: lev, age, sex: "T", geo, time: String(y) });
  const F = (geo, y, lev = "ED1") => J.flag({ isced11: lev, age: "Y_GE50", sex: "T", geo, time: String(y) });
  const rows = EU27.filter((g) => V(g, 2013) != null && V(g, 2024) != null).map((g) => ({ label: NAMES[g], geo: g, highlight: g === "PT", a: V(g, 2013), b: V(g, 2024) }));
  const byB = [...rows].sort((p, q) => q.b - p.b), byD = [...rows].sort((p, q) => (q.b - q.a) - (p.b - p.a));
  const ageSum = (geo, y) => r1(sum(["Y_LT25", "Y25-29", "Y30-34", "Y35-39", "Y40-44", "Y45-49", "Y_GE50"].map((a) => V(geo, y, "ED1", a))));
  const s = { pt13: V("PT", 2013), pt24: V("PT", 2024), eu13: V("EU27_2020", 2013), eu24: V("EU27_2020", 2024), eu13flag: F("EU27_2020", 2013), it24: V("IT", 2024), lt24: V("LT", 2024), es24: V("ES", 2024),
    ptRank13: [...rows].sort((p, q) => q.a - p.a).findIndex((q) => q.geo === "PT") + 1, ptRank24: byB.findIndex((q) => q.geo === "PT") + 1, n: rows.length,
    top24: byB.slice(0, 4).map((q) => `${q.geo}:${q.b}`).join(","), ptRankDelta: byD.findIndex((q) => q.geo === "PT") + 1, topDelta: byD.slice(0, 4).map((q) => `${q.geo}:${r1(q.b - q.a)}`).join(","),
    ptpp: r1(V("PT", 2024) - V("PT", 2013)), eupp: r1(V("EU27_2020", 2024) - V("EU27_2020", 2013)),
    ptU30_13: r1(V("PT", 2013, "ED1", "Y_LT25") + V("PT", 2013, "ED1", "Y25-29")), ptU30_24: r1(V("PT", 2024, "ED1", "Y_LT25") + V("PT", 2024, "ED1", "Y25-29")),
    euU30_24: r1(V("EU27_2020", 2024, "ED1", "Y_LT25") + V("EU27_2020", 2024, "ED1", "Y25-29")), pt60_24: r1(V("PT", 2024, "ED1", "Y60-64") + V("PT", 2024, "ED1", "Y_GE65")),
    ptSec13: V("PT", 2014, "ED2-4"), ptSec24: V("PT", 2024, "ED2-4"), ptSecFlag: F("PT", 2024, "ED2-4"), euSec24: V("EU27_2020", 2024, "ED2-4"),
    ptSum24: ageSum("PT", 2024), pt25: V("PT", 2025), flags24: rows.map((q) => `${q.geo}:${F(q.geo, 2024) || ""}`).filter((z) => !z.endsWith(":")).join(","), excluded: EU27.filter((g) => !rows.find((q) => q.geo === g)).join(","), updated: J.updated };
  assert(s.pt13 === 34.1 && s.pt24 === 51.6, "professores: Portugal 34,1% (2013) → 51,6% (2024)");
  assert(s.eu13 === 34.6 && s.eu24 === 37.7, "professores: UE 34,6% (2013) → 37,7% (2024)");
  assert(s.ptRank24 === 3 && s.ptRank13 > 10, "professores: Portugal 3.º em 2024, abaixo do 10.º em 2013");
  assert(Math.abs(s.ptSum24 - 100) <= 0.3, "professores: escalões etários de Portugal somam 100%");
  assert(s.pt25 === null, "professores: Portugal ainda sem 2025");
  assert(s.ptpp === 17.5 && s.eupp === 3.1 && s.ptRankDelta === 4 && s.it24 === 58.2 && s.lt24 === 57.3, "professores: +17,5 pp (4.ª maior subida) contra +3,1 pp na UE; Itália 58,2%, Lituânia 57,3%");
  assert(s.ptU30_24 === 3.2 && s.euU30_24 === 9.6 && s.pt60_24 === 19.3 && s.ptSec24 === 58 && s.n === 25, "professores: menos de 30 anos 3,2% (UE 9,6%); 60+ 19,3%; níveis 2–4 58,0%; 25 países");
  console.log("PROF", JSON.stringify(s));
  SUMMARY.prof = s;
  write("professores-50-anos-ue-2013-2024", {
    rows: rows.map(({ label, highlight, a, b }) => ({ label, highlight, a, b })),
    config: { aLabel: "2013", bLabel: "2024", unit: "%", decimals: 1, domain: [0, 70], itemLabel: "país", labelWidth: 120, labelWidthNarrow: 84, ref: s.eu24, refLabel: `UE em 2024: ${pt1(s.eu24)}%`,
      sorts: [["b", "Valor em 2024"], ["delta", "Subida desde 2013"]],
      howToRead: "Cada linha é um país da UE: a percentagem de professores do ensino primário (em Portugal, 1.º e 2.º ciclos do ensino básico) com 50 ou mais anos. O ponto cinzento é 2013, o ponto azul 2024. Quanto mais comprida a linha, maior a mudança; quando o ponto azul está à direita do cinzento, a fatia com 50 ou mais anos subiu. Portugal está a terracota; a linha tracejada é a média da UE em 2024." },
    summary: s,
  }, rawFiles("professores-idade-ue"));
}

// 3. Trabalho a partir de casa, Eurostat lfsa_ehomp (15–64 anos, todos os empregados)
{
  const J = jsonstat(path.join(RAW, "teletrabalho-ue", "eurostat_lfsa_ehomp_2026-12-14.json"));
  const V = (geo, y, f) => J.get({ frequenc: f, geo, time: String(y) });
  const Fl = (geo, y, f) => J.flag({ frequenc: f, geo, time: String(y) });
  const years = []; for (let y = 2011; y <= 2025; y++) years.push(y);
  const rows = years.map((y) => ({ cat: String(y), pu: V("PT", y, "USU"), ps: V("PT", y, "SMT"), eu: V("EU27_2020", y, "USU"), es: V("EU27_2020", y, "SMT"), pt: r1(V("PT", y, "USU") + V("PT", y, "SMT")), et: r1(V("EU27_2020", y, "USU") + V("EU27_2020", y, "SMT")) }));
  const tot = (g, y) => r1(V(g, y, "USU") + V(g, y, "SMT"));
  const closeTo100 = ["PT", "EU27_2020"].every((g) => years.every((y) => Math.abs(V(g, y, "USU") + V(g, y, "SMT") + V(g, y, "NVR") - 100) <= 0.2));
  const all25 = EU27.map((g) => ({ g, t: tot(g, 2025), u: V(g, 2025, "USU") })).filter((q) => !Number.isNaN(q.t)).sort((p, q) => q.t - p.t);
  const byU = [...all25].sort((p, q) => q.u - p.u);
  const s = { pt19: tot("PT", 2019), pt25: tot("PT", 2025), eu19: tot("EU27_2020", 2019), eu25: tot("EU27_2020", 2025), ptu19: V("PT", 2019, "USU"), ptu25: V("PT", 2025, "USU"), eu_u19: V("EU27_2020", 2019, "USU"), eu_u25: V("EU27_2020", 2025, "USU"),
    pts19: V("PT", 2019, "SMT"), pts25: V("PT", 2025, "SMT"), eus19: V("EU27_2020", 2019, "SMT"), eus25: V("EU27_2020", 2025, "SMT"), ptu21: V("PT", 2021, "USU"), eu_u21: V("EU27_2020", 2021, "USU"), pt21: tot("PT", 2021), eu21: tot("EU27_2020", 2021), pt22: tot("PT", 2022), eu22: tot("EU27_2020", 2022),
    ptPP: r1(tot("PT", 2025) - tot("PT", 2019)), euPP: r1(tot("EU27_2020", 2025) - tot("EU27_2020", 2019)), ptSmtPP: r1(V("PT", 2025, "SMT") - V("PT", 2019, "SMT")), euSmtPP: r1(V("EU27_2020", 2025, "SMT") - V("EU27_2020", 2019, "SMT")),
    ptUsuPP: r1(V("PT", 2025, "USU") - V("PT", 2019, "USU")), euUsuPP: r1(V("EU27_2020", 2025, "USU") - V("EU27_2020", 2019, "USU")), ptRank25: all25.findIndex((q) => q.g === "PT") + 1, ptRankU25: byU.findIndex((q) => q.g === "PT") + 1, n25: all25.length,
    top25: all25.slice(0, 3).map((q) => `${q.g}:${q.t}`).join(","), bot25: all25.slice(-3).map((q) => `${q.g}:${q.t}`).join(","), nl25: tot("NL", 2025), closeTo100,
    flags: ["PT", "EU27_2020"].flatMap((g) => years.map((y) => `${g}${y}:${Fl(g, y, "USU") || ""}`)).filter((z) => !z.endsWith(":")).join(","), updated: J.updated };
  assert(closeTo100, "teletrabalho: habitualmente + às vezes + nunca = 100% (±0,2)");
  assert(s.pt25 === 21.3 && s.eu25 === 23 && s.pt19 === 15.7 && s.eu19 === 14.4, "teletrabalho: PT 15,7% → 21,3%; UE 14,4% → 23,0%");
  assert(s.ptu25 === 8.9 && s.eu_u25 === 8.8, "teletrabalho: habitualmente em 2025, PT 8,9% e UE 8,8%");
  assert(s.pts25 === 12.4 && s.eus25 === 14.2, "teletrabalho: às vezes em 2025, PT 12,4% e UE 14,2%");
  assert(s.pt21 === 25.7 && s.eu21 === 24.1 && s.pt22 === 18.7 && s.eu22 === 22.4, "teletrabalho: 2021 PT 25,7% e UE 24,1%; 2022 PT 18,7% e UE 22,4%");
  assert(s.ptPP === 5.6 && s.euPP === 8.6 && s.ptSmtPP === 3.3 && s.euSmtPP === 5.2 && s.ptRank25 === 13 && s.nl25 === 52.3, "teletrabalho: +5,6 e +8,6 pp desde 2019; às vezes +3,3 e +5,2; Portugal 13.º; Países Baixos 52,3%");
  console.log("CASA", JSON.stringify(s));
  SUMMARY.casa = s;
  const view = (id, label, u, sm, where) => ({ id, label, yLabel: `Empregados dos 15 aos 64 anos que trabalham a partir de casa, ${where} (%)`, unit: "%", decimals: 1, marginLeft: [30, 40], valueLabels: false, labelEvery: 2, labelEveryNarrow: 4,
    series: [{ key: u, label: "Habitualmente", color: "--accent-2" }, { key: sm, label: "Às vezes", color: "--ink-3" }], tipExtra: [{ key: id === "pt" ? "pt" : "et", label: "Total", suffix: "%" }],
    notes: [{ cat: "2020", text: "2020: pandemia", short: "2020" }, { cat: "2021", text: "2021: quebra de série", short: "2021" }] });
  write("teletrabalho-portugal-ue-2011-2025", {
    rows,
    views: [view("pt", "Portugal", "pu", "ps", "em Portugal"), view("eu", "UE", "eu", "es", "na UE")],
    summary: s,
  }, rawFiles("teletrabalho-ue"));
}

// 4. Conteúdo de calor do oceano, NOAA NCEI (compilação da OWID), 10^22 J face à média de 1955–2006
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "calor-oceano", "owid_ocean_heat_content_annual_2026-12-14.csv"), "utf8")).map((q) => ({ y: +q.year, a: q.ocean_heat_content_700m === "" ? null : +q.ocean_heat_content_700m, b: q.ocean_heat_content_2000m === "" ? null : +q.ocean_heat_content_2000m }));
  const B = R.filter((q) => q.b != null), A = R.filter((q) => q.a != null);
  const recordRun = (arr, k) => { let run = 0; for (let i = arr.length - 1; i > 0; i--) { if (arr[i][k] > Math.max(...arr.slice(0, i).map((z) => z[k]))) run++; else break; } return run; };
  const inc = B.slice(1).map((q, i) => ({ y: q.y, d: r2(q.b - B[i].b) })).sort((p, q) => q.d - p.d);
  const g = (arr, y, k) => arr.find((q) => q.y === y)[k];
  const s = { firstA: A[0].y, firstB: B[0].y, last: R.at(-1).y, b25: r1(g(B, 2025, "b")), b24: r1(g(B, 2024, "b")), b05: r1(g(B, 2005, "b")), a25: r1(g(A, 2025, "a")), a55: r1(g(A, 1955, "a")), inc25: r2(g(B, 2025, "b") - g(B, 2024, "b")),
    incRank25: inc.findIndex((q) => q.y === 2025) + 1, incTop: inc.slice(0, 3).map((q) => `${q.y}:${q.d}`).join(","), runB: recordRun(B, "b"), runA: recordRun(A, "a"), ratio0525: r1(g(B, 2025, "b") / g(B, 2005, "b")),
    gain0525: r1(g(B, 2025, "b") - g(B, 2005, "b")), meanInc: r2((g(B, 2025, "b") - g(B, 2005, "b")) / 20), recordAll: A.at(-1).a === Math.max(...A.map((q) => q.a)) && B.at(-1).b === Math.max(...B.map((q) => q.b)) };
  assert(s.recordAll, "oceano: 2025 é o máximo nas duas camadas");
  assert(s.b25 === 32.5 && s.b24 === 30.3 && s.b05 === 10.2, "oceano: 0–2000 m 10,2 (2005), 30,3 (2024), 32,5 (2025)");
  assert(s.runB === 9, "oceano: nove recordes seguidos na camada 0–2000 m (2017–2025)");
  s.drops = B.slice(1).filter((q, i) => q.b < B[i].b).map((q) => q.y).join(",");
  assert(s.gain0525 === 22.4 && s.meanInc === 1.12 && s.a25 === 22.8 && s.drops === "2007,2016", "oceano: +22,4 × 10²² J entre 2005 e 2025 (1,1 por ano); 0–700 m 22,8; só duas descidas anuais (2007 e 2016)");
  console.log("OCEANO", JSON.stringify(s));
  SUMMARY.oceano = s;
  write("calor-oceano-1955-2025", {
    rows: R.map((q) => ({ x: q.y, a: q.a == null ? null : r1(q.a), b: q.b == null ? null : r1(q.b) })),
    config: { x: { min: 1955, max: 2025, ticks: [1955, 1965, 1975, 1985, 1995, 2005, 2015, 2025], tableLabel: "Ano" },
      y: { label: "Calor acumulado no oceano face à média de 1955–2006 (10²² joules)", suffix: "", decimals: 1, logDefault: false, linMin: -10, linMax: 35, linTicks: [-10, 0, 10, 20, 30] },
      series: [{ key: "b", label: "Até 2 000 m", short: "2 000 m", color: "--accent-2", width: 2.6 }, { key: "a", label: "Até 700 m", short: "700 m", color: "--ink-3", width: 1.8 }],
      dots: false, labelMargin: [64, 96],
      howToRead: "Cada linha mostra quanto calor o oceano tem acima da média de 1955–2006, em unidades de 10²² joules (dez mil triliões de joules): a linha cinzenta conta a camada dos primeiros 700 metros, medida desde 1955; a azul, a camada até 2 000 metros, com valores anuais desde 2005. Zero é a média de referência, não ausência de calor." },
    summary: s,
  }, rawFiles("calor-oceano"));
}

