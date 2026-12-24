// Transformação reprodutível dos dados brutos da edição de 2026-12-24.
// Uso: node tools/prepare-2026-12-24.mjs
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

const pt0 = (x) => Math.round(x).toLocaleString("pt-PT").replace(/\u00a0|\./g, " ");
const ptN = (x, d) => x.toFixed(d).replace(".", ",");

// 1. Bacalhau importado por Portugal (Eurostat Comext DS-045409), por forma de apresentação
{
  const dir = "bacalhau-importacoes";
  const CODES = { fresco: "030251", congelado: "030363", seco: "030551", salgado: "030562" };
  const A = Object.fromEntries(Object.entries(CODES).map(([k, c]) => [k, jsonstat(path.join(RAW, dir, `anual_${c}.json`))]));
  const M = Object.fromEntries(Object.entries(CODES).map(([k, c]) => [k, jsonstat(path.join(RAW, dir, `mensal_${c}.json`))]));
  const q = (k, t) => A[k].get({ indicators: "QUANTITY_IN_100KG", time: t }) / 10; // toneladas
  const val = (k, t) => A[k].get({ indicators: "VALUE_IN_EUROS", time: t }); // euros
  const ytd = (k, y, n) => { let qq = 0, vv = 0; for (let m = 1; m <= n; m++) { const t = `${y}-${String(m).padStart(2, "0")}`; const a = M[k].get({ indicators: "QUANTITY_IN_100KG", time: t }), b = M[k].get({ indicators: "VALUE_IN_EUROS", time: t }); if (a == null || b == null) return null; qq += a / 10; vv += b; } return { q: qq, v: vv, p: vv / qq / 1000 }; };
  const H = jsonstat(path.join(RAW, dir, "eurostat_prc_hicp_aind_PT.json"));
  const hicp = (t) => H.get({ time: t });
  const YEARS = Array.from({ length: 14 }, (_, i) => String(2012 + i));
  const N26 = 10; // meses de 2026 disponíveis (jan.–out.)
  for (const k of Object.keys(CODES)) assert(ytd(k, 2026, N26) && M[k].get({ indicators: "QUANTITY_IN_100KG", time: "2026-11" }) == null, `bacalhau: ${k} com 2026 até outubro e sem novembro`);
  const price = (k, t) => val(k, t) / q(k, t) / 1000; // €/kg
  const rows = YEARS.map((t) => ({ x: +t, label: t, seco: r2(price("seco", t)), salgado: r2(price("salgado", t)), congelado: r2(price("congelado", t)), fresco: r2(price("fresco", t)),
    total: r1(sum(Object.keys(CODES).map((k) => q(k, t))) / 1000), seco_t: r1(q("seco", t) / 1000), salgado_t: r1(q("salgado", t) / 1000), congelado_t: r1(q("congelado", t) / 1000) }));
  const y26 = Object.fromEntries(Object.keys(CODES).map((k) => [k, ytd(k, 2026, N26)])), y25 = Object.fromEntries(Object.keys(CODES).map((k) => [k, ytd(k, 2025, N26)]));
  rows.push({ x: 2026, label: "2026 (jan.–out.)", seco: r2(y26.seco.p), salgado: r2(y26.salgado.p), congelado: r2(y26.congelado.p), fresco: r2(y26.fresco.p), total: null, seco_t: null, salgado_t: null, congelado_t: null });
  const totQ = (t) => sum(Object.keys(CODES).map((k) => q(k, t))), totV = (t) => sum(Object.keys(CODES).map((k) => val(k, t)));
  const s = { updated: A.seco.updated, seco12: r2(price("seco", "2012")), seco21: r2(price("seco", "2021")), seco25: r2(price("seco", "2025")), seco26: r2(y26.seco.p), seco25ytd: r2(y25.seco.p),
    salgado12: r2(price("salgado", "2012")), salgado25: r2(price("salgado", "2025")), salgado26: r2(y26.salgado.p), congelado12: r2(price("congelado", "2012")), congelado25: r2(price("congelado", "2025")), congelado26: r2(y26.congelado.p),
    fresco12: r2(price("fresco", "2012")), fresco25: r2(price("fresco", "2025")),
    seco26vs25ytd: r1((y26.seco.p / y25.seco.p - 1) * 100), seco26x12: r2(y26.seco.p / price("seco", "2012")), seco25vs12: r1((price("seco", "2025") / price("seco", "2012") - 1) * 100),
    hicp12: hicp("2012"), hicp25: hicp("2025"), hicpVar: r1((hicp("2025") / hicp("2012") - 1) * 100), seco25vs12real: r1((price("seco", "2025") / price("seco", "2012") / (hicp("2025") / hicp("2012")) - 1) * 100),
    q12: Math.round(totQ("2012")), q25: Math.round(totQ("2025")), qVar: r1((totQ("2025") / totQ("2012") - 1) * 100), v12: r1(totV("2012") / 1e6), v25: r1(totV("2025") / 1e6),
    seco_q12: Math.round(q("seco", "2012")), seco_q25: Math.round(q("seco", "2025")), cong_q12: Math.round(q("congelado", "2012")), cong_q25: Math.round(q("congelado", "2025")), salg_q12: Math.round(q("salgado", "2012")), salg_q25: Math.round(q("salgado", "2025")),
    q26ytd: Math.round(sum(Object.keys(CODES).map((k) => y26[k].q))), q25ytd: Math.round(sum(Object.keys(CODES).map((k) => y25[k].q))), v26ytd: r1(sum(Object.keys(CODES).map((k) => y26[k].v)) / 1e6), v25ytd: r1(sum(Object.keys(CODES).map((k) => y25[k].v)) / 1e6) };
  s.q26vs25ytd = r1((s.q26ytd / s.q25ytd - 1) * 100);
  console.log("BACALHAU", JSON.stringify(s));
  assert(s.seco12 === 5.45 && s.seco25 === 12.9 && s.seco26 === 16.51 && s.seco25ytd === 12.32 && s.seco21 === 7.38, "bacalhau: seco 5,45 €/kg (2012), 7,38 (2021), 12,90 (2025), 12,32 (jan.–out. 2025), 16,51 (jan.–out. 2026)");
  assert(s.seco26vs25ytd === 34 && s.seco26x12 === 3.03, "bacalhau: seco +34,0% face a jan.–out. 2025; 3,03 vezes o valor de 2012");
  assert(s.salgado12 === 4.48 && s.salgado26 === 11.66 && s.congelado12 === 2.62 && s.congelado26 === 8.27, "bacalhau: salgado 4,48 → 11,66 €/kg; congelado 2,62 → 8,27 €/kg (2012 → jan.–out. 2026)");
  assert(s.hicpVar === 25.8 && s.seco25vs12 === 136.5 && s.seco25vs12real === 88, "bacalhau: IHPC de Portugal +25,8% entre 2012 e 2025; seco +136,5% (+88% descontada a inflação)");
  assert(s.q12 === 103187 && s.q25 === 72866 && s.qVar === -29.4 && s.v12 === 408.7 && s.v25 === 721.1, "bacalhau: quatro formas, 103 187 t e 408,7 M€ (2012) → 72 866 t e 721,1 M€ (2025)");
  assert(s.q26vs25ytd === -16.1 && s.v26ytd === 638 && s.v25ytd === 611.5 && s.cong_q12 === 44516 && s.cong_q25 === 21103, "bacalhau: jan.–out. 2026, quantidade −16,1% e valor 638,0 M€ (611,5 M€ em 2025); congelado 44 516 t (2012) → 21 103 t (2025)");
  SUMMARY.bacalhau = s;
  const yP = { label: "Valor médio do bacalhau importado por Portugal (euros por quilo)", suffix: " €/kg", decimals: 2, logDefault: false, linMin: 0, linMax: 18, linTicks: [0, 3, 6, 9, 12, 15, 18] };
  const yQ = { label: "Bacalhau importado por Portugal (milhares de toneladas)", suffix: " mil t", decimals: 1, logDefault: false, linMin: 0, linMax: 120, linTicks: [0, 20, 40, 60, 80, 100, 120] };
  const sP = [{ key: "seco", label: "Seco (salgado)", short: "Seco", color: "--accent", width: 3 }, { key: "salgado", label: "Salgado verde", short: "Salg.", color: "--accent-2", width: 2 }, { key: "congelado", label: "Congelado", short: "Cong.", color: "--ink-3", width: 2 }];
  const sQ = [{ key: "total", label: "Total (quatro formas)", short: "Total", color: "--ink", width: 2.6 }, { key: "salgado_t", label: "Salgado verde", short: "Salg.", color: "--accent-2", width: 2 }, { key: "congelado_t", label: "Congelado", short: "Cong.", color: "--ink-3", width: 2 }, { key: "seco_t", label: "Seco (salgado)", short: "Seco", color: "--accent", width: 2 }];
  write("bacalhau-importacoes-portugal-2012-2026", {
    rows,
    config: { x: { min: 2012, max: 2026, ticks: [2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026], tickLabels: { 2026: "2026*" }, tableLabel: "Ano" },
      y: yP, series: sP, dots: true, labelMargin: [92, 140], shortEndLabels: false,
      howToRead: "Cada linha é o valor das importações a dividir pela quantidade: quanto custou, em média, cada quilo de bacalhau que entrou em Portugal, à porta da fronteira e antes de margens e impostos. Não é o preço na loja. *2026: janeiro a outubro.",
      views: [
        { id: "preco", label: "Euros por quilo", y: yP, series: sP, labelAtLastX: true,
          howToRead: "Cada linha é o valor das importações a dividir pela quantidade: quanto custou, em média, cada quilo de bacalhau que entrou em Portugal, à porta da fronteira e antes de margens e impostos. Não é o preço na loja. *2026: janeiro a outubro.",
          annotations: [{ x: 2012, key: "seco", text: `2012: ${ptN(s.seco12, 2)} €`, short: `${ptN(s.seco12, 2)} €`, anchor: "start", dx: 6, dy: -12 }] },
        { id: "quantidade", label: "Toneladas", y: yQ, series: sQ, labelAtLastX: true,
          howToRead: "Toneladas de bacalhau que entraram em Portugal em cada ano, por forma; o total soma o seco, o salgado verde, o congelado e o fresco. 2026 não aparece por o ano ainda estar incompleto.",
          annotations: [{ x: 2012, key: "total", text: `2012: ${ptN(s.q12 / 1000, 1)} mil t`, short: `${ptN(s.q12 / 1000, 1)} mil t`, anchor: "start", dx: 6, dy: 18 }] },
      ] },
    summary: s,
  }, rawFiles(dir));
}

// 2. GNL importado pela UE da Rússia (Eurostat Comext DS-045409, SH 271111), mensal 2022–2026
{
  const dir = "gnl-russia-ue";
  const J = jsonstat(path.join(RAW, dir, "comext_271111_mensal_2022_2026.json"));
  const A = jsonstat(path.join(RAW, dir, "comext_271111_anual.json"));
  const qm = (p, t) => { const v = J.get({ partner: p, indicators: "QUANTITY_IN_100KG", time: t }); return v == null ? null : v / 1e4; }; // mil toneladas
  const qa = (p, t) => { const v = A.get({ partner: p, indicators: "QUANTITY_IN_100KG", time: t }); return v == null ? null : v / 1e4; };
  const months = Object.keys(J.d.dimension.time.category.index).sort().filter((t) => qm("EXT_EU27_2020", t) != null);
  for (const t of months) assert(qm("RU", t) != null && qm("US", t) != null, `gnl: ${t} com Rússia e EUA`);
  const rows = months.map((t) => { const ru = qm("RU", t), us = qm("US", t), tot = qm("EXT_EU27_2020", t); return { cat: `${MES[+t.slice(5) - 1]} ${t.slice(0, 4)}`, ru: r1(ru), us: r1(us), outros: r1(tot - ru - us), total: r1(tot), ruShare: r1((100 * ru) / tot), alt: t >= "2026-09" }; });
  const sumM = (p, y, n) => sum(Array.from({ length: n }, (_, i) => qm(p, `${y}-${String(i + 1).padStart(2, "0")}`)));
  const ru26 = sumM("RU", 2026, 10), ru25 = sumM("RU", 2025, 10), tot26 = sumM("EXT_EU27_2020", 2026, 10), us26 = sumM("US", 2026, 10);
  const s = { updated: J.updated, first: months[0], last: months.at(-1), n: months.length,
    ru26ytd: Math.round(ru26), ru25ytd: Math.round(ru25), ru26vs25: r1((ru26 / ru25 - 1) * 100), ru26share: r1((100 * ru26) / tot26), us26share: r1((100 * us26) / tot26), tot26ytd: Math.round(tot26),
    ruSep26: r1(qm("RU", "2026-09")), ruOct26: r1(qm("RU", "2026-10")), ruMar26: r1(qm("RU", "2026-03")), ruOctShare: r1((100 * qm("RU", "2026-10")) / qm("EXT_EU27_2020", "2026-10")),
    ruMinBefore: months.filter((t) => t < "2026-09").reduce((b, t) => (qm("RU", t) < qm("RU", b) ? t : b), months[0]),
    ru21: Math.round(qa("RU", "2021")), ru24: Math.round(qa("RU", "2024")), ru25: Math.round(qa("RU", "2025")), us21: Math.round(qa("US", "2021")), us25: Math.round(qa("US", "2025")), tot21: Math.round(qa("EXT_EU27_2020", "2021")), tot25: Math.round(qa("EXT_EU27_2020", "2025")),
    ru25share: r1((100 * qa("RU", "2025")) / qa("EXT_EU27_2020", "2025")), us25share: r1((100 * qa("US", "2025")) / qa("EXT_EU27_2020", "2025")), ru21share: r1((100 * qa("RU", "2021")) / qa("EXT_EU27_2020", "2021")) };
  s.ruMinBeforeVal = r1(qm("RU", s.ruMinBefore));
  console.log("GNL", JSON.stringify(s));
  assert(s.first === "2022-01" && s.last === "2026-10" && s.n === 58, "gnl: série mensal jan. 2022 – out. 2026 (58 meses)");
  assert(s.ruSep26 === 166.4 && s.ruOct26 === 136.5 && s.ruMar26 === 1534.5 && s.ruOctShare === 2.1, "gnl: Rússia 1 534,5 mil t (mar. 2026), 166,4 (set.), 136,5 (out., 2,1% do GNL importado)");
  assert(s.ru26ytd === 7561 && s.ru25ytd === 6684 && s.ru26vs25 === 13.1, "gnl: Rússia jan.–out. 2026 7 561 mil t, mais 13,1% do que jan.–out. 2025 (6 684)");
  assert(s.us26share === 59.2 && s.ru26share === 13.5, "gnl: jan.–out. 2026, EUA 59,2% e Rússia 13,5% do GNL importado");
  assert(s.ru21 === 6969 && s.ru24 === 9310 && s.ru25 === 8280 && s.us25share === 53.1 && s.ru25share === 12.5, "gnl: Rússia 6 969 (2021), 9 310 (2024), 8 280 mil t (2025); EUA 53,1% em 2025");
  const lowest = [...months].sort((p, q) => qm("RU", p) - qm("RU", q)).slice(0, 2).join(",");
  assert(lowest === "2026-10,2026-09", "gnl: outubro e setembro de 2026 são os dois meses mais baixos da série desde janeiro de 2022");
  const O = jsonstat(path.join(RAW, dir, "comext_271111_RU_mensal_2017_2021.json"));
  const oT = Object.keys(O.d.dimension.time.category.index).sort().filter((t) => O.get({ time: t }) != null);
  const lastBelow = oT.filter((t) => O.get({ time: t }) / 1e4 <= qm("RU", "2026-10")).at(-1);
  s.lastBelowOct26 = lastBelow; s.nov19 = r1(O.get({ time: "2019-11" }) / 1e4);
  assert(lastBelow === "2019-11" && s.nov19 === 134.9 && oT.filter((t) => t > "2019-11").every((t) => O.get({ time: t }) / 1e4 > qm("RU", "2026-09")), "gnl: outubro (136,5) e setembro de 2026 (166,4) são os valores mais baixos desde novembro de 2019 (134,9)");
  SUMMARY.gnl = s;
  const notes = [{ cat: "out. 2026", text: `out. 2026: ${ptN(s.ruOct26, 1)} mil t`, short: `out.: ${ptN(s.ruOct26, 1)}` }];
  write("gnl-russia-ue-2022-2026", {
    rows,
    howToRead: "Cada coluna é um mês: o gás natural liquefeito (GNL) que chegou de navio a portos da UE vindo de fora da UE, em milhares de toneladas, pelo país de origem indicado na declaração aduaneira. Não inclui o gás por gasoduto.",
    views: [
      { id: "ru", label: "Da Rússia", yLabel: "GNL importado pela UE com origem na Rússia (milhares de toneladas por mês)", unit: " mil t", decimals: 1, marginLeft: [34, 44], labelEvery: 12, labelEveryNarrow: 24,
        series: [{ key: "ru", label: "Rússia", color: "--accent-2", altColor: "--ink", altLabel: "Setembro e outubro de 2026" }], tipExtra: [{ key: "ruShare", label: "Parte do GNL importado", suffix: "%" }], notes },
      { id: "origem", label: "Por origem", yLabel: "GNL importado pela UE de fora da UE, por origem (milhares de toneladas por mês)", unit: " mil t", decimals: 1, marginLeft: [40, 48], labelEvery: 12, labelEveryNarrow: 24,
        series: [{ key: "ru", label: "Rússia", color: "--accent-2" }, { key: "us", label: "EUA", color: "--ink-3" }, { key: "outros", label: "Outras origens", color: "--muted" }], tipExtra: [{ key: "total", label: "Total", suffix: " mil t" }] },
    ],
    summary: s,
  }, rawFiles(dir));
}

// 3. Saldo das administrações públicas, 1953–2025 (BPstat, INE/SLEP)
{
  const dir = "saldo-orcamental";
  const S = bpstat(path.join(RAW, dir, "bpstat_12645777_2026-12-24.json"));
  const D = bpstat(path.join(RAW, dir, "bpstat_12645672_2026-12-24.json"));
  const Q = bpstat(path.join(RAW, dir, "bpstat_12645510_2026-12-24.json"));
  const years = Object.keys(S).map((k) => k.slice(0, 4)).sort();
  const sv = (y) => S[`${y}-12`];
  const rows = years.map((y) => ({ cat: y, saldo: sv(y), despesa: D[`${y}-12`] }));
  // sequências
  let run = 0, best = { len: 0 }; for (const y of years) { if (sv(y) < 0) { run++; if (run > best.len) best = { len: run, end: y }; } else run = 0; }
  const surplus = years.filter((y) => sv(y) > 0);
  const qsum = (y) => r2(Q[`${y}-03`] + Q[`${y}-06`] + Q[`${y}-09`]);
  const worst = years.reduce((b, y) => (sv(y) < sv(b) ? y : b), years[0]);
  const s = { first: years[0], last: years.at(-1), n: years.length, longestDeficitRun: best.len, runEnd: best.end, runStart: String(+best.end - best.len + 1), nSurplus: surplus.length, surplusYears: surplus.join(","),
    worst, worstVal: sv(worst), v1981: sv("1981"), v1970: sv("1970"), v2019: sv("2019"), v2023: sv("2023"), v2024: sv("2024"), v2025: sv("2025"), v2010: sv("2010"),
    q123_2026: qsum("2026"), q123_2025: qsum("2025"), q4_2025: Q["2025-12"], q4_2024: Q["2024-12"], q3_2026: Q["2026-09"], desp1953: D["1953-12"], desp2025: D["2025-12"], desp1974: D["1974-12"], desp2013: D["2013-12"], zeroYears: years.filter((y) => sv(y) === 0).join(",") };
  console.log("SALDO", JSON.stringify(s));
  assert(s.first === "1953" && s.last === "2025" && s.n === 73, "saldo: série anual 1953–2025 (73 anos)");
  assert(s.longestDeficitRun === 44 && s.runStart === "1975" && s.runEnd === "2018", "saldo: 44 anos seguidos de défice, de 1975 a 2018");
  assert(s.nSurplus === 22 && s.surplusYears === "1953,1954,1955,1956,1957,1958,1959,1960,1965,1966,1967,1968,1969,1970,1971,1972,1973,1974,2019,2023,2024,2025" && s.zeroYears === "", "saldo: 22 anos de excedente (1953–1960, 1965–1974, 2019, 2023–2025)");
  assert(s.worst === "2010" && s.worstVal === -11.4 && s.v1981 === -10.9, "saldo: pior défice em 2010 (−11,4%); 1981 −10,9%");
  assert(s.v2023 === 1.1 && s.v2024 === 0.7 && s.v2025 === 0.7 && s.v2019 === 0.1, "saldo: 2019 0,1%; 2023 1,1%; 2024 e 2025 0,7%");
  assert(s.q123_2026 === 5061.4 && s.q123_2025 === 4548.07 && s.q4_2025 === -2502.62, "saldo: 1.º a 3.º trimestre 5 061,4 M€ (2026) e 4 548,1 M€ (2025); 4.º trimestre de 2025 −2 502,6 M€");
  assert(s.desp1953 === 13.9 && s.desp2025 === 42.3 && s.desp1974 === 20.4, "saldo: despesa pública 13,9% do PIB (1953), 20,4% (1974) e 42,3% (2025)");
  SUMMARY.saldo = s;
  write("saldo-orcamental-portugal-1953-2025", {
    rows,
    views: [{ id: "saldo", label: "Saldo", yLabel: "Saldo das administrações públicas em Portugal (% do PIB)", unit: "%", decimals: 1, marginLeft: [30, 40], labelEvery: 10, labelEveryNarrow: 20,
      series: [{ key: "saldo", label: "Saldo (excedente a terracota, défice a cinzento)", color: "--accent", negColor: "--ink-3" }], tipExtra: [{ key: "despesa", label: "Despesa pública", suffix: "% do PIB" }],
      notes: [{ cat: "1975", text: "1975–2018: 44 anos seguidos de défice", short: "44 anos de défice" }, { cat: "2010", text: "2010: −11,4%", short: "−11,4%" }] }],
    summary: s,
  }, rawFiles(dir));
}

// 4. Custo de sequenciar um genoma humano (NHGRI, via cópia da OWID), 2001–2022, e trajetória da lei de Moore
{
  const dir = "genoma-custo";
  const rowsRaw = parseCSV(fs.readFileSync(path.join(RAW, dir, "cost-of-sequencing-a-full-human-genome.csv"), "utf8")).filter((r) => r.entity === "World");
  const c = Object.fromEntries(rowsRaw.map((r) => [+r.year, +r.cost_per_genome]));
  const yrs = Object.keys(c).map(Number).sort((a, b) => a - b);
  const moore = (y) => c[2001] * Math.pow(0.5, (y - 2001) / 2);
  const rows = yrs.map((y) => ({ x: y, label: String(y), cost: r2(c[y] / 1000), moore: r2(moore(y) / 1000) }));
  const s = { first: yrs[0], last: yrs.at(-1), n: yrs.length, c2001: c[2001], c2007: c[2007], c2008: c[2008], c2015: c[2015], c2022: c[2022], c2021: c[2021],
    fall: Math.round(c[2001] / c[2022]), moore2022: Math.round(moore(2022)), mooreFactor: Math.round(c[2001] / moore(2022)), vsMoore: Math.round(moore(2022) / c[2022]),
    drop0708: r1((1 - c[2008] / c[2007]) * 100), x0708: r1(c[2007] / c[2008]), min: yrs.reduce((b, y) => (c[y] < c[b] ? y : b), yrs[0]) };
  console.log("GENOMA", JSON.stringify(s));
  assert(s.first === 2001 && s.last === 2022 && s.n === 22, "genoma: 22 anos, 2001–2022");
  assert(Math.round(s.c2001) === 95263070 && Math.round(s.c2022) === 525 && Math.round(s.c2021) === 454 && Math.round(s.c2008) === 342502 && Math.round(s.c2007) === 7147572, "genoma: 95,3 milhões $ (2001), 7,15 milhões (2007), 342 502 (2008), 454 (2021), 525 (2022)");
  assert(s.fall === 181585 && s.mooreFactor === 1448 && s.moore2022 === 65782 && s.vsMoore === 125, "genoma: 181 585 vezes mais barato; a lei de Moore daria 1 448 vezes (65 782 $), 125 vezes acima do custo real");
  s.x0107 = r1(c[2001] / c[2007]); s.gap = Object.fromEntries(yrs.map((y) => [y, Math.round(moore(y) / c[y])]));
  s.gapMax = yrs.reduce((b, y) => (s.gap[y] > s.gap[b] ? y : b), yrs[0]);
  assert(s.x0107 === 13.3 && s.gapMax === 2015 && s.gap[2015] === 598 && s.gap[2022] === 125 && Math.round(s.c2015) === 1245, "genoma: 13,3 vezes de 2001 a 2007 (Moore: 8); distância máxima para a lei de Moore em 2015 (598 vezes), 125 em 2022; 1 245 $ em 2015");
  assert(s.drop0708 === 95.2 && s.x0708 === 20.9 && s.min === 2021, "genoma: de 2007 para 2008, 20,9 vezes mais barato; mínimo em 2021");
  SUMMARY.genoma = s;
  const yLog = { label: "Custo de sequenciar um genoma humano (milhares de dólares)", suffix: " mil $", decimals: 2, logDefault: true, logMin: 0.1, logMax: 200000, logTicks: [0.1, 1, 10, 100, 1000, 10000, 100000], linMin: 0, linMax: 100000, linTicks: [0, 20000, 40000, 60000, 80000, 100000] };
  write("genoma-custo-sequenciacao-2001-2022", {
    rows,
    config: { x: { min: 2001, max: 2022, ticks: [2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022], tableLabel: "Ano" }, y: yLog, scaleToggle: true, dots: true, labelMargin: [78, 172], labelAtLastX: true,
      series: [{ key: "cost", label: "Custo real", short: "Real", color: "--accent-2", width: 3 }, { key: "moore", label: "Ritmo da lei de Moore", short: "Moore", color: "--ink-3", width: 1.6, dash: true }],
      howToRead: "Na escala logarítmica, cada linha da grelha vale dez vezes a de baixo. A linha tracejada não são dados: mostra onde estaria o custo se, desde 2001, tivesse caído para metade a cada dois anos, o ritmo da lei de Moore nos chips.",
      annotations: [{ x: 2008, key: "cost", text: "De 2007 para 2008: 20,9 vezes mais barato", short: "2008: ÷20,9", anchor: "start", dx: 8, dy: 4, logOnly: true }, { x: 2022, key: "cost", text: `2022: ${pt0(c[2022])} $`, short: `${pt0(c[2022])} $`, anchor: "end", dx: -8, dy: 18, logOnly: true }] },
    summary: s,
  }, rawFiles(dir));
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-24.json"), JSON.stringify(SUMMARY, null, 1));
