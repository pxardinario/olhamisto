// Transformação reprodutível dos dados brutos da edição de 2026-12-09.
// Uso: node tools/prepare-2026-12-09.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: columns, lines, dumbbell — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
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
const r3 = (x) => Math.round(x * 1000) / 1000;
const sum = (a) => a.reduce((p, q) => p + q, 0);
const SUMMARY = {};

// 1. El Niño: pico de cada episódio desde 1950 no índice clássico (ONI) e no relativo (RONI) — NOAA CPC
{
  const load = (f) => fs.readFileSync(path.join(RAW, "el-nino-oni", f), "utf8").trim().split(/\r?\n/).slice(1).map((l) => l.trim().split(/\s+/)).map((r) => ({ s: r[0], y: +r[1], v: +r.at(-1) }));
  const O = load("noaa_cpc_oni.ascii_2026-12-09.txt"), R = load("noaa_cpc_RONI.ascii_2026-12-09.txt");
  assert(O.length === R.length && O.every((o, i) => o.s === R[i].s && o.y === R[i].y), "ONI e RONI com as mesmas estações (922)");
  assert(O[0].s === "DJF" && O[0].y === 1950 && O.at(-1).s === "SON" && O.at(-1).y === 2026, "séries de DJF 1950 a SON 2026");
  // episódio de El Niño (definição do CPC): ONI ≥ +0,5 °C em pelo menos cinco estações trimestrais seguidas
  const eps = []; let cur = [];
  O.forEach((o, i) => { if (Math.round(o.v * 10) / 10 >= 0.5) cur.push(i); // como na tabela da NOAA: valores arredondados às décimas
    else { if (cur.length >= 5) eps.push(cur); cur = []; } });
  if (cur.length >= 5) eps.push(cur);
  const rows = eps.map((e) => {
    const a = O[e[0]], b = O[e.at(-1)];
    const oni = Math.max(...e.map((i) => O[i].v)), roni = Math.max(...e.map((i) => R[i].v));
    const yEnd = b.y !== a.y ? `–${String(b.y).slice(2)}` : "";
    return { cat: `${a.y}${yEnd}`, start: a.y, oni, roni, ep: `${a.s} ${a.y} – ${b.s} ${b.y}${b.y === 2026 && b.s === "SON" ? " (em curso)" : ""}`, alt: a.y === 2026 || undefined };
  });
  const byO = [...rows].sort((p, q) => q.oni - p.oni), byR = [...rows].sort((p, q) => q.roni - p.roni);
  const s = { n: rows.length, last: rows.at(-1).cat, oni26: rows.at(-1).oni, roni26: rows.at(-1).roni, oniTop: byO.slice(0, 4).map((r) => `${r.cat}:${r.oni}`).join(","), roniTop: byR.slice(0, 5).map((r) => `${r.cat}:${r.roni}`).join(","),
    rankR26: byR.findIndex((r) => r.start === 2026) + 1, oni2023: rows.find((r) => r.start === 2023).oni, roni2023: rows.find((r) => r.start === 2023).roni };
  console.log("ENSO", JSON.stringify(s));
  SUMMARY.enso = s;
  const common = { unit: " °C", decimals: 2, marginLeft: [34, 44], valueLabels: false, labelEvery: 3, labelEveryNarrow: 4, tipExtra: [{ key: "ep", label: "Episódio", suffix: "" }], yMax: 3 };
  write("el-nino-picos-oni-roni-1950-2026", {
    rows: rows.map(({ start, ...r }) => r),
    views: [
      { id: "oni", label: "Índice clássico (ONI)", yLabel: "Pico do El Niño: anomalia da temperatura do mar na região Niño 3.4 (°C)", ...common,
        series: [{ key: "oni", label: "Pico do índice clássico (ONI)", color: "--accent-2", altColor: "--accent-3", altLabel: "2026 (episódio em curso)" }],
        notes: [{ cat: "2026", text: "2026: 2,73 °C, o maior pico", short: "2026: 2,73" }] },
      { id: "roni", label: "Índice relativo (RONI, oficial)", yLabel: "Pico do El Niño: anomalia relativa (Niño 3.4 menos a média dos trópicos) (°C)", ...common,
        series: [{ key: "roni", label: "Pico do índice relativo (RONI)", color: "--accent-2", altColor: "--accent-3", altLabel: "2026 (episódio em curso)" }],
        notes: [{ cat: "2026", text: "2026: 2,15 °C, 4.º maior pico até agora", short: "2026: 2,15" }] },
    ],
    summary: s,
  }, rawFiles("el-nino-oni"));
}

// 2. Vulnerabilidades informáticas publicadas (CVE) e usadas em ataques (KEV da CISA), mensal, 2024 – nov. 2026 (via catálogo da OWID)
{
  const cve = parseCSV(fs.readFileSync(path.join(RAW, "vulnerabilidades-cve", "owid_catalog_cve_records.csv"), "utf8")).map((r) => ({ m: r.date.slice(0, 7), v: +r.published_cves }));
  const kev = parseCSV(fs.readFileSync(path.join(RAW, "vulnerabilidades-cve", "owid_catalog_known_exploited_vulnerabilities.csv"), "utf8")).map((r) => ({ m: r.date.slice(0, 7), v: +r.vulnerabilities_added }));
  assert(cve.at(-1).m === "2026-11" && kev.at(-1).m === "2026-11" && kev[0].m === "2023-01", "CVE e KEV até novembro de 2026; KEV desde janeiro de 2023");
  const sumY = (a, y, upTo = 12) => sum(a.filter((r) => r.m.startsWith(y) && +r.m.slice(5) <= upTo).map((r) => r.v));
  const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  const rows = cve.filter((r) => r.m >= "2024-01").map((r) => ({ cat: `${MES[+r.m.slice(5) - 1]} ${r.m.slice(2, 4)}`, cve: r.v, kev: kev.find((k) => k.m === r.m).v }));
  const s = { cve26: sumY(cve, "2026"), cve25jn: sumY(cve, "2025", 11), cve25: sumY(cve, "2025"), cve24: sumY(cve, "2024"), cve23: sumY(cve, "2023"), cve20: sumY(cve, "2020"),
    kev26: sumY(kev, "2026"), kev25jn: sumY(kev, "2025", 11), kev25: sumY(kev, "2025"), kev24: sumY(kev, "2024"), kev23: sumY(kev, "2023"),
    nov26: cve.at(-1).v, oct26: cve.at(-2).v, jan26: cve.find((r) => r.m === "2026-01").v, kevNov26: kev.at(-1).v };
  s.ratio = Math.round((s.cve26 / s.cve25jn) * 100) / 100; s.kevChg = r1((s.kev26 / s.kev25jn - 1) * 100); s.avg25 = Math.round(s.cve25 / 12);
  s.kevShare26 = Math.round((s.kev26 / s.cve26) * 1000) / 10; s.kevShare25 = Math.round((s.kev25jn / s.cve25jn) * 1000) / 10; s.novVsAvg = r1(s.nov26 / (s.cve25 / 12));
  s.maxMonth = cve.reduce((p, q) => (q.v > p.v ? q : p)).m;
  console.log("CVE", JSON.stringify(s));
  SUMMARY.cve = s;
  write("vulnerabilidades-cve-kev-2024-2026", {
    rows,
    views: [
      { id: "cve", label: "Publicadas (lista CVE)", yLabel: "Vulnerabilidades informáticas publicadas por mês na lista CVE (número)", unit: "", decimals: 0, marginLeft: [44, 52], labelEvery: 6, labelEveryNarrow: 12, valueLabels: false,
        series: [{ key: "cve", label: "Vulnerabilidades publicadas", color: "--accent-2" }], notes: [{ cat: "nov. 26", text: "Novembro: 17 241", short: "nov.: 17 241" }] },
      { id: "kev", label: "Usadas em ataques (catálogo KEV)", yLabel: "Vulnerabilidades acrescentadas por mês à lista das usadas em ataques, da CISA (número)", unit: "", decimals: 0, marginLeft: [44, 52], labelEvery: 6, labelEveryNarrow: 12, valueLabels: false,
        series: [{ key: "kev", label: "Acrescentadas ao catálogo KEV", color: "--ink-3" }], notes: [{ cat: "nov. 26", text: "Novembro: 44", short: "nov.: 44" }] },
    ],
    summary: s,
  }, rawFiles("vulnerabilidades-cve"));
}

// 3. Ogivas nucleares nos arsenais militares, 1945–2026 (Federation of American Scientists, via catálogo da OWID)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "ogivas-nucleares", "owid_catalog_nuclear_weapons_inventories.csv"), "utf8")).map((r) => ({ c: r.country, y: +r.year, v: +r.number_of_warheads }));
  const C = ["United States", "Russia", "China", "France", "United Kingdom", "India", "Pakistan", "Israel", "North Korea", "South Africa"];
  assert(new Set(all.map((r) => r.c)).size === 11 && C.every((c) => all.some((r) => r.c === c)), "10 países e o agregado mundial da OWID");
  const G = (c, y) => all.find((r) => r.c === c && r.y === y)?.v ?? 0;
  const years = [...new Set(all.map((r) => r.y))].sort((a, b) => a - b);
  assert(years[0] === 1945 && years.at(-1) === 2026 && years.length === 82, "anos 1945–2026");
  const mil = (y) => sum(C.map((c) => G(c, y)));
  const nz = (v) => (v > 0 ? v : null); // a escala logarítmica não representa zero: anos sem ogivas ficam em branco
  const others = (y) => sum(["France", "United Kingdom", "India", "Pakistan", "Israel", "North Korea"].map((c) => G(c, y)));
  const rows = years.map((y) => ({ x: y, tot: mil(y), us: nz(G("United States", y)), ru: nz(G("Russia", y)), cn: nz(G("China", y)), ot: nz(others(y)) }));
  const milMin = rows.filter((r) => r.x >= 1990).reduce((p, q) => (q.tot < p.tot ? q : p));
  const milMax = rows.reduce((p, q) => (q.tot > p.tot ? q : p));
  const s = { tot26: mil(2026), tot17: mil(2017), totMinYear: milMin.x, totMin: milMin.tot, totMax: milMax.tot, totMaxYear: milMax.x, cn17: G("China", 2017), cn20: G("China", 2020), cn26: G("China", 2026),
    us26: G("United States", 2026), ru26: G("Russia", 2026), us17: G("United States", 2017), ru17: G("Russia", 2017), in17: G("India", 2017), in26: G("India", 2026), kp17: G("North Korea", 2017), kp26: G("North Korea", 2026), pk17: G("Pakistan", 2017), pk26: G("Pakistan", 2026),
    world26: G("World", 2026), cn1964: G("China", 1964) };
  s.rise = s.tot26 - s.tot17; s.cnRise = s.cn26 - s.cn17; s.cnMult = Math.round((s.cn26 / s.cn17) * 10) / 10; s.drop = r1((1 - s.tot26 / s.totMax) * 100); s.usRuShare26 = r1(((s.us26 + s.ru26) / s.tot26) * 100);
  console.log("NUC", JSON.stringify(s));
  SUMMARY.nuc = s;
  write("ogivas-nucleares-arsenais-1945-2026", {
    rows,
    config: { x: { min: 1945, max: 2026, ticks: [1945, 1955, 1965, 1975, 1985, 1995, 2005, 2015, 2026], tableLabel: "Ano" },
      y: { label: "Ogivas nucleares nos arsenais militares (número)", suffix: "", decimals: 0, logDefault: true, logMin: 1, logMax: 100000, logTicks: [1, 10, 100, 1000, 10000], linMin: 0, linMax: 70000, linTicks: [0, 10000, 20000, 30000, 40000, 50000, 60000, 70000] },
      scaleToggle: true, dots: false, gaps: true, labelMargin: [70, 118],
      series: [
        { key: "tot", label: "Total", short: "Total", color: "--ink", width: 2.2 },
        { key: "ru", label: "Rússia (URSS)", short: "Rús.", color: "--accent-3", width: 1.8 },
        { key: "us", label: "EUA", short: "EUA", color: "--accent-4", width: 1.8 },
        { key: "cn", label: "China", short: "China", color: "--accent-2", width: 2.8 },
        { key: "ot", label: "Outros seis", short: "Outros", color: "--ink-3", width: 1.4, dash: true },
      ],
      annotations: [{ x: 2017, key: "cn", text: "2017: 270", short: "270", dx: -6, dy: -8, anchor: "end", logOnly: true }],
      howToRead: "Cada linha mostra as ogivas nucleares atribuídas às forças militares, estimadas pela Federation of American Scientists; não inclui as ogivas retiradas à espera de desmantelamento. Na escala logarítmica, que abre por omissão, cada degrau do eixo vale dez vezes o anterior, para que se veja o crescimento dos arsenais pequenos; os anos sem ogivas ficam em branco. «Outros seis»: França, Reino Unido, Índia, Paquistão, Israel e Coreia do Norte." },
    summary: s,
  }, rawFiles("ogivas-nucleares"));
}

// 4. Rendimento mediano das pessoas com 65 ou mais anos face às menores de 65 (Eurostat ilc_pnp2), 1995–2025
{
  const J = jsonstat(path.join(RAW, "rendimento-65-mais", "eurostat_ilc_pnp2_2026-12-09.json"));
  const has = (t) => J.d.dimension.time.category.index[String(t)] !== undefined;
  const G = (geo, t) => (has(t) ? J.get({ statinfo: "R_MED_I", age: "Y_GE65", sex: "T", geo, time: String(t) }) : null);
  const F = (geo, t) => has(t) && J.flag({ statinfo: "R_MED_I", age: "Y_GE65", sex: "T", geo, time: String(t) });
  const rows = []; for (let y = 1995; y <= 2025; y++) rows.push({ x: y, pt: G("PT", y), es: G("ES", y), eu: G("EU27_2020", y) });
  const geos = Object.keys(J.d.dimension.geo.category.index).filter((g) => EU27.includes(g));
  const v25 = geos.map((g) => ({ g, v: G(g, 2025) })).filter((q) => q.v != null).sort((p, q) => q.v - p.v);
  const s = { pt95: G("PT", 1995), pt25: G("PT", 2025), pt22: G("PT", 2022), pt23: G("PT", 2023), pt24: G("PT", 2024), pt13: G("PT", 2013), es95: G("ES", 1995), es06: G("ES", 2006), es25: G("ES", 2025), eu25: G("EU27_2020", 2025), eu15: G("EU27_2020", 2015),
    esMin: Math.min(...rows.filter((r) => r.es != null).map((r) => r.es)), ptMax: Math.max(...rows.filter((r) => r.pt != null).map((r) => r.pt)), ptMaxYear: rows.find((r) => r.pt === Math.max(...rows.filter((q) => q.pt != null).map((q) => q.pt))).x,
    esFirst1: rows.find((r) => r.es >= 1).x, n25: v25.length, ptRank25: v25.findIndex((q) => q.g === "PT") + 1, above1: v25.filter((q) => q.v >= 1).map((q) => q.g).join(","), top25: v25.slice(0, 3).map((q) => `${q.g}:${q.v}`).join(","), bottom25: v25.slice(-3).map((q) => `${q.g}:${q.v}`).join(","),
    flagPT04: F("PT", 2004), flagES08: F("ES", 2008), flagES04: F("ES", 2004), missPT: rows.filter((r) => r.pt == null).map((r) => r.x).join(","), updated: J.updated };
  console.log("RMI", JSON.stringify(s));
  SUMMARY.rmi = s;
  write("rendimento-mais-velhos-portugal-espanha-1995-2025", {
    rows,
    config: { x: { min: 1995, max: 2025, ticks: [1995, 2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Ano do inquérito" },
      y: { label: "Rendimento mediano dos 65+ face aos menores de 65 (rácio)", suffix: "", decimals: 2, logDefault: false, linMin: 0.6, linMax: 1.1, linTicks: [0.6, 0.7, 0.8, 0.9, 1.0, 1.1] },
      scaleToggle: false, dots: true, gaps: true, labelMargin: [64, 96],
      refLine: { value: 1, label: "1,00 = mesmo rendimento mediano", short: "1,00 = igual", at: 2000 },
      series: [
        { key: "pt", label: "Portugal", short: "PT", color: "--accent", width: 2.6 },
        { key: "es", label: "Espanha", short: "ES", color: "--accent-2", width: 2 },
        { key: "eu", label: "UE", short: "UE", color: "--ink-3", width: 1.6, dash: true },
      ],
      shade: [{ from: 2002, to: 2003, label: "Mudança de inquérito", short: "Inquérito novo", top: true }],
      howToRead: "Cada ponto divide o rendimento disponível mediano (por adulto equivalente) das pessoas com 65 ou mais anos pelo das pessoas com menos de 65. Acima de 1,00, os mais velhos têm rendimento mediano maior do que os mais novos. Até 2001, os dados vêm do Painel Europeu de Agregados Domésticos; desde 2004, do EU-SILC: há uma quebra de série. Não há dados de 2002 nem de 2003. O eixo começa em 0,6." },
    summary: s,
  }, rawFiles("rendimento-65-mais"));
}

// Números citados no texto
{
  const E = SUMMARY.enso, V = SUMMARY.cve, N = SUMMARY.nuc, M = SUMMARY.rmi;
  console.log("--- verificações dos números citados ---");
  assert(E.n === 25 && E.oni26 === 2.73 && E.roni26 === 2.15 && E.rankR26 === 4 && E.oniTop.startsWith("2026:2.73,2014–16:2.59,"), "El Niño: ONI 2,73 (maior pico, acima de 2,59 em 2014–16); RONI 2,15 (4.º)");
  assert(E.roniTop.startsWith("1982–83:2.4,1997–98:2.28,2014–16:2.25,2026:2.15") && E.oni2023 === 1.99 && E.roni2023 === 1.42, "RONI: 2,40 (1982–83), 2,28 (1997–98), 2,25 (2014–16); 2023: 1,99 contra 1,42");
  assert(V.cve26 === 107077 && V.cve25jn === 42657 && V.ratio === 2.51 && V.nov26 === 17241 && V.novVsAvg === 4.3 && V.maxMonth === "2026-11", "CVE: 107 077 contra 42 657 (2,51 vezes); novembro 17 241, máximo, 4,3 vezes a média mensal de 2025");
  assert(V.kev26 === 326 && V.kev25jn === 225 && V.kevChg === 44.9 && V.kevNov26 === 44 && V.kevShare26 === 0.3 && V.kevShare25 === 0.5, "KEV: 326 contra 225 (+44,9%); novembro 44; 0,3% contra 0,5%");
  assert(N.tot26 === 9745 && N.tot17 === 9272 && N.totMinYear === 2017 && N.rise === 473 && N.cn17 === 270 && N.cn26 === 620 && N.cnRise === 350, "Ogivas: 9 745 em 2026, mais 473 do que em 2017 (mínimo); China 270 → 620 (+350)");
  assert(N.totMax === 64452 && N.totMaxYear === 1986 && N.drop === 84.9 && N.usRuShare26 === 83.1 && N.in17 === 130 && N.in26 === 190 && N.pk17 === 140 && N.pk26 === 170 && N.kp17 === 5 && N.kp26 === 60, "Máximo 64 452 (1986), menos 84,9%; EUA+Rússia 83,1%; Índia, Paquistão e Coreia do Norte a subir");
  assert(M.pt95 === 0.71 && M.pt25 === 0.91 && M.eu25 === 0.91 && M.es06 === 0.75 && M.esMin === 0.75 && M.es25 === 1.06 && M.esFirst1 === 2013, "Rácio 65+: Portugal 0,71 → 0,91 (= UE); Espanha mínimo 0,75 em 2006, 1,00 em 2013, 1,06 em 2025");
  assert(M.top25 === "LU:1.12,ES:1.06,IT:1" && M.above1 === "LU,ES,IT" && M.pt24 === 0.87 && M.flagPT04 === "b" && M.missPT === "2002,2003", "Só Luxemburgo (1,12), Espanha e Itália (1,00) em 1 ou acima; Portugal 0,87 em 2024; quebra em 2004");
  { const R = JSON.parse(fs.readFileSync(path.join(OUT, "rendimento-mais-velhos-portugal-espanha-1995-2025", "data.json"), "utf8")).rows, g = (y, k) => R.find((q) => q.x === y)[k];
    assert(g(2008, "es") === 0.83 && g(2014, "es") === 1.03 && g(2009, "pt") === 0.85 && g(2013, "pt") === 0.94, "Espanha 0,83 (2008) → 1,03 (2014); Portugal 0,85 (2009) → 0,94 (2013)"); }
  { const R = JSON.parse(fs.readFileSync(path.join(OUT, "rendimento-mais-velhos-portugal-espanha-1995-2025", "data.json"), "utf8")).rows;
    assert(R.find((q) => q.x === 2010).pt === 0.82 && R.find((q) => q.x === 2018).eu === null, "Portugal 0,82 em 2010; UE sem valor em 2018"); }
  { const R = JSON.parse(fs.readFileSync(path.join(OUT, "ogivas-nucleares-arsenais-1945-2026", "data.json"), "utf8")).rows;
    const low = R.filter((q) => q.x < 2017 && q.tot <= 9272).map((q) => q.x).at(-1);
    assert(low === 1958 && R.find((q) => q.x === 1958).tot === 8268, "2017: valor mais baixo desde 1958 (8 268)"); }
  assert(M.pt22 === 0.96 && M.ptMax === 0.96 && M.ptMaxYear === 2022, "Portugal: máximo 0,96 em 2022");
}
