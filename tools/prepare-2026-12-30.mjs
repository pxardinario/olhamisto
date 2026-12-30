// Transformação reprodutível dos dados brutos da edição de 2026-12-30.
// Uso: node tools/prepare-2026-12-30.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: columns, lines — ver assets/js/charts.js. A Chave do Dia usa raw/chave-autodeterminacao/.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const sum = (a) => a.reduce((p, q) => p + q, 0);
const mean = (a) => sum(a) / a.length;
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
  const flag = (c) => (d.status || {})[key(c)] || "";
  return { d, get, flag, updated: d.updated };
}
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MES3 = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

// 1. Precipitação em Portugal em 2026 (ERA5 via catálogo da OWID)
{
  const dir = "precipitacao-portugal-2026", id = "precipitacao-portugal-2026-jan-nov";
  const rows0 = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_copernicus_era5_total_precipitation_portugal.csv"), "utf8"));
  const P = rows0.map((r) => ({ y: +r.time.slice(0, 4), m: +r.time.slice(5, 7), v: +r.total_precipitation, anom: +r.precipitation_anomaly }));
  assert(P[0].y === 1940 && P[0].m === 1, "precipitação: série começa em janeiro de 1940");
  const last = P.at(-1);
  assert(last.y === 2026 && last.m === 11, "precipitação: último mês é novembro de 2026");
  assert(P.length === 86 * 12 + 11, "precipitação: 1043 meses, sem falhas");
  const val = (y, m) => P.find((p) => p.y === y && p.m === m).v;
  const rows = [];
  for (let m = 1; m <= 11; m++) {
    const normal = mean(P.filter((p) => p.m === m && p.y >= 1991 && p.y <= 2020).map((p) => p.v));
    const v26 = val(2026, m);
    const p26 = P.find((p) => p.y === 2026 && p.m === m);
    assert(Math.abs(p26.anom - (v26 - normal)) < 0.05, `precipitação: anomalia da OWID de ${MESES[m - 1]} bate com a média 1991–2020 recalculada`);
    const all = P.filter((p) => p.m === m).sort((a, b) => b.v - a.v);
    const rank = all.findIndex((p) => p.y === 2026) + 1;
    rows.push({ cat: MES3[m - 1], nome: MESES[m - 1], v2026: r1(v26), normal: r1(normal), dif: r1(v26 - normal), pct: Math.round((v26 / normal) * 100), rank, n: all.length, rankTxt: `${rank}.º de ${all.length}` });
  }
  const tot = sum(rows.map((r) => val(2026, MES3.indexOf(r.cat) + 1)));
  const totNormal = sum(P.filter((p) => p.m <= 11 && p.y >= 1991 && p.y <= 2020).map((p) => p.v)) / 30;
  const jfn = val(2026, 1) + val(2026, 2) + val(2026, 11);
  const below = rows.filter((r) => r.dif < 0).map((r) => r.nome);
  const byYear = {};
  for (const p of P) if (p.m <= 11) byYear[p.y] = (byYear[p.y] || 0) + p.v;
  const yrs = Object.keys(byYear).map(Number).sort((a, b) => byYear[b] - byYear[a]);
  const jf = {}; for (const p of P) if (p.m <= 2) jf[p.y] = (jf[p.y] || 0) + p.v;
  const jfRank = Object.keys(jf).map(Number).sort((a, b) => jf[b] - jf[a]);
  const S = {
    tot: r1(tot), totNormal: r1(totNormal), totPct: r1((tot / totNormal - 1) * 100), jfn: r1(jfn), jfnShare: r1((jfn / tot) * 100),
    nBelow: below.length, below, totRank: yrs.indexOf(2026) + 1, nYears: yrs.length, jf: r1(jf[2026]), jfRank: jfRank.indexOf(2026) + 1,
    jfTop: jfRank.slice(0, 2), fev: rows[1], out: rows[9], ago: rows[7], nov: rows[10], jan: rows[0],
  };
  assert(S.tot === 854.9 && S.totNormal === 682.6 && S.totPct === 25.2, "precipitação: 854,9 mm de janeiro a novembro, normal 682,6 mm, +25,2%");
  assert(S.jfnShare === 72.1, "precipitação: janeiro, fevereiro e novembro deram 72,1% da chuva do ano");
  assert(S.nBelow === 7, "precipitação: sete meses abaixo da média de 1991–2020");
  assert(S.fev.v2026 === 224.6 && S.fev.normal === 68.1 && S.fev.rank === 4, "precipitação: fevereiro com 224,6 mm (normal 68,1), 4.º desde 1940");
  assert(S.out.v2026 === 17 && S.out.normal === 107.3 && S.out.rank === 83, "precipitação: outubro com 17,0 mm (normal 107,3), 83.º de 87");
  assert(S.ago.rank === 2 && S.nov.rank === 6 && S.jan.rank === 9, "precipitação: agosto 2.º, novembro 6.º, janeiro 9.º mais chuvosos desde 1940");
  assert(S.jfRank === 3 && S.jf === 421.1, "precipitação: janeiro e fevereiro somaram 421,1 mm, 3.º valor desde 1940");
  assert(S.totRank === 13, "precipitação: janeiro a novembro de 2026 é o 13.º mais chuvoso de 87");
  const view = (id2, label, key, yLabel, unit, extra) => ({ id: id2, label, yLabel, unit, decimals: key === "pct" ? 0 : 1, marginLeft: [36, 44], valueLabels: true, valueLabelsNarrow: false,
    series: [{ key, label: extra, color: "--accent", negColor: "--ink-3" }],
    tipExtra: [{ label: "2026 (mm)", key: "v2026", suffix: "" }, { label: "Média de 1991–2020 (mm)", key: "normal", suffix: "" }, { label: "Lugar entre os anos desde 1940 (do mais chuvoso)", key: "rankTxt", suffix: "" }] });
  write(id, {
    views: [
      view("dif", "Diferença (mm)", "dif", "Precipitação em Portugal em 2026, diferença face à média de 1991–2020 do mesmo mês (mm)", " mm", "Diferença face a 1991–2020 (mm)"),
      { ...view("v", "Total (mm)", "v2026", "Precipitação total em Portugal em cada mês de 2026 (mm)", " mm", "Precipitação em 2026 (mm)"), series: [{ key: "v2026", label: "Precipitação em 2026 (mm)", color: "--accent" }] },
    ],
    howToRead: "Cada coluna é um mês de 2026, de janeiro a novembro. Na primeira vista, a altura mostra quanto choveu a mais (acima do zero) ou a menos (abaixo, a cinzento) do que a média do mesmo mês entre 1991 e 2020. A segunda vista mostra o total do mês. Os valores são médias para todo o território, não de uma estação meteorológica.",
    rows, summary: S,
  }, rawFiles(dir));
}

// 2. Pacotes maliciosos no npm (OpenSSF via OWID)
{
  const dir = "pacotes-maliciosos-npm", id = "pacotes-maliciosos-npm-2023-2026";
  const rows0 = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_openssf_malicious_npm_packages.csv"), "utf8"));
  const M = rows0.map((r) => ({ d: r.date.slice(0, 7), y: +r.date.slice(0, 4), m: +r.date.slice(5, 7), v: +r.malicious_packages_reported }));
  assert(M[0].d === "2023-08" && M.at(-1).d === "2026-11" && M.length === 40, "npm: 40 meses, de agosto de 2023 a novembro de 2026");
  const jn = (y) => sum(M.filter((p) => p.y === y && p.m <= 11).map((p) => p.v));
  const S = { y2024: jn(2024), y2025: jn(2025), y2026: jn(2026), full2024: sum(M.filter((p) => p.y === 2024).map((p) => p.v)), full2025: sum(M.filter((p) => p.y === 2025).map((p) => p.v)) };
  S.g2526 = r1((S.y2026 / S.y2025 - 1) * 100); S.x2426 = r1(S.y2026 / S.y2024);
  const mx = M.reduce((a, b) => (b.v > a.v ? b : a));
  S.maxMonth = mx.d; S.max = mx.v; S.total = sum(M.map((p) => p.v));
  S.aug2025 = M.find((p) => p.d === "2025-08").v; S.nov2026 = M.find((p) => p.d === "2026-11").v; S.jan2024 = M.find((p) => p.d === "2024-01").v;
  S.months1000 = M.filter((p) => p.v >= 1000).map((p) => p.d);
  assert(S.y2026 === 10058 && S.y2025 === 6851 && S.y2024 === 3922, "npm: janeiro a novembro — 10 058 (2026), 6 851 (2025), 3 922 (2024)");
  assert(S.g2526 === 46.8 && S.x2426 === 2.6, "npm: +46,8% face a 2025 e 2,6 vezes 2024");
  assert(S.maxMonth === "2026-08" && S.max === 2573, "npm: máximo de 2 573 em agosto de 2026");
  assert(S.nov2026 === 1920 && S.aug2025 === 7, "npm: 1 920 em novembro de 2026; 7 em agosto de 2025");
  assert(S.months1000.join() === "2026-07,2026-08,2026-11", "npm: só três meses com mais de mil, todos em 2026");
  assert(S.full2025 === 7223 && S.full2024 === 4270, "npm: 7 223 em 2025 e 4 270 em 2024 (anos completos)");
  const rows = M.map((p) => ({ cat: `${MES3[p.m - 1].replace(".", "")} ${String(p.y).slice(2)}`, mes: `${MESES[p.m - 1]} de ${p.y}`, v: p.v, alt: p.y === 2026 }));
  const rowsY = [2024, 2025, 2026].map((y) => ({ cat: String(y), v: jn(y) }));
  write(id, {
    views: [
      { id: "mes", label: "Por mês", yLabel: "Pacotes maliciosos no npm assinalados pelo GitHub, por mês (número)", unit: "", decimals: 0, marginLeft: [38, 46], labelEvery: 6, labelEveryNarrow: 12,
        series: [{ key: "v", label: "Pacotes assinalados (2023–2025)", color: "--ink-3", altColor: "--accent-2", altLabel: "Pacotes assinalados (2026)" }] },
    ],
    howToRead: "Cada coluna é um mês e mostra quantos pacotes do npm, o maior repositório de código JavaScript, receberam um aviso de malware do GitHub nesse mês. As colunas azuis são de 2026. A contagem mede pacotes detetados e assinalados, não ataques nem vítimas.",
    rows, rowsYear: rowsY, summary: S,
  }, rawFiles(dir));
}

// 3. Vacas leiteiras e não leiteiras em Portugal (Eurostat apro_mt_lscatl)
{
  const dir = "vacas-portugal", id = "vacas-leiteiras-carne-portugal-1987-2025";
  const J = jsonstat(path.join(RAW, dir, "eurostat_apro_mt_lscatl_PT_EU_M11_M12.json"));
  const g = (animals, geo, t) => J.get({ freq: "A", month: "M11_M12", animals, unit: "THS_HD", geo, time: String(t) });
  const rows = [];
  for (let y = 1987; y <= 2025; y++) {
    const lei = g("A2300F", "PT", y), car = g("A2300G", "PT", y), vac = g("A2300", "PT", y);
    assert(J.flag({ freq: "A", month: "M11_M12", animals: "A2300F", unit: "THS_HD", geo: "PT", time: String(y) }) === "", `vacas: Portugal ${y} sem marca de quebra`);
    if (vac != null) assert(Math.abs(vac - lei - car) < 1.5, `vacas: leiteiras + não leiteiras = total de vacas em ${y}`);
    rows.push({ x: y, label: String(y), leiteiras: r1(lei), carne: r1(car) });
  }
  const R = Object.fromEntries(rows.map((r) => [r.x, r]));
  const cross = rows.find((r) => r.carne > r.leiteiras).x;
  const mxC = rows.reduce((a, b) => (b.carne > a.carne ? b : a));
  const S = {
    lei1987: R[1987].leiteiras, lei2025: R[2025].leiteiras, car1987: R[1987].carne, car2025: R[2025].carne,
    leiPct: r1((g("A2300F", "PT", 2025) / g("A2300F", "PT", 1987) - 1) * 100), ratio1987: r2(R[1987].leiteiras / R[1987].carne), ratio2025: r2(R[2025].carne / R[2025].leiteiras),
    cross, carMaxY: mxC.x, carMax: mxC.carne, carFallFromMax: r1((R[2025].carne / mxC.carne - 1) * 100),
    bov2025: g("A2000", "PT", 2025), bov2020: g("A2000", "PT", 2020), bovMaxY: 2020,
    euLei2007: g("A2300F", "EU27_2020", 2007), euLei2025: g("A2300F", "EU27_2020", 2025), euCar2007: g("A2300G", "EU27_2020", 2007), euCar2025: g("A2300G", "EU27_2020", 2025),
  };
  S.euLeiPct = r1((S.euLei2025 / S.euLei2007 - 1) * 100); S.euCarPct = r1((S.euCar2025 / S.euCar2007 - 1) * 100);
  S.ptCarPct0725 = r1((g("A2300G", "PT", 2025) / g("A2300G", "PT", 2007) - 1) * 100); S.ptLeiPct0725 = r1((g("A2300F", "PT", 2025) / g("A2300F", "PT", 2007) - 1) * 100);
  S.bovFall = r1((S.bov2025 / S.bov2020 - 1) * 100);
  const bovMax = Math.max(...rows.map((r) => g("A2000", "PT", r.x)));
  assert(bovMax === S.bov2020, "vacas: o efetivo bovino português foi máximo em 2020 (1 691 mil)");
  assert(S.lei1987 === 422 && S.lei2025 === 211.2 && S.leiPct === -49.9, "vacas: leiteiras de 422 mil (1987) para 211,2 mil (2025), −49,9%");
  assert(S.car1987 === 221 && S.car2025 === 453.2, "vacas: não leiteiras de 221 mil (1987) para 453,2 mil (2025)");
  assert(S.ratio1987 === 1.91 && S.ratio2025 === 2.15, "vacas: 1,91 leiteiras por não leiteira em 1987; 2,15 não leiteiras por leiteira em 2025");
  assert(S.cross === 2000, "vacas: as não leiteiras passaram as leiteiras em 2000");
  assert(S.carMaxY === 2021 && S.carMax === 508.7 && S.carFallFromMax === -10.9, "vacas: máximo de 508,7 mil vacas não leiteiras em 2021; −10,9% até 2025");
  assert(S.euLeiPct === -14.8 && S.euCarPct === -7.1, "vacas: na UE, 2007–2025, leiteiras −14,8% e não leiteiras −7,1%");
  assert(S.ptCarPct0725 === 4 && S.ptLeiPct0725 === -21.5, "vacas: em Portugal, 2007–2025, não leiteiras +4,0% e leiteiras −21,5%");
  assert(S.bovFall === -13, "vacas: efetivo bovino total −13,0% entre 2020 e 2025");
  write(id, {
    config: {
      x: { min: 1987, max: 2025, ticks: [1987, 1995, 2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Ano" },
      y: { label: "Vacas em Portugal, inquérito de novembro–dezembro (milhares)", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 550, linTicks: [0, 100, 200, 300, 400, 500] },
      series: [
        { key: "carne", label: "Vacas não leiteiras", short: "Não leiteiras", color: "--accent", width: 3 },
        { key: "leiteiras", label: "Vacas leiteiras", short: "Leiteiras", color: "--accent-2", width: 2.4 },
      ],
      dots: false, labelMargin: [96, 124], shortEndLabels: true, labelAtLastX: true,
      annotations: [
        { x: 2000, key: "carne", text: "2000: passam as leiteiras", short: "2000", anchor: "start", dx: 6, dy: 18 },
        { x: 2021, key: "carne", text: "2021: 508,7 mil", short: "508,7", anchor: "middle", dx: 0, dy: -10 },
      ],
      howToRead: "Número de vacas em Portugal no inquérito de novembro e dezembro de cada ano, em milhares. A linha terracota são as vacas não leiteiras (todas as que não são leiteiras); a azul, as leiteiras. Não inclui vitelos, novilhas nem touros.",
    },
    rows, summary: S,
  }, rawFiles(dir));
}

// 4. Notas de 500 euros (BCE, BKN)
{
  const dir = "notas-euro", id = "notas-500-euros-circulacao-2002-2026";
  const rows0 = parseCSV(fs.readFileSync(path.join(RAW, dir, "ecb_BKN_M_U2_NC10_B_AS_S.csv"), "utf8"));
  const B = {};
  for (const r of rows0) (B[`${r.BKN_DENOM}.${r.SERIES_DENOM}`] ??= {})[r.TIME_PERIOD] = +r.OBS_VALUE;
  const last = Object.keys(B["50P2.Q"]).sort().at(-1);
  assert(last === "2026-11", "notas: último mês é novembro de 2026");
  const DEN = { "50P0": 5, "10P1": 10, "20P1": 20, "50P1": 50, "10P2": 100, "20P2": 200, "50P2": 500 };
  // coerência: valor = número × face; soma das denominações = total
  for (const t of ["2008-12", "2015-12", "2026-11"]) {
    for (const [c, f] of Object.entries(DEN)) assert(Math.abs(B[`${c}.E`][t] / B[`${c}.Q`][t] - f) < 0.01, `notas: ${t}, valor/número = ${f} € (${c})`);
    const s = sum(Object.keys(DEN).map((c) => B[`${c}.E`][t]));
    assert(Math.abs(s / B["ALLD.E"][t] - 1) < 0.001, `notas: ${t}, soma das denominações = total`);
  }
  const share = (c, t) => (B[`${c}.E`][t] / B["ALLD.E"][t]) * 100;
  const periods = []; for (let y = 2002; y <= 2025; y++) periods.push(`${y}-12`); periods.push("2026-11");
  const rows = periods.map((t) => ({ x: +t.slice(0, 4), label: t === "2026-11" ? "nov. 2026" : `dez. ${t.slice(0, 4)}`,
    n500: r1(B["50P2.Q"][t] / 1000), s500: r1(share("50P2", t)), s200: r1(share("20P2", t)), s100: r1(share("10P2", t)), s50: r1(share("50P1", t)), tot: r1(B["ALLD.E"][t] / 1e6) }));
  const q = B["50P2.Q"]; const mxT = Object.keys(q).reduce((a, b) => (q[b] > q[a] ? b : a));
  const sh = Object.keys(q).map((t) => [t, share("50P2", t)]); const mxS = sh.reduce((a, b) => (b[1] > a[1] ? b : a));
  const S = {
    n500Max: r1(q[mxT] / 1000), n500MaxT: mxT, n500Now: r1(q["2026-11"] / 1000), n500Fall: r1((q["2026-11"] / q[mxT] - 1) * 100),
    v500Now: r1(B["50P2.E"]["2026-11"] / 1e6), v500Max: r1(B["50P2.E"][mxT] / 1e6),
    s500Max: r1(mxS[1]), s500MaxT: mxS[0], s500Now: r1(share("50P2", "2026-11")),
    s100Now: r1(share("10P2", "2026-11")), s100Max500: r1(share("10P2", mxT)), s200Now: r1(share("20P2", "2026-11")), s50Now: r1(share("50P1", "2026-11")),
    totNow: r1(B["ALLD.E"]["2026-11"] / 1e6), totMax500: r1(B["ALLD.E"][mxT] / 1e6),
    n100Now: r1(B["10P2.Q"]["2026-11"] / 1000), n100Max500: r1(B["10P2.Q"][mxT] / 1000), n200Now: r1(B["20P2.Q"]["2026-11"] / 1000), n200_2018: r1(B["20P2.Q"]["2018-12"] / 1000),
  };
  S.n100x = r2(S.n100Now / S.n100Max500); S.totPct = r1((S.totNow / S.totMax500 - 1) * 100); S.n200x = r2(S.n200Now / S.n200_2018);
  const ts = Object.keys(q).sort(); const lastAbove = ts.filter((t) => share("50P2", t) > share("10P2", t)).at(-1);
  S.cross100 = ts[ts.indexOf(lastAbove) + 1];
  const mxRow = rows.reduce((a, b) => (b.s500 > a.s500 ? b : a)); S.chartMaxLabel = mxRow.label; S.chartMax = mxRow.s500;
  assert(S.n500MaxT === "2015-12" && S.n500Max === 613.6, "notas: máximo de 613,6 milhões de notas de 500 € em dezembro de 2015");
  assert(S.n500Now === 191.9 && S.n500Fall === -68.7, "notas: 191,9 milhões em novembro de 2026, −68,7%");
  assert(S.v500Now === 96 && S.v500Max === 306.8, "notas: valor das notas de 500 € de 306,8 para 96,0 mil milhões de euros");
  assert(S.s500MaxT === "2009-03" && S.s500Max === 36.3, "notas: peso máximo da nota de 500 € em março de 2009 (36,3% do valor)");
  assert(S.s500Now === 5.9 && S.s100Now === 27 && S.s50Now === 47.7, "notas: em nov. 2026, 500 € = 5,9% do valor; 100 € = 27,0%; 50 € = 47,7%");
  assert(S.totNow === 1639.3 && S.totPct === 51.3, "notas: valor total de 1 639,3 mil milhões de euros, +51,3% desde dezembro de 2015");
  assert(S.n100x === 2.06, "notas: as notas de 100 € em circulação são 2,06 vezes as de dezembro de 2015");
  const small = (t) => r1(share("50P0", t) + share("10P1", t) + share("20P1", t));
  S.small2002 = small("2002-12"); S.smallNow = small("2026-11");
  assert(S.small2002 === 17.3 && S.smallNow === 8.8, "notas: 5 €, 10 € e 20 € valem 8,8% (17,3% em dez. 2002)");
  assert(S.n200x === 3.41, "notas: as notas de 200 € em circulação são 3,41 vezes as de dezembro de 2018");
  write(id, {
    config: {
      x: { min: 2002, max: 2026, ticks: [2002, 2006, 2010, 2014, 2018, 2022, 2026], tableLabel: "Fim do período" },
      y: { label: "Peso de cada nota no valor total das notas de euro em circulação (%)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 50, linTicks: [0, 10, 20, 30, 40, 50] },
      series: [
        { key: "s500", label: "Nota de 500 €", short: "500 €", color: "--accent-2", width: 3 },
        { key: "s100", label: "Nota de 100 €", short: "100 €", color: "--accent-3", width: 2.4 },
        { key: "s200", label: "Nota de 200 €", short: "200 €", color: "--accent-4", width: 2 },
        { key: "s50", label: "Nota de 50 €", short: "50 €", color: "--ink-3", width: 1.8, dash: true },
      ],
      dots: false, labelMargin: [64, 80], shortEndLabels: true, labelAtLastX: true,
      shade: [{ from: 2015.4, to: 2018.3, label: "Da decisão ao fim da emissão", short: "Fim da emissão", top: true }],
      annotations: [{ x: rows.reduce((a, b) => (b.s500 > a.s500 ? b : a)).x, key: "s500", text: `${rows.reduce((a, b) => (b.s500 > a.s500 ? b : a)).label}: ${String(rows.reduce((a, b) => (b.s500 > a.s500 ? b : a)).s500).replace(".", ",")}%`, short: `${String(rows.reduce((a, b) => (b.s500 > a.s500 ? b : a)).s500).replace(".", ",")}%`, anchor: "middle", dx: 0, dy: -10 }],
      howToRead: "Parte do valor de todas as notas de euro em circulação que corresponde a cada nota, no fim de dezembro de cada ano (em 2026, no fim de novembro). A faixa marca, de forma aproximada, o período entre a decisão do BCE de deixar de produzir a nota de 500 € (maio de 2016) e o fim da emissão (abril de 2019). As notas de 5 €, 10 € e 20 € não aparecem: juntas, valem hoje 8,8% do total (17,3% em 2002).",
    },
    rows, summary: S,
  }, rawFiles(dir));
}
