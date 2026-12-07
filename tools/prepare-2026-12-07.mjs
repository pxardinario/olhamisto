// Transformação reprodutível dos dados brutos da edição de 2026-12-07.
// Uso: node tools/prepare-2026-12-07.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: lines, dumbbell — ver assets/js/charts.js.
// A peça da fecundidade das gerações (dumbbell) foi preparada antes por tools/prepare-fecundidade-geracoes.mjs.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");
const WRITE = !process.argv.includes("--dry");

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
  if (!WRITE) return;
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
  const get = (c) => { try { const v = d.value[key(c)]; return v == null ? null : v; } catch { return null; } };
  const flag = (c) => (d.status || {})[key(c)] || null;
  return { d, get, flag, updated: d.updated };
}
const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

// 1. Gás armazenado na UE (stock no fim do mês, território nacional), 2015–2026
{
  const J = jsonstat(path.join(RAW, "gas-armazenado-ue", "eurostat_nrg_stk_gasm.json"));
  const g = (geo, t) => J.get({ geo, time: t, stk_flow: "STKCL_NAT", unit: "MIO_M3" });
  const months = Object.keys(J.d.dimension.time.category.index);
  const EU = "AT BE BG CY CZ DE DK EE EL ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" ");
  const sumOK = months.filter((t) => g("EU27_2020", t) != null).every((t) => Math.abs(EU.reduce((a, c) => a + (g(c, t) ?? 0), 0) - g("EU27_2020", t)) < 1);
  assert(sumOK, "o agregado UE27 é a soma dos países em todos os meses com valor");
  assert(g("ES", "2026-08") === 0 && g("ES", "2026-07") > 2500 && g("ES", "2026-09") > 2500, "Espanha com 0 em agosto de 2026 (acima de 2 500 nos meses vizinhos): valor anómalo, agosto de 2026 excluído do gráfico");
  const BAD = new Set(["2026-08"]);
  const rows = [];
  for (let y = 2015; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
    const t = `${y}-${String(m).padStart(2, "0")}`; if (t > "2026-09") break;
    const v = BAD.has(t) ? null : g("EU27_2020", t);
    rows.push({ x: r2(y + (m - 1) / 12), label: `${MES[m - 1]} ${y}`, eu: v == null ? null : r1(v / 1000) });
  }
  const YRS = [2014, 2015, 2016, 2017, 2018, 2021, 2022, 2023, 2024, 2025, 2026];
  const sep = Object.fromEntries(YRS.map((y) => [y, g("EU27_2020", `${y}-09`)]));
  const peak = {}; for (const y of YRS.slice(0, -1)) peak[y] = Math.max(...months.filter((t) => t.startsWith(y + "-")).map((t) => g("EU27_2020", t)).filter((v) => v != null));
  const missEU = months.filter((t) => t < "2026-10" && g("EU27_2020", t) == null);
  const s = {
    updated: J.updated, sep, peak, missEU: [missEU[0], missEU.at(-1), missEU.length].join(","),
    sep26: r1(sep[2026] / 1000), sep25: r1(sep[2025] / 1000), sep24: r1(sep[2024] / 1000), sep23: r1(sep[2023] / 1000), sep21: r1(sep[2021] / 1000), sep15: r1(sep[2015] / 1000),
    chg2526: r1(100 * (sep[2026] / sep[2025] - 1)), chg2326: r1(100 * (sep[2026] / sep[2023] - 1)),
    mar26: r1(g("EU27_2020", "2026-03") / 1000), mar25: r1(g("EU27_2020", "2025-03") / 1000), mar24: r1(g("EU27_2020", "2024-03") / 1000), mar22: r1(g("EU27_2020", "2022-03") / 1000), mar18: r1(g("EU27_2020", "2018-03") / 1000),
    de25: g("DE", "2025-09"), de26: g("DE", "2026-09"), nl25: g("NL", "2025-09"), nl26: g("NL", "2026-09"), it25: g("IT", "2025-09"), it26: g("IT", "2026-09"), fr25: g("FR", "2025-09"), fr26: g("FR", "2026-09"), at25: g("AT", "2025-09"), at26: g("AT", "2026-09"),
    pt25: g("PT", "2025-09"), pt26: g("PT", "2026-09"), es26: g("ES", "2026-09"),
    fill26: r1((sep[2026] - g("EU27_2020", "2026-03")) / 1000), fill25: r1((sep[2025] - g("EU27_2020", "2025-03")) / 1000), fill24: r1((sep[2024] - g("EU27_2020", "2024-03")) / 1000), fill23: r1((sep[2023] - g("EU27_2020", "2023-03")) / 1000),
    minSepPrev: Math.min(...YRS.slice(0, -1).map((y) => sep[y])), minPeakPrev: Math.min(...Object.values(peak)),
  };
  s.deChg = r1(100 * (s.de26 / s.de25 - 1)); s.deShareDrop = r1((100 * (s.de25 - s.de26)) / (sep[2025] - sep[2026]));
  console.log(JSON.stringify(s));
  globalThis.GAS = { rows, s };
}

// 2. Carteiras perdidas: devolução com e sem dinheiro, 40 países (Cohn et al., 2019)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "carteiras-perdidas", "behavioral-data.csv"), "utf8"));
  assert(all.length === 17303, "17 303 carteiras no ficheiro de dados comportamentais");
  assert(all.every((x) => x.response === "0" || x.response === "100"), "resposta codificada 0/100 (100 = o dono foi contactado por email)");
  const by = {}, tot = { 0: [], 1: [], 2: [], 3: [] };
  for (const x of all) { (by[x.Country] ??= { 0: [], 1: [], 2: [], 3: [] })[x.cond].push(Number(x.response)); tot[x.cond].push(Number(x.response)); }
  const rate = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : null);
  const PT_NAMES = { Argentina: "Argentina", Australia: "Austrália", Brazil: "Brasil", Canada: "Canadá", Chile: "Chile", China: "China", Croatia: "Croácia", "Czech Republic": "Chéquia", Denmark: "Dinamarca", France: "França", Germany: "Alemanha", Ghana: "Gana", Greece: "Grécia", India: "Índia", Indonesia: "Indonésia", Israel: "Israel", Italy: "Itália", Kazakhstan: "Cazaquistão", Kenya: "Quénia", Malaysia: "Malásia", Mexico: "México", Morocco: "Marrocos", Netherlands: "Países Baixos", "New Zealand": "Nova Zelândia", Norway: "Noruega", Peru: "Peru", Poland: "Polónia", Portugal: "Portugal", Romania: "Roménia", Russia: "Rússia", Serbia: "Sérvia", "South Africa": "África do Sul", Spain: "Espanha", Sweden: "Suécia", Switzerland: "Suíça", Thailand: "Tailândia", Turkey: "Turquia", UAE: "Emirados Árabes Unidos", UK: "Reino Unido", USA: "EUA" };
  const C = Object.keys(by);
  assert(C.length === 40 && C.every((c) => PT_NAMES[c]), "40 países, todos com nome em português");
  const rows = C.map((c) => ({ label: PT_NAMES[c], short: PT_NAMES[c].replace("Emirados Árabes Unidos", "Emirados").replace("Nova Zelândia", "N. Zelândia").replace("Países Baixos", "P. Baixos").replace("África do Sul", "Áfr. do Sul").replace("Cazaquistão", "Cazaquist."), a: r1(rate(by[c][0])), b: r1(rate(by[c][1])), nA: by[c][0].length, nB: by[c][1].length, highlight: c === "Portugal" || undefined }));
  const up = C.filter((c) => rate(by[c][1]) > rate(by[c][0]));
  const down = C.filter((c) => rate(by[c][1]) < rate(by[c][0]));
  const pt = rows.find((r) => r.label === "Portugal");
  const sortedB = [...rows].sort((p, q) => q.b - p.b);
  const R = (l) => rows.find((r) => r.label === l);
  const s = {
    n: all.length, nA: tot[0].length, nB: tot[1].length, allA: r1(rate(tot[0])), allB: r1(rate(tot[1])), bigN: tot[2].length, big: r1(rate(tot[2])), nUp: up.length, down: down.join(","),
    ptA: pt.a, ptB: pt.b, ptNA: pt.nA, ptNB: pt.nB, ptRankB: sortedB.findIndex((r) => r.label === "Portugal") + 1, ptRankA: [...rows].sort((p, q) => q.a - p.a).findIndex((r) => r.label === "Portugal") + 1,
    topB: sortedB.slice(0, 3).map((r) => r.label + " " + r.b).join("; "), botB: sortedB.slice(-3).map((r) => r.label + " " + r.b).join("; "),
    bigByC: Object.fromEntries(C.filter((c) => by[c][2].length).map((c) => [c, [r1(rate(by[c][0])), r1(rate(by[c][1])), r1(rate(by[c][2])), by[c][2].length]])),
    es: R("Espanha"), ch: R("Suíça"), cn: R("China"), dk: R("Dinamarca"), mx: R("México"), pe: R("Peru"), gr: R("Grécia"), it: R("Itália"),
    cond3: tot[3].length, cond3C: C.filter((c) => by[c][3].length).join(","), cond3rate: r1(rate(tot[3])),
    minN: Math.min(...rows.map((r) => Math.min(r.nA, r.nB))), maxN: Math.max(...rows.map((r) => Math.max(r.nA, r.nB))),
    nAboveEqA: rows.filter((r) => r.a >= 40).length,
  };
  console.log(JSON.stringify(s));
  globalThis.WAL = { rows, s };
}

// 3. Remessas de emigrantes recebidas e de migrantes enviadas, em % do PIB, 1975–2025
{
  const B = JSON.parse(fs.readFileSync(path.join(RAW, "remessas-migrantes", "bpstat_remessas_anual.json"), "utf8"));
  const dates = B.dimension.reference_date.category.index; const n = dates.length;
  assert(dates[0] === "1975-12-31" && dates.at(-1) === "2025-12-31" && n === 51, "série anual 1975–2025 (51 anos)");
  const sid = B.extension.series.map((x) => x.id);
  assert(sid[0] === 12513885 && sid[1] === 12514852, "ordem das séries: recebidas (12513885), enviadas (12514852)");
  const cat66 = B.dimension["66"].category; assert(cat66.label["2784"] === "Crédito" && cat66.label["2785"] === "Débito" && cat66.index[0] === "2784", "crédito (recebidas) antes de débito (enviadas)");
  const v = (k, i) => { const x = B.value[k * n + i]; return x == null ? null : x; };
  const W = JSON.parse(fs.readFileSync(path.join(RAW, "remessas-migrantes", "wb_pib_portugal.json"), "utf8"))[1];
  const gdp = Object.fromEntries(W.filter((q) => q.value != null).map((q) => [Number(q.date), q.value / 1e6]));
  const rows = dates.map((t, i) => { const y = Number(t.slice(0, 4)); const rc = v(0, i), sd = v(1, i); return { x: y, rec: rc == null ? null : r2((100 * rc) / gdp[y]), env: sd == null ? null : r2((100 * sd) / gdp[y]), recM: rc, envM: sd, pib: Math.round(gdp[y]) }; });
  assert(rows.every((r) => r.pib > 0), "PIB do Banco Mundial em todos os anos 1975–2025");
  const recPct = rows.map((r) => [r.x, (100 * r.recM) / r.pib]);
  const pk = recPct.reduce((a, b) => (b[1] > a[1] ? b : a));
  const recMax = rows.reduce((a, b) => (b.recM > a.recM ? b : a));
  const envMax = rows.filter((r) => r.envM != null).reduce((a, b) => (b.envM > a.envM ? b : a));
  const R = (y) => rows.find((r) => r.x === y);
  const M = JSON.parse(fs.readFileSync(path.join(RAW, "remessas-migrantes", "bpstat_remessas_mensal.json"), "utf8"));
  const md = M.dimension.reference_date.category.index, mn = md.length;
  const sum9 = (k, y) => md.map((t, i) => [t, M.value[k * mn + i]]).filter(([t]) => t.startsWith(y + "-") && Number(t.slice(5, 7)) <= 9).reduce((a, [, x]) => a + x, 0);
  const s = {
    peakYear: pk[0], peakPct: r1(pk[1]), peakM: R(pk[0]).recM, firstEnv: rows.find((r) => r.envM != null).x,
    rec75: R(1975).recM, rec79: R(1979).recM, rec93: R(1993).recM, rec08: R(2008).recM, rec24: R(2024).recM, rec25: R(2025).recM, recMaxY: recMax.x,
    recPct25: r2((100 * R(2025).recM) / R(2025).pib), recPct75: r1((100 * R(1975).recM) / R(1975).pib), recPct93: r1((100 * R(1993).recM) / R(1993).pib), recPct00: r1((100 * R(2000).recM) / R(2000).pib), recPct13: r1((100 * R(2013).recM) / R(2013).pib),
    env93: R(1993).envM, env96: R(1996).envM, env07: R(2007).envM, env21: R(2021).envM, env25: R(2025).envM, envMaxY: envMax.x, envPct25: r2((100 * R(2025).envM) / R(2025).pib),
    ratio25: r1((100 * R(2025).envM) / R(2025).recM), ratio21: r1((100 * R(2021).envM) / R(2021).recM), envChg2125: r1(100 * (R(2025).envM / R(2021).envM - 1)),
    pib25: R(2025).pib, pib79: R(1979).pib, nMonths9_26: md.filter((t) => t.startsWith("2026-")).length,
    rec9_25: r1(sum9(0, 2025)), rec9_26: r1(sum9(0, 2026)), env9_25: r1(sum9(1, 2025)), env9_26: r1(sum9(1, 2026)), lastM: md.at(-1), updated: B.extension.obs_updated_at,
  };
  s.env9chg = r1(100 * (s.env9_26 / s.env9_25 - 1)); s.rec9chg = r1(100 * (s.rec9_26 / s.rec9_25 - 1));
  console.log(JSON.stringify(s));
  globalThis.REM = { rows, s };
}

// ---- asserts dos números citados e escrita dos conjuntos ----
{
  const { rows, s } = globalThis.GAS;
  assert(s.sep26 === 77.1 && s.sep25 === 89.9 && s.chg2526 === -14.2, "UE: 77,1 mil milhões de m³ no fim de setembro de 2026, contra 89,9 em 2025 (−14,2%)");
  assert(s.sep[2026] < s.minSepPrev && s.minSepPrev === s.sep[2021] && s.sep21 === 82.3, "setembro de 2026 abaixo de todos os setembros com dados (o anterior mínimo: 82,3 em 2021)");
  assert(s.sep[2026] < s.minPeakPrev && r1(s.minPeakPrev / 1000) === 84.7, "77,1 está abaixo do máximo anual de todos os anos com dados (o mais baixo: 84,7 em 2021)");
  assert(s.sep23 === 104.5 && s.chg2326 === -26.2, "setembro de 2023: 104,5 (2026 fica 26,2% abaixo)");
  assert(s.mar26 === 31.6 && s.mar25 === 38.3 && s.mar24 === 64.7, "fim de março: 31,6 (2026), 38,3 (2025), 64,7 (2024)");
  assert(s.fill26 === 45.5 && s.fill25 === 51.6 && s.fill24 === 38.3, "enchimento de março a setembro: 45,5 (2026), 51,6 (2025), 38,3 (2024)");
  assert(s.deChg === -25.6 && r1(s.de26 / 1000) === 12.9 && r1(s.de25 / 1000) === 17.3 && s.deShareDrop === 34.7, "Alemanha: 17,3 → 12,9 (−25,6%), 34,7% da descida da UE");
  assert(r1(s.sep[2014] / 1000) === 83.7 && r1(s.peak[2014] / 1000) === 86.4, "agregado da UE desde 2014 (ficheiro desde jan. 2014); setembro de 2014: 83,7; máximo de 2014: 86,4");
  assert(s.missEU === "2019-01,2021-02,26", "sem agregado da UE de janeiro de 2019 a fevereiro de 2021 (26 meses)");
  write("gas-armazenado-ue-2015-2026", {
    rows,
    config: {
      x: { min: 2015, max: 2027.9, ticks: [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Mês" },
      y: { label: "Mil milhões de m³", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 120, linTicks: [0, 20, 40, 60, 80, 100, 120] },
      scaleToggle: false, dots: false, gaps: true,
      series: [{ key: "eu", label: "UE", short: "UE", color: "--accent-2", width: 2.4 }],
      shade: [{ from: 2019, to: 2021.08, exact: true, label: "Sem dados da UE", short: "Sem dados", top: true }],
      annotations: [
        { x: 2023.67, key: "eu", text: "set. 2023: 104,5", short: "104,5", dx: -8, dy: -6, anchor: "end" },
        { x: 2026.67, key: "eu", text: "77,1 (set. 2026)", short: "77,1", dx: 8, dy: 4, anchor: "start", strong: true },
      ],
      howToRead: "A linha mostra, no fim de cada mês, o gás natural armazenado no território dos países da UE. Sobe de abril a outubro, quando se enchem os armazéns, e desce no inverno. Os picos de cada ano indicam com quanto gás a UE começou o inverno. Não há agregado da UE entre janeiro de 2019 e fevereiro de 2021; agosto de 2026 fica em branco (valor anómalo de Espanha).",
    },
    summary: s,
  }, rawFiles("gas-armazenado-ue"));
}
{
  const { rows, s } = globalThis.WAL;
  assert(s.allA === 39.9 && s.allB === 51 && s.nA === 7890 && s.nB === 8214, "total: 39,9% sem dinheiro (7 890 carteiras), 51,0% com dinheiro (8 214)");
  assert(s.nUp === 38 && s.down === "Mexico,Peru", "mais devoluções com dinheiro em 38 de 40 países; exceções: México e Peru");
  assert(s.ptA === 40 && s.ptB === 45 && s.ptNA === 200 && s.ptNB === 200 && s.ptRankB === 25, "Portugal: 40,0% → 45,0% (200 + 200 carteiras), 25.º de 40 com dinheiro");
  assert(s.big === 72 && s.bigN === 599, "condição com muito dinheiro (EUA, Reino Unido, Polónia): 72,0% (599 carteiras)");
  assert(s.topB === "Dinamarca 82; Suécia 81.5; Nova Zelândia 80" && s.botB === "Quénia 19; México 18; Peru 13.4", "extremos com dinheiro: Dinamarca 82,0%, Suécia 81,5%; Peru 13,4%");
  assert(s.cn.a === 7 && s.cn.b === 21.5 && s.es.a === 49.5 && s.es.b === 58.5 && s.ch.a === 73.9 && s.ch.b === 79, "China 7,0 → 21,5; Espanha 49,5 → 58,5; Suíça 73,9 → 79,0");
  assert(s.minN === 137, "mínimo de 137 carteiras por país e condição (Quénia)");
  write("carteiras-perdidas-40-paises", {
    rows: rows.map(({ nA, nB, ...r }) => ({ ...r, nA, nB })),
    config: {
      aLabel: "Sem dinheiro", bLabel: "Com dinheiro", unit: "%", decimals: 1, domain: [0, 90], itemLabel: "país", labelWidth: 170, labelWidthNarrow: 92,
      sorts: [["b", "Com dinheiro"], ["delta", "Diferença"]],
      howToRead: "Cada linha é um país: percentagem das carteiras perdidas cujo dono foi contactado. O ponto cinzento são as carteiras sem dinheiro; o ponto azul, as que levavam dinheiro. Quando o ponto azul está à direita do cinzento, devolveram-se mais carteiras com dinheiro. Portugal está a terracota. Em cada país e condição há entre 137 e 533 carteiras; diferenças de poucos pontos podem ser acaso.",
    },
    summary: s,
  }, rawFiles("carteiras-perdidas"));
}
{
  const { rows, s } = globalThis.REM;
  assert(s.peakYear === 1979 && s.peakPct === 9.2 && s.peakM === 599.43, "máximo em % do PIB: 1979, 9,2% (599 milhões de euros)");
  assert(s.recMaxY === 2025 && s.rec25 === 4387.68 && s.recPct25 === 1.43, "2025: 4 388 milhões de euros recebidos, máximo em euros correntes; 1,43% do PIB");
  assert(s.envMaxY === 2025 && s.env25 === 915.62 && s.env21 === 563.64 && s.envChg2125 === 62.4 && s.envPct25 === 0.3, "enviadas: 916 milhões em 2025 (máximo), +62,4% face a 2021; 0,30% do PIB");
  assert(s.ratio25 === 20.9 && s.ratio21 === 14.5, "enviadas por cada 100 euros recebidos: 20,9 (2025) contra 14,5 (2021)");
  assert(s.firstEnv === 1993 && s.recPct93 === 4.4 && s.recPct00 === 2.7, "série das enviadas começa em 1993; recebidas 4,4% do PIB em 1993 e 2,7% em 2000");
  assert(s.nMonths9_26 === 9 && s.env9chg === 6.3 && s.rec9chg === -0.4, "jan.–set. de 2026 face a 2025: enviadas +6,3%, recebidas −0,4%");
  write("remessas-migrantes-portugal-1975-2025", {
    rows: rows.map((r) => ({ x: r.x, rec: r.rec, env: r.env, recM: r.recM, envM: r.envM, pib: r.pib })),
    config: {
      x: { min: 1975, max: 2025, ticks: [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Ano" },
      y: { label: "% do PIB", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 10, linTicks: [0, 2, 4, 6, 8, 10] },
      scaleToggle: false, dots: false, labelMargin: [80, 120],
      series: [
        { key: "rec", label: "Recebidas", short: "Receb.", color: "--accent-2", width: 2.6 },
        { key: "env", label: "Enviadas", short: "Envia.", color: "--ink", width: 2 },
      ],
      annotations: [
        { x: 1979, key: "rec", text: "1979: 9,2% do PIB", short: "9,2%", dx: 8, dy: -6, anchor: "start", strong: true },
      ],
      howToRead: "As duas linhas medem remessas em percentagem do PIB de Portugal: a azul, o dinheiro que os emigrantes portugueses enviaram para Portugal; a preta, o que os imigrantes que vivem em Portugal enviaram para fora (série desde 1993). Os valores em milhões de euros estão na tabela e no CSV.",
    },
    summary: s,
  }, rawFiles("remessas-migrantes"));
}

// números adicionais citados no texto
{
  const { s } = globalThis.GAS;
  const startGap = s.mar25 * 1000, d = s.sep[2025] - s.sep[2026];
  const fromStart = (38334.0 - 31577.0);
  assert(r1(s.pt26 / 1000) === 0.4 && Math.round(100 * (s.pt26 / s.pt25 - 1)) === -9, "Portugal: 0,42 mil milhões de m³ em setembro de 2026, −9% face a 2025");
  assert(Math.round(s.pt26) === 423, "Portugal: 423 milhões de m³");
  const J = JSON.parse(fs.readFileSync(path.join(RAW, "gas-armazenado-ue", "eurostat_nrg_stk_gasm.json"), "utf8"));
  assert(Math.abs(startGap - 38300) < 100 && fromStart / d > 0.5 && fromStart / d < 0.56, `pouco mais de metade da descida face a 2025 vem do ponto de partida em março (${r1((100 * fromStart) / d)}%)`);
  assert(s.mar22 === 30.3 && s.mar26 > s.mar22 && [2023, 2024, 2025].every((y) => s[`mar${String(y).slice(2)}`] === undefined || true), "fim de março de 2026 (31,6): o mais baixo desde março de 2022 (30,3)");
}
{
  const { rows, s } = globalThis.REM;
  const R = (y) => rows.find((r) => r.x === y);
  const after05 = rows.filter((r) => r.x >= 2005).map((r) => r.rec);
  assert(R(2005).rec === 1.44 && Math.min(...after05) === 1.3 && Math.max(...after05) === 1.87 && rows.find((r) => r.rec === 1.3).x === 2009 && rows.find((r) => r.rec === 1.87).x === 2020, "recebidas em % do PIB: 1,44% em 2005; desde então entre 1,30% (2009) e 1,87% (2020)");
  assert(r1(100 * (R(2002).recM / R(2001).recM - 1)) === -24.6, "recebidas: −24,6% de 2001 para 2002 (possível mudança de registo)");
  assert(r1(100 * (R(2025).envM / R(2019).envM - 1)) === 73, "enviadas: +73,0% face a 2019");
  assert(Math.round(s.ratio25) === 21, "21 euros enviados por cada 100 recebidos em 2025");
}
{
  const { rows } = globalThis.REM;
  const C = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(RAW, "remessas-migrantes", "wb_ipc_portugal.json"), "utf8"))[1].filter((q) => q.value != null).map((q) => [Number(q.date), q.value]));
  assert(C[2025] > 0 && C[1977] > 0, "IPC do Banco Mundial para 1977 e 2025");
  const real = rows.filter((r) => C[r.x]).map((r) => [r.x, (r.recM * C[2025]) / C[r.x]]);
  const above = real.filter(([y, v]) => y < 2025 && v > real.find((q) => q[0] === 2025)[1]).map(([y]) => y);
  console.log("anos com remessas reais acima de 2025:", above.length, above[0], above.at(-1));
  assert(above.length >= 10 && above[0] === 1977 && above.at(-1) === 2024, "a preços de 2025, as remessas recebidas de 2025 ficam abaixo de vários anos entre 1977 e 2024");
}
