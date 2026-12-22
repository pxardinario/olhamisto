// Transformação reprodutível dos dados brutos da edição de 2026-12-22.
// Uso: node tools/prepare-2026-12-22.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: bars, columns, lines — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const sum = (a) => a.reduce((p, q) => p + q, 0);
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
  const dir = path.join(OUT, id);
  fs.mkdirSync(path.join(dir, "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data, null, 1));
  for (const f of rawFiles) fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
}
const rawFiles = (dir) => fs.readdirSync(path.join(RAW, dir)).map((f) => path.join(RAW, dir, f));
// CSV simples com campos entre aspas
function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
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
const pt1 = (x, d = 1) => x.toFixed(d).replace(".", ",");
const EU27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT", "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"];
const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia", EU27_2020: "UE" };

// 1. Beber álcool todos os dias, EU-SILC 2025 (Eurostat ilc_hch23)
{
  const dir = "alcool-diario-ue";
  const J = jsonstat(path.join(RAW, dir, "eurostat_ilc_hch23_2026-12-22.json"));
  const v = (g, o = {}) => J.get({ frequenc: o.f || "DAY", yn_arope: "TOTAL", age: o.age || "Y_GE16", sex: o.sex || "T", unit: "PC", geo: g, time: o.t || "2025" });
  const fl = (g, o = {}) => J.flag({ frequenc: o.f || "DAY", yn_arope: "TOTAL", age: o.age || "Y_GE16", sex: o.sex || "T", unit: "PC", geo: g, time: o.t || "2025" });
  const geos = [...EU27, "EU27_2020"];
  const rows = geos.map((g) => ({ label: NAMES[g], code: g, all: v(g), m: v(g, { sex: "M" }), f: v(g, { sex: "F" }), old: v(g, { age: "Y65-74" }), highlight: g === "PT",
    note: fl(g) ? `Valor de 2025 com marca «${fl(g)}» do Eurostat (${fl(g) === "u" ? "baixa fiabilidade" : fl(g) === "p" ? "provisório" : "ver metadados"})` : undefined }));
  const rank = EU27.filter((g) => v(g) != null).sort((p, q) => v(q) - v(p));
  const AGES = ["Y16-24", "Y25-34", "Y35-49", "Y50-64", "Y65-74", "Y_GE75"];
  const fr = (g, t) => Object.fromEntries(["DAY", "WEEK", "MTH", "LT1M", "NVR_NM12"].map((f) => [f, v(g, { f, t })]));
  const s = { updated: J.updated, n: rank.length, rank1: rank[0], rank2: `${rank[1]}:${v(rank[1])}`, rank3: `${rank[2]}:${v(rank[2])}`,
    pt: v("PT"), eu: v("EU27_2020"), it: v("IT"), es: v("ES"), fr: v("FR"), ratioEU: r1(v("PT") / v("EU27_2020")), ratioIT: r1(v("PT") / v("IT")),
    ptM: v("PT", { sex: "M" }), ptF: v("PT", { sex: "F" }), euM: v("EU27_2020", { sex: "M" }), euF: v("EU27_2020", { sex: "F" }),
    ptAges: AGES.map((a) => `${a}:${v("PT", { age: a })}`).join(","), euAges: AGES.map((a) => `${a}:${v("EU27_2020", { age: a })}`).join(","),
    pt22: v("PT", { t: "2022" }), eu22: v("EU27_2020", { t: "2022" }), eu22flag: fl("EU27_2020", { t: "2022" }), rank22: EU27.filter((g) => v(g, { t: "2022" }) != null).sort((p, q) => v(q, { t: "2022" }) - v(p, { t: "2022" }))[0],
    ptFreq25: JSON.stringify(fr("PT", "2025")), euFreq25: JSON.stringify(fr("EU27_2020", "2025")),
    ptMRank: EU27.filter((g) => v(g, { sex: "M" }) != null).sort((p, q) => v(q, { sex: "M" }) - v(p, { sex: "M" })).indexOf("PT") + 1,
    flags25: geos.filter((g) => fl(g)).map((g) => `${g}:${fl(g)}`).join(","), allComplete: rows.every((r) => r.all != null && r.m != null && r.f != null && r.old != null),
    pt6574M: v("PT", { age: "Y65-74", sex: "M" }), eu6574: v("EU27_2020", { age: "Y65-74" }), ptOldRank: EU27.filter((g) => v(g, { age: "Y65-74" }) != null).sort((p, q) => v(q, { age: "Y65-74" }) - v(p, { age: "Y65-74" })).indexOf("PT") + 1 };
  console.log("ALCOOL", JSON.stringify(s));
  assert(s.updated.startsWith("2026-12-17") && s.n === 27 && s.allComplete, "álcool: 27 países com os quatro grupos em 2025; dados atualizados a 17-12-2026");
  assert(s.rank1 === "PT" && s.pt === 16 && s.eu === 4.8 && s.it === 7.9 && s.rank2 === "IT:7.9" && s.ratioEU === 3.3 && s.ratioIT === 2, "álcool: Portugal 16,0% (1.º), UE 4,8% (3,3 vezes), Itália 7,9% (2.º; metade de Portugal)");
  assert(s.ptM === 26.4 && s.euM === 7.3 && s.ptF === 6.7 && s.euF === 2.5 && s.ptMRank === 1, "álcool: homens PT 26,4% (UE 7,3%), mulheres PT 6,7% (UE 2,5%)");
  assert(s.ptAges === "Y16-24:0.6,Y25-34:3.1,Y35-49:9.5,Y50-64:20.7,Y65-74:30.3,Y_GE75:26.1" && s.eu6574 === 8.4 && s.pt6574M === 50.4 && s.ptOldRank === 1, "álcool: Portugal 0,6% (16–24) a 30,3% (65–74); homens 65–74 50,4%; UE 65–74 8,4%");
  assert(s.pt22 === 19.3 && s.eu22 === 6.7 && s.eu22flag === "e" && s.rank22 === "PT", "álcool: 2022 Portugal 19,3% (1.º), UE 6,7% (estimativa)");
  assert(s.flags25 === "CZ:u,LT:p,PL:u", "álcool: marcas em 2025 só na Chéquia (u), Lituânia (p) e Polónia (u)");
  assert(JSON.parse(s.ptFreq25).NVR_NM12 === 37 && JSON.parse(s.euFreq25).NVR_NM12 === 33.5, "álcool: 37,0% dos portugueses não beberam nos últimos 12 meses (UE 33,5%)");
  SUMMARY.alcool = s;
  write("alcool-diario-ue-2025", {
    rows: rows.map(({ code, ...r }) => r),
    config: {
      views: [
        { id: "all", label: "Todos", key: "all", axisLabel: "Pessoas com 16 ou mais anos que bebem álcool todos os dias, 2025 (%)", axisShort: "16+ anos que bebem todos os dias (%)" },
        { id: "m", label: "Homens", key: "m", axisLabel: "Homens com 16 ou mais anos que bebem álcool todos os dias, 2025 (%)", axisShort: "Homens 16+ (%)" },
        { id: "f", label: "Mulheres", key: "f", axisLabel: "Mulheres com 16 ou mais anos que bebem álcool todos os dias, 2025 (%)", axisShort: "Mulheres 16+ (%)" },
        { id: "old", label: "65–74 anos", key: "old", axisLabel: "Pessoas dos 65 aos 74 anos que bebem álcool todos os dias, 2025 (%)", axisShort: "65–74 anos (%)" },
      ],
      unit: "%", decimals: 1, signed: false, pinned: ["UE"], highlightLabel: "Portugal", posLabel: "Bebem todos os dias",
      howToRead: "Cada barra mostra a percentagem de pessoas que, no inquérito europeu às condições de vida de 2025, disseram beber bebidas alcoólicas todos os dias. Não mede a quantidade bebida. Os botões mudam o grupo: toda a população com 16 ou mais anos, homens, mulheres, ou só quem tem entre 65 e 74 anos.",
      sorts: [["value", "Por percentagem"], ["label", "Por nome"]],
    },
    summary: s,
  }, rawFiles(dir));
}

// 2. Autocarros novos elétricos, UE 2013–2025 (Eurostat road_eqr_busmot)
{
  const dir = "autocarros-eletricos-ue";
  const J = jsonstat(path.join(RAW, dir, "eurostat_road_eqr_busmot_2026-12-22.json"));
  const v = (e, g, t) => J.get({ mot_nrg: e, geo: g, time: String(t) });
  const fl = (e, g, t) => J.flag({ mot_nrg: e, geo: g, time: String(t) });
  const sh = (g, ys) => { const E = ys.map((y) => v("ELC", g, y)), T = ys.map((y) => v("TOTAL", g, y)); if (E.some((x) => x == null) || T.some((x) => x == null)) return null; return r1((sum(E) / sum(T)) * 100); };
  const geos = [...EU27, "EU27_2020"];
  const rows = geos.map((g) => ({ label: NAMES[g], code: g, y25: sh(g, [2025]), y2325: sh(g, [2023, 2024, 2025]), highlight: g === "PT",
    note: `Novos em 2025: ${v("TOTAL", g, 2025) ?? "—"} (elétricos: ${v("ELC", g, 2025) ?? "—"})${fl("TOTAL", g, 2025) || fl("ELC", g, 2025) ? ` · marca «${[fl("ELC", g, 2025), fl("TOTAL", g, 2025)].filter(Boolean).join("/")}» do Eurostat` : ""}` }));
  const rank = EU27.filter((g) => sh(g, [2025]) != null).sort((p, q) => sh(q, [2025]) - sh(p, [2025]));
  const euSeries = Array.from({ length: 13 }, (_, i) => 2013 + i).map((y) => `${y}:${sh("EU27_2020", [y])}`).join(",");
  const ptSeries = Array.from({ length: 13 }, (_, i) => 2013 + i).map((y) => `${y}:${sh("PT", [y])}`).join(",");
  const s = { updated: J.updated, n: rank.length, eu25: sh("EU27_2020", [2025]), eu19: sh("EU27_2020", [2019]), eu24: sh("EU27_2020", [2024]), euE25: v("ELC", "EU27_2020", 2025), euT25: v("TOTAL", "EU27_2020", 2025), euE19: v("ELC", "EU27_2020", 2019), euT19: v("TOTAL", "EU27_2020", 2019),
    pt25: sh("PT", [2025]), ptE25: v("ELC", "PT", 2025), ptT25: v("TOTAL", "PT", 2025), pt2325: sh("PT", [2023, 2024, 2025]), pt23: sh("PT", [2023]), pt24: sh("PT", [2024]), ptFlags25: [fl("ELC", "PT", 2025), fl("TOTAL", "PT", 2025)].join("/"),
    top: rank.slice(0, 5).map((g) => `${g}:${sh(g, [2025])}`).join(","), bottom: rank.slice(-5).map((g) => `${g}:${sh(g, [2025])}`).join(","), ptRank: rank.indexOf("PT") + 1, es25: sh("ES", [2025]), fr25: sh("FR", [2025]), de25: sh("DE", [2025]), it25: sh("IT", [2025]),
    above50: rank.filter((g) => sh(g, [2025]) >= 50).join(","), euSeries, ptSeries, euMult: r1(v("ELC", "EU27_2020", 2025) / v("ELC", "EU27_2020", 2019)),
    rank2325: EU27.filter((g) => sh(g, [2023, 2024, 2025]) != null).sort((p, q) => sh(q, [2023, 2024, 2025]) - sh(p, [2023, 2024, 2025])).indexOf("PT") + 1, eu2325: sh("EU27_2020", [2023, 2024, 2025]),
    flags25: geos.filter((g) => fl("ELC", g, 2025) || fl("TOTAL", g, 2025)).map((g) => `${g}:${fl("ELC", g, 2025) || ""}/${fl("TOTAL", g, 2025) || ""}`).join(","), complete: rows.every((r) => r.y25 != null && r.y2325 != null) };
  console.log("AUTOCARROS", JSON.stringify(s));
  assert(s.updated.startsWith("2026-12-17") && s.n === 27 && s.complete, "autocarros: 27 países com 2025 e 2023–2025; atualizado a 17-12-2026");
  assert(s.eu25 === 24.2 && s.euE25 === 10011 && s.euT25 === 41356 && s.eu19 === 3.9 && s.euE19 === 1561 && s.eu24 === 17.4 && s.euMult === 6.4, "autocarros: UE 24,2% em 2025 (10 011 de 41 356), 3,9% em 2019, 17,4% em 2024; elétricos ×6,4");
  assert(s.top === "NL:71.9,DK:71.5,RO:56.7,BE:48.7,LT:48.7" && s.above50 === "NL,DK,RO", "autocarros: Países Baixos 71,9%, Dinamarca 71,5%, Roménia 56,7% (acima de metade)");
  assert(s.pt25 === 20.8 && s.ptE25 === 232 && s.ptT25 === 1113 && s.ptRank === 14 && s.pt2325 === 23.5 && s.eu2325 === 19 && s.rank2325 === 9 && s.pt23 === 38.8 && s.pt24 === 9.2 && s.ptFlags25 === "b/b", "autocarros: Portugal 20,8% (232 de 1 113, 14.º, quebra de série), 23,5% em 2023–25 (9.º; UE 19,0%), 38,8% em 2023 e 9,2% em 2024");
  assert(s.es25 === 11 && s.fr25 === 10.7 && s.de25 === 23 && s.it25 === 23.5, "autocarros: Espanha 11,0%, França 10,7%, Alemanha 23,0%, Itália 23,5%");
  SUMMARY.autocarros = s;
  write("autocarros-eletricos-ue-2025", {
    rows: rows.map(({ code, ...r }) => r),
    config: {
      views: [
        { id: "y25", label: "2025", key: "y25", axisLabel: "Autocarros novos elétricos em 2025, por país da UE (% dos autocarros novos registados)", axisShort: "Elétricos em 2025 (% dos novos)" },
        { id: "y2325", label: "2023–2025", key: "y2325", axisLabel: "Autocarros novos elétricos de 2023 a 2025, somados, por país da UE (% dos autocarros novos registados)", axisShort: "Elétricos 2023–25 (% dos novos)" },
      ],
      unit: "%", decimals: 1, signed: false, pinned: ["UE"], highlightLabel: "Portugal", posLabel: "Elétricos",
      howToRead: "Cada barra mostra que parte dos autocarros novos registados no ano era elétrica (categoria «Electricity» do Eurostat), no total de autocarros urbanos, interurbanos e de turismo. Como em muitos países se compram poucas dezenas ou centenas de autocarros por ano, uma única encomenda muda muito a percentagem; a vista 2023–2025 soma os três anos para atenuar esse efeito.",
      sorts: [["value", "Por percentagem"], ["label", "Por nome"]],
    },
    summary: s,
  }, rawFiles(dir));
}

// 3. Pobreza extrema por região (3 $/dia, PPC 2021), Banco Mundial PIP 20260922
{
  const dir = "pobreza-extrema-regioes";
  const R = parseCSV(fs.readFileSync(path.join(RAW, dir, "pip_grp_povline3_wb_20260922_2021_consultado_2026-12-22.csv"), "utf8"));
  const P = {}; const T = {};
  for (const r of R) { (P[r.region_code] ??= {})[+r.reporting_year] = +r.pop_in_poverty / 1e6; (T[r.region_code] ??= {})[+r.reporting_year] = r.estimate_type; }
  const H = {}; for (const r of R) (H[r.region_code] ??= {})[+r.reporting_year] = +r.headcount * 100;
  const years = Array.from({ length: 2026 - 1990 + 1 }, (_, i) => 1990 + i);
  const GROUPS = [["ssa", ["SSF"], "África subsariana"], ["sas", ["SAS"], "Ásia do Sul"], ["eap", ["EAS"], "Ásia Oriental e Pacífico"], ["mea", ["MEA"], "Médio Oriente, Norte de África, Afeganistão e Paquistão"], ["oth", ["ECS", "LCN", "NAC"], "Resto do mundo"]];
  const g = (k, y) => sum(GROUPS.find((q) => q[0] === k)[1].map((c) => P[c][y]));
  const rows = years.map((y) => {
    const w = P.WLD[y];
    const row = { cat: String(y), type: T.WLD[y] };
    for (const [k] of GROUPS) { row[k] = r1(g(k, y)); row[k + "S"] = r1((g(k, y) / w) * 100); }
    row.world = r1(w); row.rate = r1(H.WLD[y]);
    return row;
  });
  const sumCheck = Math.max(...years.map((y) => Math.abs(sum(GROUPS.map(([k]) => g(k, y))) - P.WLD[y])));
  const firstNow = years.find((y) => T.WLD[y] === "nowcast");
  const s = { n: rows.length, sumCheck: Math.round(sumCheck * 1000) / 1000, firstNowcast: firstNow, lastActual: [...years].reverse().find((y) => T.WLD[y] === "actual"),
    w90: r1(P.WLD[1990]), w15: r1(P.WLD[2015]), w19: r1(P.WLD[2019]), w20: r1(P.WLD[2020]), w24: r1(P.WLD[2024]), w26: r1(P.WLD[2026]), rate90: r1(H.WLD[1990]), rate15: r1(H.WLD[2015]), rate26: r1(H.WLD[2026]),
    ssa90: r1(g("ssa", 1990)), ssa15: r1(g("ssa", 2015)), ssa24: r1(g("ssa", 2024)), ssa26: r1(g("ssa", 2026)), ssaS90: r1((g("ssa", 1990) / P.WLD[1990]) * 100), ssaS15: r1((g("ssa", 2015) / P.WLD[2015]) * 100), ssaS24: r1((g("ssa", 2024) / P.WLD[2024]) * 100), ssaS26: r1((g("ssa", 2026) / P.WLD[2026]) * 100),
    sas90: r1(g("sas", 1990)), sas26: r1(g("sas", 2026)), eap90: r1(g("eap", 1990)), eap26: r1(g("eap", 2026)), mea15: r1(g("mea", 2015)), mea26: r1(g("mea", 2026)), ssaRate26: r1(H.SSF[2026]), ssaRate90: r1(H.SSF[1990]),
    drop9015perYr: r1((P.WLD[1990] - P.WLD[2015]) / 25), drop1526perYr: r1((P.WLD[2015] - P.WLD[2026]) / 11), outside26: r1(P.WLD[2026] - g("ssa", 2026)), outside15: r1(P.WLD[2015] - g("ssa", 2015)), outside90: r1(P.WLD[1990] - g("ssa", 1990)),
    ssaMajority: years.find((y) => g("ssa", y) / P.WLD[y] > 0.5), ssaPassSas: years.find((y) => g("ssa", y) > g("sas", y) && g("ssa", y) > g("eap", y)) };
  console.log("POBREZA", JSON.stringify(s));
  assert(s.n === 37 && s.sumCheck === 0 && s.firstNowcast === 2025 && s.lastActual === 2024, "pobreza: 1990–2026, regiões somam o total mundial; 2025 e 2026 são nowcasts");
  assert(s.w90 === 2300.6 && s.w15 === 998.8 && s.w24 === 824.3 && s.w26 === 810.9 && s.rate90 === 43.4 && s.rate26 === 9.8, "pobreza: mundo 2 300,6 M (1990, 43,4%) → 998,8 M (2015) → 810,9 M (2026, 9,8%)");
  assert(s.ssa90 === 320.6 && s.ssa15 === 465.1 && s.ssa26 === 586.2 && s.ssaS90 === 13.9 && s.ssaS15 === 46.6 && s.ssaS26 === 72.3 && s.ssaS24 === 70.4, "pobreza: África subsariana 320,6 M (13,9%) → 465,1 M (46,6%) → 586,2 M (72,3%)");
  assert(s.sas90 === 503.4 && s.sas26 === 28.8 && s.eap90 === 1218.4 && s.eap26 === 38.9 && s.mea15 === 78.7 && s.mea26 === 121.6, "pobreza: Ásia do Sul 503,4 → 28,8 M; Ásia Oriental 1 218,4 → 38,9 M; Médio Oriente e Norte de África 78,7 → 121,6 M");
  assert(s.drop9015perYr === 52.1 && s.drop1526perYr === 17.1 && s.ssaMajority === 2016 && s.ssaRate26 === 43.3 && s.outside26 === 224.7, "pobreza: −52,1 M/ano (1990–2015) vs −17,1 M/ano (2015–2026); maioria na África subsariana desde 2016; 43,3% dos africanos subsarianos; 224,7 M fora da região");
  SUMMARY.pobreza = s;
  const colors = { ssa: "--accent-2", sas: "--accent-3", eap: "--accent-4", mea: "--ink-3", oth: "--muted" };
  const view = (id, label, suffix, yLabel, unit, decimals) => ({ id, label, yLabel, unit, decimals, marginLeft: [36, 44], valueLabels: false, labelEvery: 5, labelEveryNarrow: 10,
    series: [...GROUPS].reverse().map(([k, , lab]) => ({ key: k + suffix, label: lab, color: colors[k] })),
    tipExtra: [{ label: "Tipo de estimativa", key: "typeLabel", suffix: "" }] });
  write("pobreza-extrema-regioes-1990-2026", {
    rows: rows.map((r) => ({ ...r, typeLabel: r.type === "nowcast" ? "projeção do ano (nowcast)" : r.type === "actual" ? "estimativa com inquéritos" : "estimativa com inquéritos de outros anos" })),
    views: [
      view("abs", "Milhões de pessoas", "", "Pessoas a viver com menos de 3 dólares por dia, por região do mundo (milhões)", "", 1),
      view("share", "% dos pobres do mundo", "S", "Distribuição das pessoas a viver com menos de 3 dólares por dia, por região do mundo (% do total mundial)", "%", 1),
    ],
    howToRead: "Cada coluna é um ano e está dividida pelas regiões do Banco Mundial; a altura total é o número de pessoas no mundo a viver com menos de 3 dólares por dia (preços e paridades de poder de compra de 2021). A segunda vista mostra a parte de cada região no total. Os anos de 2025 e 2026 são projeções.",
    summary: s,
  }, rawFiles(dir));
}

// 4. PIB por habitante, Portugal, Coreia do Sul e Espanha, 1950–2022 (Maddison Project Database 2023, via OWID)
{
  const dir = "pib-coreia-portugal";
  const R = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_gdp-per-capita-maddison-project-database_2026-12-22.csv"), "utf8"));
  const D = {}; for (const r of R) (D[r.Entity] ??= {})[+r.Year] = +r["GDP per capita"];
  const C = { pt: "Portugal", kr: "South Korea", es: "Spain", tw: "Taiwan", wd: "World" };
  const years = Array.from({ length: 2022 - 1950 + 1 }, (_, i) => 1950 + i);
  const rows = years.map((y) => ({ x: y, pt: D.Portugal[y] ?? null, kr: D["South Korea"][y] ?? null, es: D.Spain[y] ?? null }));
  const pass = (a, b) => years.find((y) => years.filter((z) => z >= y).every((z) => D[a][z] > D[b][z]));
  const s = { n: rows.length, missing: rows.filter((r) => r.pt == null || r.kr == null || r.es == null).length,
    pt50: D.Portugal[1950], kr50: D["South Korea"][1950], pt60: D.Portugal[1960], kr60: D["South Korea"][1960], pt22: D.Portugal[2022], kr22: D["South Korea"][2022], es22: D.Spain[2022], es60: D.Spain[1960], tw22: D.Taiwan[2022],
    ratio60: r1((D["South Korea"][1960] / D.Portugal[1960]) * 100), ratio22: r1((D["South Korea"][2022] / D.Portugal[2022] - 1) * 100),
    krPassPt: pass("South Korea", "Portugal"), krFirstAbovePt: years.find((y) => D["South Korea"][y] > D.Portugal[y]), krBelowAgain: years.filter((y) => y > 1996 && y < 2001 && D["South Korea"][y] < D.Portugal[y]).join(","), krPassEs: pass("South Korea", "Spain"), twPassPt: pass("Taiwan", "Portugal"),
    multPt: r1(D.Portugal[2022] / D.Portugal[1950]), multKr: r1(D["South Korea"][2022] / D["South Korea"][1950]), multPt60: r1(D.Portugal[2022] / D.Portugal[1960]), multKr60: r1(D["South Korea"][2022] / D["South Korea"][1960]),
    pt00: D.Portugal[2000], kr00: D["South Korea"][2000], pt01: D.Portugal[2001], kr01: D["South Korea"][2001], pt19: D.Portugal[2019], pt07: D.Portugal[2007], pt13: D.Portugal[2013], kr07: D["South Korea"][2007],
    ptGrow0022: r1((D.Portugal[2022] / D.Portugal[2000] - 1) * 100), krGrow0022: r1((D["South Korea"][2022] / D["South Korea"][2000] - 1) * 100),
    ptEs60: r1((D.Portugal[1960] / D.Spain[1960]) * 100), ptEs22: r1((D.Portugal[2022] / D.Spain[2022]) * 100), wd60: Math.round(D.World[1960]) };
  console.log("PIB", JSON.stringify(s));
  assert(s.n === 73 && s.missing === 0, "pib: 1950–2022 completo para Portugal, Coreia do Sul e Espanha");
  assert(s.pt60 === 4712 && Math.round(s.kr60) === 1548 && s.ratio60 === 32.8, "pib: 1960 Portugal 4 712 $, Coreia 1 548 $ (32,8%, um terço)");
  assert(Math.round(s.pt22) === 28992 && Math.round(s.kr22) === 41321 && s.ratio22 === 42.5, "pib: 2022 Portugal 28 992 $, Coreia 41 321 $ (+42,5%)");
  assert(s.krFirstAbovePt === 1996 && s.krBelowAgain === "1998,1999,2000", "pib: a Coreia passa Portugal pela primeira vez em 1996 e fica abaixo de 1998 a 2000");
  assert(s.krPassPt === 2001 && s.krPassEs === 2011 && s.twPassPt === 1993, "pib: a Coreia passa Portugal em 2001 (e fica à frente), Espanha em 2011; Taiwan passa Portugal em 1993");
  assert(s.multPt === 8.7 && s.multKr === 41.4 && s.ptGrow0022 === 24 && s.krGrow0022 === 78.8, "pib: 1950–2022 Portugal ×8,7, Coreia ×41,4; 2000–2022 Portugal +24,0%, Coreia +78,8%");
  assert(s.ptEs60 === 93.6 && s.ptEs22 === 85, "pib: Portugal em % de Espanha 93,6% (1960) e 85,0% (2022)");
  assert(s.wd60 === 4404 && s.kr60 < s.wd60, "pib: em 1960 a Coreia (1 548 $) estava abaixo da média mundial (4 404 $)");
  SUMMARY.pib = s;
  write("pib-habitante-portugal-coreia-1950-2022", {
    rows,
    config: { x: { min: 1950, max: 2022, ticks: [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2022], tableLabel: "Ano" },
      y: { label: "PIB por habitante (dólares internacionais a preços de 2011)", suffix: " $", decimals: 0, logDefault: true, logMin: 500, logMax: 80000, logTicks: [500, 1000, 2000, 5000, 10000, 20000, 50000], linMin: 0, linMax: 45000, linTicks: [0, 10000, 20000, 30000, 40000] },
      series: [{ key: "pt", label: "Portugal", short: "Portugal", color: "--accent", width: 3 }, { key: "kr", label: "Coreia do Sul", short: "Coreia", color: "--accent-2", width: 2.6 },
        { key: "es", label: "Espanha", short: "Espanha", color: "--ink-3", width: 1.8, dash: true }],
      scaleToggle: true, dots: false, labelMargin: [104, 118], shortEndLabels: true,
      annotations: [{ x: 1960, key: "kr", text: `1960: Coreia ${Math.round((D["South Korea"][1960] / D.Portugal[1960]) * 100)}% de Portugal`, short: `1960: ${Math.round((D["South Korea"][1960] / D.Portugal[1960]) * 100)}%`, anchor: "start", dx: 8, dy: 16 },
        { x: 2001, key: "kr", text: "2001: a Coreia fica à frente de vez", short: "2001", anchor: "end", dx: -8, dy: -10 }],
      howToRead: "Cada linha é a produção anual por habitante de um país, já descontada a inflação e as diferenças de preços entre países. Na escala logarítmica, que aparece primeiro, a mesma inclinação quer dizer o mesmo ritmo de crescimento em percentagem; o botão muda para a escala linear." },
    summary: s,
  }, rawFiles(dir));
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-22.json"), JSON.stringify(SUMMARY, null, 1));
