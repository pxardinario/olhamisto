// Transformação reprodutível dos dados brutos da edição de 2026-12-31.
// Uso: node tools/prepare-2026-12-31.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: columns, lines — ver assets/js/charts.js. A Chave do Dia usa raw/chave-travao-mares/.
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
const pt1 = (x) => String(x).replace(".", ",");

// 1. Rotação da Terra e segundos intercalares (USNO finals2000A; lista de segundos intercalares do IERS)
{
  const dir = "rotacao-terra", id = "segundos-intercalares-rotacao-terra-1972-2026";
  const L = fs.readFileSync(path.join(RAW, dir, "finals2000A.all"), "utf8").split("\n").filter((l) => l.length > 90);
  const days = [];
  for (const l of L) {
    const yy = +l.slice(0, 2), y = yy < 73 ? 2000 + yy : 1900 + yy, m = +l.slice(2, 4), d = +l.slice(4, 6);
    const flag = l[57], lod = l.slice(79, 86).trim(), ut = l.slice(58, 68).trim();
    if (flag !== "I") continue; // só valores determinados pelo IERS (sem previsões)
    days.push({ y, m, d, lod: lod === "" ? null : +lod, ut: +ut });
  }
  assert(days[0].y === 1973 && days[0].m === 1 && days[0].d === 2 && days[0].lod === 0, "rotação: série diária começa a 2 de janeiro de 1973, com LOD 0.0000 (marcador: não há dia anterior)");
  days.shift(); // o primeiro dia não tem duração do dia calculável (verificação independente, 2026-12-31)
  const noLod = days.filter((q) => q.lod == null);
  assert(noLod.length <= 3 && noLod.every((q) => q.y === 2026 && q.m === 12), "rotação: só os últimos dias de dezembro de 2026 não têm ainda duração do dia");
  days.splice(days.length - noLod.length, noLod.length);
  assert(days.every((q) => q.lod != null), "rotação: dias usados têm todos duração do dia");
  const lastDay = days.at(-1);
  assert(lastDay.y === 2026 && lastDay.m === 12, "rotação: último valor observado em dezembro de 2026");
  // segundos intercalares: Leap_Second.dat (IERS), conferido com leap-seconds.list (tz, a partir do Boletim C)
  const LS = fs.readFileSync(path.join(RAW, dir, "Leap_Second.dat"), "utf8").split("\n").filter((l) => l.trim() && l.trim()[0] !== "#").map((l) => l.trim().split(/\s+/)).map((c) => ({ d: +c[1], m: +c[2], y: +c[3], tai: +c[4] }));
  const TZ = fs.readFileSync(path.join(RAW, dir, "leap-seconds.list"), "utf8").split("\n").filter((l) => /^\d/.test(l)).map((l) => +l.split(/\s+/)[1]);
  assert(LS.length === 28 && TZ.length === 28 && LS.every((q, i) => q.tai === TZ[i]), "rotação: as duas listas têm as mesmas 28 entradas (TAI−UTC de 10 a 37 s)");
  const leaps = LS.slice(1).map((q) => (q.m === 1 ? { y: q.y - 1, when: "31 de dezembro" } : { y: q.y, when: "30 de junho" })); // entrada a 1 de jan./1 de jul. = segundo acrescentado no dia anterior
  assert(leaps.length === 27 && LS.at(-1).tai === 37, "rotação: 27 segundos intercalares, TAI−UTC = 37 s");
  const nDec = leaps.filter((q) => q.when === "31 de dezembro").length, nJun = leaps.length - nDec;
  assert(nDec === 16 && nJun === 11, "rotação: 16 segundos a 31 de dezembro e 11 a 30 de junho");
  const lastLeap = leaps.at(-1);
  assert(lastLeap.y === 2016 && lastLeap.when === "31 de dezembro", "rotação: último segundo intercalar a 31 de dezembro de 2016");
  assert(/Bulletin 72 issued in July 2026/.test(fs.readFileSync(path.join(RAW, dir, "Leap_Second.dat"), "utf8")) && /File expires on 28 June 2027/.test(fs.readFileSync(path.join(RAW, dir, "leap-seconds.list"), "utf8")), "rotação: lista atualizada pelo Boletim C n.º 72 (julho de 2026), válida até 28-06-2027");
  const byYear = {};
  for (const q of days) (byYear[q.y] ??= []).push(q.lod);
  const rows = [];
  for (let y = 1972; y <= 2026; y++) {
    const a = byYear[y];
    rows.push({ cat: String(y), lod: a ? Math.round(mean(a) * 1000) / 1000 : null, n: a ? a.length : 0, leap: leaps.filter((q) => q.y === y).length });
  }
  const R = Object.fromEntries(rows.map((q) => [q.cat, q]));
  assert(R["1972"].leap === 2 && R["1980"].leap === 0 && R["1979"].leap === 1, "rotação: dois segundos em 1972; nenhum em 1980");
  const neg = rows.filter((q) => q.lod != null && mean(byYear[+q.cat]) < 0).map((q) => +q.cat);
  assert(JSON.stringify(neg) === JSON.stringify([2020, 2021, 2022, 2023, 2024, 2025]), "rotação: média anual abaixo de 86 400 s só de 2020 a 2025");
  const mx = rows.filter((q) => q.lod != null).reduce((a, b) => (b.lod > a.lod ? b : a));
  const minDay = days.reduce((a, b) => (b.lod < a.lod ? b : a));
  const yearsNoLeap = 2026 - lastLeap.y;
  const S = {
    nLeaps: leaps.length, nDec, nJun, lastLeapYear: lastLeap.y, yearsNoLeap, taiUtc: LS.at(-1).tai,
    lodMaxYear: +mx.cat, lodMax: mx.lod, lod2022: R["2022"].lod, lod2020: R["2020"].lod, lod2025: R["2025"].lod, lod2026: R["2026"].lod, lod2016: R["2016"].lod,
    n2026: R["2026"].n, last2026: `${lastDay.d}-${lastDay.m}-${lastDay.y}`,
    leaps1972_1979: leaps.filter((q) => q.y <= 1979).length,
    minDayMs: r2(minDay.lod), minDayDate: `${minDay.y}-${String(minDay.m).padStart(2, "0")}-${String(minDay.d).padStart(2, "0")}`,
    ut2017: days.find((q) => q.y === 2017 && q.m === 1 && q.d === 1).ut, utNow: lastDay.ut,
  };
  const ut17 = days.filter((q) => q.y >= 2017); const utMin = ut17.reduce((a, b) => (b.ut < a.ut ? b : a));
  S.utMin = utMin.ut; S.utMinDate = `${utMin.y}-${String(utMin.m).padStart(2, "0")}-${String(utMin.d).padStart(2, "0")}`;
  console.log(S);
  assert(S.lodMaxYear === 1973 && r2(S.lodMax) === 3.05, "rotação: dia médio mais longo em 1973 (+3,05 ms, 363 dias)");
  assert(r2(S.lod2022) === -0.25 && r2(S.lod2026) === 0.53, "rotação: 2022 −0,25 ms; 2026 +0,53 ms");
  assert(S.minDayDate === "2024-07-05" && S.minDayMs === -1.66, "rotação: dia mais curto da série a 5 de julho de 2024 (−1,66 ms)");
  assert(S.leaps1972_1979 === 9 && S.yearsNoLeap === 10, "rotação: 9 segundos em 1972–1979; dez anos sem segundo intercalar (2017–2026)");
  assert(S.ut2017 > 0.59 && S.ut2017 < 0.6 && S.utMinDate === "2020-06-05" && Math.abs(S.utMin + 0.256) < 0.001, "rotação: UT1−UTC de +0,59 s (1-1-2017) a −0,26 s (5-6-2020)");
  const after20 = days.filter((q) => q.y > 2020 || (q.y === 2020 && q.m > 6)); const utMax = after20.reduce((a, b) => (b.ut > a.ut ? b : a));
  S.utMaxAfter = utMax.ut; S.utMaxAfterDate = `${utMax.y}-${String(utMax.m).padStart(2, "0")}-${String(utMax.d).padStart(2, "0")}`;
  assert(S.utMaxAfterDate.startsWith("2025-10") && r2(S.utMaxAfter) === 0.09 && r2(S.utNow) === -0.11, "rotação: UT1−UTC subiu até +0,09 s em outubro de 2025 e estava em −0,11 s em dezembro de 2026");
  const d2025 = days.filter((q) => q.y >= 2020 && q.y <= 2025); S.longDays2020_25 = d2025.filter((q) => q.lod > 0).length; S.days2020_25 = d2025.length;
  console.log(S.utMaxAfterDate, S.utMaxAfter, S.longDays2020_25, S.days2020_25);
  write(id, {
    views: [
      { id: "lod", label: "Duração do dia", yLabel: "Duração média do dia acima de 86 400 segundos (milissegundos)", series: [{ key: "lod", label: "Excesso médio da duração do dia", color: "--accent-2", negColor: "--accent-3" }], decimals: 2, unit: " ms", labelEvery: 4, labelEveryNarrow: 8,
        tipExtra: [{ key: "leapTxt", label: "Segundos intercalares", suffix: "" }],
        notes: [{ cat: "2020", text: "2020–2025: dias mais curtos do que 86 400 s", short: "2020–2025: abaixo de 86 400 s" }] },
      { id: "leap", label: "Segundos intercalares", yLabel: "Segundos intercalares acrescentados no ano (número)", series: [{ key: "leap", label: "Segundos intercalares", color: "--accent-2" }], decimals: 0, unit: "", labelEvery: 4, labelEveryNarrow: 8, yMax: 2,
        notes: [{ cat: "2016", text: "Último: 31 de dezembro de 2016", short: "Último: 2016" }] },
    ],
    howToRead: "Na primeira vista, cada coluna é a média do ano da diferença entre a duração de um dia (uma rotação da Terra em relação ao Sol) e 86 400 segundos de relógio atómico: acima do zero, a Terra demorou mais; abaixo, menos. A segunda vista mostra quantos segundos intercalares se acrescentaram aos relógios em cada ano. 2026: até 23 de dezembro.",
    rows: rows.map((q) => ({ ...q, leapTxt: String(q.leap) })), summary: S,
  }, rawFiles(dir));
}

// 2. Sindicalização e cobertura da contratação coletiva em Portugal (OCDE/AIAS ICTWSS)
{
  const dir = "sindicatos-portugal", id = "sindicalizacao-contratacao-coletiva-portugal-1977-2024";
  const T = parseCSV(fs.readFileSync(path.join(RAW, dir, "oecd_DSD_TUD_CBC_DF_TUD.csv"), "utf8"));
  const C = parseCSV(fs.readFileSync(path.join(RAW, dir, "oecd_DSD_TUD_CBC_DF_CBC.csv"), "utf8"));
  assert(T.every((r) => r.MEASURE === "TUD" && r.UNIT_MEASURE === "PT_SAL") && C.every((r) => r.MEASURE === "ERB" && r.UNIT_MEASURE === "PT_SAL"), "sindicatos: uma só medida por ficheiro, em % dos trabalhadores por conta de outrem");
  const ser = (D, a) => Object.fromEntries(D.filter((r) => r.REF_AREA === a && r.OBS_VALUE !== "").map((r) => [+r.TIME_PERIOD, +r.OBS_VALUE]));
  const ptD = ser(T, "PRT"), ptC = ser(C, "PRT"), oD = ser(T, "OECD"), oC = ser(C, "OECD"), esD = ser(T, "ESP");
  const yrs = (s) => Object.keys(s).map(Number).sort((a, b) => a - b);
  assert(JSON.stringify(yrs(ptD)) === JSON.stringify([1973, 1977, 1978, 1979, 1984, 1986, 1990, 1995, 1997, 2002, 2003, 2004, 2006, 2008, 2009, 2010, 2011, 2015, 2016, 2020]), "sindicatos: 20 observações de densidade sindical em Portugal, de 1973 a 2020");
  assert(yrs(ptC)[0] === 1991 && yrs(ptC).at(-1) === 2024 && yrs(ptC).length === 33, "sindicatos: cobertura em Portugal de 1991 a 2024 (falta 2001)");
  const rows = [];
  for (let y = 1977; y <= 2025; y++) rows.push({ x: y, ptD: ptD[y] != null ? r1(ptD[y]) : null, ptC: ptC[y] != null ? r1(ptC[y]) : null, oD: oD[y] != null ? r1(oD[y]) : null, oC: oC[y] != null ? r1(oC[y]) : null });
  const S = {
    d1973: r1(ptD[1973]), d1978: r1(ptD[1978]), d1990: r1(ptD[1990]), d2020: r1(ptD[2020]), c1991: r1(ptC[1991]), c2024: r1(ptC[2024]), c2020: r1(ptC[2020]),
    oD2020: r1(oD[2020]), oD2025: r1(oD[2025]), oC2020: r1(oC[2020]), oC2024: oC[2024] != null ? r1(oC[2024]) : null, es2020: r1(esD[2020]), oD1978: r1(oD[1978]),
  };
  S.fall7890 = r1(S.d1978 - S.d1990); S.fall9020 = r1(S.d1990 - S.d2020); S.shareFall = r1((S.fall7890 / (S.d1978 - S.d2020)) * 100);
  S.gap2020 = r1(S.c2020 - S.d2020); S.ratio2020 = r1(S.c2020 / S.d2020);
  console.log(S, yrs(oC).at(-1), yrs(oD).at(-1));
  assert(S.d1978 === 52.6 && S.d1990 === 24.9 && S.d2020 === 13.9, "sindicatos: 52,6% (1978), 24,9% (1990), 13,9% (2020)");
  assert(S.c1991 === 98.3 && S.c2024 === 82.8 && S.c2020 === 84.2, "sindicatos: cobertura 98,3% (1991), 84,2% (2020), 82,8% (2024)");
  assert(S.shareFall === 71.6, "sindicatos: 71,6% da queda de 1978 a 2020 aconteceu até 1990");
  assert(S.ratio2020 === 6.1, "sindicatos: em 2020, a cobertura é 6,1 vezes a densidade sindical");
  S.oRatio2020 = r1(S.oC2020 / S.oD2020); S.ptVsOecdC2024 = r2(S.c2024 / S.oC2024);
  assert(S.oD2020 === 16.1 && S.oC2024 === 33.8 && S.oRatio2020 === 2.1 && S.ptVsOecdC2024 > 2, "sindicatos: OCDE 16,1% sindicalizados (2020) e 33,8% de cobertura (2024); cobertura ≈ 2,1 vezes a filiação na OCDE; Portugal mais do dobro");
  assert(S.fall7890 === 27.7 && S.fall9020 === 11, "sindicatos: −27,7 pontos de 1978 a 1990 e −11,0 de 1990 a 2020");
  assert(rows[0].x === 1977 && rows[0].ptD === 53.9, "sindicatos: o gráfico começa em 1977 (53,9%); 1973 fica de fora (antes da liberdade sindical)");
  write(id, {
    config: {
      x: { min: 1977, max: 2025, ticks: [1977, 1985, 1995, 2005, 2015, 2025], tableLabel: "Ano" },
      y: { label: "Trabalhadores por conta de outrem (%)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 100, linTicks: [0, 20, 40, 60, 80, 100] },
      series: [
        { key: "ptC", label: "Portugal: cobertos por convenção coletiva", short: "PT conv.", color: "--accent", width: 2.6, dash: true },
        { key: "oC", label: "OCDE: cobertos por convenção coletiva", short: "OCDE conv.", color: "--accent-2", width: 1.6, dash: true },
        { key: "ptD", label: "Portugal: sindicalizados", short: "PT sind.", color: "--accent", width: 2.6 },
        { key: "oD", label: "OCDE: sindicalizados", short: "OCDE sind.", color: "--accent-2", width: 1.6 },
      ],
      dots: true, labelMargin: [96, 100], shortEndLabels: true, labelAtLastX: true,
      annotations: [
        { x: 1978, key: "ptD", text: "1978: 52,6%", short: "52,6%", anchor: "start", dx: 8, dy: -6 },
        { x: 1990, key: "ptD", text: "1990: 24,9%", short: "24,9%", anchor: "start", dx: 8, dy: -8 },
      ],
      howToRead: "As linhas contínuas são a percentagem de trabalhadores por conta de outrem filiados num sindicato; as tracejadas, a percentagem coberta por pelo menos uma convenção coletiva em vigor (contrato coletivo ou acordo de empresa, incluindo os alargados por portaria de extensão). Os pontos são os anos com dados; entre eles, a linha só os liga. Portugal a terracota, conjunto da OCDE a azul.",
    },
    rows, summary: S,
  }, rawFiles(dir));
}

// 3. Endividamento das famílias (Banco de Portugal, BPstat)
{
  const dir = "endividamento-familias", id = "endividamento-familias-portugal-2007-2026";
  const read = (s) => { const j = JSON.parse(fs.readFileSync(path.join(RAW, dir, `bpstat_${s}.json`), "utf8")); const d = j.dimension.reference_date.category.index; return Object.fromEntries(d.map((t, i) => [t, Array.isArray(j.value) ? j.value[i] : j.value[String(i)]])); };
  const meta = JSON.parse(fs.readFileSync(path.join(RAW, dir, "bpstat_metadados.json"), "utf8"));
  const M = Object.fromEntries(meta.map((s) => [s.id, s.description]));
  assert(/milhões de euros/.test(M[12457924]) && /% do PIB/.test(M[12457925]) && /% do rendimento disponível/.test(M[12457926]), "endividamento: séries em milhões de euros, % do PIB e % do rendimento disponível");
  const stock = read(12457924), pib = read(12457925), rd = read(12457926);
  const qs = Object.keys(rd).sort();
  assert(qs[0] === "2007-12-31" && qs.at(-1) === "2026-09-30" && qs.length === 76, "endividamento: 76 trimestres, de dez. 2007 a set. 2026");
  assert(qs.every((t) => stock[t] != null && pib[t] != null), "endividamento: as três séries existem em todos os trimestres");
  const lab = (t) => `${["", "", "", "1.º", "", "", "2.º", "", "", "3.º", "", "", "4.º"][+t.slice(5, 7)]} trim. ${t.slice(0, 4)}`;
  const rows = qs.map((t) => ({ x: +t.slice(0, 4) + (+t.slice(5, 7)) / 12 - 0.125, label: lab(t), rd: r1(rd[t]), pib: r1(pib[t]), stock: r1(stock[t] / 1000) }));
  const mxRd = qs.reduce((a, b) => (rd[b] > rd[a] ? b : a)), mnRd = qs.reduce((a, b) => (rd[b] < rd[a] ? b : a));
  const st = Object.keys(stock).sort(); const mxSt = st.reduce((a, b) => (stock[b] > stock[a] ? b : a));
  let streak = 0; for (let i = qs.length - 1; i > 0 && rd[qs[i]] > rd[qs[i - 1]]; i--) streak++;
  // maior sequência anterior de subidas trimestrais do rácio
  let best = 0, cur = 0; for (let i = 1; i < qs.length - streak; i++) { cur = rd[qs[i]] > rd[qs[i - 1]] ? cur + 1 : 0; best = Math.max(best, cur); }
  const last = qs.at(-1);
  const S = {
    rdMax: r1(rd[mxRd]), rdMaxQ: mxRd, rdMin: r1(rd[mnRd]), rdMinQ: mnRd, rdNow: r1(rd[last]), streak, bestPrevStreak: best,
    stockNow: r1(stock[last] / 1000), stockMaxDate: mxSt, stockMin: r1(Math.min(...st.map((t) => stock[t])) / 1000), stockMinDate: st.reduce((a, b) => (stock[b] < stock[a] ? b : a)),
    stockAtRdMin: r1(stock[mnRd] / 1000), stock2007: r1(stock["2007-12-31"] / 1000), stockSep2025: r1(stock["2025-09-30"] / 1000),
    pibNow: r1(pib[last]), pibMax: r1(Math.max(...qs.map((t) => pib[t]))), pibAtRdMin: r1(pib[mnRd]),
  };
  S.stockUpSinceMin = r1((stock[last] / stock[mnRd] - 1) * 100); S.stockYoY = r1((stock[last] / stock["2025-09-30"] - 1) * 100);
  S.stockUpEur = r1((stock[last] - stock[mnRd]) / 1000);
  console.log(S);
  assert(S.rdMax === 113.1 && S.rdMaxQ === "2011-09-30", "endividamento: máximo de 113,1% do rendimento disponível no 3.º trimestre de 2011");
  assert(S.rdMin === 68.9 && S.rdMinQ === "2024-12-31", "endividamento: mínimo de 68,9% no 4.º trimestre de 2024");
  assert(S.rdNow === 73.6 && S.streak === 7, "endividamento: 73,6% no 3.º trimestre de 2026, sete subidas trimestrais seguidas");
  S.stockOct = r1(stock["2026-10-31"] / 1000); S.stockMaxQ = qs.reduce((a, b) => (stock[b] > stock[a] ? b : a));
  assert(S.stockMaxQ === "2026-09-30" && S.stockNow === 188.6, "endividamento: 188,6 mil milhões de euros em setembro de 2026, máximo dos fins de trimestre");
  assert(S.stockMaxDate === "2026-10-31" && S.stockOct === 190 && st.at(-1) === "2026-10-31", "endividamento: série mensal até outubro de 2026, com novo máximo (190,0 mil milhões)");
  S.rdFall = Math.round(rd[mxRd] - rd[mnRd]); S.rdBelowPeak = r1(rd[mxRd] - rd[last]); S.pibMaxQ = qs.reduce((a, b) => (pib[b] > pib[a] ? b : a));
  assert(S.rdFall === 44 && S.rdBelowPeak === 39.4, "endividamento: o rácio caiu 44 pontos (2011–2024) e está 39,4 pontos abaixo do pico");
  assert(S.pibNow === 58.4 && S.pibMax === 94.4, "endividamento: 58,4% do PIB, contra o máximo de 94,4%");
  assert(S.bestPrevStreak === 4, "endividamento: antes desta, a sequência mais longa de subidas do rácio tinha sido de quatro trimestres");
  assert(S.stockMinDate === "2017-07-31" && S.stockMin === 139.9 && S.stockUpSinceMin === 18 && S.stockYoY === 9.9, "endividamento: mínimo de 139,9 mil milhões em julho de 2017; +18,0% desde o fim de 2024; +9,9% num ano");
  write(id, {
    config: {
      x: { min: 2007.75, max: 2026.75, ticks: [2008, 2011, 2014, 2017, 2020, 2023, 2026], tableLabel: "Trimestre" },
      views: [
        { id: "rd", label: "% do rendimento", y: { label: "Dívida das famílias (% do rendimento disponível)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 120, linTicks: [0, 20, 40, 60, 80, 100, 120] },
          series: [{ key: "rd", label: "Dívida em % do rendimento disponível", short: "% rend.", color: "--accent", width: 2.6 }],
          annotations: [{ x: rows.find((q) => q.label === lab(mxRd)).x, key: "rd", text: `${lab(mxRd)}: ${pt1(S.rdMax)}%`, short: `${pt1(S.rdMax)}%`, anchor: "start", dx: 6, dy: -8 }, { x: rows.find((q) => q.label === lab(mnRd)).x, key: "rd", text: `${lab(mnRd)}: ${pt1(S.rdMin)}%`, short: `${pt1(S.rdMin)}%`, anchor: "end", dx: -6, dy: 18 }, { x: rows.at(-1).x, key: "rd", text: `${lab(last)}: ${pt1(S.rdNow)}%`, short: `${pt1(S.rdNow)}%`, anchor: "end", dx: -4, dy: -12 }] },
        { id: "eur", label: "Milhares de milhões de euros", y: { label: "Dívida das famílias (milhares de milhões de euros)", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 200, linTicks: [0, 50, 100, 150, 200] },
          series: [{ key: "stock", label: "Dívida em milhares de milhões de euros", short: "Mil M€", color: "--accent", width: 2.6 }],
          annotations: [{ x: rows.at(-1).x, key: "stock", text: `${pt1(S.stockNow)} mil milhões`, short: pt1(S.stockNow), anchor: "end", dx: -6, dy: -10 }] },
      ],
      dots: false,
      howToRead: "Dívida das famílias (empréstimos e créditos comerciais) no fim de cada trimestre. A primeira vista mostra-a em percentagem do rendimento disponível das famílias; a segunda mostra o valor em euros correntes, sem corrigir a inflação.",
    },
    rows, summary: S,
  }, rawFiles(dir));
}
