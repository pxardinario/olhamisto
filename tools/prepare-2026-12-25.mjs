// Transformação reprodutível dos dados brutos da edição de 2026-12-25.
// Uso: node tools/prepare-2026-12-25.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: lines, scatter, bars — ver assets/js/charts.js.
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
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const h = lines[0].split(sep);
  return lines.slice(1).map((l) => { const r = l.split(sep); return Object.fromEntries(h.map((k, i) => [k, r[i]])); });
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
// BPstat (JSON-stat com uma série): pares [data, valor]
function bpstat(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const idx = d.dimension.reference_date.category.index;
  const dates = Array.isArray(idx) ? idx : Object.keys(idx).sort((a, b) => idx[a] - idx[b]);
  const vals = Array.isArray(d.value) ? d.value : dates.map((_, i) => d.value[i]);
  return Object.fromEntries(dates.map((t, i) => [t.slice(0, 7), vals[i]]));
}
const SUMMARY = {};
const pt1 = (x, d = 1) => x.toFixed(d).replace(".", ",");
const MES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const EU27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT", "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"];

const pt0 = (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const ptN = (x, d) => x.toFixed(d).replace(".", ",");
const mlabel = (y, m) => `${MES[m - 1]} ${y}`;
const ym = (y, m) => `${y}-${String(m).padStart(2, "0")}`;

// 1. Cacau (Banco Mundial, em euros) e chocolate no IHPC (Eurostat), índice média de 2019 = 100
{
  const dir = "cacau-chocolate", id = "cacau-chocolate-precos-2019-2026";
  const cmo = parseCSV(fs.readFileSync(path.join(RAW, dir, "cmo-monthly-cacau-cafe-extracao.csv"), "utf8"));
  const cocoaUSD = Object.fromEntries(cmo.map((r) => [r.month.replace("M", "-"), +r.cocoa_usd_kg]));
  const FX = jsonstat(path.join(RAW, dir, "eurostat_ert_bil_eur_m_USD.json"));
  const H = jsonstat(path.join(RAW, dir, "eurostat_prc_hicp_minr_CP01185.json"));
  const months = []; for (let y = 2019; y <= 2026; y++) for (let m = 1; m <= 12; m++) if (y < 2026 || m <= 11) months.push([y, m]);
  const fx = (t) => FX.get({ time: t });
  const eur = (t) => cocoaUSD[t] / fx(t);
  for (const [y, m] of months) { const t = ym(y, m); assert(cocoaUSD[t] > 0 && fx(t) > 0 && H.get({ geo: "PT", time: t }) > 0 && H.get({ geo: "EA", time: t }) > 0, `cacau: ${t} completo`); }
  assert(cocoaUSD["2026-12"] === undefined && !("2026-12" in H.d.dimension.time.category.index), "cacau: último mês novembro de 2026");
  const avg19 = (f) => sum(months.filter(([y]) => y === 2019).map(([y, m]) => f(ym(y, m)))) / 12;
  const bC = avg19(eur), bPT = avg19((t) => H.get({ geo: "PT", time: t })), bEA = avg19((t) => H.get({ geo: "EA", time: t }));
  const rows = months.map(([y, m]) => { const t = ym(y, m); return { x: y + (m - 1) / 12, label: mlabel(y, m), cacau: r1((eur(t) / bC) * 100), pt: r1((H.get({ geo: "PT", time: t }) / bPT) * 100), ea: r1((H.get({ geo: "EA", time: t }) / bEA) * 100), cacauEur: r2(eur(t)), cacauUsd: cocoaUSD[t] }; });
  const peak = (k) => rows.reduce((a, b) => (b[k] > a[k] ? b : a));
  const last = rows[rows.length - 1];
  const pc = peak("cacau"), ppt = peak("pt"), pea = peak("ea");
  const S = {
    cocoaPeakLabel: pc.label, cocoaPeakEur: pc.cacauEur, cocoaPeakUsd: pc.cacauUsd, cocoaPeakIdx: pc.cacau,
    cocoaLastEur: last.cacauEur, cocoaLastUsd: last.cacauUsd, cocoaLastIdx: last.cacau,
    cocoaMinAfterLabel: rows.filter((r) => r.x > pc.x).reduce((a, b) => (b.cacau < a.cacau ? b : a)).label, cocoaMinAfterIdx: rows.filter((r) => r.x > pc.x).reduce((a, b) => (b.cacau < a.cacau ? b : a)).cacau, cocoaMinAfterUsd: rows.filter((r) => r.x > pc.x).reduce((a, b) => (b.cacau < a.cacau ? b : a)).cacauUsd,
    cocoaFallFromPeak: r1((1 - last.cacauEur / pc.cacauEur) * 100),
    cocoaAvg19Eur: r2(bC),
    ptPeakLabel: ppt.label, ptPeakIdx: ppt.pt, ptLastIdx: last.pt, ptFallFromPeak: r1((1 - H.get({ geo: "PT", time: "2026-11" }) / Math.max(...months.map(([y, m]) => H.get({ geo: "PT", time: ym(y, m) })))) * 100),
    eaPeakLabel: pea.label, eaPeakIdx: pea.ea, eaLastIdx: last.ea, eaFallFromPeak: r1((1 - H.get({ geo: "EA", time: "2026-11" }) / Math.max(...months.map(([y, m]) => H.get({ geo: "EA", time: ym(y, m) })))) * 100),
    ptYoY: r1((H.get({ geo: "PT", time: "2026-11" }) / H.get({ geo: "PT", time: "2025-11" }) - 1) * 100),
    eaYoY: r1((H.get({ geo: "EA", time: "2026-11" }) / H.get({ geo: "EA", time: "2025-11" }) - 1) * 100),
    hicpUpdated: H.updated, fxUpdated: FX.updated,
  };
  console.log(S);
  assert(S.eaFallFromPeak === 1.1 && S.ptFallFromPeak === 5.8, "chocolate: −5,8% (PT) e −1,1% (zona euro) face ao máximo");
  assert(S.cocoaPeakLabel === "jan. 2025", "cacau: máximo em janeiro de 2025");
  assert(S.cocoaLastUsd === 5.34 && S.cocoaPeakUsd === 10.75, "cacau: 10,75 $/kg (jan. 2025) e 5,34 $/kg (nov. 2026)");
  write(id, {
    rows,
    config: {
      x: { min: 2019, max: 2026 + 10 / 12, ticks: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Mês" },
      y: { label: "Índice, média de 2019 = 100", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 500, linTicks: [0, 100, 200, 300, 400, 500], logMin: 50, logMax: 600, logTicks: [50, 100, 200, 400] },
      scaleToggle: true, dots: false, labelMargin: [92, 170], shortEndLabels: true,
      series: [
        { key: "cacau", label: "Cacau no mercado mundial (em euros)", short: "Cacau", color: "--accent-2", width: 2.4 },
        { key: "pt", label: "Chocolate em Portugal (IHPC)", short: "Portugal", color: "--accent", width: 3 },
        { key: "ea", label: "Chocolate na zona euro (IHPC)", short: "Zona euro", color: "--ink-3", width: 1.8, dash: true },
      ],
      refLine: { value: 100, label: "Média de 2019", short: "2019" },
      annotations: [
        { x: pc.x, key: "cacau", text: `${pc.label}: ${pt1(pc.cacau)}`, short: pt1(pc.cacau, 0), anchor: "start", dx: 8, dy: -4 },
      ],
      howToRead: "As três linhas partem da mesma base: a média de 2019 vale 100. Um valor de 200 significa o dobro do preço médio de 2019. A linha azul é o preço do cacau em bruto nas bolsas de Nova Iorque e Londres, convertido para euros; as outras duas são os preços do chocolate e produtos de cacau pagos pelos consumidores.",
    },
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

// 2. Baterias de iões de lítio: preço das células e produção acumulada (lei de Wright)
{
  const dir = "baterias-precos", id = "baterias-litio-preco-1991-2024";
  const rowsR = parseCSV(fs.readFileSync(path.join(RAW, dir, "historical_battery_costs.csv"), "utf8")).map((r) => ({ year: +r.year, price: +r.price, cum: r.cumulative_production === "" ? null : +r.cumulative_production }));
  assert(rowsR.length === 34 && rowsR[0].year === 1991 && rowsR[33].year === 2024, "baterias: 34 anos, 1991–2024");
  assert(rowsR[33].cum === null && rowsR.slice(0, 33).every((r) => r.cum > 0), "baterias: produção acumulada até 2023");
  const fit = rowsR.filter((r) => r.cum);
  const X = fit.map((r) => Math.log(r.cum)), Y = fit.map((r) => Math.log(r.price));
  const mx = sum(X) / X.length, my = sum(Y) / Y.length;
  const b = sum(X.map((x, i) => (x - mx) * (Y[i] - my))) / sum(X.map((x) => (x - mx) ** 2)), a = my - b * mx;
  const ss = sum(Y.map((y) => (y - my) ** 2)), sr = sum(Y.map((y, i) => (y - (a + b * X[i])) ** 2));
  const learning = (1 - 2 ** b) * 100, r2v = 1 - sr / ss;
  const p = Object.fromEntries(rowsR.map((r) => [r.year, r.price])), c = Object.fromEntries(rowsR.map((r) => [r.year, r.cum]));
  const S = {
    p1991: r1(p[1991]), p2024: p[2024], p2023: p[2023], p2021: p[2021], p2022: p[2022], p2010: r1(p[2010]),
    fall: r1((1 - p[2024] / p[1991]) * 100), times: Math.round(p[1991] / p[2024]),
    cum2023: r1(c[2023]), cum2010: r1(c[2010]), doublings: r1(Math.log2(c[2023] / c[1991])),
    b: Math.round(b * 1000) / 1000, learning: r1(learning), r2: Math.round(r2v * 100) / 100,
    rise2022: r1((p[2022] / p[2021] - 1) * 100), fall2024: r1((1 - p[2024] / p[2023]) * 100),
  };
  const slope = (y0, y1) => { const q = fit.filter((r) => r.year >= y0 && r.year <= y1); const xs = q.map((r) => Math.log(r.cum)), ys = q.map((r) => Math.log(r.price)); const ax = sum(xs) / xs.length, ay = sum(ys) / ys.length; return sum(xs.map((x, i) => (x - ax) * (ys[i] - ay))) / sum(xs.map((x) => (x - ax) ** 2)); };
  S.lr1990s = r1((1 - 2 ** slope(1991, 2000)) * 100); S.lr2010 = r1((1 - 2 ** slope(2010, 2023)) * 100);
  assert(Math.round(S.lr1990s) === 7 && Math.round(S.lr2010) === 33, "baterias: cerca de 7% por duplicação em 1991–2000 e 33% em 2010–2023");
  console.log(S);
  assert(S.p2024 === 78 && S.p2023 === 111 && S.p2022 === 132 && S.p2021 === 119, "baterias: 119, 132, 111 e 78 $/kWh (2021–2024)");
  const xl = (v) => (v >= 100 ? pt0(v) : ptN(Number(v.toPrecision(2)), Math.max(0, 1 - Math.floor(Math.log10(v))))) + " GWh";
  const fitLine = (cx) => Math.exp(a + b * Math.log(cx));
  write(id, {
    rows: fit.map((r) => ({ x: r.cum, y: Math.round(r.price * 10) / 10, label: String(r.year), group: "ano", xLabel: xl(r.cum) })),
    config: {
      x: { label: "Produção mundial acumulada de baterias de iões de lítio (GWh)", short: "Produção acumulada (GWh)", tipLabel: "Produção acumulada até esse ano", min: 0.0001, max: 10000, log: true, sci: true, ticks: [0.0001, 0.001, 0.01, 0.1, 1, 10, 100, 1000, 10000], decimals: 0 },
      y: { label: "Preço das células ($ de 2024 por kWh)", short: "$/kWh (de 2024)", tipLabel: "Preço das células", min: 50, max: 12000, log: true, ticks: [50, 100, 200, 500, 1000, 2000, 5000, 10000], decimals: 0, tipDecimals: 0 },
      groups: [{ key: "ano", label: "Um ponto por ano (1991–2023)", color: "--accent-2" }],
      trends: [{ x0: Math.exp((Math.log(12000) - a) / b), y0: 12000, x1: c[2023], y1: fitLine(c[2023]), text: `Tendência: −${pt1(learning)}% por duplicação`, short: `−${pt1(learning, 0)}% por duplicação`, anchor: "end", lx: 300, ly: fitLine(300) / 2.6 }],
      notes: [
        { x: 0.00013 * 1.6, y: p[1991], text: `1991: ${pt0(p[1991])} $/kWh`, short: `1991: ${pt0(p[1991])} $`, anchor: "start" },
        { x: c[2022] / 1.4, y: p[2022] / 1.75, text: `2022: +${pt1(S.rise2022)}%`, short: `2022: +${pt1(S.rise2022)}%`, anchor: "end" },
      ],
      howToRead: "Cada ponto é um ano, de 1991 a 2023. Para a direita, mais baterias produzidas no mundo desde o início; para cima, preço mais alto. Os dois eixos estão em escala logarítmica: cada marca vale dez vezes (no eixo horizontal) a anterior. Numa escala assim, uma descida a ritmo constante por cada duplicação da produção aparece como uma linha reta, a tracejado.",
    },
    summary: { ...S, a: Math.round(a * 1000) / 1000 },
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

// 3. Aves comuns na UE: índices PECBMS por tipo de espécie (estimativa alisada, 1990 = 100)
{
  const dir = "aves-comuns-ue", id = "aves-agricolas-ue-1990-2024";
  const B = jsonstat(path.join(RAW, dir, "eurostat_env_bio3.json"));
  const g = (sp, t, st = "SME") => B.get({ statinfo: st, comspec: sp, unit: "I90", geo: "EU27_2020", time: t });
  const YEARS = Array.from({ length: 35 }, (_, i) => 1990 + i);
  for (const y of YEARS) assert(g("CO_ALL", String(y)) != null && g("CO_FARM", String(y)) != null && g("CO_FOR", String(y)) != null, `aves: ${y} completo`);
  const rows = YEARS.map((y) => ({ x: y, label: String(y), all: r1(g("CO_ALL", String(y))), farm: r1(g("CO_FARM", String(y))), forest: r1(g("CO_FOR", String(y))) }));
  const S = {
    farm2024: g("CO_FARM", "2024"), forest2024: g("CO_FOR", "2024"), all2024: g("CO_ALL", "2024"),
    farmFall: r1(100 - g("CO_FARM", "2024")), forestFall: r1(100 - g("CO_FOR", "2024")), allFall: r1(100 - g("CO_ALL", "2024")),
    farm2000: g("CO_FARM", "2000"), farm2010: g("CO_FARM", "2010"), farm2020: g("CO_FARM", "2020"),
    farmFall2010_24: r1((1 - g("CO_FARM", "2024") / g("CO_FARM", "2010")) * 100),
    forestMin: String(YEARS.reduce((a, b) => (g("CO_FOR", String(b)) < g("CO_FOR", String(a)) ? b : a))), forestMinV: Math.min(...YEARS.map((y) => g("CO_FOR", String(y)))),
    farmNsme2024: g("CO_FARM", "2024", "NSME"),
    farmSlope10: r2((g("CO_FARM", "2024") - g("CO_FARM", "2014")) / 10),
    updated: B.updated,
  };
  // índice de aves agrícolas de Portugal (env_bio2, 2000 = 100), só para a nota metodológica
  const P = jsonstat(path.join(RAW, dir, "eurostat_env_bio2.json"));
  const ptYears = YEARS.filter((y) => P.get({ geo: "PT", time: String(y) }) != null);
  S.ptFirst = ptYears[0]; S.ptLast = ptYears[ptYears.length - 1]; S.ptLastV = P.get({ geo: "PT", time: String(S.ptLast) }); S.ptFlag = P.flag({ geo: "PT", time: String(S.ptLast) });
  console.log(S);
  assert(S.forestMin === "2010", "aves: mínimo das florestais em 2010 (empatado com 2011)");
  assert(S.farm2024 === 58.67 && S.forest2024 === 92.45 && S.all2024 === 82.84, "aves: 58,67 / 92,45 / 82,84 em 2024");
  write(id, {
    rows,
    config: {
      x: { min: 1990, max: 2024, ticks: [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024], tableLabel: "Ano" },
      y: { label: "Índice das populações de aves comuns na UE (1990 = 100)", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 110, linTicks: [0, 20, 40, 60, 80, 100] },
      dots: false, labelMargin: [86, 170], shortEndLabels: true,
      series: [
        { key: "forest", label: "Aves de florestas (34 espécies)", short: "Florestais", color: "--ink-3", width: 1.8 },
        { key: "all", label: "Todas as aves comuns (168 espécies)", short: "Todas", color: "--ink-2", width: 1.8, dash: true },
        { key: "farm", label: "Aves de meios agrícolas (39 espécies)", short: "Agrícolas", color: "--accent-2", width: 3 },
      ],
      refLine: { value: 100, label: "1990", short: "1990" },
      annotations: [{ x: 2024, key: "farm", text: `2024: ${pt1(S.farm2024)}`, short: pt1(S.farm2024), anchor: "end", dx: -8, dy: 16 }],
      howToRead: "Cada linha resume a evolução média das populações de um grupo de espécies, contadas todos os anos, sobretudo por observadores voluntários. O valor de 1990 vale 100: um índice de 60 quer dizer que a população média do grupo caiu 40% desde então. Não é o número de aves, é a variação.",
    },
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

// 4. Mortalidade de inverno: óbitos por dia de dezembro a março face aos oito meses à volta (método do ONS)
{
  const dir = "mortalidade-inverno", id = "mortalidade-inverno-portugal-ue-2009-2025";
  const M = jsonstat(path.join(RAW, dir, "eurostat_demo_mmonth_2009-2025.json"));
  const days = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const perDay = (g, list) => { let s = 0, d = 0; for (const [y, m] of list) { const v = M.get({ geo: g, time: String(y), month: `M${String(m).padStart(2, "0")}` }); if (v == null) return null; s += v; d += days(y, m); } return s / d; };
  const ewm = (g, y) => {
    const w = perDay(g, [[y, 12], [y + 1, 1], [y + 1, 2], [y + 1, 3]]);
    const n = perDay(g, [[y, 8], [y, 9], [y, 10], [y, 11], [y + 1, 4], [y + 1, 5], [y + 1, 6], [y + 1, 7]]);
    return w == null || n == null ? null : (w / n - 1) * 100;
  };
  const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
  const PRE = Array.from({ length: 10 }, (_, i) => 2009 + i), REC = [2022, 2023, 2024];
  const mean = (g, ys) => { const v = ys.map((y) => ewm(g, y)); return v.some((q) => q == null) ? null : sum(v) / v.length; };
  const W = jsonstat(path.join(RAW, dir, "eurostat_ilc_mdes01_2025.json"));
  const warm = (g) => W.get({ hhcomp: "TOTAL", rskpovth: "TOTAL", unit: "PC", geo: g, time: "2025" });
  const rows = EU27.map((g) => ({ label: NAMES[g], code: g, highlight: g === "PT", pre: mean(g, PRE) == null ? null : r1(mean(g, PRE)), rec: mean(g, REC) == null ? null : r1(mean(g, REC)), ...(g === "DE" ? { note: "Sem dados mensais completos em vários anos" } : {}) }));
  const rank = (k) => rows.filter((r) => r[k] != null).sort((a, b) => b[k] - a[k]);
  const pre = rank("pre"), rec = rank("rec");
  const ptW = PRE.map((y) => r1(ewm("PT", y))), ptR = REC.map((y) => r1(ewm("PT", y)));
  const S = {
    nPre: pre.length, nRec: rec.length, pre1: pre[0].code, pre2: pre[1].code, rec1: rec[0].code, rec2: rec[1].code,
    ptPre: rows.find((r) => r.code === "PT").pre, ptRec: rows.find((r) => r.code === "PT").rec,
    fiPre: rows.find((r) => r.code === "FI").pre, fiRec: rows.find((r) => r.code === "FI").rec,
    sePre: rows.find((r) => r.code === "SE").pre, esPre: rows.find((r) => r.code === "ES").pre, esRec: rows.find((r) => r.code === "ES").rec,
    mtPre: rows.find((r) => r.code === "MT").pre, mtRec: rows.find((r) => r.code === "MT").rec,
    ptWinters: ptW.join(" | "), ptRecWinters: ptR.join(" | "), ptMax: Math.max(...ptW), ptMaxWinter: `${PRE[ptW.indexOf(Math.max(...ptW))]}/${PRE[ptW.indexOf(Math.max(...ptW))] + 1}`,
    ptWarm: warm("PT"), fiWarm: warm("FI"), euWarm: warm("EU27_2020"), esWarm: warm("ES"), mtWarm: warm("MT"),
    missingPre: rows.filter((r) => r.pre == null).map((r) => r.code).join(","), missingRec: rows.filter((r) => r.rec == null).map((r) => r.code).join(","),
    updated: M.updated, flag2025: M.flag({ geo: "PT", time: "2025", month: "M07" }),
  };
  console.log(S);
  assert(S.pre1 === "MT" && S.pre2 === "PT" && S.rec1 === "PT", "inverno: Portugal 2.º em 2009–2019 e 1.º em 2022–2025");
  assert(S.ptPre === 28.6 && S.fiPre === 11.5 && S.ptRec === 22.3, "inverno: PT 28,6% e FI 11,5% (2009/10–2018/19), PT 22,3% (2022/23–2024/25)");
  write(id, {
    rows,
    config: {
      views: [
        { id: "pre", label: "Invernos 2009/10–2018/19", key: "pre", axisLabel: "Mortes a mais por dia, de dezembro a março, face aos oito meses à volta (média de 10 invernos, %)", axisShort: "Mortes a mais no inverno, 2009–2019 (%)" },
        { id: "rec", label: "Invernos 2022/23–2024/25", key: "rec", axisLabel: "Mortes a mais por dia, de dezembro a março, face aos oito meses à volta (média de 3 invernos, %)", axisShort: "Mortes a mais no inverno, 2022–2025 (%)" },
      ],
      unit: "%", decimals: 1, signed: false, highlightLabel: "Portugal", posLabel: "Mortes a mais no inverno",
      howToRead: "Para cada inverno, compara-se a média de óbitos por dia de dezembro a março com a média dos quatro meses anteriores (agosto a novembro) e dos quatro seguintes (abril a julho). Um valor de 20% quer dizer que, no inverno, morreram por dia mais 20% de pessoas do que no resto do ano. Os botões mudam o período.",
      sorts: [["value", "Por percentagem"], ["label", "Por nome"]],
    },
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

console.log(JSON.stringify(SUMMARY).length > 10 ? "resumos escritos" : "");
