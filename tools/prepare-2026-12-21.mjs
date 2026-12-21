// Transformação reprodutível dos dados brutos da edição de 2026-12-21.
// Uso: node tools/prepare-2026-12-21.mjs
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

// 1. Crédito à habitação própria permanente a taxa variável (BPstat) e Euribor (Eurostat irt_st_m)
{
  const dir = "credito-taxa-variavel";
  const stock = bpstat(path.join(RAW, dir, "bpstat_12710774_2026-12-21.json"));
  const novas = bpstat(path.join(RAW, dir, "bpstat_12710767_2026-12-21.json"));
  const taxa = bpstat(path.join(RAW, dir, "bpstat_12710779_2026-12-21.json"));
  const E = jsonstat(path.join(RAW, dir, "eurostat_irt_st_m_EA_2026-12-21.json"));
  const eur = (m, r = "IRT_M12") => E.get({ int_rt: r, geo: "EA", time: m });
  const months = Object.keys(stock).filter((m) => novas[m] != null).sort();
  const rows = months.map((m) => ({ x: +m.slice(0, 4) + (+m.slice(5, 7) - 1) / 12, label: `${MES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`, stock: stock[m], novas: novas[m] }));
  const last = months.at(-1);
  // mínimo da Euribor a 12 meses em 2026 e último mês com valor igual ou superior ao de novembro de 2026
  const eTimes = Object.keys(E.d.dimension.time.category.index).sort();
  const e26 = eTimes.filter((t) => t.startsWith("2026"));
  const eMin26 = e26.reduce((b, t) => (eur(t) < eur(b) ? t : b), e26[0]);
  const eLast = eTimes.filter((t) => eur(t) != null).at(-1);
  const eSince = eTimes.filter((t) => t < "2026-01" && eur(t) != null && eur(t) >= eur(eLast)).at(-1);
  const maxNovas = months.reduce((b, m) => (novas[m] > novas[b] ? m : b), months[0]);
  const s = { first: months[0], last, n: months.length, stock18: stock["2018-12"], stock22: stock["2022-12"], stock25: stock["2025-12"], stockLast: stock[last],
    novas18: novas["2018-12"], novas22: novas["2022-12"], novas25: novas["2025-12"], novasLast: novas[last], novas26avg: r1(sum(months.filter((m) => m.startsWith("2026")).map((m) => novas[m])) / months.filter((m) => m.startsWith("2026")).length),
    maxNovas: `${maxNovas}:${novas[maxNovas]}`,
    taxa26_03: taxa["2026-03"], taxaLast: taxa[last], taxa25_12: taxa["2025-12"],
    eur12_25_12: eur("2025-12"), eurMin26: `${eMin26}:${eur(eMin26)}`, eurLast: `${eLast}:${eur(eLast)}`, eurSince: eSince, eur12_oct: eur("2026-10"), eur6_last: eur(eLast, "IRT_M6"), eur3_last: eur(eLast, "IRT_M3"),
    eurRise: r2(eur(eLast) - eur(eMin26)), eurPeak: eTimes.filter((t) => eur(t) != null).reduce((b, t) => (eur(t) > eur(b) ? t : b), "2022-01"), updated: E.updated };
  s.eurPeakVal = eur(s.eurPeak);
  console.log("CREDITO", JSON.stringify(s));
  assert(s.first === "2018-12" && s.last === "2026-10" && s.n === 95, "crédito: série mensal de dez. 2018 a out. 2026 (95 meses)");
  assert(s.stock18 === 93.28 && s.stockLast === 44.65 && s.stock25 === 51.62, "crédito: stock a taxa variável 93,3% (dez. 2018) → 51,6% (dez. 2025) → 44,7% (out. 2026)");
  assert(s.novas18 === 86.48 && s.novasLast === 11.02 && s.novas25 === 19.92, "crédito: novas operações a taxa variável 86,5% (dez. 2018) → 19,9% (dez. 2025) → 11,0% (out. 2026)");
  assert(s.taxa26_03 === 2.82 && s.taxaLast === 3.46, "crédito: taxa média das novas operações a taxa variável 2,82% (mar. 2026) → 3,46% (out. 2026)");
  assert(s.eurMin26 === "2026-02:2.2207" && s.eurLast === "2026-11:3.3139" && s.eurRise === 1.09, "euribor: 12 meses de 2,22% (fev. 2026) para 3,31% (nov. 2026), +1,09 pontos");
  assert(s.novas26avg === 15.6 && s.stock22 === 87.17 && s.novas22 === 70.99, "crédito: dez. 2022 stock 87,2% e novas 71,0%; média de 2026 das novas 15,6%");
  assert(s.eurSince === "2024-07", "euribor: novembro de 2026 é o valor mais alto desde julho de 2024");
  SUMMARY.credito = s;
  write("credito-habitacao-taxa-variavel-2018-2026", {
    rows,
    config: { x: { min: 2018 + 11 / 12, max: 2026 + 9 / 12, ticks: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Mês" },
      y: { label: "Crédito à habitação própria permanente a taxa variável (% do montante)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 100, linTicks: [0, 20, 40, 60, 80, 100] },
      series: [{ key: "stock", label: "Todos os empréstimos em curso", short: "Em curso", color: "--accent", width: 3 },
        { key: "novas", label: "Novos empréstimos do mês", short: "Novos", color: "--accent-2", width: 2 }],
      dots: false, labelMargin: [86, 150], shortEndLabels: true,
      annotations: [{ x: 2018 + 11 / 12, key: "stock", text: `dez. 2018: ${pt1(stock["2018-12"])}%`, short: `${pt1(stock["2018-12"])}%`, anchor: "start", dx: 8, dy: -8 },
        { x: 2022 + 11 / 12, key: "novas", text: `dez. 2022: ${pt1(novas["2022-12"])}%`, short: `${pt1(novas["2022-12"])}%`, anchor: "end", dx: -8, dy: 4 }],
      howToRead: "A linha grossa mostra que parte do dinheiro emprestado para habitação própria permanente, em todos os contratos ainda por pagar, está a taxa variável, isto é, acompanha a Euribor. A linha fina mostra o mesmo para os contratos novos de cada mês. O resto está a taxa fixa ou mista (fixa nos primeiros anos)." },
    summary: s,
  }, rawFiles(dir));
}

// 2. Níveis de preços em 2025 (UE = 100), Eurostat prc_ppp_ind_1: Portugal e Espanha por categoria
{
  const dir = "niveis-precos-2025";
  const J = jsonstat(path.join(RAW, dir, "eurostat_prc_ppp_ind_1_PLI_2026-12-21.json"));
  const v = (c, g, t = "2025") => J.get({ indic_ppp: "PLI_EU27_2020", ppp_cat18: c, geo: g, time: t });
  const fl = (c, g, t = "2025") => J.flag({ indic_ppp: "PLI_EU27_2020", ppp_cat18: c, geo: g, time: t });
  const CATS = [["E011", "Consumo das famílias (total)", "Consumo total"], ["A010101", "Alimentação", "Alimentação"], ["A010102", "Bebidas não alcoólicas", "Beb. não alcoólicas"], ["A010201", "Bebidas alcoólicas", "Beb. alcoólicas"],
    ["A010203", "Tabaco", "Tabaco"], ["A0103", "Vestuário e calçado", "Vestuário"], ["A010405", "Eletricidade, gás e outros combustíveis", "Eletricidade e gás"], ["A0105", "Mobiliário e equipamento doméstico", "Mobiliário"],
    ["A010701", "Compra de veículos", "Veículos"], ["A010702", "Combustíveis para veículos", "Combustíveis"], ["A010703", "Serviços de transporte", "Transportes"], ["A010801", "Equip. de informação e comunicação", "Equip. informático"],
    ["A0109", "Lazer, desporto e cultura", "Lazer e cultura"], ["A0106", "Saúde", "Saúde"], ["A0111", "Restaurantes e alojamento", "Restaurantes e hotéis"]];
  const rows = CATS.map(([c, label, short]) => ({ label, short, code: c, a: v(c, "ES"), b: v(c, "PT"), highlight: c === "E011" }));
  const rankFood = EU27.filter((g) => v("A010101", g) != null).sort((p, q) => v("A010101", q) - v("A010101", p));
  const rankRest = EU27.filter((g) => v("A0111", g) != null).sort((p, q) => v("A0111", q) - v("A0111", p));
  const flags = CATS.flatMap(([c]) => ["PT", "ES"].map((g) => fl(c, g))).filter(Boolean);
  const s = { updated: J.updated, n: rows.length, complete: rows.every((r) => r.a != null && r.b != null),
    ptTot: v("E011", "PT"), esTot: v("E011", "ES"), ptGdp: v("GDP", "PT"),
    ptFood: v("A010101", "PT"), esFood: v("A010101", "ES"), ptFood24: v("A010101", "PT", "2024"), ptFoodVsEs: r1((v("A010101", "PT") / v("A010101", "ES") - 1) * 100),
    ptSoft: v("A010102", "PT"), ptAlc: v("A010201", "PT"), esAlc: v("A010201", "ES"), ptRest: v("A0111", "PT"), esRest: v("A0111", "ES"), ptRestVsEs: r1((v("A0111", "PT") / v("A0111", "ES") - 1) * 100),
    ptHealth: v("A0106", "PT"), esHealth: v("A0106", "ES"), ptFuel: v("A010702", "PT"), esFuel: v("A010702", "ES"), ptCars: v("A010701", "PT"), ptIct: v("A010801", "PT"), ptElec: v("A010405", "PT"),
    ptServ: v("P02", "PT"), ptGoods: v("P01", "PT"), esServ: v("P02", "ES"), esGoods: v("P01", "ES"),
    above100: rows.filter((r) => r.b > 100).map((r) => r.code).join(","), ptAboveEs: rows.filter((r) => r.code !== "E011" && r.b > r.a).length, ptBelowEs: rows.filter((r) => r.code !== "E011" && r.b < r.a).map((r) => r.code).join(","),
    foodRankPT: rankFood.indexOf("PT") + 1, nFood: rankFood.length, foodTop: rankFood.slice(0, 3).map((g) => `${g}:${v("A010101", g)}`).join(","), restRankPT: rankRest.indexOf("PT") + 1, restBelowPT: rankRest.slice(rankRest.indexOf("PT") + 1).join(","),
    flags: flags.join(",") };
  console.log("PRECOS", JSON.stringify(s));
  assert(s.foodRankPT === 16 && s.nFood === 27 && s.ptAboveEs === 12 && s.ptBelowEs === "A0106,A0111" && s.flags === "", "preços: Portugal 16.º de 27 na alimentação; mais caro do que Espanha em 12 das 14 categorias detalhadas (mais barato só em saúde e restaurantes); sem marcas");
  assert(s.complete && s.n === 15, "preços: 15 categorias com Portugal e Espanha em 2025");
  assert(s.ptTot === 85.9 && s.esTot === 89 && s.ptFood === 101.3 && s.esFood === 94.9 && s.ptFoodVsEs === 6.7, "preços: consumo das famílias PT 85,9, ES 89,0; alimentação PT 101,3, ES 94,9 (+6,7%)");
  assert(s.ptRest === 74 && s.esRest === 86 && s.ptRestVsEs === -14, "preços: restaurantes e alojamento PT 74,0, ES 86,0 (−14,0%)");
  assert(s.ptSoft === 108.6 && s.ptAlc === 107.3 && s.ptHealth === 79.7 && s.ptServ === 76.7 && s.ptGoods === 91.1, "preços: bebidas 108,6 e 107,3; saúde 79,7; serviços 76,7; bens 91,1");
  SUMMARY.precos = s;
  write("niveis-precos-portugal-espanha-2025", {
    rows: rows.map(({ label, short, a, b, highlight }) => ({ label, short, a, b, highlight })),
    config: { aLabel: "Espanha", bLabel: "Portugal", ref: 100, refLabel: "UE = 100", unit: "", decimals: 1, domain: [60, 120], itemLabel: "categoria", tableHeader: "Categoria",
      labelWidth: 230, labelWidthNarrow: 118, hlNamed: true, aShort: "ES", bShort: "PT", sorts: [["b", "Por nível em Portugal"], ["delta", "Pela diferença face a Espanha"]],
      howToRead: "Cada linha é um tipo de despesa. O ponto cinzento é o nível de preços em Espanha e o ponto azul o de Portugal, ambos em relação à média da UE, que vale 100 (linha tracejada): 110 quer dizer 10% mais caro do que a média, 80 quer dizer 20% mais barato. O consumo total está destacado a terracota. A escala começa em 60." },
    summary: s,
  }, rawFiles(dir));
}

// 3. Perda de gelo da Gronelândia e da Antártida, IMBIE 2021 (via OWID), massa acumulada desde janeiro de 1992
{
  const dir = "gelo-imbie";
  const R = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_imbie_ice_sheet_mass_balance.csv"), "utf8"));
  const by = {}; for (const r of R) (by[r.date.slice(0, 7)] ??= {})[r.location] = +r.cumulative_ice_sheet_mass_balance;
  const months = Object.keys(by).sort().filter((m) => by[m].Greenland != null && by[m].Antarctica != null);
  const rows = months.map((m) => ({ x: +m.slice(0, 4) + (+m.slice(5, 7) - 1) / 12, label: `${MES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`, gr: r1(by[m].Greenland), an: r1(by[m].Antarctica), tot: r1(by[m].Greenland + by[m].Antarctica) }));
  const at = (m) => by[m];
  const last = months.at(-1);
  const tot = (m) => at(m).Greenland + at(m).Antarctica;
  const lossBetween = (a, b) => tot(a) - tot(b); // perda positiva
  const s = { first: months[0], last, n: months.length, gr: Math.round(-at(last).Greenland), an: Math.round(-at(last).Antarctica), tot: Math.round(-tot(last)),
    tot2009: Math.round(-tot("2009-12")), since2010: Math.round(lossBetween("2009-12", last)), shareSince2010: Math.round((lossBetween("2009-12", last) / -tot(last)) * 100),
    grShare: Math.round((at(last).Greenland / tot(last)) * 100),
    rate92_96: Math.round(-tot("1996-12") / 5), rate16_20: Math.round(lossBetween("2015-12", last) / 5),
    gr2009: Math.round(-at("2009-12").Greenland), an2009: Math.round(-at("2009-12").Antarctica) };
  console.log("GELO", JSON.stringify(s));
  assert(s.first === "1992-01" && s.last === "2020-12" && s.n === 348, "gelo: série mensal de jan. 1992 a dez. 2020 (348 meses)");
  assert(s.gr === 4892 && s.an === 2671 && s.tot === 7563, "gelo: Gronelândia −4 892 Gt, Antártida −2 671 Gt, total −7 563 Gt");
  assert(s.since2010 > s.tot2009 && s.shareSince2010 === 58 && s.rate92_96 === 105 && s.rate16_20 === 372, "gelo: 58% da perda de 1992–2020 aconteceu de 2010 a 2020; ritmo de 105 Gt/ano (1992–96) e 372 Gt/ano (2016–20)");
  assert(s.grShare === 65, "gelo: a Gronelândia pesa 65% da perda total");
  SUMMARY.gelo = s;
  write("gelo-gronelandia-antartida-1992-2020", {
    rows,
    config: { x: { min: 1992, max: 2021, ticks: [1992, 1995, 2000, 2005, 2010, 2015, 2020], tableLabel: "Mês" },
      y: { label: "Variação acumulada da massa de gelo desde janeiro de 1992 (mil milhões de toneladas)", suffix: "", decimals: 0, logDefault: false, linMin: -8000, linMax: 0, linTicks: [-8000, -6000, -4000, -2000, 0] },
      series: [{ key: "tot", label: "Total", short: "Total", color: "--ink", width: 2.6 }, { key: "gr", label: "Gronelândia", short: "Gronel.", color: "--accent-2", width: 2 }, { key: "an", label: "Antártida", short: "Antárt.", color: "--ink-3", width: 2, dash: true }],
      dots: false, labelMargin: [96, 120], shortEndLabels: true,
      shade: [{ from: 2010, to: 2021, label: "2010–2020: 58% da perda", short: "2010–20: 58%" }],
      howToRead: "Cada linha soma, mês a mês, o gelo ganho e perdido por cada manto desde janeiro de 1992. Uma linha a descer quer dizer perda líquida de gelo: neve que cai menos gelo que derrete ou se desprende para o mar. A linha preta é a soma dos dois mantos." },
    summary: s,
  }, rawFiles(dir));
}

// 4. Mortes no primeiro ano de vida por dia de vida, EUA 2019–2024 (CDC WONDER, via OWID); Portugal: Eurostat demo_minfind
{
  const dir = "mortes-infantis-dia";
  const R = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_cdc_infant_deaths_by_day_of_life.csv"), "utf8")).map((r) => ({ day: +r.days_since_birth, deaths: +r.deaths, births: +r.births, cum: +r.cumulative_share_of_infant_deaths }));
  const births = R[0].births, total = sum(R.map((r) => r.deaths));
  const cumTo = (d) => sum(R.filter((r) => r.day <= d).map((r) => r.deaths));
  const N = 28;
  const rows = R.filter((r) => r.day < N).map((r) => ({ cat: String(r.day), rate: r1((r.deaths / births) * 100000), cum: r1((cumTo(r.day) / total) * 100), deaths: r.deaths }));
  const E = jsonstat(path.join(RAW, dir, "eurostat_demo_minfind_PT_2026-12-21.json"));
  const pv = (i, y, g = "PT") => E.get({ indic_de: i, geo: g, time: String(y) });
  const yrs = [2019, 2020, 2021, 2022, 2023, 2024];
  const ptInf = yrs.map((y) => pv("INFMORRT", y)), ptEneo = yrs.map((y) => pv("ENEOMORRT", y)), ptNeo = yrs.map((y) => pv("NEOMORRT", y));
  const s = { n: R.length, births, total, imr: r2((total / births) * 1000), day0: R[0].deaths, day0share: r1((R[0].deaths / total) * 100), day0rate: r2((R[0].deaths / births) * 1000),
    week1share: r1((cumTo(6) / total) * 100), month1share: r1((cumTo(27) / total) * 100), halfDay: R.find((r) => cumTo(r.day) / total >= 0.5).day,
    day0VsRestYear: r1(R[0].deaths / (sum(R.filter((r) => r.day >= 28).map((r) => r.deaths)) / (R.length - 28))),
    day0VsAfter: Math.round(R[0].deaths / (sum(R.filter((r) => r.day >= 28).map((r) => r.deaths)) / (R.length - 28))),
    after28: sum(R.filter((r) => r.day >= 28).map((r) => r.deaths)), owidCum0: R[0].cum,
    ptInf: ptInf.join(","), ptEneo: ptEneo.join(","), ptNeo: ptNeo.join(","), ptInfAvg: r1(sum(ptInf) / 6), ptEneoShare: Math.round((sum(ptEneo) / sum(ptInf)) * 100), ptNeoShare: Math.round((sum(ptNeo) / sum(ptInf)) * 100), ptInf24: pv("INFMORRT", 2024), euInf24: pv("INFMORRT", 2024, "EU27_2020") };
  console.log("INFANTIS", JSON.stringify(s));
  assert(s.n === 365 && s.births === 21918188, "infantis: 365 dias; 21 918 188 nascimentos de 2019 a 2024");
  assert(s.day0 === 47189 && s.day0share === 38.9 && Math.abs(s.owidCum0 - 38.94) < 0.01, "infantis: 47 189 mortes no dia 0, 38,9% das mortes no primeiro ano");
  assert(s.week1share === 51.6 && s.halfDay === 5 && s.month1share === 65.2, "infantis: 51,6% na primeira semana (dias 0–6), metade alcançada no dia 5; 65,2% nos primeiros 28 dias");
  assert(s.ptNeoShare === 66 && s.ptEneoShare === 43 && s.ptInfAvg === 2.6, "infantis: Portugal 2019–2024, 66% das mortes infantis no primeiro mês e 43% na primeira semana; média simples da taxa 2,6 por mil");
  assert(s.imr === 5.53, "infantis: mortalidade infantil de 5,53 por mil nascimentos nos EUA, 2019–2024");
  SUMMARY.infantis = s;
  write("mortes-infantis-dia-de-vida-eua-2019-2024", {
    rows: rows.map(({ cat, rate, cum }) => ({ cat, rate, cum, alt: cat === "0" })),
    views: [
      { id: "rate", label: "Por dia", yLabel: "Mortes em cada dia de vida, por 100 mil nascimentos (EUA, 2019–2024)", unit: "", decimals: 1, marginLeft: [30, 40], valueLabels: false, labelEvery: 1, labelEveryNarrow: 3,
        series: [{ key: "rate", label: "Mortes por 100 mil nascimentos", color: "--ink-3", altColor: "--accent-2", altLabel: "Dia do nascimento (primeiras 24 horas)" }],
        notes: [{ cat: "0", text: `Dia 0 (primeiras 24 horas): ${pt1(rows[0].rate)}`, short: `Dia 0: ${pt1(rows[0].rate)}` }] },
      { id: "cum", label: "Acumulado", yLabel: "Mortes até esse dia, em % de todas as mortes no primeiro ano de vida (EUA, 2019–2024)", unit: "%", decimals: 1, marginLeft: [30, 40], valueLabels: false, labelEvery: 1, labelEveryNarrow: 3,
        series: [{ key: "cum", label: "% acumulada das mortes no primeiro ano", color: "--ink-3", altColor: "--accent-2", altLabel: "Dia do nascimento (primeiras 24 horas)" }],
        notes: [{ cat: "0", text: `Dia 0: ${pt1(rows[0].cum)}%`, short: `${pt1(rows[0].cum)}%` }, { cat: "6", text: `1.ª semana: ${pt1(s.week1share)}%`, short: `${pt1(s.week1share)}%` }, { cat: "27", text: `28 dias: ${pt1(s.month1share)}%`, short: `${pt1(s.month1share)}%` }] },
    ],
    summary: s,
  }, rawFiles(dir));
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-21.json"), JSON.stringify(SUMMARY, null, 1));
