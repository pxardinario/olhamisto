// Transformação reprodutível dos dados brutos da edição de 2026-12-28.
// Uso: node tools/prepare-2026-12-28.mjs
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
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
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
  return { d, get, updated: d.updated };
}
function bpstat(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const idx = d.dimension.reference_date.category.index;
  const dates = Array.isArray(idx) ? idx : Object.keys(idx).sort((a, b) => idx[a] - idx[b]);
  const vals = Array.isArray(d.value) ? d.value : dates.map((_, i) => d.value[i]);
  return Object.fromEntries(dates.map((t, i) => [t.slice(0, 7), vals[i]]));
}
const SUMMARY = {};
const MES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const ym = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
const ptN = (x, d = 1) => x.toFixed(d).replace(".", ",");

// 1. Reservas de ouro do Banco de Portugal (BPstat 12469159, M€, fim de mês) e preço do ouro em euros
{
  const dir = "ouro-bdp", id = "ouro-reservas-banco-portugal-2001-2026";
  const V = bpstat(path.join(RAW, dir, "bpstat_12469159.json"));
  const G = Object.fromEntries(parseCSV(fs.readFileSync(path.join(RAW, dir, "cmo-monthly-ouro-extracao.csv"), "utf8")).map((r) => [r.month.replace("M", "-"), +r.gold_usd_troy_oz]));
  const FX = jsonstat(path.join(RAW, dir, "eurostat_ert_bil_eur_m_USD.json"));
  const months = []; for (let y = 2001; y <= 2026; y++) for (let m = 1; m <= 12; m++) if (y < 2026 || m <= 11) months.push([y, m]);
  assert(Object.keys(V).length === 311 && Object.keys(V)[0] === "2001-01" && Object.keys(V).at(-1) === "2026-11", "ouro: 311 meses, jan. 2001 a nov. 2026");
  for (const [y, m] of months) { const t = ym(y, m); if (!(V[t] > 0 && G[t] > 0 && FX.get({ time: t }) > 0)) assert(false, `ouro: ${t} completo`); }
  assert(true, "ouro: todos os meses com valor, preço e câmbio");
  const priceEur = (t) => G[t] / FX.get({ time: t });
  const base = (f) => sum(months.filter(([y]) => y === 2001).map(([y, m]) => f(ym(y, m)))) / 12;
  const bV = base((t) => V[t]), bP = base(priceEur);
  const rows = months.map(([y, m]) => { const t = ym(y, m); return { x: y + (m - 1) / 12, label: `${MES[m - 1]} ${y}`, valor: r2(V[t] / 1000), iValor: r1((V[t] / bV) * 100), iPreco: r1((priceEur(t) / bP) * 100), precoEur: Math.round(priceEur(t)) }; });
  const pk = rows.reduce((a, b) => (b.valor > a.valor ? b : a)), last = rows.at(-1), first = rows[0];
  const dec = (y) => rows.find((r) => r.label === `dez. ${y}`);
  // correlação entre as variações mensais do valor e do preço (em euros)
  const dv = [], dp = [];
  for (let i = 1; i < months.length; i++) { const a = ym(...months[i - 1]), b = ym(...months[i]); dv.push(Math.log(V[b] / V[a])); dp.push(Math.log(priceEur(b) / priceEur(a))); }
  const mean = (a) => sum(a) / a.length, mv = mean(dv), mp = mean(dp);
  const corr = sum(dv.map((x, i) => (x - mv) * (dp[i] - mp))) / Math.sqrt(sum(dv.map((x) => (x - mv) ** 2)) * sum(dp.map((x) => (x - mp) ** 2)));
  const S = {
    jan2001: r1(V["2001-01"] / 1000), dez2015: r1(V["2015-12"] / 1000), dez2024: r1(V["2024-12"] / 1000), dez2025: r1(V["2025-12"] / 1000),
    peakLabel: pk.label, peak: r1(pk.valor), last: r1(last.valor), lastLabel: last.label,
    multPeak: r1(pk.valor / first.valor), multLast: r1(last.valor / first.valor),
    fallFromPeak: r1((1 - V["2026-11"] / V["2026-02"]) * 100),
    rise2025: r1((V["2025-12"] / V["2024-12"] - 1) * 100),
    iValorLast: last.iValor, iPrecoLast: last.iPreco, iValorPeak: pk.iValor,
    priceEurJan2001: Math.round(priceEur("2001-01")), priceEurFeb2026: Math.round(priceEur("2026-02")), priceEurNov2026: Math.round(priceEur("2026-11")),
    priceFallFromFeb: r1((1 - priceEur("2026-11") / priceEur("2026-02")) * 100),
    corrMonthly: Math.round(corr * 100) / 100,
    fxUpdated: FX.updated,
  };
  const pmax = months.reduce((a, [y, m]) => (priceEur(ym(y, m)) > priceEur(a) ? ym(y, m) : a), "2001-01");
  const umax = months.reduce((a, [y, m]) => (G[ym(y, m)] > G[a] ? ym(y, m) : a), "2001-01");
  S.priceEurMaxMonth = pmax; S.priceUsdMaxMonth = umax; S.priceUsdFeb2026 = G["2026-02"]; S.priceUsdNov2026 = G["2026-11"];
  assert(pmax === "2026-02", "ouro: preço médio mensal em euros no máximo em fevereiro de 2026");
  // toneladas implícitas (estimativa): valor no fim do mês ÷ preço médio do mês; 1 tonelada = 32 150,75 onças troy
  const tons = (t) => (V[t] * 1e6) / priceEur(t) / 32150.75;
  S.tons2001 = Math.round(tons("2001-12")); S.tons2006 = Math.round(tons("2006-12"));
  const decs = Array.from({ length: 19 }, (_, i) => tons(`${2007 + i}-12`));
  S.tonsDecMin2007_2025 = Math.round(Math.min(...decs)); S.tonsDecMax2007_2025 = Math.round(Math.max(...decs));
  S.tonsDecAvg2007_2025 = Math.round(sum(decs) / decs.length);
  console.log(S);
  assert(S.tons2001 === 618 && S.tonsDecMin2007_2025 >= 370 && S.tonsDecMax2007_2025 <= 395, "ouro: cerca de 618 t implícitas em dez. 2001 e entre 370 e 395 t em todos os dezembros de 2007 a 2025");
  assert(S.peakLabel === "fev. 2026" && S.peak === 54.3, "ouro: máximo de 54,3 mil M€ em fevereiro de 2026");
  assert(S.last === 41.2 && S.fallFromPeak === 24.2, "ouro: 41,2 mil M€ em novembro, −24,2% face a fevereiro");
  assert(S.jan2001 === 5.6 && S.dez2025 === 45.1 && S.rise2025 === 46.1, "ouro: 5,6 mil M€ em jan. 2001; 45,1 no fim de 2025 (+46,1% no ano)");
  assert(S.multPeak === 9.7 && S.multLast === 7.4, "ouro: 9,7 vezes (fevereiro) e 7,4 vezes (novembro) o valor de janeiro de 2001");
  write(id, {
    rows,
    config: {
      x: { min: 2001, max: 2026 + 10 / 12, ticks: [2001, 2005, 2010, 2015, 2020, 2026], tableLabel: "Mês" },
      y: { label: "Valor das reservas de ouro do Banco de Portugal (mil milhões de euros)", suffix: " mil M€", decimals: 1, logDefault: false, linMin: 0, linMax: 60, linTicks: [0, 10, 20, 30, 40, 50, 60] },
      series: [{ key: "valor", label: "Valor das reservas de ouro", short: "Ouro", color: "--accent", width: 3 }],
      dots: false, labelMargin: [64, 120], shortEndLabels: true,
      views: [
        {
          id: "valor", label: "Mil milhões de euros",
          y: { label: "Valor das reservas de ouro do Banco de Portugal (mil milhões de euros)", suffix: " mil M€", decimals: 1, logDefault: false, linMin: 0, linMax: 60, linTicks: [0, 10, 20, 30, 40, 50, 60] },
          series: [{ key: "valor", label: "Valor das reservas de ouro", short: "Ouro", color: "--accent", width: 3 }],
          scaleToggle: false,
          annotations: [
            { x: pk.x, key: "valor", text: `${pk.label}: ${ptN(S.peak)} mil M€`, short: `${ptN(S.peak)}`, anchor: "end", dx: -8, dy: -4 },
            { x: first.x, key: "valor", text: `jan. 2001: ${ptN(S.jan2001)} mil M€`, short: ptN(S.jan2001), anchor: "start", dx: 6, dy: -12 },
          ],
          howToRead: "Valor de mercado do ouro detido pelo Banco de Portugal no fim de cada mês, em euros correntes. A alternativa «Índice» compara-o com o preço do ouro em euros.",
        },
        {
          id: "indice", label: "Índice: valor e preço",
          y: { label: "Valor das reservas de ouro do Banco de Portugal e preço do ouro em euros (índice, média de 2001 = 100)", suffix: "", decimals: 0, logDefault: false, linMin: 0, linMax: 1500, linTicks: [0, 300, 600, 900, 1200, 1500], logMin: 80, logMax: 1500, logTicks: [100, 200, 400, 800] },
          series: [
            { key: "iValor", label: "Valor das reservas do Banco de Portugal", short: "Reservas", color: "--accent", width: 3 },
            { key: "iPreco", label: "Preço do ouro em euros (média do mês)", short: "Preço", color: "--accent-2", width: 1.8, dash: true },
          ],
          scaleToggle: true,
          refLine: { value: 100, label: "Média de 2001", short: "2001" },
          howToRead: "As duas linhas partem da mesma base: a média de 2001 vale 100. Se a quantidade de ouro não mudasse, as duas linhas andariam juntas. A distância entre elas vem sobretudo das vendas do início da década, que reduziram a quantidade; as pequenas oscilações vêm de o valor ser medido no fim do mês e o preço ser a média do mês.",
        },
      ],
    },
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

// 2. Salário mínimo em % do salário mediano dos trabalhadores a tempo completo (OCDE), 2015 → 2025
{
  const dir = "salario-minimo", id = "salario-minimo-mediano-ocde-2015-2025";
  const R = parseCSV(fs.readFileSync(path.join(RAW, dir, "oecd_DSD_EARNINGS_MIN2AVE.csv"), "utf8")).filter((r) => r.AGGREGATION_OPERATION === "MEDIAN");
  const NAMES = { AUS: "Austrália", BEL: "Bélgica", BGR: "Bulgária", CAN: "Canadá", CHL: "Chile", COL: "Colômbia", CRI: "Costa Rica", CZE: "Chéquia", DEU: "Alemanha", ESP: "Espanha", EST: "Estónia", FRA: "França", GBR: "Reino Unido", GRC: "Grécia", HRV: "Croácia", HUN: "Hungria", IRL: "Irlanda", ISR: "Israel", JPN: "Japão", KOR: "Coreia do Sul", LTU: "Lituânia", LUX: "Luxemburgo", LVA: "Letónia", MEX: "México", NLD: "Países Baixos", NZL: "Nova Zelândia", POL: "Polónia", PRT: "Portugal", ROU: "Roménia", SVK: "Eslováquia", SVN: "Eslovénia", TUR: "Turquia", USA: "EUA" };
  assert(R.every((r) => r.UNIT_MEASURE === "PT_WG_A_SAL_FT"), "salário mínimo: unidade % do salário dos trabalhadores a tempo completo");
  const v = {}; for (const r of R) v[`${r.REF_AREA}|${r.TIME_PERIOD}`] = +r.OBS_VALUE;
  const codes = [...new Set(R.map((r) => r.REF_AREA))].filter((c) => v[`${c}|2015`] != null && v[`${c}|2025`] != null);
  for (const c of codes) if (!NAMES[c]) throw new Error("nome em falta: " + c);
  const maxIn = (c) => Math.max(...Array.from({ length: 11 }, (_, i) => v[`${c}|${2015 + i}`]).filter((x) => x != null));
  const rows = codes.map((c) => ({ label: NAMES[c], a: r1(v[`${c}|2015`]), b: r1(v[`${c}|2025`]), c: r1(maxIn(c)), highlight: c === "PRT" || undefined }));
  const ranked = [...codes].sort((p, q) => v[`${q}|2025`] - v[`${p}|2025`]);
  const pt = (y) => r1(v[`PRT|${y}`]);
  const ptSeries = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [2000 + i, pt(2000 + i)]));
  const peakPT = Object.entries(ptSeries).reduce((a, b) => (b[1] > a[1] ? b : a));
  const S = {
    n: codes.length, pt2015: pt(2015), pt2025: pt(2025), pt2018: pt(2018), pt2006: pt(2006), pt2000: pt(2000),
    ptPeakYear: +peakPT[0], ptPeak: peakPT[1], ptRank2025: ranked.indexOf("PRT") + 1,
    ptDelta: r1(v["PRT|2025"] - v["PRT|2015"]), es2015: r1(v["ESP|2015"]), es2025: r1(v["ESP|2025"]), esDelta: r1(v["ESP|2025"] - v["ESP|2015"]),
    above60_2025: codes.filter((c) => v[`${c}|2025`] >= 60).length,
    rising: codes.filter((c) => v[`${c}|2025`] > v[`${c}|2015`]).length,
    ptSeries,
    smn: { y2015: 505, y2018: 580, y2025: 870, y2026: 920, y2027: 970 },
  };
  S.smnRise2018_2025 = r1((870 / 580 - 1) * 100);
  S.smnRise2027 = r1((970 / 920 - 1) * 100);
  console.log(S);
  assert(S.n === 30, "salário mínimo: 30 países da OCDE com 2015 e 2025");
  assert(S.pt2025 === 58.9 && S.pt2015 === 56.4 && S.ptDelta === 2.5, "salário mínimo: Portugal 56,4% (2015) → 58,9% (2025), +2,5 pontos");
  assert(S.ptPeakYear === 2018 && S.ptPeak === 63.3, "salário mínimo: máximo português de 63,3% em 2018");
  assert(S.pt2006 === 47.4, "salário mínimo: 47,4% em 2006");
  assert(S.es2015 === 37.1 && S.es2025 === 55.3, "salário mínimo: Espanha 37,1% → 55,3%");
  assert(S.ptRank2025 === 10, "salário mínimo: Portugal em 10.º lugar entre 30 em 2025");
  assert(S.above60_2025 === 7, "salário mínimo: 7 países acima de 60% em 2025");
  write(id, {
    rows,
    config: {
      aLabel: "2015", bLabel: "2025", cLabel: "Valor mais alto entre 2015 e 2025", ref: 60, refLabel: "60% do mediano", unit: "%", decimals: 1, domain: [20, 100],
      labelWidth: 120, labelWidthNarrow: 96, hlNamed: true, aShort: "2015", bShort: "2025",
      sorts: [["b", "Pelo valor de 2025"], ["delta", "Pela variação desde 2015"]],
      howToRead: "Cada linha é um país. O ponto cinzento é o salário mínimo em 2015 e o ponto azul em 2025, ambos em percentagem do salário mediano de quem trabalha a tempo completo; o anel marca o valor mais alto entre 2015 e 2025. A linha tracejada assinala 60%, referência indicativa da diretiva europeia sobre salários mínimos. Portugal está a terracota. A escala começa em 20.",
    },
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

// 3. Serviço da dívida externa dos países de rendimento baixo e médio (Banco Mundial, IDS)
{
  const dir = "divida-externa", id = "divida-externa-juros-paises-desenvolvimento-2000-2025";
  const load = (ser) => {
    const d = JSON.parse(fs.readFileSync(path.join(RAW, dir, `wb_ids_LMY_WLD_${ser}.json`), "utf8"));
    const D = Array.isArray(d.source) ? d.source[0].data : d.source.data;
    const o = {};
    for (const x of D) { const v = Object.fromEntries(x.variable.map((k) => [k.concept, k.id ?? k.value])); const t = x.variable.find((k) => k.concept === "Time").value; if (v.Country !== "LMY") throw new Error("país"); o[+t] = x.value; }
    return { o, updated: d.lastupdated };
  };
  const T = load("DT.TDS.DECT.CD"), I = load("DT.INT.DECT.CD"), N = load("DT.NFL.DECT.CD");
  const years = Array.from({ length: 26 }, (_, i) => 2000 + i);
  for (const y of years) if (!(T.o[y] > 0 && I.o[y] > 0 && N.o[y] != null)) assert(false, `dívida: ${y} completo`);
  assert(T.updated === "2026-11-05", "dívida: IDS atualizado a 5-11-2026");
  const bn = (x) => r1(x / 1e9);
  const rows = years.map((y) => ({ cat: String(y), juros: bn(I.o[y]), capital: r1(bn(T.o[y]) - bn(I.o[y])), total: bn(T.o[y]), quota: r1((I.o[y] / T.o[y]) * 100) }));
  const S = {
    tds2025: bn(T.o[2025]), tds2024: bn(T.o[2024]), tds2000: bn(T.o[2000]), tds2010: bn(T.o[2010]),
    int2025: bn(I.o[2025]), int2021: bn(I.o[2021]), int2022: bn(I.o[2022]), int2023: bn(I.o[2023]), int2010: bn(I.o[2010]), int2000: bn(I.o[2000]),
    intRise2021_2025: r1((I.o[2025] / I.o[2021] - 1) * 100), intRise2022_2023: r1((I.o[2023] / I.o[2022] - 1) * 100),
    share2025: r1((I.o[2025] / T.o[2025]) * 100), share2021: r1((I.o[2021] / T.o[2021]) * 100), share2000: r1((I.o[2000] / T.o[2000]) * 100),
    tdsRecord: Math.max(...years.map((y) => T.o[y])) === T.o[2025], intRecord: Math.max(...years.map((y) => I.o[y])) === I.o[2025],
    nfl2022: bn(N.o[2022]), nfl2025: bn(N.o[2025]), nfl2021: bn(N.o[2021]),
    updated: T.updated,
  };
  // máximo em toda a série disponível (desde 1970)
  S.intRecordAll = Object.entries(I.o).filter(([y, x]) => +y <= 2025 && x != null).every(([, x]) => x <= I.o[2025]);
  S.tdsRecordAll = Object.entries(T.o).filter(([y, x]) => +y <= 2025 && x != null).every(([, x]) => x <= T.o[2025]);
  const yoy = years.slice(1).map((y) => [y, (I.o[y] / I.o[y - 1] - 1) * 100]);
  S.intMaxYoYYear = yoy.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  assert(S.tdsRecordAll && S.intMaxYoYYear === 2023, "dívida: serviço de 2025 no máximo desde 1970; maior subida anual dos juros desde 2001 em 2023");
  S.firstYear = Math.min(...Object.entries(I.o).filter(([, x]) => x != null).map(([y]) => +y));
  console.log(S);
  assert(S.int2025 === 425.5 && S.int2021 === 289 && S.intRise2021_2025 === 47.3, "dívida: juros de 289,0 (2021) para 425,5 mil milhões de dólares (2025), +47,3%");
  assert(S.tds2025 === 1398.8 && S.tdsRecord && S.intRecord && S.intRecordAll, "dívida: serviço de 1 398,8 mil milhões em 2025; serviço e juros no máximo da série");
  assert(S.share2025 === 30.4 && S.share2021 === 25.1 && S.share2000 === 32.9, "dívida: juros 32,9% (2000), 25,1% (2021) e 30,4% (2025) do serviço da dívida");
  assert(S.int2000 > 0 && rows.every((r) => Math.abs(r.juros + r.capital - r.total) < 0.11), "dívida: juros + resto = total");
  write(id, {
    rows,
    views: [
      { id: "abs", label: "Mil milhões de dólares", yLabel: "Serviço da dívida externa pago pelos países de rendimento baixo e médio (mil milhões de dólares correntes)", unit: "", decimals: 1, marginLeft: [40, 48], valueLabels: false, labelEvery: 5, labelEveryNarrow: 5,
        series: [{ key: "juros", label: "Juros", color: "--accent-2" }, { key: "capital", label: "Reembolso do capital e outros pagamentos", color: "--muted" }],
        tipExtra: [{ label: "Total", key: "total", suffix: "" }] },
      { id: "quota", label: "Juros em % do total", yLabel: "Juros em percentagem do serviço da dívida externa dos países de rendimento baixo e médio (%)", unit: "%", decimals: 1, marginLeft: [34, 40], valueLabels: false, labelEvery: 5, labelEveryNarrow: 5,
        series: [{ key: "quota", label: "Juros (% do serviço da dívida)", color: "--accent-2" }] },
    ],
    howToRead: "Cada coluna é o que os países de rendimento baixo e médio pagaram aos credores estrangeiros num ano: a parte azul são juros, a cinzenta o reembolso do capital emprestado e outros pagamentos. Valores em dólares correntes, sem correção da inflação.",
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

// 4. Mulheres na Assembleia da República (V-Dem v16, v2lgfemleg), com Espanha e a mediana da UE-27
{
  const dir = "mulheres-parlamento", id = "mulheres-parlamento-portugal-1976-2025";
  const R = parseCSV(fs.readFileSync(path.join(RAW, dir, "vdem_v16_v2lgfemleg_1945_2025.csv"), "utf8"));
  const EU = ["AUT", "BEL", "BGR", "HRV", "CYP", "CZE", "DNK", "EST", "FIN", "FRA", "DEU", "GRC", "HUN", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NLD", "POL", "PRT", "ROU", "SVK", "SVN", "ESP", "SWE"];
  const v = {}; for (const r of R) if (r.v2lgfemleg !== "" && r.v2lgfemleg !== "NA") v[`${r.country_text_id}|${parseInt(r.year)}`] = +r.v2lgfemleg;
  const med = (a) => { const s = [...a].sort((p, q) => p - q), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const years = Array.from({ length: 50 }, (_, i) => 1976 + i);
  const rows = years.map((y) => {
    const eu = EU.map((c) => v[`${c}|${y}`]).filter((x) => x != null);
    return { x: y, label: String(y), pt: v[`PRT|${y}`] == null ? null : r1(v[`PRT|${y}`]), es: v[`ESP|${y}`] == null ? null : r1(v[`ESP|${y}`]), ue: y >= 1990 && eu.length >= 20 ? r1(med(eu)) : null, nUE: eu.length };
  });
  for (const r of rows) if (r.pt == null) assert(false, `parlamento: Portugal ${r.x}`);
  const pt = (y) => v[`PRT|${y}`];
  const eu25 = EU.filter((c) => v[`${c}|2025`] != null);
  const rank = [...eu25].sort((p, q) => v[`${q}|2025`] - v[`${p}|2025`]);
  const S = {
    pt1976: pt(1976), pt1995: pt(1995), pt2005: pt(2005), pt2007: pt(2007), pt2019: pt(2019), pt2020: pt(2020), pt2022: pt(2022), pt2024: pt(2024), pt2025: pt(2025),
    ptMax: Math.max(...years.map(pt)), ptMaxYears: years.filter((y) => pt(y) === Math.max(...years.map(pt))),
    es2025: v["ESP|2025"], ue2025: rows.at(-1).ue, nUE2025: rows.at(-1).nUE, ptRankUE2025: rank.indexOf("PRT") + 1,
    seats2022: Math.round((pt(2022) / 100) * 230), seats2019: Math.round((pt(2019) / 100) * 230), seats2024: Math.round((pt(2024) / 100) * 230), seats2025: Math.round((pt(2025) / 100) * 230),
    firstUEyear: rows.find((r) => r.ue != null).x,
  };
  console.log(S);
  assert(S.pt2025 === 35.7 && S.pt2024 === 32.6 && S.pt2019 === 38.7 && S.pt2020 === 40, "parlamento: 38,7% (2019), 40% (2020), 32,6% (2024), 35,7% (2025)");
  assert(S.ptMax === 40 && S.ptMaxYears.join() === "2020,2021", "parlamento: máximo de 40% em 2020 e 2021");
  assert(S.seats2019 === 89 && S.seats2024 === 75 && S.seats2025 === 82 && S.seats2022 === 85, "parlamento: 89, 85, 75 e 82 deputadas em 230");
  assert(S.es2025 === 44.3 && S.ue2025 === 32.8 && S.nUE2025 === 27, "parlamento: Espanha 44,3%, mediana da UE-27 32,8% em 2025");
  assert(S.ptRankUE2025 === 8, "parlamento: Portugal em 8.º lugar na UE-27 em 2025");
  write(id, {
    rows: rows.map(({ nUE, ...r }) => r),
    config: {
      x: { min: 1976, max: 2025, ticks: [1976, 1985, 1995, 2005, 2015, 2025], tableLabel: "Ano" },
      y: { label: "Mulheres na câmara baixa ou única do parlamento (% dos deputados)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 50, linTicks: [0, 10, 20, 30, 40, 50] },
      series: [
        { key: "pt", label: "Portugal (Assembleia da República)", short: "Portugal", color: "--accent", width: 3 },
        { key: "es", label: "Espanha (Congreso de los Diputados)", short: "Espanha", color: "--accent-2", width: 2 },
        { key: "ue", label: "Mediana dos países da UE-27", short: "UE-27", color: "--ink-3", width: 1.8, dash: true },
      ],
      dots: false, labelMargin: [100, 120], shortEndLabels: true, labelAtLastX: true,
      shade: [{ from: 2006, to: 2006.15, label: "Lei da paridade (33%)", short: "2006", labelOnly: false, top: true }, { from: 2019, to: 2019.15, label: "40%", short: "2019", top: true }],
      annotations: [{ x: 2020, key: "pt", text: "2020: 40%", short: "40%", anchor: "end", dx: -6, dy: -8 }],
      howToRead: "Percentagem de mulheres entre os deputados, ano a ano. As marcas verticais assinalam a lei da paridade de 2006, que exigiu pelo menos um terço de cada sexo nas listas, e a revisão de 2019, que subiu o mínimo para 40%. A linha tracejada é o país do meio da UE-27 em cada ano (mediana, desde 1990).",
    },
    summary: S,
  }, rawFiles(dir));
  SUMMARY[id] = S;
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-28.json"), JSON.stringify(SUMMARY, null, 1));
console.log(process.exitCode ? "\nHÁ ASSERTS FALHADOS" : "\nTodos os asserts passaram.");
