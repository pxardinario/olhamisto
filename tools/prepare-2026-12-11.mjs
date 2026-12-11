// Transformação reprodutível dos dados brutos da edição de 2026-12-11.
// Uso: node tools/prepare-2026-12-11.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: lines, bars — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const sum = (a) => a.reduce((p, q) => p + q, 0);
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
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
  const get = (c) => { const v = d.value[key(c)]; return v == null ? null : v; };
  const flag = (c) => (d.status || {})[key(c)] || null;
  return { d, get, flag, updated: d.updated };
}

const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
const EU27 = Object.keys(NAMES);
const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const SUMMARY = {};

// 1. Temperatura média mundial à superfície, anomalia mensal face a 1991–2020 (ERA5, Copernicus; cópia do catálogo da OWID)
{
  const R = parseCSV(fs.readFileSync(path.join(RAW, "temperatura-global-era5", "owid_surface_temperature_world_2026-12-10.csv"), "utf8"))
    .map((q) => ({ y: +q.time.slice(0, 4), m: +q.time.slice(5, 7), t: +q.temperature_2m, a: +q.temperature_anomaly }));
  // série contínua, sem meses em falta
  const contiguous = R.every((q, i) => i === 0 || (q.y * 12 + q.m) - (R[i - 1].y * 12 + R[i - 1].m) === 1);
  const rows = R.map((q, i) => {
    const w = i >= 11 ? R.slice(i - 11, i + 1) : null;
    return { x: r3(q.y + (q.m - 0.5) / 12), label: `${MES[q.m - 1]} ${q.y}`, a: r2(q.a), ma: w ? r2(sum(w.map((z) => z.a)) / 12) : null };
  });
  const L = R.at(-1), sorted = [...R].sort((p, q) => q.a - p.a), prev = sorted[1];
  const nov = R.filter((q) => q.m === 11).sort((p, q) => q.a - p.a);
  const ytd = (y) => { const z = R.filter((q) => q.y === y && q.m <= L.m); return z.length === L.m ? sum(z.map((q) => q.a)) / z.length : null; };
  const years = [...new Set(R.map((q) => q.y))];
  const ytdRank = years.map((y) => ({ y, v: ytd(y) })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  const annual = years.filter((y) => R.filter((q) => q.y === y).length === 12).map((y) => ({ y, v: sum(R.filter((q) => q.y === y).map((q) => q.a)) / 12 })).sort((p, q) => q.v - p.v);
  const above1 = R.filter((q) => q.a >= 1).length;
  const s = { last: `${L.y}-${String(L.m).padStart(2, "0")}`, lastA: r2(L.a), lastT: r2(L.t), prevMax: r2(prev.a), prevMaxM: `${prev.y}-${String(prev.m).padStart(2, "0")}`,
    gap: r2(L.a - prev.a), nov2: `${nov[1].y}:${r2(nov[1].a)}`, novGap: r2(L.a - nov[1].a), oct26: r2(R.at(-2).a), jump: r2(L.a - R.at(-2).a),
    ytd26: r2(ytd(2026)), ytd24: r2(ytd(2024)), ytdRank26: ytdRank.findIndex((q) => q.y === 2026) + 1, ytdTop: ytdRank.slice(0, 3).map((q) => `${q.y}:${r3(q.v)}`).join(","),
    annTop: annual.slice(0, 3).map((q) => `${q.y}:${r3(q.v)}`).join(","), above1, first: `${R[0].y}-${R[0].m}`, n: R.length, contiguous,
    ma12: rows.at(-1).ma, maMax: Math.max(...rows.filter((q) => q.ma != null).map((q) => q.ma)), min: r2(Math.min(...R.map((q) => q.a))), minM: (() => { const z = [...R].sort((p, q) => p.a - q.a)[0]; return `${z.y}-${z.m}`; })() };
  console.log("TEMP", JSON.stringify(s));
  SUMMARY.temp = s;
  write("temperatura-global-mensal-era5-1940-2026", {
    rows,
    config: { x: { min: 1940, max: 2027, ticks: [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020], tableLabel: "Mês" },
      y: { label: "Diferença face à média de 1991–2020 do mesmo mês (°C)", suffix: " °C", decimals: 2, logDefault: false, linMin: -1.2, linMax: 1.4, linTicks: [-1, -0.5, 0, 0.5, 1] },
      series: [{ key: "a", label: "Mês a mês", short: "Mês", color: "--accent-2", width: 1 }, { key: "ma", label: "Média dos últimos 12 meses", short: "12 m", color: "--ink", width: 2.2 }],
      labelMargin: [58, 92], shortEndLabels: true,
      refLine: { value: s.prevMax, label: `Recorde anterior: ${String(s.prevMax).replace(".", ",")} °C (setembro de 2023)`, short: `Recorde anterior: ${String(s.prevMax).replace(".", ",")} °C`, at: 1975 },
      annotations: [{ x: rows.at(-1).x, key: "a", text: `Novembro de 2026: +${String(s.lastA).replace(".", ",")} °C`, short: `Nov. 2026: +${String(s.lastA).replace(".", ",")} °C`, anchor: "end", dx: -8, dy: -2, strong: false }],
      howToRead: "Cada ponto da linha azul é um mês: quanto a temperatura média do planeta (terra e mar, a 2 metros da superfície) ficou acima ou abaixo da média desse mesmo mês entre 1991 e 2020. A linha escura é a média móvel dos últimos 12 meses, que alisa as oscilações. A linha tracejada marca o recorde mensal anterior." },
    summary: s,
  }, rawFiles("temperatura-global-era5"));
}

// 2. Voos comerciais por país declarante, Eurostat avia_tf_cm (mensal desde 2019)
{
  const J = jsonstat(path.join(RAW, "voos-comerciais-ue", "eurostat_avia_tf_cm_2026-12-11.json"));
  const N = (geo, t) => J.get({ schedule: "TOTAL", unit: "NR", geo, time: t });
  const P19 = (geo, t) => J.get({ schedule: "TOTAL", unit: "PCH_SM_19", geo, time: t });
  const months = Object.keys(J.d.dimension.time.category.index);
  const lastM = months.at(-1); // 2026-11
  const ytdMonths = (y) => months.filter((t) => t.startsWith(y) && t.slice(5) <= lastM.slice(5));
  const tot = (geo, y) => { const v = ytdMonths(y).map((t) => N(geo, t)); return v.every((z) => z != null) ? sum(v) : null; };
  const geos = ["EU27_2020", ...EU27];
  const rows = geos.map((g) => {
    const n19 = N(g, "2019-11"), n26 = N(g, lastM), y19 = tot(g, "2019"), y26 = tot(g, "2026"), y25 = tot(g, "2025");
    return { label: g === "EU27_2020" ? "UE" : NAMES[g], geo: g, highlight: g === "PT", nov: r1((n26 / n19 - 1) * 100), ytd: r1((y26 / y19 - 1) * 100), pub: P19(g, lastM),
      n19, n26, y19, y26, y25 };
  });
  // coerência: variação calculada = variação publicada pelo Eurostat (PCH_SM_19)
  const maxDiff = Math.max(...rows.map((q) => Math.abs(q.nov - q.pub)));
  const euSum = (t) => sum(EU27.map((g) => N(g, t)));
  const sumDiff19 = euSum("2019-11") - N("EU27_2020", "2019-11"), sumDiff26 = euSum(lastM) - N("EU27_2020", lastM);
  const byNov = rows.filter((q) => q.geo !== "EU27_2020").sort((p, q) => q.nov - p.nov), byYtd = rows.filter((q) => q.geo !== "EU27_2020").sort((p, q) => q.ytd - p.ytd);
  const get = (g) => rows.find((q) => q.geo === g);
  const s = { last: lastM, eu: get("EU27_2020"), pt: get("PT"), de: get("DE"), se: get("SE"), at: get("AT"), es: get("ES"), el: get("EL"), fr: get("FR"), it: get("IT"), lv: get("LV"), pl: get("PL"), fi: get("FI"),
    maxDiff, sumDiff19, sumDiff26, belowNov: byNov.filter((q) => q.nov < 0).length, belowYtd: byYtd.filter((q) => q.ytd < 0).length, ptRankNov: byNov.findIndex((q) => q.geo === "PT") + 1, ptRankYtd: byYtd.findIndex((q) => q.geo === "PT") + 1,
    topNov: byNov.slice(0, 5).map((q) => `${q.geo}:${q.nov}`).join(","), botNov: byNov.slice(-5).map((q) => `${q.geo}:${q.nov}`).join(","), topYtd: byYtd.slice(0, 5).map((q) => `${q.geo}:${q.ytd}`).join(","), botYtd: byYtd.slice(-5).map((q) => `${q.geo}:${q.ytd}`).join(","),
    deShareGap: null, euYtd25vs19: r1((get("EU27_2020").y25 / get("EU27_2020").y19 - 1) * 100), euYtd26vs25: r1((get("EU27_2020").y26 / get("EU27_2020").y25 - 1) * 100), ptYtd26vs25: r1((get("PT").y26 / get("PT").y25 - 1) * 100),
    flags: rows.map((q) => J.flag({ schedule: "TOTAL", unit: "NR", geo: q.geo, time: lastM })).filter(Boolean).join(","), updated: J.updated };
  // quanto da descida da UE (jan.–nov., 2019→2026) vem da Alemanha
  const euDrop = get("EU27_2020").y26 - get("EU27_2020").y19, deDrop = get("DE").y26 - get("DE").y19;
  s.euDrop = euDrop; s.deDrop = deDrop;
  console.log("VOOS", JSON.stringify({ ...s, eu: undefined, pt: undefined }), JSON.stringify([s.eu, s.pt, s.de, s.se, s.at, s.es, s.el, s.fr, s.it, s.pl, s.fi]));
  SUMMARY.voos = s;
  write("voos-comerciais-ue-2019-2026", {
    rows: rows.map(({ label, geo, highlight, nov, ytd, n19, n26, y19, y26 }) => ({ label, geo, highlight, nov, ytd, n19, n26, y19, y26 })),
    config: { views: [
      { id: "ytd", label: "Janeiro a novembro", key: "ytd", axisLabel: "Voos comerciais de janeiro a novembro de 2026 face aos mesmos meses de 2019 (%)", axisShort: "Jan.–nov. 2026 face a 2019 (%)" },
      { id: "nov", label: "Só novembro", key: "nov", axisLabel: "Voos comerciais em novembro de 2026 face a novembro de 2019 (%)", axisShort: "Nov. 2026 face a nov. 2019 (%)" }],
      unit: "%", decimals: 1, posLabel: "Mais voos do que em 2019", negLabel: "Menos voos do que em 2019", pinned: ["UE"],
      howToRead: "Cada barra é um país da UE: quanto o número de voos comerciais (descolagens e aterragens declaradas pelo país, de passageiros e de carga) mudou face aos mesmos meses de 2019, o último ano antes da pandemia. A UE está fixa no topo. Barras para a direita: mais voos do que em 2019; para a esquerda, menos." },
    summary: s,
  }, rawFiles("voos-comerciais-ue"));
}

// 3. Esperança de vida à nascença, Eurostat demo_mlexpec (anual)
{
  const J = jsonstat(path.join(RAW, "esperanca-vida-ue", "eurostat_demo_mlexpec_2026-12-11.json"));
  const E = (geo, y) => J.get({ geo, time: String(y) });
  const F = (geo, y) => J.flag({ geo, time: String(y) });
  const rows = []; for (let y = 2000; y <= 2024; y++) rows.push({ x: y, pt: E("PT", y), de: E("DE", y), es: E("ES", y), eu: E("EU27_2020", y) });
  const gap = (y) => r1(E("PT", y) - E("DE", y));
  const cross = rows.find((q) => q.pt > q.de)?.x;
  const always = rows.filter((q) => q.x >= cross).every((q) => q.pt >= q.de);
  const r24 = EU27.map((g) => ({ g, v: E(g, 2024) })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  const ch = EU27.map((g) => ({ g, v: E(g, 2024) != null && E(g, 2000) != null ? r1(E(g, 2024) - E(g, 2000)) : null })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  const ch19 = EU27.map((g) => ({ g, v: r1(E(g, 2024) - E(g, 2019)) })).sort((p, q) => p.v - q.v);
  const s = { pt00: E("PT", 2000), de00: E("DE", 2000), pt19: E("PT", 2019), de19: E("DE", 2019), pt24: E("PT", 2024), de24: E("DE", 2024), es24: E("ES", 2024), eu24: E("EU27_2020", 2024), eu19: E("EU27_2020", 2019),
    gap00: gap(2000), gap24: gap(2024), cross, always, ptGain: r1(E("PT", 2024) - E("PT", 2000)), deGain: r1(E("DE", 2024) - E("DE", 2000)), deGain1924: r1(E("DE", 2024) - E("DE", 2019)), ptGain1924: r1(E("PT", 2024) - E("PT", 2019)),
    ptRank24: r24.findIndex((q) => q.g === "PT") + 1, deRank24: r24.findIndex((q) => q.g === "DE") + 1, n24: r24.length, top24: r24.slice(0, 6).map((q) => `${q.g}:${q.v}`).join(","),
    chTop: ch.slice(0, 5).map((q) => `${q.g}:${q.v}`).join(","), ptChRank: ch.findIndex((q) => q.g === "PT") + 1, deChRank: ch.findIndex((q) => q.g === "DE") + 1, nCh: ch.length, ch19low: ch19.slice(0, 5).map((q) => `${q.g}:${q.v}`).join(","),
    euFirst: rows.find((q) => q.eu != null)?.x, flagsPT: rows.map((q) => `${q.x}:${F("PT", q.x) || ""}`).filter((z) => !z.endsWith(":")).join(","), flagsDE: rows.map((q) => `${q.x}:${F("DE", q.x) || ""}`).filter((z) => !z.endsWith(":")).join(","),
    flagsEU: rows.map((q) => `${q.x}:${F("EU27_2020", q.x) || ""}`).filter((z) => !z.endsWith(":")).join(","), updated: J.updated };
  console.log("VIDA", JSON.stringify(s));
  SUMMARY.vida = s;
  write("esperanca-vida-portugal-alemanha-2000-2024", {
    rows,
    config: { x: { min: 2000, max: 2024, ticks: [2000, 2004, 2008, 2012, 2016, 2020, 2024], tableLabel: "Ano" },
      y: { label: "Esperança de vida à nascença (anos; o eixo começa em 76)", suffix: " anos", decimals: 1, logDefault: false, linMin: 76, linMax: 85, linTicks: [76, 78, 80, 82, 84] },
      series: [{ key: "pt", label: "Portugal", short: "PT", color: "--accent", width: 2.6 }, { key: "es", label: "Espanha", short: "ES", color: "--ink-3", width: 1.6 }, { key: "de", label: "Alemanha", short: "DE", color: "--accent-2", width: 2.2 }, { key: "eu", label: "UE", short: "UE", color: "--ink", width: 1.6, dash: true }],
      dots: false, labelMargin: [64, 96],
      annotations: [{ x: s.cross, key: "pt", text: `${s.cross}: Portugal passa a Alemanha`, short: `${s.cross}: passa a Alemanha`, anchor: "start", dx: 6, dy: 46 }],
    },
    summary: s,
  }, rawFiles("esperanca-vida-ue"));
}

// 4. Nascimentos de 2025: estatísticas nacionais contra a projeção da ONU (WPP 2024), compilação da OWID
{
  const B = parseCSV(fs.readFileSync(path.join(RAW, "nascimentos-onu-nacionais", "owid_births_fertility_national_vs_un_2026-11-27.csv"), "utf8"));
  const y25 = B.filter((q) => q.year === "2025" && q.births_national !== "" && q.births_un !== "").map((q) => ({ c: q.country, n: +q.births_national, u: +q.births_un, rel: +q.births_relative_difference }));
  const relMax = Math.max(...y25.map((q) => Math.abs(r3((q.n / q.u - 1) * 100) - r3(q.rel)))); // coerência com a coluna da OWID
  const below = y25.filter((q) => q.n < q.u);
  const PTN = { Albania: "Albânia", Austria: "Áustria", Belarus: "Bielorrússia", Belgium: "Bélgica", "Bosnia and Herzegovina": "Bósnia e Herzegovina", Bulgaria: "Bulgária", Croatia: "Croácia", Czechia: "Chéquia", Denmark: "Dinamarca", Estonia: "Estónia", Finland: "Finlândia", France: "França", Germany: "Alemanha", Greece: "Grécia", Hungary: "Hungria", Ireland: "Irlanda", Italy: "Itália", Latvia: "Letónia", Lithuania: "Lituânia", Netherlands: "Países Baixos", "North Macedonia": "Macedónia do Norte", Norway: "Noruega", Poland: "Polónia", Portugal: "Portugal", Romania: "Roménia", Serbia: "Sérvia", Slovakia: "Eslováquia", Slovenia: "Eslovénia", Spain: "Espanha", Sweden: "Suécia", Switzerland: "Suíça", "United Kingdom": "Reino Unido" };
  const SHORT = { "Bosnia and Herzegovina": "Bósnia-Herz.", "North Macedonia": "Maced. do Norte", Netherlands: "P. Baixos" };
  const eur = y25.filter((q) => PTN[q.c]);
  const y24 = Object.fromEntries(B.filter((q) => q.year === "2024" && q.births_national !== "" && q.births_un !== "").map((q) => [q.country, { n: +q.births_national, u: +q.births_un }]));
  const rows = eur.map((q) => ({ label: PTN[q.c], short: SHORT[q.c], highlight: q.c === "Portugal", diff: r1((q.n / q.u - 1) * 100), d24: y24[q.c] ? r1((y24[q.c].n / y24[q.c].u - 1) * 100) : null, nat: q.n, un: q.u, nat24: y24[q.c]?.n ?? null, un24: y24[q.c]?.u ?? null }));
  const eurSumN = sum(eur.map((q) => q.n)), eurSumU = sum(eur.map((q) => q.u));
  const allN = sum(y25.map((q) => q.n)), allU = sum(y25.map((q) => q.u));
  const byRel = [...y25].sort((p, q) => p.rel - q.rel);
  const eurBelow = eur.filter((q) => q.n < q.u);
  const pt = y25.find((q) => q.c === "Portugal");
  // série portuguesa e anos de estimativa da ONU (WPP 2024: estimativas até 2023, projeções desde 2024)
  const ptSeries = B.filter((q) => q.country === "Portugal").map((q) => `${q.year}:${q.births_national}/${q.births_un}`).join(",");
  const y23 = B.filter((q) => q.year === "2023" && q.births_national !== "" && q.births_un !== "").map((q) => +q.births_relative_difference);
  const eur24 = rows.filter((q) => q.d24 != null);
  const s = { n24eur: eur24.length, below24eur: eur24.filter((q) => q.d24 < 0).length, n: y25.length, nBelow: below.length, nEur: eur.length, nEurBelow: eurBelow.length, relMax, allN, allU, allGap: allU - allN, allRel: r1((allN / allU - 1) * 100), eurN: eurSumN, eurU: eurSumU, eurRel: r1((eurSumN / eurSumU - 1) * 100),
    worst: byRel.slice(0, 6).map((q) => `${q.c}:${r1(q.rel)}`).join(","), best: byRel.slice(-4).map((q) => `${q.c}:${r1(q.rel)}`).join(","),
    pt: { n: pt.n, u: pt.u, rel: r1(pt.rel) }, pl: r1(y25.find((q) => q.c === "Poland").rel), ro: r1(y25.find((q) => q.c === "Romania").rel), de: r1(y25.find((q) => q.c === "Germany").rel), it: r1(y25.find((q) => q.c === "Italy").rel), es: r1(y25.find((q) => q.c === "Spain").rel), lt: r1(y25.find((q) => q.c === "Lithuania").rel),
    co: { n: y25.find((q) => q.c === "Colombia").n, u: y25.find((q) => q.c === "Colombia").u, rel: r1(y25.find((q) => q.c === "Colombia").rel) },
    n23: y23.length, below23: y23.filter((v) => v < 0).length, med23: r1([...y23].sort((p, q) => p - q)[Math.floor(y23.length / 2)]), ptSeries };
  console.log("NASC", JSON.stringify(s));
  SUMMARY.nasc = s;
  write("nascimentos-nacionais-projecao-onu-2025", {
    rows,
    config: { views: [{ id: "diff", label: "2025", key: "diff", axisLabel: "Nascimentos registados em 2025 face à projeção da ONU de julho de 2024 para esse ano (%)", axisShort: "2025: registados face à projeção (%)" },
      { id: "d24", label: "2024", key: "d24", axisLabel: "Nascimentos registados em 2024 face à projeção da ONU de julho de 2024 para esse ano (%)", axisShort: "2024: registados face à projeção (%)" }], independentScale: false,
      unit: "%", decimals: 1, posLabel: "Mais do que a ONU projetou", negLabel: "Menos do que a ONU projetou",
      howToRead: "Cada barra é um país europeu com estatísticas nacionais de nascimentos de 2025: quanto o número de bebés registados pelo próprio país ficou acima ou abaixo do que a ONU projetava para 2025 nas Perspetivas da População Mundial publicadas em julho de 2024. Barras para a esquerda: nasceram menos bebés do que a ONU previa. A segunda vista mostra o mesmo para 2024." },
    summary: s,
  }, rawFiles("nascimentos-onu-nacionais"));
}

// Números citados no texto
{
  const T = SUMMARY.temp, V = SUMMARY.voos, E = SUMMARY.vida, N = SUMMARY.nasc;
  assert(T.contiguous && T.n === 1043 && T.first === "1940-1" && T.last === "2026-11", "Temperatura: série mensal contínua de jan. 1940 a nov. 2026 (1 043 meses)");
  assert(T.lastA === 1.16 && T.lastT === 14.53 && T.prevMax === 0.93 && T.prevMaxM === "2023-09" && T.gap === 0.23 && T.above1 === 1, "Nov. 2026: 14,53 °C, +1,16 °C face a 1991–2020; único mês acima de 1 °C; recorde anterior 0,93 °C (set. 2023), +0,23");
  assert(T.nov2 === "2023:0.85" && T.novGap === 0.3 && T.oct26 === 0.9 && T.jump === 0.25, "Novembro anterior mais quente: 2023 (0,85 °C), +0,30; outubro de 2026 0,90 °C");
  assert(T.ytd26 === 0.69 && T.ytd24 === 0.72 && T.ytdRank26 === 2 && T.annTop.startsWith("2024:"), "Janeiro a novembro: 2026 com 0,69 °C, 2.º depois de 2024 (0,72 °C)");
  assert(V.maxDiff === 0 && V.flags === "", "Voos: variações face a 2019 recalculadas iguais às publicadas pelo Eurostat (PCH_SM_19), sem marcas");
  assert(V.eu.nov === -3.5 && V.eu.ytd === -0.9 && V.pt.nov === 14.3 && V.pt.ytd === 15 && V.de.ytd === -17.6 && V.de.nov === -19.2 && V.se.ytd === -27.7 && V.se.nov === -30, "UE -3,5% (nov.) e -0,9% (jan.–nov.); Portugal +14,3% e +15,0%; Alemanha -19,2% e -17,6%; Suécia -30,0% e -27,7%");
  assert(V.belowYtd === 15 && V.belowNov === 15 && V.ptRankYtd === 8 && V.ptRankNov === 6 && V.es.ytd === 16.6 && V.el.ytd === 27.3 && V.fr.ytd === -5.3 && V.at.ytd === -14.6 && V.lv.ytd === -26.7, "15 de 27 países abaixo de 2019; Portugal 8.º (jan.–nov.) e 6.º (nov.); Espanha +16,6%, Grécia +27,3%, França -5,3%, Áustria -14,6%, Letónia -26,7%");
  assert(V.de.y19 === 1766169 && V.de.y26 === 1454911 && V.pt.y19 === 367675 && V.pt.y26 === 422956 && V.euYtd26vs25 === 1.4 && V.ptYtd26vs25 === 1, "Alemanha 1 766 169 → 1 454 911 voos; Portugal 367 675 → 422 956; face a 2025: UE +1,4%, Portugal +1,0%");
  assert(E.pt00 === 76.8 && E.de00 === 78.3 && E.gap00 === -1.5 && E.pt24 === 82.8 && E.de24 === 81.2 && E.gap24 === 1.6 && E.eu24 === 81.5 && E.es24 === 84, "Esperança de vida: Portugal 76,8 → 82,8; Alemanha 78,3 → 81,2; diferença -1,5 → +1,6; UE 81,5; Espanha 84,0");
  assert(E.cross === 2011 && E.de19 === 81.2 && E.deGain1924 === 0 && E.ptGain1924 === 0.8 && E.ptGain === 6 && E.deGain === 2.9 && E.ptRank24 === 9 && E.deRank24 === 17 && E.n24 === 27, "Portugal passa a Alemanha em 2011; Alemanha igual a 2019; Portugal +0,8 desde 2019, +6,0 desde 2000 (Alemanha +2,9); 9.º e 17.º de 27");
  { const R = JSON.parse(fs.readFileSync(path.join(OUT, "esperanca-vida-portugal-alemanha-2000-2024", "data.json"), "utf8")).rows;
    assert(R.filter((r) => r.x >= 2013).every((r) => r.pt > r.de) && R.find((r) => r.x === 2012).pt < R.find((r) => r.x === 2012).de, "Portugal acima da Alemanha em todos os anos desde 2013 (2012: 80,6 contra 80,7)"); }
  assert(N.relMax === 0 && N.n === 63 && N.nBelow === 49 && N.nEur === 32 && N.nEurBelow === 21, "Nascimentos 2025: 63 países, 49 abaixo da projeção da ONU; 32 europeus, 21 abaixo; diferenças recalculadas iguais às da OWID");
  assert(N.pt.n === 87764 && N.pt.u === 85660 && N.pt.rel === 2.5 && N.ro === -24.8 && N.pl === -19.9 && N.lt === -22.2 && N.de === -7.6 && N.it === -7 && N.es === -2.5, "Portugal 87 764 contra 85 660 (+2,5%); Roménia -24,8%, Polónia -19,9%, Lituânia -22,2%, Alemanha -7,6%, Itália -7,0%, Espanha -2,5%");
  assert(N.eurRel === -6.5 && N.allRel === -10.1 && N.eurU - N.eurN === 301278, "Europa (32 países): -6,5% (301 278 bebés a menos); 63 países: -10,1%");
  assert(N.n23 === 76 && N.below23 === 58, "Em 2023 (ano ainda estimado pela ONU), 58 de 76 países já tinham menos nascimentos registados do que a estimativa");
}
