// Transformação reprodutível dos dados brutos da edição de 2026-12-18.
// Uso: node tools/prepare-2026-12-18.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: bars, columns — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
  const dir = path.join(OUT, id);
  fs.mkdirSync(path.join(dir, "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data, null, 1));
  for (const f of rawFiles) {
    if (typeof f === "string") fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
    else fs.writeFileSync(path.join(dir, "raw", f.name), f.content);
  }
}
const rawFiles = (dir) => fs.readdirSync(path.join(RAW, dir)).map((f) => path.join(RAW, dir, f));
function parseCSV(text, sep = ",") {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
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
  const has = (dim, code) => d.dimension[dim].category.index[code] !== undefined;
  const get = (c) => { const v = d.value[key(c)]; return v == null ? null : v; };
  const flag = (c) => (d.status || {})[key(c)] || null;
  return { d, get, flag, has, updated: d.updated };
}
const EU27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT", "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"];
const NOMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia", EU27_2020: "UE" };

// 1. Rendimento agrícola real por unidade de trabalho (indicador A), Eurostat aact_eaa06, variação anual
{
  const J = jsonstat(path.join(RAW, "rendimento-agricola-ue-2026", "eurostat_aact_eaa06_IND_A_I_N_1_2026-12-18.json"));
  const L = jsonstat(path.join(RAW, "rendimento-agricola-ue-2026", "eurostat_aact_eaa06_RFI_AWU_CLV20_2026-12-18.json"));
  const v = (g, y) => J.get({ geo: g, time: String(y) });
  const lv = (g, y) => L.get({ geo: g, time: String(y) });
  const ch = (g, y) => (v(g, y) == null ? null : r1(v(g, y) - 100));
  const rows = [...EU27, "EU27_2020"].filter((g) => v(g, 2026) != null).map((g) => ({
    label: NOMES[g], code: g, highlight: g === "PT", total: g === "EU27_2020",
    v26: ch(g, 2026), v25: ch(g, 2025), lvl26: lv(g, 2026) == null ? null : Math.round(lv(g, 2026)),
  }));
  const years = Object.keys(J.d.dimension.time.category.index).filter((y) => v("EU27_2020", y) != null);
  const euSeries = years.map((y) => [Number(y), r2(v("EU27_2020", y) - 100)]);
  const prevMin = euSeries.filter(([y]) => y < 2026).sort((a, b) => a[1] - b[1])[0];
  const ctry = rows.filter((q) => !q.total);
  const up = ctry.filter((q) => v(q.code, 2026) > 100).map((q) => q.code);
  const worst = [...ctry].sort((a, b) => a.v26 - b.v26).slice(0, 3).map((q) => `${q.code}:${q.v26}`);
  const flags26 = [...EU27, "EU27_2020"].map((g) => J.flag({ geo: g, time: "2026" })).filter((f) => f === "e");
  const s = {
    updated: J.updated, firstEU: euSeries[0][0], eu26: r1(v("EU27_2020", 2026) - 100), eu25: r1(v("EU27_2020", 2025) - 100),
    pt26: r1(v("PT", 2026) - 100), pt25: r1(v("PT", 2025) - 100), prevMinEU: `${prevMin[0]}:${r1(prevMin[1])}`,
    nCountries: ctry.length, up: up.join(","), nUp: up.length, worst: worst.join(","),
    euLvl26: Math.round(lv("EU27_2020", 2026)), euLvl25: Math.round(lv("EU27_2020", 2025)), ptLvl26: Math.round(lv("PT", 2026)), ptLvl25: Math.round(lv("PT", 2025)),
    flags26: flags26.length, es26: ch("ES", 2026), fr26: ch("FR", 2026), de26: ch("DE", 2026), it26: ch("IT", 2026),
  };
  const data = {
    rows,
    config: {
      views: [
        { id: "v26", label: "2026", key: "v26", axisLabel: "Variação do rendimento agrícola real por trabalhador em 2026, face a 2025 (%)", axisShort: "Variação em 2026 (%)", ref: 0 },
        { id: "v25", label: "2025", key: "v25", axisLabel: "Variação do rendimento agrícola real por trabalhador em 2025, face a 2024 (%)", axisShort: "Variação em 2025 (%)", ref: 0 },
      ],
      unit: "%", decimals: 1, pinned: ["UE"], highlightLabel: "Portugal", posLabel: "Subida", negLabel: "Descida",
      howToRead: "Cada barra mostra quanto variou, num ano, o rendimento real dos fatores agrícolas por unidade de trabalho a tempo inteiro (o indicador A do Eurostat), já descontada a inflação. Os valores de 2026 são as primeiras estimativas dos países, publicadas em dezembro, e serão revistos.",
      sorts: [["value", "Por variação"], ["label", "Por nome"]],
    },
    summary: s,
  };
  write("rendimento-agricola-ue-2026", data, rawFiles("rendimento-agricola-ue-2026"));
  assert(s.updated.startsWith("2026-12-16"), "agr: dados do Eurostat atualizados a 16-12-2026");
  assert(s.eu26 === -14.8, "agr: UE −14,8% em 2026");
  assert(s.firstEU === 2006 && s.prevMinEU === "2009:-11.5", "agr: série da UE desde 2006; maior queda anterior foi 2009 (−11,5%) — 2026 é a maior da série");
  assert(s.pt26 === 0.8 && s.pt25 === -4.8, "agr: Portugal +0,8% em 2026 (−4,8% em 2025)");
  assert(s.nCountries === 27 && s.nUp === 5 && s.up === "BG,CY,PT,FI,SE", "agr: só cinco Estados-membros subiram (Bulgária, Portugal, Chipre, Finlândia, Suécia)");
  assert(s.worst === "SI:-49.8,HU:-48.7,LT:-43.9" && v("SI", 2026) === 50.15, "agr: maiores quedas na Eslovénia (índice 50,15: quase metade), Hungria (−48,7%) e Lituânia (−43,9%)");
  assert(s.eu25 === 8.1, "agr: UE +8,1% em 2025");
  assert(s.flags26 === 28, "agr: todos os valores de 2026 (27 países e UE) estão marcados «e» (estimativa)");
  assert(s.de26 === -33.1 && s.fr26 === -12 && s.es26 === -7.7 && s.it26 === -4.7, "agr: Alemanha −33,1%, França −12,0%, Espanha −7,7%, Itália −4,7%");
  assert(s.euLvl26 === 20230 && s.ptLvl26 === 18846, "agr: rendimento por trabalhador em 2026 a preços de 2020: UE 20 230 €, Portugal 18 846 €");
  console.log("agr summary", JSON.stringify(s));
}

// 2. Buraco do ozono da Antártida, NASA Ozone Watch: área média 7 set.–13 out. e ozono mínimo médio 21 set.–16 out.
{
  const html = fs.readFileSync(path.join(RAW, "ozono-antartida", "nasa_ozonewatch_annual_data_2026-12-18.html"), "utf8");
  const txt = html.replace(/<script[\s\S]*?<\/script>/g, "");
  const trs = [...txt.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => c[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()));
  const pub = {};
  for (const c of trs) if (c.length === 3 && /^(19|20)\d\d$/.test(c[0])) pub[Number(c[0])] = { area: Number(c[1]), min: Number(c[2]) };
  const daily = (kind, y) => fs.readFileSync(path.join(RAW, "ozono-antartida", `${kind}_${y}_toms+omi+omps.txt`), "utf8").split("\n").filter((l) => l.startsWith(String(y))).map((l) => l.trim().split(/\s+/)).map((p) => ({ d: p[0], v: Number(p[1]) }));
  const winMean = (kind, y, a, b) => { const sel = daily(kind, y).filter((q) => q.d >= `${y}-${a}` && q.d <= `${y}-${b}` && q.v > -999); return { n: sel.length, m: sel.reduce((s, q) => s + q.v, 0) / sel.length }; };
  const calc = (y) => ({ area: winMean("to3areas", y, "09-07", "10-13"), min: winMean("to3mins", y, "09-21", "10-16") });
  for (const y of [2024, 2025]) {
    const c = calc(y);
    assert(c.area.n === 37 && Math.abs(r1(c.area.m) - pub[y].area) < 0.051 && c.min.n === 26 && Math.abs(r1(c.min.m) - pub[y].min) < 0.051, `oz: o cálculo a partir dos valores diários reproduz o publicado em ${y} (${pub[y].area} milhões de km², ${pub[y].min} DU)`);
  }
  const c26 = calc(2026);
  const a26 = r1(c26.area.m), m26 = r1(c26.min.m);
  const all = { ...pub, 2026: { area: a26, min: m26 } };
  const yrs = Object.keys(all).map(Number).sort((a, b) => a - b);
  const rows = [];
  for (let y = 1979; y <= 2026; y++) rows.push({ cat: String(y), area: all[y] ? all[y].area : null, min: all[y] ? all[y].min : null, alt: y === 2026 });
  const larger = yrs.filter((y) => all[y].area > a26);
  const rank = larger.length + 1;
  const since = Math.max(...yrs.filter((y) => y < 2026 && all[y].area >= a26));
  const top = [...yrs].sort((a, b) => all[b].area - all[a].area).slice(0, 10);
  const deeperTop = top.filter((y) => y !== 2026 && all[y].min < m26);
  const pos26 = daily("to3areas", 2026).filter((q) => q.v > 0 && q.d >= "2026-07-01");
  const lastPos26 = pos26.at(-1).d, lastValid26 = daily("to3areas", 2026).filter((q) => q.v > -999).at(-1).d;
  const max26 = daily("to3areas", 2026).filter((q) => q.v > -999).sort((a, b) => b.v - a.v)[0];
  const s = {
    first: 1979, last: 2026, missing: yrs.length === 47 && !all[1995] ? "1995" : "?", n: yrs.length,
    a26, m26, nArea26: c26.area.n, nMin26: c26.min.n, rank, larger: larger.join(","), since,
    top10: top.join(","), deeperTop: deeperTop.length, a25: pub[2025].area, m25: pub[2025].min, a2000: pub[2000].area, a2006: pub[2006].area, m2006: pub[2006].min, a2015: pub[2015].area, m2015: pub[2015].min, m1994: pub[1994].min,
    minOfMins: yrs.reduce((b, y) => (all[y].min < all[b].min ? y : b), 1979), max26: `${max26.d}:${max26.v}`, a2019: pub[2019].area,
    a1979: pub[1979].area, m1979: pub[1979].min, lastPos26, lastValid26,
  };
  const data = {
    rows,
    views: [
      { id: "area", label: "Área", yLabel: "Área média do buraco do ozono entre 7 de setembro e 13 de outubro (milhões de km²)", unit: " milhões de km²", decimals: 1, marginLeft: [30, 40], valueLabels: false, labelEvery: 5, labelEveryNarrow: 10,
        series: [{ key: "area", label: "Área média", color: "--ink-3", altColor: "--accent-2", altLabel: "2026" }],
        notes: [{ cat: "2006", text: "2006: 26,6", short: "26,6" }, { cat: "2015", text: "2015: 25,6", short: "25,6" }, { cat: "2026", text: "2026: 24,9", short: "24,9" }] },
      { id: "min", label: "Ozono mínimo", yLabel: "Mínimo diário de ozono total no hemisfério sul, média de 21 de setembro a 16 de outubro (unidades Dobson; menos é um buraco mais fundo)", unit: " DU", decimals: 1, marginLeft: [30, 40], valueLabels: false, labelEvery: 5, labelEveryNarrow: 10,
        series: [{ key: "min", label: "Ozono mínimo", color: "--ink-3", altColor: "--accent-2", altLabel: "2026" }],
        notes: [{ cat: "1994", text: "1994: 92,3", short: "92,3" }, { cat: "2006", text: "2006: 98,4", short: "98,4" }, { cat: "2026", text: "2026: 123,2", short: "123,2" }] },
    ],
    summary: s,
  };
  write("buraco-ozono-antartida-1979-2026", data, rawFiles("ozono-antartida"));
  assert(Object.keys(pub).length === 46 && !pub[1995] && pub[1979].area === 0.1 && pub[2025].area === 18.7, "oz: tabela da NASA com 47 anos (1979–2025, sem 1995)");
  assert(c26.area.n === 37 && c26.min.n === 26, "oz: 2026 com os 37 dias da janela da área e os 26 da janela do mínimo, sem falhas");
  assert(a26 === 24.9 && m26 === 123.2, "oz: 2026 — área média 24,9 milhões de km², ozono mínimo médio 123,2 DU");
  assert(rank === 7 && s.larger === "1998,2001,2003,2006,2008,2015", "oz: 2026 é o 7.º maior em área (maiores: 1998, 2001, 2003, 2006, 2008, 2015)");
  assert(since === 2015, "oz: o maior desde 2015");
  assert(s.deeperTop === 9 && s.top10 === "2006,1998,2003,2015,2008,2001,2026,2000,2011,2005", "oz: entre os dez maiores buracos, os outros nove foram todos mais fundos (ozono mínimo mais baixo) do que o de 2026");
  assert(pub[2015].area === 25.6 && pub[2015].min === 117.2 && pub[2006].area === 26.6 && pub[2006].min === 98.4, "oz: 2015 — 25,6 e 117,2 DU; 2006 — 26,6 e 98,4 DU");
  assert(s.minOfMins === 1994 && pub[1994].min === 92.3, "oz: o buraco mais fundo foi o de 1994 (92,3 DU de mínimo médio)");
  assert(s.max26 === "2026-09-18:27.06", "oz: máximo diário de 2026 a 18 de setembro, 27,1 milhões de km²");
  assert(lastPos26 === "2026-12-04" && lastValid26 >= "2026-12-10", "oz: em 2026, o último dia com área acima de zero foi 4 de dezembro (dados até 15-12)");
  assert(pub[2025].min === 138.3 && pub[2019].area === 9.3, "oz: 2025 com 138,3 DU; 2019 com 9,3 milhões de km²");
  console.log("oz summary", JSON.stringify(s));
}

// 3. Ondas gravitacionais: deteções confirmadas (GWTC cumulativo, GWOSC) por campanha de observação
{
  const ev = Object.values(JSON.parse(fs.readFileSync(path.join(RAW, "ondas-gravitacionais", "gwosc_eventapi_GWTC_2026-12-18.json"), "utf8")).events);
  const runs = JSON.parse(fs.readFileSync(path.join(RAW, "ondas-gravitacionais", "gwosc_api_v2_runs_2026-12-18.json"), "utf8")).results.filter((r) => /^O[1-4]/.test(r.name) && r.name !== "O3GK");
  const gpsDate = (g) => new Date(Date.UTC(1980, 0, 6) + (g - 18) * 1000); // GPS → UTC (18 s de diferença desde 2017)
  const LABEL = { O1: "O1 (2015–16)", O2: "O2 (2016–17)", O3a: "O3a (2019)", O3b: "O3b (2019–20)", O4a: "O4a (2023–24)", O4b: "O4b (2024–25)", O4c: "O4c (2025)" };
  const rows = runs.map((r) => {
    const n = ev.filter((e) => e.GPS >= r.gps_start && e.GPS <= r.gps_end).length;
    const weeks = (r.gps_end - r.gps_start) / 604800;
    return { label: LABEL[r.name], run: r.name, start: gpsDate(r.gps_start).toISOString().slice(0, 10), end: gpsDate(r.gps_end).toISOString().slice(0, 10), weeks: r1(weeks), n, perWeek: r2(n / weeks), highlight: false };
  });
  const tot = rows.reduce((s, q) => s + q.n, 0);
  const g = (k) => rows.find((q) => q.run === k);
  const o12 = g("O1").n + g("O2").n, o3 = g("O3a").n + g("O3b").n, o4 = g("O4a").n + g("O4b").n + g("O4c").n;
  const o4weeks = g("O4a").weeks + g("O4b").weeks + g("O4c").weeks, o12weeks = g("O1").weeks + g("O2").weeks;
  const byMass = [...ev].filter((e) => e.total_mass_source).sort((a, b) => b.total_mass_source - a.total_mass_source)[0];
  const s = {
    nEvents: ev.length, assigned: tot, o12, o3, o4, o4share: r1((o4 / tot) * 100), o12perWeek: r2(o12 / o12weeks), o4perWeek: r2(o4 / o4weeks), o4days: r1((o4weeks * 7) / o4), o12days: r1((o12weeks * 7) / o12),
    first: ev.map((e) => e.commonName).sort()[0], lastEvent: ev.map((e) => e.commonName).sort().at(-1),
    o4cEnd: g("O4c").end, o1Start: g("O1").start, heaviest: `${byMass.commonName}:${byMass.total_mass_source}`,
    catalogs: [...new Set(ev.map((e) => e["catalog.shortName"]))].sort().join(","),
  };
  const data = {
    rows,
    config: {
      views: [
        { id: "perWeek", label: "Por semana", key: "perWeek", axisLabel: "Deteções confirmadas por semana de campanha", axisShort: "Deteções por semana" },
        { id: "n", label: "Total", key: "n", axisLabel: "Deteções confirmadas em cada campanha", axisShort: "Deteções por campanha" },
      ],
      unit: "", decimals: 2, signed: false, independentScale: true, posLabel: "Campanha de observação",
      sorts: [["label", "Por ordem"], ["value", "Por valor"]],
      howToRead: "Cada barra é uma campanha de observação dos detetores LIGO e Virgo (com o KAGRA em parte da O3 e da O4). «Por semana» divide as deteções confirmadas pela duração da campanha em semanas de calendário, incluindo os dias em que os detetores estiveram parados. Entre campanhas, os detetores foram melhorados e não observaram.",
    },
    summary: s,
  };
  // ordenação «Por ordem»: o renderizador ordena por nome; os rótulos começam por O1…O4c, que já ficam por ordem cronológica
  write("ondas-gravitacionais-deteccoes-2015-2025", data, rawFiles("ondas-gravitacionais"));
  assert(s.nEvents === 492 && s.assigned === 492, "gw: 492 deteções no catálogo cumulativo GWTC, todas dentro de uma campanha");
  assert(s.o12 === 11 && s.o3 === 79 && s.o4 === 402, "gw: 11 deteções em O1 e O2, 79 em O3, 402 em O4");
  assert(s.o4share === 81.7, "gw: a O4 deu 81,7% de todas as deteções");
  assert(g("O1").n === 3 && g("O2").n === 8 && g("O4a").n === 140 && g("O4b").n === 161 && g("O4c").n === 101 && g("O3a").n === 44 && g("O3b").n === 35, "gw: O1 3, O2 8, O3a 44, O3b 35, O4a 140, O4b 161, O4c 101");
  assert(s.first === "GW150914" && s.o1Start.startsWith("2015-09") && s.o4cEnd === "2025-11-18" && s.lastEvent.startsWith("GW251117"), "gw: a primeira é GW150914 (O1 começou em setembro de 2015); O4c acabou a 18-11-2025, última deteção a 17-11-2025");
  assert(s.o12perWeek === 0.19 && s.o4perWeek === 3.36, "gw: 0,19 deteções por semana em O1–O2; 3,36 em O4");
  assert(s.o12days === 36.1 && s.o4days === 2.1, "gw: uma deteção a cada 36 dias de campanha em O1–O2; uma a cada 2,1 dias em O4");
  const e150914 = ev.find((e) => e.commonName === "GW150914");
  assert(e150914.luminosity_distance === 470 && Math.round(470 * 3.2616) === 1533, "gw: GW150914 a 470 Mpc de distância de luminosidade (cerca de 1,5 mil milhões de anos-luz)");
  assert(s.heaviest === "GW231123_135430:236", "gw: a mais pesada é GW231123 (236 massas solares no total)");
  console.log("gw summary", JSON.stringify(s), JSON.stringify(rows));
}

// 4. Satélites (cargas úteis) lançados por ano e ainda em órbita, GCAT (J. McDowell), CC BY
{
  const file = path.join(RAW, "satelites-gcat", "gcat_satcat_2026-12-18.tsv");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const head = lines[0].replace(/^#/, "").split("\t");
  const ix = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
  const updatedLine = lines.find((l) => l.startsWith("# Updated"));
  const recs = lines.slice(1).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
  const P = recs.filter((r) => r[ix.Type].trim().startsWith("P"));
  const isSL = (r) => r[ix.Name].trim().startsWith("Starlink");
  const yearOf = (r) => Number(r[ix.LDate].trim().slice(0, 4));
  const inOrbit = (r) => r[ix.Status].trim() === "O";
  const rows = [];
  for (let y = 1957; y <= 2025; y++) {
    const py = P.filter((r) => yearOf(r) === y);
    rows.push({ cat: String(y), sl: py.filter(isSL).length, other: py.filter((r) => !isSL(r)).length, total: py.length, slOrb: py.filter((r) => isSL(r) && inOrbit(r)).length, otherOrb: py.filter((r) => !isSL(r) && inOrbit(r)).length });
  }
  const sum = (a, b, k) => rows.filter((q) => Number(q.cat) >= a && Number(q.cat) <= b).reduce((s, q) => s + q[k], 0);
  const orb = P.filter(inOrbit), orbSL = orb.filter(isSL);
  const s = {
    updated: updatedLine.replace("# Updated", "").trim(), nRecords: recs.length, nPayloads: P.length,
    pre2020: sum(1957, 2019, "total"), y2025: sum(2025, 2025, "total"), sl2025: sum(2025, 2025, "sl"), y2020_25: sum(2020, 2025, "total"), sl2020_25: sum(2020, 2025, "sl"),
    y2019: sum(2019, 2019, "total"), y2015: sum(2015, 2015, "total"), y2026: P.filter((r) => yearOf(r) === 2026).length,
    inOrbit: orb.length, inOrbitSL: orbSL.length, slShareOrbit: r1((orbSL.length / orb.length) * 100),
    inOrbitSince2020: orb.filter((r) => yearOf(r) >= 2020).length, maxYear: [...rows].sort((a, b) => b.total - a.total)[0].cat,
    pre2020Orbit: orb.filter((r) => yearOf(r) < 2020).length, firstYear: Math.min(...P.map(yearOf)),
  };
  s.share2025SL = r1((s.sl2025 / s.y2025) * 100);
  s.shareSince2020Orbit = r1((s.inOrbitSince2020 / s.inOrbit) * 100);
  const data = {
    rows,
    views: [
      { id: "launched", label: "Lançados", yLabel: "Satélites (cargas úteis) lançados por ano (número)", unit: "", decimals: 0, marginLeft: [36, 44], valueLabels: false, labelEvery: 7, labelEveryNarrow: 14,
        series: [{ key: "other", label: "Outros satélites", color: "--ink-3" }, { key: "sl", label: "Starlink (SpaceX)", color: "--accent-2" }],
        line: null, tipExtra: [{ key: "total", label: "Total", suffix: "" }],
        notes: [{ cat: "2025", text: "2025: 4 511", short: "4 511" }] },
      { id: "orbit", label: "Ainda em órbita", yLabel: "Satélites ainda em órbita, por ano de lançamento (número)", unit: "", decimals: 0, marginLeft: [36, 44], valueLabels: false, labelEvery: 7, labelEveryNarrow: 14,
        series: [{ key: "otherOrb", label: "Outros satélites", color: "--ink-3" }, { key: "slOrb", label: "Starlink (SpaceX)", color: "--accent-2" }],
        line: null, tipExtra: [] },
    ],
    summary: s,
  };
  // o bruto completo (19 MB) fica em raw/satelites-gcat/; no dataset publicado vai um extrato das cargas úteis com as colunas usadas
  const cols = ["JCAT", "Type", "Name", "LDate", "Status"];
  const extract = [updatedLine, "# Extrato do GCAT satcat.tsv: só objetos com Type a começar por P (cargas úteis), colunas JCAT, Type, Name, LDate, Status, sem outras alterações.", cols.join("\t"), ...P.map((r) => cols.map((c) => r[ix[c]]).join("\t"))].join("\n") + "\n";
  write("satelites-lancados-orbita-1957-2026", data, [path.join(RAW, "satelites-gcat", "FONTE.md"), { name: "gcat_satcat_cargas_uteis_2026-12-18.tsv", content: extract }]);
  assert(s.updated.startsWith("2026 Dec 17"), "sat: catálogo GCAT atualizado a 17-12-2026");
  assert(s.nPayloads === 27852 && s.firstYear === 1957, "sat: 27 852 cargas úteis catalogadas desde 1957");
  assert(s.pre2020 === 9531, "sat: 9 531 satélites lançados de 1957 a 2019");
  assert(s.y2020_25 === 15747 && s.y2020_25 > s.pre2020 && s.sl2020_25 === 10629, "sat: 15 747 lançados (10 629 Starlink) de 2020 a 2025, mais do que em 63 anos anteriores");
  assert(s.y2025 === 4511 && s.sl2025 === 3169 && s.share2025SL === 70.3 && s.maxYear === "2025", "sat: recorde de 4 511 em 2025, dos quais 3 169 Starlink (70,3%)");
  assert(s.y2019 === 478, "sat: 478 lançados em 2019");
  assert(rows.find((q) => q.cat === "2019").other === 358 && rows.find((q) => q.cat === "2025").other === 1342, "sat: sem a Starlink, 358 em 2019 e 1 342 em 2025");
  assert(s.y2026 === 2574, "sat: 2 574 cargas úteis de 2026 catalogadas até 17-12 (fora do gráfico)");
  assert(s.pre2020Orbit === 3819, "sat: dos lançados até 2019, 3 819 continuam em órbita");
  assert(s.inOrbit === 18585 && s.inOrbitSL === 10542 && s.slShareOrbit === 56.7, "sat: 18 585 satélites em órbita, 10 542 Starlink (56,7%)");
  assert(s.inOrbitSince2020 === 14766 && s.shareSince2020Orbit === 79.5, "sat: 14 766 dos satélites em órbita (79,5%) foram lançados desde 2020");
  console.log("sat summary", JSON.stringify(s));
}
