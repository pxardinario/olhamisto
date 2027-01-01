// Transformação reprodutível dos dados brutos da edição de 2027-01-01.
// Uso: node tools/prepare-2027-01-01.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: columns, lines — ver assets/js/charts.js. A Chave do Dia usa raw/chave-senhoriagem/.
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
  for (const f of rawFiles) {
    if (typeof f === "string") fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
    else fs.writeFileSync(path.join(dir, "raw", f.name), f.content);
  }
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


const bp = (dir, id) => {
  const d = JSON.parse(fs.readFileSync(path.join(RAW, dir, `bpstat_${id}.json`), "utf8"));
  const dates = d.dimension.reference_date.category.index;
  const out = {};
  dates.forEach((dt, i) => { if (d.value[i] != null) out[dt] = d.value[i]; });
  return out;
};

// 1. Lançamentos orbitais por ano, GCAT (J. McDowell), CC BY
{
  const dir = "lancamentos-gcat", id = "lancamentos-orbitais-2026-china-spacex";
  const L = fs.readFileSync(path.join(RAW, dir, "gcat_launch_2026-12-31.tsv"), "utf8").split("\n");
  const head = L[0].replace(/^#/, "").split("\t").map((h) => h.trim());
  const ix = Object.fromEntries(head.map((h, i) => [h, i]));
  const updated = L.find((l) => l.startsWith("# Updated")).replace("# Updated", "").trim();
  const recs = L.filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
  const orgs = {};
  for (const l of fs.readFileSync(path.join(RAW, dir, "gcat_orgs_2026-12-31.tsv"), "utf8").split("\n")) { if (!l || l.startsWith("#")) continue; const r = l.split("\t"); orgs[r[0].trim()] = r[2].trim(); }
  // lançamento orbital: LaunchCode começa por O; excluem-se OE (explosão na rampa, sem lançamento), OA (aborto na rampa) e OZ (não é lançamento)
  const orb = recs.filter((r) => { const c = r[ix.LaunchCode].trim(); return c[0] === "O" && !"EAZ".includes(c[1]); });
  const yearOf = (r) => Number(r[ix.Launch_Date].trim().slice(0, 4));
  const agency = (r) => r[ix.Agency].trim();
  const state = (r) => orgs[agency(r).split("/")[0].replace(/\?$/, "")] || "?"; // «KVR?» (atribuição incerta no GCAT) cruza-se como KVR
  const group = (r) => (agency(r) === "SPX" ? "spx" : state(r) === "US" ? "us" : state(r) === "CN" ? "cn" : ["SU", "RU"].includes(state(r)) ? "ru" : "other");
  const rows = [];
  for (let y = 1957; y <= 2026; y++) {
    const ry = orb.filter((r) => yearOf(r) === y);
    const row = { cat: String(y), spx: 0, us: 0, cn: 0, ru: 0, other: 0 };
    for (const r of ry) row[group(r)]++;
    row.total = ry.length; row.fail = ry.filter((r) => r[ix.LaunchCode].trim()[1] === "F").length;
    row.noSpx = row.total - row.spx;
    rows.push(row);
  }
  const g = (y) => rows.find((q) => q.cat === String(y));
  const last2026 = orb.filter((r) => yearOf(r) === 2026).map((r) => r[ix.Launch_Date].trim()).sort((a, b) => new Date(a.slice(0, 11)) - new Date(b.slice(0, 11))).at(-1);
  const preMax = [...rows].filter((q) => +q.cat < 2020).sort((a, b) => b.total - a.total)[0];
  const lastDrop = [...rows].filter((q) => +q.cat < 2026 && q.total < g(+q.cat - 1)?.total).at(-1);
  const cnMaxPrev = Math.max(...rows.filter((q) => +q.cat < 2026).map((q) => q.cn));
  const lv = (y, re) => orb.filter((r) => yearOf(r) === y && re.test(r[ix.LV_Type].trim())).length;
  const s = {
    updated, last2026, t2026: g(2026).total, t2025: g(2025).total, t2024: g(2024).total, t2019: g(2019).total, t2020: g(2020).total, t2018: g(2018).total,
    spx2026: g(2026).spx, spx2025: g(2025).spx, spx2019: g(2019).spx, cn2026: g(2026).cn, cn2025: g(2025).cn, cnMaxPrev, us2026: g(2026).us + g(2026).spx, us2025: g(2025).us + g(2025).spx,
    ru2026: g(2026).ru, ru2025: g(2025).ru, other2026: g(2026).other, other2025: g(2025).other, noSpx2026: g(2026).noSpx, noSpx2025: g(2025).noSpx,
    preMax: preMax.total, preMaxYear: preMax.cat, lastDropYear: lastDrop.cat, fail2026: g(2026).fail,
    f9_2026: lv(2026, /^Falcon 9/), fh2026: lv(2026, /^Falcon Heavy/), ship2026: lv(2026, /^Starship/), f9_2025: lv(2025, /^Falcon 9/),
    spxShare2026: r1((g(2026).spx / g(2026).total) * 100), spxShare2025: r1((g(2025).spx / g(2025).total) * 100),
    ru1976: g(1976).ru, t1976: g(1976).total,
  };
  const data = {
    rows,
    views: [
      { id: "quem", label: "Por lançador", yLabel: "Lançamentos orbitais por ano, por país ou empresa que lança (número)", unit: "", decimals: 0, marginLeft: [34, 44], labelEvery: 7, labelEveryNarrow: 14,
        series: [{ key: "other", label: "Resto do mundo", color: "--muted" }, { key: "ru", label: "URSS/Rússia", color: "--accent-4" }, { key: "us", label: "EUA sem a SpaceX", color: "--ink-3" }, { key: "cn", label: "China", color: "--accent-3" }, { key: "spx", label: "SpaceX", color: "--accent-2" }],
        tipExtra: [{ key: "total", label: "Total", suffix: "" }],
        notes: [{ cat: "1982", text: "1976 e 1982: 129, máximo antes de 2020", short: "1982: 129" }, { cat: "2025", text: "2025: 324 · 2026: 308", short: "324 → 308" }] },
      { id: "semspx", label: "SpaceX e o resto", yLabel: "Lançamentos orbitais por ano, SpaceX e todos os outros (número)", unit: "", decimals: 0, marginLeft: [34, 44], labelEvery: 7, labelEveryNarrow: 14,
        series: [{ key: "noSpx", label: "Todos os outros", color: "--ink-3" }, { key: "spx", label: "SpaceX", color: "--accent-2" }],
        tipExtra: [{ key: "total", label: "Total", suffix: "" }],
        notes: [{ cat: "2026", text: "Sem a SpaceX: 157 → 168", short: "157 → 168" }] },
    ],
    howToRead: "Cada coluna soma as tentativas de lançamento para órbita de um ano, com êxito ou falhadas, repartidas pelo país da organização que lança (a SpaceX à parte). Os lançamentos da Rocket Lab a partir da Nova Zelândia contam no resto do mundo; os feitos a partir dos EUA contam nos EUA. 2026: até 31 de dezembro (catálogo atualizado às 20h16 UTC).",
    summary: s,
  };
  const cols = ["Launch_Tag", "Launch_Date", "LV_Type", "Agency", "LaunchCode"];
  const extract = [`# Updated ${updated}`, "# Extrato do GCAT launch.tsv: só lançamentos com LaunchCode a começar por O (exceto OE, OA, OZ), colunas Launch_Tag, Launch_Date, LV_Type, Agency, LaunchCode, sem outras alterações.", cols.join("\t"), ...orb.map((r) => cols.map((c) => r[ix[c]]).join("\t"))].join("\n") + "\n";
  write(id, data, [path.join(RAW, dir, "FONTE.md"), path.join(RAW, dir, "gcat_orgs_2026-12-31.tsv"), path.join(RAW, dir, "gcat_lcols_excerto.txt"), { name: "gcat_launch_orbitais_2026-12-31.tsv", content: extract }]);
  console.log("LANC", JSON.stringify(s));
  assert(s.noSpx2026 === Math.max(...rows.map((q) => q.noSpx)), "lanc: sem a SpaceX, 2026 é o ano com mais lançamentos");
  assert(s.ship2026 === 5 && s.f9_2025 === 162, "lanc: 5 voos do Starship contados como orbitais em 2026; 162 Falcon 9 em 2025");
  assert(g(1982).total === 129 && g(1982).ru === 108 && rows.filter((q) => +q.cat < 2020 && q.total === 129).length === 2, "lanc: 1976 e 1982 com 129 lançamentos; a URSS fez 108 em 1982");
  assert(!orb.some((r) => /\?/.test(agency(r)) && state(r) === "?"), "lanc: todas as agências com «?» cruzadas com orgs.tsv");
  assert(r1(s.t2026 / s.preMax) === 2.4, "lanc: 2026 teve 2,4 vezes os lançamentos de 1976");
  assert(s.updated.startsWith("2026 Dec 31") && s.last2026.startsWith("2026 Dec 28"), "lanc: catálogo atualizado a 31-12-2026; último lançamento orbital de 2026 a 28-12");
  assert(s.t2026 === 308 && s.t2025 === 324 && s.t2024 === 255, "lanc: 308 lançamentos orbitais em 2026, 324 em 2025, 255 em 2024");
  assert(s.lastDropYear === "2019" && s.t2019 === 101 && s.t2018 === 107, "lanc: a última descida anual antes de 2026 foi em 2019 (107 → 101)");
  assert(s.spx2026 === 140 && s.spx2025 === 167 && s.f9_2026 === 133, "lanc: SpaceX 140 em 2026 (133 Falcon 9) contra 167 em 2025");
  assert(s.spxShare2025 === 51.5 && s.spxShare2026 === 45.5, "lanc: a SpaceX fez 51,5% dos lançamentos em 2025 e 45,5% em 2026");
  assert(s.noSpx2025 === 157 && s.noSpx2026 === 168, "lanc: sem a SpaceX, 157 em 2025 e 168 em 2026");
  assert(s.cn2026 === 99 && s.cn2025 === 91 && s.cnMaxPrev === 91, "lanc: China 99 em 2026, recorde (anterior 91 em 2025)");
  assert(s.ru2026 === 19 && s.ru1976 === 99 && s.preMax === 129 && s.preMaxYear === "1976", "lanc: Rússia 19 em 2026; em 1976 a URSS fez 99 de 129, o máximo anual antes de 2020");
  assert(s.fail2026 === 8, "lanc: 8 lançamentos falhados em 2026");
  assert(rows.every((q) => q.spx + q.us + q.cn + q.ru + q.other === q.total), "lanc: as categorias somam o total em todos os anos");
  console.log("LANC rows", JSON.stringify(rows.slice(-10)));
}

// 2. Transferências imediatas e tradicionais no SICOI (BPstat)
{
  const dir = "transferencias-imediatas", id = "transferencias-imediatas-portugal-2018-2026";
  const qi = bp(dir, 12699120), qt = bp(dir, 12500693), vi = bp(dir, 12699121), vt = bp(dir, 12500694), ai = bp(dir, 12699126), at = bp(dir, 12500486);
  const dates = Object.keys(qt).filter((d) => d >= "2018-09-30").sort();
  const rows = dates.map((d) => {
    const y = +d.slice(0, 4), m = +d.slice(5, 7);
    const iq = qi[d] ?? null, tq = qt[d], iv = vi[d] ?? null, tv = vt[d];
    return { x: r2(y + (m - 0.5) / 12), label: `${MESES[m - 1]} de ${y}`, date: d, inst: iq == null ? null : r1(iq / 1000), trad: r1(tq / 1000),
      instV: iv == null ? null : r1(iv / 1000), tradV: r1(tv / 1000), share: iq == null ? null : r1((iq / (iq + tq)) * 100), shareV: iv == null ? null : r1((iv / (iv + tv)) * 100) };
  });
  const R = (d) => rows.find((q) => q.date === d);
  const cross = rows.find((q) => q.inst != null && q.inst > q.trad);
  const lastD = dates.at(-1);
  const s = {
    first: dates[0], last: lastD, instDec24: qi["2024-12-31"], tradDec24: qt["2024-12-31"], instLast: qi[lastD], tradLast: qt[lastD], shareLast: R(lastD).share, shareVLast: R(lastD).shareV,
    shareDec24: R("2024-12-31").share, cross: cross.date, instCross: qi[cross.date], tradCross: qt[cross.date],
    ann2024i: ai["2024-12-31"], ann2025i: ai["2025-12-31"], ann2024t: at["2024-12-31"], ann2025t: at["2025-12-31"],
    instVLast: vi[lastD], tradVLast: vt[lastD],
    avgInstLast: Math.round((vi[lastD] / qi[lastD]) * 1000), avgTradLast: Math.round((vt[lastD] / qt[lastD]) * 1000),
    tradMax: Math.max(...dates.map((d) => qt[d])), tradMaxDate: dates.find((d) => qt[d] === Math.max(...dates.map((q) => qt[q]))),
    instSep25: qi["2025-09-30"], instOct25: qi["2025-10-31"],
    jan11_2026i: [1,2,3,4,5,6,7,8,9,10,11].reduce((a, m) => a + qi[dates.find((d) => d.startsWith(`2026-${String(m).padStart(2, "0")}`))], 0),
    jan11_2026t: [1,2,3,4,5,6,7,8,9,10,11].reduce((a, m) => a + qt[dates.find((d) => d.startsWith(`2026-${String(m).padStart(2, "0")}`))], 0),
    jan11_2025i: [1,2,3,4,5,6,7,8,9,10,11].reduce((a, m) => a + qi[dates.find((d) => d.startsWith(`2025-${String(m).padStart(2, "0")}`))], 0),
    jan11_2025t: [1,2,3,4,5,6,7,8,9,10,11].reduce((a, m) => a + qt[dates.find((d) => d.startsWith(`2025-${String(m).padStart(2, "0")}`))], 0),
  };
  s.ann2025ratio = r1(s.ann2025i / s.ann2024i);
  s.annTot2024 = s.ann2024i + s.ann2024t; s.annTot2025 = s.ann2025i + s.ann2025t; s.annTotRatio = r2(s.annTot2025 / s.annTot2024);
  s.tradChange = r1((s.ann2025t / s.ann2024t - 1) * 100);
  const data = {
    rows,
    config: {
      x: { min: 2018.6, max: 2027, ticks: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Mês" },
      views: [
        { id: "num", label: "Número", y: { label: "Transferências processadas no SICOI por mês (milhões de operações)", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 50, linTicks: [0, 10, 20, 30, 40, 50] },
          series: [{ key: "inst", label: "Imediatas", short: "Imed.", color: "--accent-2", width: 2.6 }, { key: "trad", label: "Tradicionais", short: "Trad.", color: "--ink-3", width: 2 }],
          annotations: [{ x: R("2025-01-31").x, key: "inst", text: "9 jan. 2025: preço igual", short: "Preço igual", anchor: "end", dx: -8, dy: -4 }] },
        { id: "val", label: "Valor", y: { label: "Valor das transferências processadas no SICOI por mês (mil milhões de euros)", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 50, linTicks: [0, 10, 20, 30, 40, 50] },
          series: [{ key: "instV", label: "Imediatas", short: "Imed.", color: "--accent-2", width: 2.6 }, { key: "tradV", label: "Tradicionais", short: "Trad.", color: "--ink-3", width: 2 }], annotations: [] },
      ],
      shade: [{ from: R("2025-01-31").x - 1 / 24, to: 2027, exact: true, label: "Regulamento (UE) 2024/886 em vigor", short: "Regra do preço igual", top: true }],
      dots: false,
      howToRead: "Cada linha é o número (ou o valor) de transferências a crédito SEPA compensadas por mês no SICOI, o sistema de compensação interbancária gerido pelo Banco de Portugal. A faixa marca o período desde 9 de janeiro de 2025, quando os prestadores de serviços de pagamento da zona euro deixaram de poder cobrar mais por uma transferência imediata do que por uma tradicional.",
    },
    summary: s,
  };
  write(id, data, rawFiles(dir));
  console.log("TRF", JSON.stringify(s));
  assert(s.first === "2018-09-30" && s.last === "2026-11-30", "trf: série mensal de setembro de 2018 a novembro de 2026");
  assert(s.instDec24 === 3468 && s.tradDec24 === 20000 && s.shareDec24 === 14.8, "trf: dezembro de 2024, 3,5 milhões de imediatas contra 20,0 milhões de tradicionais (14,8%)");
  assert(s.cross === "2025-03-31" && s.instCross === 19229 && s.tradCross === 15043, "trf: em março de 2025 as imediatas (19,2 milhões) passaram as tradicionais (15,0 milhões)");
  assert(s.instLast === 40931 && s.tradLast === 13452 && s.shareLast === 75.3 && s.shareVLast === 46, "trf: novembro de 2026, 40,9 milhões de imediatas e 13,5 milhões de tradicionais; 75,3% do número e 46,0% do valor");
  assert(s.avgInstLast === 653 && s.avgTradLast === 2328, "trf: valor médio em novembro de 2026, 653 euros (imediata) e 2 328 euros (tradicional)");
  assert(s.ann2024i === 18786 && s.ann2025i === 323800 && s.ann2025ratio === 17.2, "trf: imediatas, 18,8 milhões em 2024 e 323,8 milhões em 2025 (17,2 vezes)");
  assert(s.ann2024t === 223044 && s.ann2025t === 184857 && s.tradChange === -17.1, "trf: tradicionais, 223,0 milhões em 2024 e 184,9 milhões em 2025 (−17,1%)");
  assert(s.annTot2024 === 241830 && s.annTot2025 === 508657 && s.annTotRatio === 2.1, "trf: total de 241,8 milhões em 2024 e 508,7 milhões em 2025 (2,1 vezes)");
  assert(s.tradMax === 20907 && s.tradMaxDate === "2022-10-31", "trf: máximo mensal das tradicionais em outubro de 2022 (20,9 milhões)");
}

// 3. Pessoas que nunca usaram a internet, UE (Eurostat isoc_ci_ifp_iu, I_IUX)
const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia", EU27_2020: "UE" };
{
  const dir = "internet-nunca-usou", id = "internet-nunca-usou-65-74-ue-2016-2026";
  const J = jsonstat(path.join(RAW, dir, "eurostat_isoc_ci_ifp_iu_I_IUX_2026-12-17.json"));
  const EU27 = Object.keys(NAMES).filter((k) => k !== "EU27_2020");
  const v = (g, t, a = "Y65_74") => { const x = J.get({ geo: g, time: String(t), ind_type: a }); return x == null ? null : r1(x); };
  const f = (g, t, a = "Y65_74") => J.flag({ geo: g, time: String(t), ind_type: a });
  const rows = EU27.map((g) => ({ label: NAMES[g], a: v(g, 2016), b: v(g, 2026), highlight: g === "PT" }));
  const byB = [...rows].sort((p, q) => q.b - p.b), byT = EU27.map((g) => ({ g, v: v(g, 2026, "IND_TOTAL") })).sort((p, q) => q.v - p.v);
  const flags = [];
  for (const g of EU27) for (let t = 2016; t <= 2026; t++) { const fl = f(g, t); if (fl && (t === 2016 || t === 2026)) flags.push(`${g}${t}:${fl}`); }
  const ptFlags = []; for (let t = 2005; t <= 2026; t++) { const fl = f("PT", t); if (fl) ptFlags.push(`${t}:${fl}`); }
  const s = {
    updated: J.updated, n: rows.filter((q) => q.a != null && q.b != null).length,
    pt2016: v("PT", 2016), pt2026: v("PT", 2026), pt2005: v("PT", 2005), eu2016: v("EU27_2020", 2016), eu2026: v("EU27_2020", 2026), es2016: v("ES", 2016), es2026: v("ES", 2026), el2026: v("EL", 2026), dk2026: v("DK", 2026), nl2026: v("NL", 2026),
    ptRank: byB.findIndex((q) => q.highlight) + 1, first: byB[0].label, ptRatioEu: r1(v("PT", 2026) / v("EU27_2020", 2026)),
    ptTot2026: v("PT", 2026, "IND_TOTAL"), euTot2026: v("EU27_2020", 2026, "IND_TOTAL"), ptTot2016: v("PT", 2016, "IND_TOTAL"), ptTotRank: byT.findIndex((q) => q.g === "PT") + 1,
    pt5564: v("PT", 2026, "Y55_64"), eu5564: v("EU27_2020", 2026, "Y55_64"), pt1624: v("PT", 2026, "Y16_24"),
    pt2025: v("PT", 2025), pt2024: v("PT", 2024), flags2016_2026: flags.join(","), ptFlags: ptFlags.join(","),
    esDrop: r1(v("ES", 2016) - v("ES", 2026)), ptDrop: r1(v("PT", 2016) - v("PT", 2026)),
  };
  write(id, {
    rows,
    config: {
      aLabel: "2016", bLabel: "2026", ref: s.eu2026, refLabel: `UE 2026: ${pt1(s.eu2026)}%`, unit: "%", decimals: 1, domain: [0, 90],
      labelWidth: 120, labelWidthNarrow: 96,
      sorts: [["b", "Pelo valor de 2026"], ["delta", "Pela variação desde 2016"]],
      howToRead: "Cada linha é um país. O ponto cinzento é a percentagem de pessoas dos 65 aos 74 anos que nunca tinham usado a internet em 2016 e o ponto azul a de 2026; quanto mais longa a linha, maior a descida. A linha tracejada marca a média da UE em 2026. Portugal está a terracota.",
    },
    summary: s,
  }, rawFiles(dir));
  console.log("NET", JSON.stringify(s));
  assert(s.n === 27 && s.updated.startsWith("2026-12-17"), "net: 27 países com 2016 e 2026; dados atualizados a 17-12-2026");
  assert(s.pt2016 === 66.8 && s.pt2026 === 29.6 && s.ptDrop === 37.2, "net: Portugal, 65–74 anos, 66,8% (2016) → 29,6% (2026), menos 37,2 pontos");
  assert(s.eu2016 === 48.7 && s.eu2026 === 13.3 && s.ptRatioEu === 2.2, "net: UE, 48,7% → 13,3%; Portugal 2,2 vezes a média");
  assert(s.ptRank === 2 && s.first === "Grécia" && s.el2026 === 37.2, "net: Portugal em 2.º lugar, depois da Grécia (37,2%)");
  assert(s.es2016 === 61.9 && s.es2026 === 7.8 && s.esDrop === 54.1, "net: Espanha, 61,9% → 7,8% (menos 54,1 pontos)");
  assert(s.dk2026 === 0.4 && s.nl2026 === 1, "net: Dinamarca 0,4% e Países Baixos 1,0%");
  assert(s.ptTot2026 === 7.3 && s.euTot2026 === 3.6 && s.ptTotRank === 3 && s.ptTot2016 === 25.8, "net: 16–74 anos, Portugal 7,3% (3.º) contra 3,6% na UE; 25,8% em 2016");
  assert(s.pt5564 === 8.2 && s.eu5564 === 4.1, "net: 55–64 anos, Portugal 8,2% e UE 4,1%");
  assert(s.pt2005 === 96.6, "net: em 2005, 96,6% dos portugueses dos 65 aos 74 anos nunca tinham usado a internet");
  assert(s.pt2024 === 34.7 && s.pt2025 === 36.1 && s.ptFlags === "" && s.flags2016_2026 === "LV2016:b,SE2016:b", "net: Portugal 34,7% (2024) e 36,1% (2025), sem marcas; quebras só na Letónia e na Suécia em 2016");
}
