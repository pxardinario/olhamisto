// Transformação reprodutível dos dados brutos da edição de 2026-12-15.
// Uso: node tools/prepare-2026-12-15.mjs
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

// 1. Consultas de gripe nos cuidados de saúde primários (SNS, ACSS), semanas de 7 dias com as mesmas datas em todas as épocas
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "gripe-csp", "sns_atendimentos-nos-csp-gripe_2026-12-15.csv"), "utf8"), ";");
  const byDay = new Map();
  for (const q of R) { const k = q.dia; const o = byDay.get(k) || { g: 0, c: 0, n: 0 }; o.g += +q.no_consultas_gripe_nos_csp; o.c += +q.no_consultas_nos_csp; o.n++; byDay.set(k, o); }
  const allFive = [...byDay.values()].every((o) => o.n === 5);
  const last = [...byDay.keys()].sort().at(-1);
  // janela de 7 dias que termina em «end» (data UTC): soma das cinco regiões; null se faltar algum dia
  const win = (end) => { let g = 0, c = 0; for (let i = 0; i < 7; i++) { const o = byDay.get(isoDay(end - i * DAY)); if (!o) return null; g += o.g; c += o.c; } return { g, c }; };
  // âncora: 13 de dezembro de cada ano (último dia com dados em 2026); semanas k = −10 (até 4 de out.) … +15 (até 28 de mar.)
  const K0 = -10, K1 = 15;
  const seasons = [2022, 2023, 2024, 2025, 2026];
  const anchor = (y) => Date.UTC(y, 11, 13);
  const rows = [];
  for (let k = K0; k <= K1; k++) {
    const e = new Date(anchor(2026) + 7 * k * DAY), s0 = new Date(e - 6 * DAY);
    const row = { x: k, label: `Semana de ${s0.getUTCDate()} ${MES[s0.getUTCMonth()]} a ${e.getUTCDate()} ${MES[e.getUTCMonth()]}` };
    for (const y of seasons) { const w = win(anchor(y) + 7 * k * DAY); row[`s${y}`] = w ? w.g : null; }
    rows.push(row);
  }
  const at = (y, k = 0) => win(anchor(y) + 7 * k * DAY);
  const all = {}; for (let y = 2016; y <= 2026; y++) all[y] = at(y);
  const nonPand = [2016, 2017, 2018, 2019, 2022, 2023, 2024, 2025];
  const peak = (y) => { let b = { g: -1 }; for (let k = K0; k <= 20; k++) { const w = at(y, k); if (w && w.g > b.g) b = { g: w.g, k, end: isoDay(anchor(y) + 7 * k * DAY) }; } return b; };
  // urgências hospitalares (Portugal continental): % de episódios com diagnóstico de infeção respiratória, média de 7 a 13 de dezembro
  const U = parseCSV(fs.readFileSync(path.join(RAW, "gripe-csp", "sns_atividade-sindrome-gripal-csh_2026-12-15.csv"), "utf8"), ";").filter((q) => q.ars === "Portugal Continental" && q.indicador === "Taxa de episódios de urgência com diagnóstico de infeção respiratória");
  const um = (y) => { const v = U.filter((q) => q.periodo >= `${y}-12-07` && q.periodo <= `${y}-12-13`).map((q) => +q.valor); return { n: v.length, m: r1(sum(v) / v.length) }; };
  const s = { last, allFive, g26: all[2026].g, g25: all[2025].g, c26: all[2026].c, c25: all[2025].c, ratio: r1(all[2025].g / all[2026].g),
    minNonPand: Math.min(...nonPand.map((y) => all[y].g)), g17: all[2017].g, g18: all[2018].g, g19: all[2019].g, g20: all[2020].g, g21: all[2021].g, g22: all[2022].g, g23: all[2023].g, g24: all[2024].g,
    per1000_26: r1((1000 * all[2026].g) / all[2026].c), per1000_25: r1((1000 * all[2025].g) / all[2025].c),
    peak25: peak(2025), peak24: peak(2024), peak23: peak(2023), peak22: peak(2022), max26: Math.max(...rows.map((q) => q.s2026 ?? 0)),
    urg25: um(2025), urg26: um(2026), g16: all[2016].g, totPct: Math.round((all[2026].c / all[2025].c - 1) * 100) };
  assert(allFive && last === "2026-12-13", "gripe: cinco regiões em todos os dias; último dia 13-12-2026");
  assert(s.g26 === 899 && s.g25 === 7603, "gripe: 899 consultas na semana de 7 a 13 de dezembro de 2026; 7 603 em 2025");
  assert(s.ratio === 8.5, "gripe: 2025 teve 8,5 vezes as consultas de 2026 na mesma semana");
  assert(s.g26 < s.minNonPand && s.minNonPand === 1594, "gripe: 2026 abaixo de todas as épocas fora da pandemia desde 2016, início da série (mínimo anterior 1 594, em 2018)");
  assert(s.totPct === 11 && s.peak23.g === 11416 && s.peak23.end === "2024-01-10", "gripe: total de consultas +11% face a 2025; pico de 2023/24 com 11 416 na semana até 10-01-2024");
  assert(s.c26 === 599793 && s.c25 === 538366, "gripe: total de consultas na semana 599 793 (2026) e 538 366 (2025)");
  assert(s.peak25.g === 10632 && s.peak25.end === "2025-12-20", "gripe: pico de 2025/26 com 10 632 consultas na semana até 20-12-2025");
  assert(s.urg25.n === 7 && s.urg26.n === 7 && s.urg25.m === 14.5 && s.urg26.m === 7.5, "gripe: urgências com infeção respiratória 14,5% (2025) e 7,5% (2026), média de 7 a 13 de dezembro");
  assert(s.per1000_26 === 1.5 && s.per1000_25 === 14.1 && byDay.get("2025-12-11").c === 69624, "gripe: 1,5 e 14,1 consultas de gripe por mil consultas; 11-12-2025 (greve geral) com 69 624 consultas");
  assert(s.max26 === 1025, "gripe: máximo semanal de 2026/27 até agora: 1 025");
  console.log("GRIPE", JSON.stringify(s));
  SUMMARY.gripe = s;
  const tickLabels = {}; for (const k of [-10, -6, -2, 0, 3, 7, 11, 15]) { const e = new Date(anchor(2026) + 7 * k * DAY); tickLabels[k] = `${e.getUTCDate()} ${MES[e.getUTCMonth()]}`; }
  write("gripe-consultas-csp-2022-2026", {
    rows,
    config: { x: { min: K0, max: K1, ticks: [-10, -6, -2, 0, 3, 7, 11, 15], tickLabels, tableLabel: "Semana (as mesmas datas em todas as épocas)" },
      y: { label: "Consultas por gripe nos centros de saúde do continente (por semana)", suffix: "", decimals: 0, logDefault: false, linMin: 0, linMax: 12000, linTicks: [0, 2000, 4000, 6000, 8000, 10000, 12000] },
      series: [{ key: "s2026", label: "2026/27", short: "26/27", color: "--accent-2", width: 3 }, { key: "s2025", label: "2025/26", short: "25/26", color: "--ink", width: 2 },
        { key: "s2024", label: "2024/25", short: "24/25", color: "--ink-3", width: 1.8 }, { key: "s2023", label: "2023/24", short: "23/24", color: "--ink-3", width: 1.4 }, { key: "s2022", label: "2022/23", short: "22/23", color: "--ink-3", width: 1.1, dash: true }],
      dots: false, labelAtLastX: true, labelMargin: [68, 96],
      annotations: [{ x: 0, key: "s2025", text: "13 dez. 2025: 7 603", short: "7 603", anchor: "end", dx: -8, dy: -6 }],
      howToRead: "Cada linha é uma época de gripe e mostra as consultas com diagnóstico de gripe nos centros de saúde do continente em cada semana de sete dias. As semanas têm as mesmas datas em todas as épocas, de outubro a março, para se poder comparar o mesmo momento do ano. A linha azul grossa é a época atual, que vai até 13 de dezembro." },
    summary: s,
  }, rawFiles("gripe-csp"));
}

// 2. Renda média de um T2 nas cidades europeias, Eurostat prc_colc_rents (inquérito às agências imobiliárias para os coeficientes de correção)
{
  const J = jsonstat(path.join(RAW, "rendas-cidades", "eurostat_prc_colc_rents_2026-12-15.json"));
  const Sf = jsonstat(path.join(RAW, "rendas-cidades", "eurostat_prc_colc_surf_2026-12-15.json"));
  const NAMES = { BE_CAP: "Bruxelas", BG_CAP: "Sófia", CZ_CAP: "Praga", DK_CAP: "Copenhaga", DE_CAP: "Berlim", DE_DEL1: "Karlsruhe", DE_DEL2: "Munique", DE_DEL3: "Bona", EE_CAP: "Talin", IE_CAP: "Dublin", EL_CAP: "Atenas", ES_CAP: "Madrid", FR_CAP: "Paris", HR_CAP: "Zagreb", IT_CAP: "Roma", IT_DEL: "Varese", CY_CAP: "Nicósia", LV_CAP: "Riga", LT_CAP: "Vílnius", LU_CAP: "Luxemburgo", HU_CAP: "Budapeste", MT_CAP: "Valeta", NL_DEL: "Haia", AT_CAP: "Viena", PL_CAP: "Varsóvia", PT_CAP: "Lisboa", RO_CAP: "Bucareste", SI_CAP: "Liubliana", SK_CAP: "Bratislava", FI_CAP: "Helsínquia", SE_CAP: "Estocolmo", IS_CAP: "Reiquiavique", NO_CAP: "Oslo", CH_CAP: "Berna", CH_DEL: "Genebra", UK_CAP: "Londres", UK_DEL: "Culham", BA_CAP: "Sarajevo", ME_CAP: "Podgorica", MK_CAP: "Escópia", AL_CAP: "Tirana", RS_CAP: "Belgrado", TR_CAP: "Ancara", XK_CAP: "Pristina" };
  const geos = Object.keys(J.d.dimension.geo.category.index);
  const V = (g, y) => J.get({ building: "FLAT2", currency: "EUR", geo: g, time: String(y) });
  const A = (g, y) => Sf.get({ building: "FLAT2", unit: "M2", geo: g, time: String(y) });
  const years = []; for (let y = 2013; y <= 2026; y++) years.push(y);
  const sizeConst = (g) => years.every((y) => A(g, y) === A(g, 2013));
  const cand = geos.filter((g) => V(g, 2013) != null && V(g, 2026) != null);
  const excludedSize = cand.filter((g) => !sizeConst(g));
  const rows = cand.filter((g) => sizeConst(g)).map((g) => ({ label: NAMES[g], geo: g, highlight: g === "PT_CAP", a: V(g, 2013), c: V(g, 2019), b: V(g, 2026), m2: A(g, 2026) }));
  const byRatio = [...rows].sort((p, q) => q.b / q.a - p.b / p.a);
  const byB = [...rows].sort((p, q) => q.b - p.b);
  const lx = (y) => V("PT_CAP", y);
  const flags = rows.flatMap((q) => years.map((y) => J.flag({ building: "FLAT2", currency: "EUR", geo: q.geo, time: String(y) }))).filter(Boolean);
  const median = (arr) => { const a = [...arr].sort((p, q) => p - q); const n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  const pctAll = rows.map((q) => (q.b / q.a - 1) * 100);
  const s = { n: rows.length, excludedSize: excludedSize.join(","), lx13: lx(2013), lx19: lx(2019), lx26: lx(2026), lxPct: Math.round((lx(2026) / lx(2013) - 1) * 100), lxPct1926: Math.round((lx(2026) / lx(2019) - 1) * 100), lxPct1319: Math.round((lx(2019) / lx(2013) - 1) * 100),
    lxRankRatio: byRatio.findIndex((q) => q.geo === "PT_CAP") + 1, second: `${byRatio[1].geo}:${Math.round((byRatio[1].b / byRatio[1].a - 1) * 100)}`, third: `${byRatio[2].geo}:${Math.round((byRatio[2].b / byRatio[2].a - 1) * 100)}`,
    medianPct: Math.round(median(pctAll)), lxRankB: byB.findIndex((q) => q.geo === "PT_CAP") + 1, lxRankB13: [...rows].sort((p, q) => q.a - p.a).findIndex((q) => q.geo === "PT_CAP") + 1,
    md13: V("ES_CAP", 2013), md26: V("ES_CAP", 2026), mdPct: Math.round((V("ES_CAP", 2026) / V("ES_CAP", 2013) - 1) * 100), be13: V("BE_CAP", 2013), be26: V("BE_CAP", 2026), bePct: Math.round((V("BE_CAP", 2026) / V("BE_CAP", 2013) - 1) * 100),
    lxM2: A("PT_CAP", 2026), mdM2: A("ES_CAP", 2026), lxPerM2: r1(lx(2026) / A("PT_CAP", 2026)), mdPerM2: r1(V("ES_CAP", 2026) / A("ES_CAP", 2026)),
    lxSeries: years.map((y) => `${y}:${lx(y)}`).join(","), flags: flags.length, updated: J.updated };
  assert(s.n === 38 && s.excludedSize === "ME_CAP", "rendas: 38 cidades com 2013 e 2026 e área constante (Podgorica excluída: área mudou)");
  assert(s.lx13 === 690 && s.lx19 === 1500 && s.lx26 === 1800, "rendas: Lisboa 690 € (2013), 1 500 € (2019), 1 800 € (2026)");
  assert(s.lxPct === 161 && s.lxRankRatio === 1, "rendas: Lisboa +161%, a maior subida entre as 38 cidades");
  assert(s.second === "IS_CAP:145" && s.third === "BG_CAP:139", "rendas: seguem-se Reiquiavique (+145%) e Sófia (+139%)");
  assert(s.lxPct1319 === 117 && s.lxPct1926 === 20, "rendas: Lisboa +117% de 2013 a 2019 e +20% de 2019 a 2026");
  assert(s.medianPct === 66, "rendas: subida mediana das 38 cidades: 66%");
  assert(s.lxM2 === 90 && s.mdM2 === 70 && s.lxPerM2 === 20 && s.mdPerM2 === 25, "rendas: T2 de referência com 90 m² em Lisboa e 70 m² em Madrid (20 e 25 €/m²)");
  assert(s.md13 === 960 && s.md26 === 1750 && s.mdPct === 82 && s.bePct === 43, "rendas: Madrid 960 → 1 750 € (+82%); Bruxelas +43%");
  assert(s.flags === 0, "rendas: nenhum valor com marca de estado");
  assert(s.lxRankB13 === 29 && s.lxRankB === 14 && lx(2021) < lx(2020) && lx(2024) < lx(2023), "rendas: Lisboa 29.ª (2013) e 14.ª (2026) renda mais alta entre 38; recuos em 2021 e 2024");
  console.log("RENDAS", JSON.stringify(s));
  SUMMARY.rendas = s;
  write("rendas-t2-cidades-europeias-2013-2026", {
    rows: rows.map(({ label, highlight, a, b, c }) => ({ label, highlight, a, b, c })),
    config: { aLabel: "2013", bLabel: "2026", cLabel: "2019", unit: " €", decimals: 0, domain: [0, 3700], itemLabel: "cidade", tableHeader: "Cidade", labelWidth: 110, labelWidthNarrow: 84,
      sorts: [["ratio", "Subida desde 2013 (%)"], ["b", "Renda em 2026"]],
      howToRead: "Cada linha é uma cidade: a renda média mensal de um apartamento T2 nos bairros que o Eurostat acompanha, em euros. O ponto cinzento é 2013, o anel 2019 e o ponto azul 2026. Por omissão, as cidades estão ordenadas pela subida percentual desde 2013; o outro botão ordena pela renda de 2026. Lisboa está a terracota. O tamanho do T2 de referência muda de cidade para cidade, mas não muda ao longo dos anos dentro de cada cidade." },
    summary: s,
  }, rawFiles("rendas-cidades"));
}

// 3. Receita fiscal em % do PIB, OCDE Revenue Statistics 2026 (1965–2025)
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "carga-fiscal-ocde", "ocde_DF_RSOECD_total_pib_2026-12-15.csv"), "utf8"));
  const V = {}; for (const q of R) { (V[q.REF_AREA] ||= {})[+q.TIME_PERIOD] = +q.OBS_VALUE; }
  const v = (g, y) => V[g]?.[y] ?? null;
  const years = []; for (let y = 1965; y <= 2025; y++) years.push(y);
  const complete = ["PRT", "ESP", "GRC", "OECD_REP"].every((g) => years.every((y) => v(g, y) != null));
  const members = Object.keys(V).filter((g) => !["OECD_REP", "FEDOECD", "UNIOECD"].includes(g));
  const with65 = members.filter((g) => v(g, 1965) != null && v(g, 2025) != null);
  const ch = with65.map((g) => ({ g, d: v(g, 2025) - v(g, 1965) })).sort((p, q) => q.d - p.d);
  const above = years.filter((y) => v("PRT", y) > v("OECD_REP", y));
  const lastBelow = Math.max(...years.filter((y) => v("PRT", y) <= v("OECD_REP", y)));
  const rank25 = members.filter((g) => v(g, 2025) != null).sort((p, q) => v(q, 2025) - v(p, 2025));
  const ptMax = years.reduce((b, y) => (v("PRT", y) > v("PRT", b) ? y : b), 1965);
  const s = { complete, pt65: r1(v("PRT", 1965)), pt75: r1(v("PRT", 1975)), pt85: r1(v("PRT", 1985)), pt95: r1(v("PRT", 1995)), pt05: r1(v("PRT", 2005)), pt24: r1(v("PRT", 2024)), pt25: r1(v("PRT", 2025)), ptMax, ptMaxV: r1(v("PRT", ptMax)),
    oe65: r1(v("OECD_REP", 1965)), oe24: r1(v("OECD_REP", 2024)), oe25: r1(v("OECD_REP", 2025)), es65: r1(v("ESP", 1965)), es25: r1(v("ESP", 2025)), gr65: r1(v("GRC", 1965)), gr25: r1(v("GRC", 2025)),
    gap65: r1(v("PRT", 1965) - v("OECD_REP", 1965)), gap25: r1(v("PRT", 2025) - v("OECD_REP", 2025)), lastBelow, firstAbove: above[0], nAbove: above.length,
    n65: with65.length, ptRise: r1(v("PRT", 2025) - v("PRT", 1965)), ptRiseRank: ch.findIndex((q) => q.g === "PRT") + 1, rise1: `${ch[0].g}:${r1(ch[0].d)}`, rise2: `${ch[1].g}:${r1(ch[1].d)}`, oeRise: r1(v("OECD_REP", 2025) - v("OECD_REP", 1965)),
    pt65rank: with65.sort((p, q) => v(p, 1965) - v(q, 1965)).indexOf("PRT") + 1, ptRank25: rank25.indexOf("PRT") + 1, n25: rank25.length, top25: rank25.slice(0, 3).map((g) => `${g}:${r1(v(g, 2025))}`).join(","), missing25: members.filter((g) => v(g, 2025) == null).join(",") };
  assert(complete, "impostos: séries anuais completas de 1965 a 2025 para Portugal, Espanha, Grécia e média da OCDE");
  assert(s.pt65 === 15.7 && s.pt25 === 35.4 && s.pt24 === 35.1, "impostos: Portugal 15,7% (1965), 35,1% (2024), 35,4% (2025)");
  assert(s.oe65 === 24.8 && s.oe25 === 34.2, "impostos: média da OCDE 24,8% (1965) e 34,2% (2025)");
  assert(s.gap65 === -9.2 && s.gap25 === 1.2, "impostos: Portugal 9,2 pontos abaixo da média em 1965 e 1,2 acima em 2025");
  assert(s.lastBelow === 2012 && s.firstAbove === 2011, "impostos: Portugal acima da média em 2011 e todos os anos desde 2013 (2012 foi o último abaixo)");
  assert(s.ptRise === 19.8 && s.ptRiseRank === 3 && s.rise1 === "ESP:23.4" && s.rise2 === "GRC:22.6" && s.n65 === 22, "impostos: +19,8 pontos, a 3.ª maior subida entre 22 países com dados desde 1965, depois de Espanha (+23,4) e Grécia (+22,6)");
  assert(s.pt65rank === 3, "impostos: em 1965, Portugal era o 3.º com carga mais baixa entre os 22");
  assert(years.every((y) => y === 2025 || v("OECD_REP", y) < v("OECD_REP", 2025)) && s.ptRank25 === 19 && s.n25 === 36, "impostos: 2025 é o máximo da média da OCDE; 18 dos 36 países com dados em 2025 acima de Portugal");
  assert(s.ptMax === 2022 && s.ptMaxV === 35.9, "impostos: máximo de Portugal em 2022 (35,9%)");
  assert(s.es25 === 37.6 && s.gr25 === 40 && s.es65 === 14.3 && s.gr65 === 17.4, "impostos: Espanha 14,3 → 37,6; Grécia 17,4 → 40,0");
  console.log("IMPOSTOS", JSON.stringify(s));
  SUMMARY.impostos = s;
  write("carga-fiscal-ocde-1965-2025", {
    rows: years.map((y) => ({ x: y, pt: r1(v("PRT", y)), oe: r1(v("OECD_REP", y)), es: r1(v("ESP", y)), gr: r1(v("GRC", y)) })),
    config: { x: { min: 1965, max: 2025, ticks: [1965, 1975, 1985, 1995, 2005, 2015, 2025], tableLabel: "Ano" },
      y: { label: "Receita fiscal das administrações públicas (% do PIB)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 45, linTicks: [0, 10, 20, 30, 40] },
      series: [{ key: "pt", label: "Portugal", short: "PT", color: "--accent", width: 3 }, { key: "oe", label: "Média da OCDE", short: "OCDE", color: "--ink", width: 2, dash: true },
        { key: "es", label: "Espanha", short: "ES", color: "--accent-2", width: 1.6 }, { key: "gr", label: "Grécia", short: "GR", color: "--ink-3", width: 1.6 }],
      dots: false, labelMargin: [62, 116], shortEndLabels: false,
      annotations: [{ x: 1965, key: "pt", text: "1965: 15,7%", short: "15,7%", anchor: "start", dx: 6, dy: 16, strong: true }, { x: 2013, key: "pt", text: "Desde 2013, acima da média", short: "2013", anchor: "start", dx: 6, dy: 24, strong: true }],
      howToRead: "Cada linha mostra os impostos e contribuições sociais cobrados pelas administrações públicas em percentagem do PIB. A média da OCDE, tracejada, é a média simples dos países membros com dados em cada ano (em 2025, estimada pela OCDE para incluir a Austrália e o Japão, ainda sem dados). O valor de 2025 é preliminar." },
    summary: s,
  }, rawFiles("carga-fiscal-ocde"));
}

// 4. Metano na atmosfera, média global da NOAA (compilação da OWID): aumento face aos mesmos meses do ano anterior
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "metano", "owid_ghg_concentration_ch4_2026-12-15.csv"), "utf8")).filter((q) => q.ch4_concentration !== "").map((q) => ({ y: +q.date.slice(0, 4), m: +q.date.slice(5, 7), v: +q.ch4_concentration }));
  const lastM = R.at(-1); // último mês disponível
  const M = lastM.m;
  const jan = (y) => { const a = R.filter((q) => q.y === y && q.m <= M); return a.length === M ? sum(a.map((q) => q.v)) / M : null; };
  const full = (y) => { const a = R.filter((q) => q.y === y); return a.length === 12 ? sum(a.map((q) => q.v)) / 12 : null; };
  const years = []; for (let y = 1985; y <= lastM.y; y++) years.push(y);
  const inc = years.map((y) => ({ y, d: r2(jan(y) - jan(y - 1)) }));
  const sorted = [...inc].sort((p, q) => q.d - p.d);
  const d = (y) => inc.find((q) => q.y === y).d;
  const lower26 = inc.filter((q) => q.y < 2026 && q.d < d(2026)).map((q) => q.y);
  const LR = parseCSV(fs.readFileSync(path.join(RAW, "metano", "owid_long_run_ghg_concentration_2026-12-15.csv"), "utf8")).filter((q) => q.ch4_concentration !== "").map((q) => ({ y: +q.year, v: +q.ch4_concentration }));
  const pre = LR.filter((q) => q.y >= 1700 && q.y <= 1800);
  const s = { lastY: lastM.y, lastM: M, last: r1(lastM.v), first: R[0].y, c2025: r1(full(2025)), c1984: r1(full(1984)), d26: d(2026), d25: d(2025), d24: d(2024), d23: d(2023), d22: d(2022), d21: d(2021), d20: d(2020),
    max: `${sorted[0].y}:${sorted[0].d}`, max2: `${sorted[1].y}:${sorted[1].d}`, lowerThan26: lower26.join(","), lastLower: Math.max(...lower26), pct26of22: Math.round((d(2026) / d(2022)) * 100),
    mean0006: r2(sum(inc.filter((q) => q.y >= 2000 && q.y <= 2006).map((q) => q.d)) / 7), neg: inc.filter((q) => q.d < 0).map((q) => q.y).join(","),
    annualMeanDiff25: r1(full(2025) - full(2024)), annualMeanDiff22: r1(full(2022) - full(2021)), annualMeanDiff21: r1(full(2021) - full(2020)),
    preY: pre.map((q) => `${q.y}:${r1(q.v)}`).join(","), ratioPre: pre.length ? r1(full(2025) / pre[0].v) : null };
  assert(s.lastY === 2026 && s.lastM === 8 && s.first === 1983, "metano: série mensal de julho de 1983 a agosto de 2026");
  assert(s.d26 === 4.12 && s.d22 === 17.81 && s.d21 === 15.24, "metano: janeiro–agosto, +4,12 ppb em 2026, +17,81 em 2022, +15,24 em 2021");
  assert(s.max === "2022:17.81" && s.max2 === "2021:15.24", "metano: 2022 e 2021 as maiores subidas da série");
  assert(s.lastLower === 2011 && s.pct26of22 === 23, "metano: subida de 2026 é a menor desde 2011 e 23% da de 2022");
  assert(s.d25 === 7.26 && s.d24 === 7.52 && s.d23 === 10.85, "metano: 2023 +10,85; 2024 +7,52; 2025 +7,26 ppb");
  assert(s.c2025 === 1936 && s.last === 1936.4, "metano: média de 2025 = 1 936,0 ppb; agosto de 2026 = 1 936,4 ppb");
  assert(s.neg === "1993,2001,2005", "metano: a média de janeiro a agosto só desceu em 1993, 2001 e 2005");
  console.log("METANO", JSON.stringify(s));
  SUMMARY.metano = s;
  write("metano-subida-anual-1985-2026", {
    rows: inc.map((q) => ({ cat: String(q.y), d: q.d, alt: q.y === 2026 })),
    views: [{ id: "inc", label: "Subida anual", yLabel: "Aumento da concentração média global de metano, janeiro a agosto face ao mesmo período do ano anterior (partes por mil milhões)", unit: " ppb", decimals: 2, marginLeft: [30, 40], valueLabels: false, labelEvery: 5, labelEveryNarrow: 10,
      series: [{ key: "d", label: "Aumento face ao ano anterior", color: "--ink-3", altColor: "--accent-2", altLabel: "2026 (até agosto, provisório)" }],
      notes: [{ cat: "2022", text: "2022: +17,8", short: "+17,8" }, { cat: "2026", text: "2026: +4,1", short: "+4,1" }] }],
    summary: s,
  }, rawFiles("metano"));
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-15.json"), JSON.stringify(SUMMARY, null, 1));
