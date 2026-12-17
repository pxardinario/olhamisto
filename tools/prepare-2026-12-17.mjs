// Transformação reprodutível dos dados brutos da edição de 2026-12-17.
// Uso: node tools/prepare-2026-12-17.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: bars, lines — ver assets/js/charts.js.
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
  for (const f of rawFiles) fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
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
const MES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const EU27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT", "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"];
const NOMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia", EU27_2020: "UE" };

// 1. Linhas de alta velocidade na UE, Eurostat rail_if_line_sp (km), 1990–2025
{
  const J = jsonstat(path.join(RAW, "alta-velocidade-ue", "eurostat_rail_if_line_sp_2026-12-17.json"));
  const v = (g, y, t = "RL_DHSPD") => (J.has("geo", g) ? J.get({ tra_infr: t, geo: g, time: String(y) }) : null);
  const fl = (g, y, t = "RL_DHSPD") => J.flag({ tra_infr: t, geo: g, time: String(y) });
  // último ano com valor (2025; 2024 para os países sem 2025 publicado)
  const lastYear = (g) => (v(g, 2025) != null ? 2025 : v(g, 2024) != null ? 2024 : null);
  const countries = EU27.filter((g) => v(g, 2025, "TOTAL") != null || v(g, 2024, "TOTAL") != null);
  const rows = countries.map((g) => {
    const y = lastYear(g);
    const ded = v(g, y);
    // adaptadas: último ano com valor publicado (a Áustria não tem 2024 nem 2025); ausência nunca é zero
    const uy = [2025, 2024, 2023].find((z) => v(g, z, "RL_UHSPD") != null);
    const upg = uy != null ? v(g, uy, "RL_UHSPD") : null;
    const notes = [y === 2024 ? "Linhas dedicadas: último ano publicado 2024" : null, uy != null && uy !== 2025 ? `Linhas adaptadas: último ano publicado ${uy}` : null].filter(Boolean);
    return { label: NOMES[g], code: g, highlight: g === "PT", ded: r1(ded), hs: upg == null ? null : r1(ded + upg), year: y, upYear: uy, note: notes.length ? notes.join("; ") : undefined };
  });
  const withDed = rows.filter((q) => q.ded > 0).map((q) => q.code);
  const withAny = rows.filter((q) => q.hs > 0).map((q) => q.code);
  const totCh = (g) => r1(100 * (v(g, 2025, "TOTAL") / v(g, 1990, "TOTAL") - 1));
  const s = {
    updated: J.updated, nCountries: rows.length, noRail: EU27.filter((g) => !countries.includes(g)).join(","),
    es08: v("ES", 2008), es25: v("ES", 2025), esAdd: r1(v("ES", 2025) - v("ES", 2008)), fr25: v("FR", 2025), de25: v("DE", 2025), it25: v("IT", 2025),
    eu24: v("EU27_2020", 2024), esShareEU24: r1(100 * v("ES", 2024) / v("EU27_2020", 2024)), eu08: v("EU27_2020", 2008),
    ptAllZero: [2008, 2010, 2015, 2020, 2024, 2025].every((y) => v("PT", y) === 0 && v("PT", y, "RL_UHSPD") === 0),
    withDed: withDed.join(","), nWithDed: withDed.length, withAny: withAny.join(","), nWithAny: withAny.length,
    pt90: v("PT", 1990, "TOTAL"), pt25: v("PT", 2025, "TOTAL"), ptTotCh: totCh("PT"), es90: v("ES", 1990, "TOTAL"), es25tot: v("ES", 2025, "TOTAL"), esTotCh: totCh("ES"),
    fr90: v("FR", 1990, "TOTAL"), fr25tot: v("FR", 2025, "TOTAL"), frTotCh: totCh("FR"), pt11: v("PT", 2011, "TOTAL"), pt12: v("PT", 2012, "TOTAL"),
    esDed25Flag: fl("ES", 2025), frDed25Flag: fl("FR", 2025), se25up: v("SE", 2025, "RL_UHSPD"), fi25up: v("FI", 2025, "RL_UHSPD"), de25up: v("DE", 2025, "RL_UHSPD"), fr25up: v("FR", 2025, "RL_UHSPD"), es25up: v("ES", 2025, "RL_UHSPD"),
    esHS25: r1(v("ES", 2025) + v("ES", 2025, "RL_UHSPD")), y2024: rows.filter((q) => q.year === 2024).map((q) => q.code).join(","),
  };
  assert(s.nCountries === 25 && s.noRail === "CY,MT", "av: 25 Estados-membros com rede ferroviária (Chipre e Malta não têm)");
  assert(s.ptAllZero, "av: Portugal com 0 km de alta velocidade dedicada e adaptada em todos os anos de 2008 a 2025");
  assert(s.es08 === 1244 && Math.abs(s.es25 - 3192.154) < 1e-6 && s.esAdd === 1948.2, "av: Espanha 1 244 km (2008) → 3 192 km (2025) de linhas dedicadas, mais 1 948 km");
  assert(Math.abs(s.fr25 - 2387.657) < 1e-6 && s.de25 === 1165 && s.it25 === 1097, "av: França 2 388 km, Alemanha 1 165 km, Itália 1 097 km em 2025");
  assert(s.esShareEU24 === 39 && Math.round(s.eu24) === 8193, "av: Espanha tinha 39% das linhas dedicadas da UE em 2024 (8 193 km)");
  assert(s.nWithDed === 7 && s.withDed === "BE,DK,DE,ES,FR,IT,NL", "av: sete países com linhas dedicadas (BE, DK, DE, ES, FR, IT, NL)");
  assert(s.pt90 === 3126 && s.pt25 === 2525 && s.ptTotCh === -19.2, "av: rede ferroviária portuguesa 3 126 km (1990) → 2 525 km (2025), −19,2%");
  assert(s.es90 === 14460 && s.esTotCh === 12.8, "av: rede espanhola +12,8% desde 1990");
  assert(s.frTotCh === -20.5, "av: rede francesa −20,5% desde 1990");
  assert(rows.filter((q) => q.hs === 0).length === 14 && rows.find((q) => q.code === "PT").hs === 0 && rows.every((q) => q.hs != null), "av: 14 países declaram zero quilómetros de alta velocidade (dedicada ou adaptada), Portugal incluído");
  { const at = rows.find((q) => q.code === "AT"); assert(at.hs === 254 && at.upYear === 2023 && v("AT", 2024, "RL_UHSPD") == null, "av: Áustria com 254 km adaptados em 2023 (último ano publicado)"); }
  assert(rows.filter((q) => q.hs > 0 && q.ded === 0).map((q) => q.code).join(",") === "AT,PL,FI,SE", "av: com as adaptadas juntam-se Áustria, Polónia, Finlândia e Suécia");
  assert(s.y2024 === "AT,PL", "av: Áustria e Polónia só com 2024 nas linhas de alta velocidade");
  const data = {
    rows,
    config: {
      views: [
        { id: "ded", label: "Dedicadas", key: "ded", axisLabel: "Linhas construídas para 250 km/h ou mais (km)", axisShort: "Linhas para 250 km/h ou mais (km)" },
        { id: "hs", label: "Dedicadas e adaptadas", key: "hs", axisLabel: "Linhas dedicadas e adaptadas para cerca de 200 km/h (km)", axisShort: "Dedicadas e adaptadas (km)" },
      ],
      unit: "",
      decimals: 0,
      signed: false,
      posLabel: "Outros países",
      highlightLabel: "Portugal",
      howToRead: "Cada barra mostra os quilómetros de linhas de alta velocidade em 2025 (último ano publicado na Áustria e na Polónia: 2024 nas dedicadas, 2023 nas adaptadas austríacas). As dedicadas foram construídas para 250 km/h ou mais; as adaptadas são linhas convencionais melhoradas para cerca de 200 km/h. Portugal declara zero nas duas categorias.",
    },
    summary: s,
  };
  write("alta-velocidade-ferrovia-ue-2008-2025", data, rawFiles("alta-velocidade-ue"));
}

// 2. Custos de construção de habitação nova, Eurostat sts_copi_m (COST, 2021 = 100), mensal 2000–2026
{
  const J = jsonstat(path.join(RAW, "custos-construcao-pt", "eurostat_sts_copi_m_COST_I21_2026-12-17.json"));
  const H = jsonstat(path.join(RAW, "custos-construcao-pt", "eurostat_prc_hicp_minr_PT_2026-12-17.json"));
  const v = (g, t) => J.get({ geo: g, time: t });
  const fl = (g, t) => J.flag({ geo: g, time: t });
  const times = Object.keys(J.d.dimension.time.category.index).filter((t) => t >= "2000-01").sort();
  const G = ["PT", "ES", "AT", "NL", "LT"];
  const yoy = (g, t) => { const p = `${+t.slice(0, 4) - 1}${t.slice(4)}`; return v(g, t) != null && v(g, p) != null ? r1(100 * (v(g, t) / v(g, p) - 1)) : null; };
  const last = (g) => [...times].reverse().find((t) => v(g, t) != null);
  const rows = times.filter((t) => t <= "2026-11").map((t) => {
    const [y, m] = t.split("-").map(Number);
    const row = { x: r2(y + (m - 1) / 12), label: `${MES[m - 1]} ${y}` };
    for (const g of G) row[g.toLowerCase()] = v(g, t);
    return row;
  }).filter((q) => G.some((g) => q[g.toLowerCase()] != null));
  // máximo anterior da variação homóloga portuguesa igual ou superior a outubro de 2026
  const ptYoy = times.filter((t) => t >= "2001-01").map((t) => ({ t, y: yoy("PT", t) })).filter((q) => q.y != null);
  const lastPT = last("PT");
  const prevHigher = [...ptYoy].reverse().find((q) => q.t < lastPT && q.y >= yoy("PT", lastPT));
  const hicp = (u, t) => H.get({ unit: u, time: t });
  const s = {
    updated: J.updated, lastPT, lastES: last("ES"), lastAT: last("AT"), lastNL: last("NL"), lastLT: last("LT"), firstPT: times.find((t) => v("PT", t) != null),
    pt0001: v("PT", "2000-01"), pt2012: v("PT", "2020-12"), ptLast: v("PT", lastPT), pt2101: v("PT", "2021-01"),
    ptCh0020: r1(100 * (v("PT", "2020-12") / v("PT", "2000-01") - 1)), ptCh21: r1(100 * (v("PT", lastPT) / v("PT", "2020-12") - 1)),
    ptYoyLast: yoy("PT", lastPT), prevHigher: prevHigher && `${prevHigher.t}:${prevHigher.y}`,
    ptYoy2510: yoy("PT", "2025-10"), ptYoy2601: yoy("PT", "2026-01"), ptYtd: r1(100 * (v("PT", lastPT) / v("PT", "2025-12") - 1)),
    esYoyLast: yoy("ES", last("ES")), atYoyLast: yoy("AT", last("AT")), nlYoyLast: yoy("NL", last("NL")), ltYoyLast: yoy("LT", last("LT")), fiYoyLast: yoy("FI", last("FI")),
    esCh21: r1(100 * (v("ES", last("ES")) / v("ES", "2020-12") - 1)), atCh21: r1(100 * (v("AT", last("AT")) / v("AT", "2020-12") - 1)), nlCh21: r1(100 * (v("NL", last("NL")) / v("NL", "2020-12") - 1)), ltCh21: r1(100 * (v("LT", last("LT")) / v("LT", "2020-12") - 1)),
    monthlyEU: EU27.filter((g) => J.has("geo", g) && v(g, "2026-09") != null).join(","),
    hicpYoyLast: hicp("RCH_A", "2026-10"), hicpCh21: r1(100 * (hicp("I25", "2026-10") / hicp("I25", "2020-12") - 1)),
    ptFlagLast: fl("PT", lastPT), peak22: ptYoy.filter((q) => q.t.startsWith("2022")).reduce((a, q) => (q.y > a.y ? q : a)),
  };
  assert(s.lastPT === "2026-10" && s.ptLast === 136.2 && s.ptFlagLast === null, "cc: Portugal até outubro de 2026, índice 136,2 (2021 = 100), sem marcas");
  assert(s.ptYoyLast === 7.6, "cc: variação homóloga de 7,6% em outubro de 2026");
  assert(s.prevHigher === "2023-02:9.3", "cc: a última variação homóloga igual ou maior foi a de fevereiro de 2023 (9,3%)");
  assert(s.ptYoy2510 === 4.5 && s.ptYoy2601 === 4.1, "cc: 4,5% em outubro de 2025 e 4,1% em janeiro de 2026");
  assert(s.pt0001 === 65.3 && s.pt2012 === 95 && s.ptCh0020 === 45.5, "cc: de janeiro de 2000 a dezembro de 2020, +45,5% (65,3 → 95,0)");
  assert(s.ptCh21 === 43.4, "cc: de dezembro de 2020 a outubro de 2026, +43,4%");
  assert(s.hicpYoyLast === 3.9 && s.hicpCh21 === 27.3, "cc: IHPC português 3,9% em outubro de 2026; +27,3% desde dezembro de 2020");
  assert(s.esYoyLast === 5.4 && s.atYoyLast === 5.8 && s.nlYoyLast === 4.6 && s.ltYoyLast === 5.9 && s.fiYoyLast === 3.7, "cc: Espanha 5,4%, Áustria 5,8%, Países Baixos 4,6%, Lituânia 5,9%, Finlândia 3,7% no último mês publicado");
  assert(s.monthlyEU === "ES,LT,NL,AT,PT,FI", "cc: só seis Estados-membros têm o índice mensal com setembro de 2026");
  assert(s.ptYoyLast > Math.max(s.esYoyLast, s.atYoyLast, s.nlYoyLast, s.ltYoyLast, s.fiYoyLast) && s.ltCh21 === 54.1 && s.esCh21 === 36.4, "cc: Portugal com a maior subida homóloga dos seis no último mês; desde dez. 2020, Lituânia +54,1% e Espanha +36,4%");
  assert(s.ptYtd === 7.6, "cc: +7,6% de dezembro de 2025 a outubro de 2026");
  { const w = ptYoy.filter((q) => q.t >= "2023-04" && q.t <= "2025-12").map((q) => q.y); assert(Math.min(...w) === 1.6 && Math.max(...w) === 4.9, "cc: de abril de 2023 a dezembro de 2025, variações homólogas entre 1,6% e 4,9%"); }
  assert(s.peak22.t === "2022-04" && s.peak22.y === 15.4, "cc: pico de 2022 em abril (15,4%)");
  const data = {
    rows,
    config: {
      x: { min: 2000, max: 2026.9, ticks: [2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Mês" },
      y: { label: "Índice dos custos de construção (2021 = 100; escala começa em 40)", suffix: "", decimals: 1, logDefault: false, linMin: 40, linMax: 150, linTicks: [40, 60, 80, 100, 120, 140] },
      series: [
        { key: "pt", label: "Portugal", short: "PT", color: "--accent", width: 2.6 },
        { key: "es", label: "Espanha", short: "ES", color: "--accent-2", width: 1.6 },
        { key: "lt", label: "Lituânia", short: "LT", color: "--ink-3", width: 1.2 },
        { key: "nl", label: "Países Baixos", short: "NL", color: "--ink-3", width: 1.2, dash: true },
        { key: "at", label: "Áustria", short: "AT", color: "--ink", width: 1, dash: true },
      ],
      labelMargin: [64, 118],
      labelAtLastX: true,
      refLine: { value: 100, label: "Média de 2021 = 100", short: "2021 = 100", at: 2004 },
      shade: [{ from: 2021, to: 2026.75, exact: true, label: "Desde 2021", short: "2021–26", top: true }],
      howToRead: "Cada linha mostra a evolução dos custos que as empresas suportam para construir edifícios residenciais novos (materiais e mão de obra, sem IVA, sem terreno), com a média de 2021 igual a 100. Uma subida de 100 para 120 significa custos 20% mais altos. Só seis países da UE publicam este índice todos os meses. A escala vertical começa em 40.",
      scaleToggle: false,
    },
    summary: s,
  };
  write("custos-construcao-habitacao-portugal-2000-2026", data, rawFiles("custos-construcao-pt"));
}

// 3. Comércio mundial 1800–1938, Federico e Tena-Junguito (2019), índice de volume 1913 = 100 (cópia da OWID)
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "comercio-mundial-historico", "owid_historic_trade_2025-09-22.csv"), "utf8"));
  const all = new Map(R.filter((q) => q.country === "World" && q.volume_index !== "").map((q) => [+q.year, +q.volume_index]));
  const v = (y) => all.get(y);
  const yrs = [...all.keys()].filter((y) => y <= 1938).sort((p, q) => p - q);
  const rows = yrs.map((y) => ({ x: y, w: r1(v(y)) }));
  const recover1913 = yrs.find((y) => y > 1913 && v(y) >= v(1913));
  const trough = yrs.filter((y) => y >= 1929).reduce((a, y) => (v(y) < v(a) ? y : a), 1929);
  const s = {
    first: yrs[0], last: yrs.at(-1), n: yrs.length, gaps: yrs.filter((y, i) => i && y - yrs[i - 1] !== 1).join(","),
    v1800: r1(v(1800)), v1913: v(1913), mult: r1(v(1913) / v(1800)), cagr: r2(100 * (Math.pow(v(1913) / v(1800), 1 / 113) - 1)),
    v1915: r1(v(1915)), ww1Drop: r1(100 * (v(1915) / v(1913) - 1)), recover1913, v1924: r1(v(1924)),
    v1929: r1(v(1929)), trough, vTrough: r1(v(trough)), depDrop: r1(100 * (v(trough) / v(1929) - 1)), v1932: r1(v(1932)), drop32: r1(100 * (v(1932) / v(1929) - 1)),
    v1937: r1(v(1937)), v1938: r1(v(1938)), gap38: r1(100 * (v(1938) / v(1929) - 1)), gap37: r1(100 * (v(1937) / v(1929) - 1)),
    v1920: r1(v(1920)), v1921: r1(v(1921)), has1939: all.has(1939) && all.get(1939) > 0,
    maxBefore1914: yrs.filter((y) => y < 1914).reduce((a, y) => (v(y) > v(a) ? y : a), 1800),
  };
  assert(s.first === 1800 && s.last === 1938 && s.n === 139 && s.gaps === "", "ct: série anual completa de 1800 a 1938 (139 anos)");
  assert(s.v1913 === 100 && s.v1800 === 2.4 && s.mult === 41.8, "ct: 1913 = 100; 1800 = 2,4; o comércio multiplicou-se por 41,8");
  assert(s.cagr === 3.36, "ct: crescimento médio de 3,36% ao ano de 1800 a 1913");
  assert(s.ww1Drop === -26.4 && s.v1915 === 73.6, "ct: de 1913 a 1915, −26,4%");
  assert(s.recover1913 === 1924, "ct: só em 1924 o comércio voltou a superar o nível de 1913");
  assert(s.v1929 === 132.7 && s.trough === 1933 && s.vTrough === 95.1 && s.depDrop === -28.3, "ct: de 1929 (132,7) a 1933 (95,1), −28,3%");
  assert(s.v1938 === 114.3 && s.gap38 === -13.8 && s.gap37 === -7.5, "ct: em 1938, ainda 13,8% abaixo de 1929 (1937: −7,5%)");
  { let run = 0, maxRun = 0, worst = 0; for (const y of yrs.filter((y) => y > 1800 && y <= 1913)) { const d = v(y) / v(y - 1) - 1; run = d < 0 ? run + 1 : 0; maxRun = Math.max(maxRun, run); worst = Math.min(worst, d); } s.maxDeclineRun = maxRun; s.worstPre1914 = r1(100 * worst); }
  assert(s.worstPre1914 === -31 && v(1808) / v(1807) - 1 === Math.min(...yrs.filter((y) => y > 1800 && y <= 1913).map((y) => v(y) / v(y - 1) - 1)) && yrs.find((y) => y > 1808 && v(y) >= v(1802)) === 1817 && r1(100 * (v(1808) / v(1802) - 1)) === -42.9, "ct: a maior queda anual antes de 1914 foi a de 1808 (−31%); só em 1817 o comércio voltou ao nível de 1802");
  { let maxDur = 0, peak = 1817; for (const y of yrs.filter((y) => y > 1817 && y <= 1913)) { if (v(y) >= v(peak)) peak = y; else maxDur = Math.max(maxDur, y - peak); } assert(maxDur <= 3, `ct: depois de 1817 e até 1913, nenhuma queda ficou mais de três anos abaixo do máximo anterior (máx. ${maxDur})`); }
  assert(yrs.find((y) => y > 1921 && v(y) >= v(1920)) === 1923 && yrs.filter((y) => y > 1929).every((y) => v(y) < v(1929)), "ct: a queda de 1921 recuperou em 1923; o máximo de 1929 não foi recuperado até 1938");
  assert(v(1938) < v(1927) && r1(100 * (v(1921) / v(1920) - 1)) === -16, "ct: 1938 abaixo de 1927; 1921 −16% face a 1920");
  assert(!s.has1939, "ct: sem valores de 1939 a 1949 na cópia (a série retoma em 1950 com outra fonte, não usada)");
  const data = {
    rows,
    config: {
      x: { min: 1800, max: 1938, ticks: [1800, 1820, 1840, 1860, 1880, 1900, 1913, 1929, 1938], tableLabel: "Ano" },
      y: { label: "Volume do comércio mundial (índice, 1913 = 100)", suffix: "", decimals: 1, logDefault: false, logMin: 1, logMax: 200, logTicks: [1, 2, 5, 10, 20, 50, 100, 200], linMin: 0, linMax: 140, linTicks: [0, 20, 40, 60, 80, 100, 120, 140] },
      series: [{ key: "w", label: "Comércio mundial", short: "Mundo", color: "--accent-2", width: 2.2 }],
      scaleToggle: true,
      shade: [
        { from: 1914, to: 1918, label: "Primeira Guerra" },
        { from: 1930, to: 1933, label: "Depressão" },
      ],
      annotations: [
        { x: 1913, key: "w", text: "1913: 100", short: "1913", anchor: "end", dx: -8, dy: -8 },
        { x: 1929, key: "w", text: "1929: 132,7", short: "1929", anchor: "end", dx: -8, dy: -6, strong: false },
        { x: 1933, key: "w", text: "1933: 95,1 (−28%)", short: "1933: −28%", anchor: "end", dx: -8, dy: 18, strong: false },
      ],
      howToRead: "A linha mostra o volume do comércio mundial, já descontada a variação dos preços, com 1913 igual a 100: um valor de 50 significa metade do comércio de 1913. A escala logarítmica, no botão acima, mostra o ritmo de crescimento: inclinações iguais correspondem a percentagens iguais.",
    },
    summary: s,
  };
  write("comercio-mundial-1800-1938", data, rawFiles("comercio-mundial-historico"));
}
