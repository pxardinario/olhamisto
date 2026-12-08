// Transformação reprodutível dos dados brutos da edição de 2026-12-08.
// Uso: node tools/prepare-2026-12-08.mjs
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
const mt = (x) => Math.round(x / 10) / 100; // milhares de toneladas → milhões de toneladas, duas casas

// 1. Índice de Desenvolvimento Humano mundial, 1990–2025: variação anual (PNUD, Relatório de 2026, via OWID)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "idh-mundo-2025", "owid_catalog_undp_hdr_sex_2026-12-07.csv"), "utf8"));
  const W = all.filter((r) => r.country === "World" && r.sex === "total").map((r) => ({ y: +r.year, hdi: +r.hdi }));
  assert(W.length === 36 && W[0].y === 1990 && W.at(-1).y === 2025, "IDH mundial com 36 anos, 1990–2025");
  const rows = W.slice(1).map((r, i) => ({ cat: String(r.y), d: Math.round((r.hdi - W[i].hdi) * 1000), hdi: r.hdi.toFixed(3).replace(".", ","), alt: r.y === 2020 || r.y === 2021 || undefined }));
  // variação em milésimas do índice, calculada a partir dos valores publicados com três casas decimais
  const G = (c, y) => +all.find((r) => r.country === c && r.sex === "total" && +r.year === y)?.hdi;
  const s = { w1990: W[0].hdi, w2019: G("World", 2019), w2024: G("World", 2024), w2025: G("World", 2025), d2025: rows.at(-1).d, d2024: rows.at(-2).d, d2022: rows.find((r) => r.cat === "2022").d, d2020: rows.find((r) => r.cat === "2020").d, d2021: rows.find((r) => r.cat === "2021").d };
  const pre = rows.filter((r) => +r.cat <= 2019);
  s.avgPre = Math.round(sum(pre.map((r) => r.d)) / pre.length * 10) / 10; s.avg1019 = Math.round((s.w2019 - G("World", 2009)) * 1000) / 10;
  s.minPre = Math.min(...pre.map((r) => r.d)); s.yearsLE1 = rows.filter((r) => r.d <= 1).map((r) => r.cat).join(",");
  s.pt2025 = G("Portugal", 2025); s.pt2024 = G("Portugal", 2024); s.vh2025 = G("Very high human development (UNDP)", 2025); s.vh2024 = G("Very high human development (UNDP)", 2024);
  s.low2025 = G("Low human development (UNDP)", 2025); s.low2024 = G("Low human development (UNDP)", 2024);
  s.n2025 = all.filter((r) => r.sex === "total" && +r.year === 2025 && r.hdi !== "" && !/\(|World|countries|Africa|Asia|Europe|America|Oceania|European Union/.test(r.country)).length;
  console.log("IDH", JSON.stringify(s));
  SUMMARY.idh = s;
  write("idh-mundo-variacao-1990-2025", {
    rows,
    views: [{ id: "var", label: "Variação anual", yLabel: "Variação do IDH mundial face ao ano anterior (milésimas do índice)", unit: "", decimals: 0, marginLeft: [40, 48],
      series: [{ key: "d", label: "Variação face ao ano anterior", color: "--accent-2", negColor: "--ink-3", altColor: "--muted", altLabel: "Anos da pandemia (2020–2021)" }],
      tipExtra: [{ key: "hdi", label: "IDH mundial", suffix: "" }], valueLabels: false, yMax: 16,
      notes: [{ cat: "2025", text: "2025: +0,001 (1 milésima)", short: "2025: +1" }], labelEvery: 5, labelEveryNarrow: 10 }],
    summary: s,
  }, rawFiles("idh-mundo-2025"));
}

// 2. Importações de petróleo bruto da UE por país de origem, mensal, 2019 – ago. 2026 (Eurostat nrg_ti_oilm)
{
  const J = jsonstat(path.join(RAW, "crude-golfo-ue", "eurostat_nrg_ti_oilm.json"));
  const months = Object.keys(J.d.dimension.time.category.index);
  const g = (p, t) => J.get({ partner: p, time: t });
  const GULF = ["SA", "IQ", "KW", "AE", "QA", "IR", "OM", "BH"];
  const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  const valid = months.filter((t) => g("TOTAL", t) != null);
  assert(valid.at(-1) === "2026-08", "último mês com total: agosto de 2026");
  assert(Object.keys(J.d.status || {}).length === 0, "sem marcas (confidencial, provisório) no extrato");
  const share = (t) => (sum(GULF.map((p) => g(p, t) || 0)) / g("TOTAL", t)) * 100;
  const all = valid.map((t) => ({ t, sh: share(t), us: g("US", t), iq: g("IQ", t) }));
  const rows = valid.filter((t) => t >= "2019-01").map((t) => { const [y, m] = t.split("-").map(Number); return { x: r3(y + (m - 1) / 12), label: `${MES[m - 1]} ${y}`, gulf: mt(sum(GULF.map((p) => g(p, t) || 0))), us: mt(g("US", t) ), iq: mt(g("IQ", t) ), sa: mt(g("SA", t) ), tot: mt(g("TOTAL", t) ), share: r1(share(t)), usSh: r1((g("US", t) / g("TOTAL", t)) * 100), iqSh: r1((g("IQ", t) / g("TOTAL", t)) * 100) }; });
  const avg = (keys, p) => sum(keys.map((t) => g(p, t))) / keys.length;
  const M25 = ["2025-03", "2025-04", "2025-05", "2025-06", "2025-07", "2025-08"], M26 = M25.map((t) => t.replace("2025", "2026"));
  const Y25 = months.filter((t) => t.startsWith("2025-"));
  const gs = (keys) => sum(keys.map((t) => sum(GULF.map((p) => g(p, t) || 0))));
  const s = {
    updated: J.updated, first: valid[0], minShare: all.reduce((a, b) => (b.sh < a.sh ? b : a)).t, share2605: r1(share("2026-05")), share2606: r1(share("2026-06")), share2604: r1(share("2026-04")),
    share2025: r1((gs(Y25) / sum(Y25.map((t) => g("TOTAL", t)))) * 100), share2019: r1((gs(months.filter((t) => t.startsWith("2019-"))) / sum(months.filter((t) => t.startsWith("2019-")).map((t) => g("TOTAL", t)))) * 100),
    share2608: r1(share("2026-08")),
    usMax: all.reduce((a, b) => ((b.us ?? -1) > (a.us ?? -1) ? b : a)).t, us2605: mt(g("US", "2026-05") ), iqMin: all.filter((a) => a.iq != null).reduce((a, b) => (b.iq < a.iq ? b : a)).t, iq2606: Math.round(g("IQ", "2026-06")) / 1000,
    iqAvg25: mt(avg(Y25, "IQ") ), iqAprJun26: mt(avg(["2026-04", "2026-05", "2026-06"], "IQ") ),
    gulfMarAug25: mt(gs(M25) ), gulfMarAug26: mt(gs(M26) ), totMarAug25: mt(sum(M25.map((t) => g("TOTAL", t)))), totMarAug26: mt(sum(M26.map((t) => g("TOTAL", t)))),
    saMarAug25: mt(sum(M25.map((t) => g("SA", t)))), saMarAug26: mt(sum(M26.map((t) => g("SA", t)))), iqMarAug25: mt(sum(M25.map((t) => g("IQ", t)))), iqMarAug26: mt(sum(M26.map((t) => g("IQ", t)))),
    usMarAug25: mt(sum(M25.map((t) => g("US", t)))), usMarAug26: mt(sum(M26.map((t) => g("US", t)))), noMarAug25: mt(sum(M25.map((t) => g("NO", t)))), noMarAug26: mt(sum(M26.map((t) => g("NO", t)))),
    usSh2605: r1((g("US", "2026-05") / g("TOTAL", "2026-05")) * 100), usShMax: all.reduce((a, b) => (((b.us ?? -1) / g("TOTAL", b.t)) > ((a.us ?? -1) / g("TOTAL", a.t)) ? b : a)).t, usSh2025: r1((sum(Y25.map((t) => g("US", t))) / sum(Y25.map((t) => g("TOTAL", t)))) * 100),
    kwAeQaIr2025: sum(Y25.map((t) => (g("KW", t) || 0) + (g("QA", t) || 0) + (g("IR", t) || 0) + (g("BH", t) || 0))),
  };
  s.gulfChg = r1((s.gulfMarAug26 / s.gulfMarAug25 - 1) * 100); s.totChg = r1((s.totMarAug26 / s.totMarAug25 - 1) * 100); s.iqChg = r1((s.iqMarAug26 / s.iqMarAug25 - 1) * 100); s.saChg = r1((s.saMarAug26 / s.saMarAug25 - 1) * 100); s.usChg = r1((s.usMarAug26 / s.usMarAug25 - 1) * 100);
  console.log("CRUDE", JSON.stringify(s));
  SUMMARY.crude = s;
  write("crude-golfo-ue-2019-2026", {
    rows,
    config: {
      x: { min: 2019, max: 2027.2, ticks: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Mês" },
      y: { label: "% do petróleo bruto importado no mês", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 25, linTicks: [0, 5, 10, 15, 20, 25] },
      scaleToggle: false, dots: false, gaps: true, labelMargin: [70, 110],
      series: [
        { key: "usSh", label: "EUA", short: "EUA", color: "--ink", width: 1.8 },
        { key: "share", label: "Golfo Pérsico", short: "Golfo", color: "--accent-2", width: 2.6 },
        { key: "iqSh", label: "Iraque", short: "Iraque", color: "--accent-2", width: 1.4, dash: true },
      ],
      shade: [{ from: 2026.167, to: 2026.667, exact: true, label: "Desde março de 2026", short: "Desde mar.", top: true }],
      annotations: [{ x: 2026.333, key: "share", text: "mai. 2026: 6,0%", short: "6,0%", dx: -8, dy: 16, anchor: "end" }],
      howToRead: "Cada linha mostra que parte do petróleo bruto importado pela UE em cada mês veio de cada origem (em % do total importado). «Golfo Pérsico» soma Arábia Saudita, Iraque, Kuwait, Emirados Árabes Unidos, Catar, Irão, Omã e Barém; a linha tracejada é só o Iraque, que já está incluído no Golfo. A faixa cinzenta marca os meses desde março de 2026.",
    },
    summary: s,
  }, rawFiles("crude-golfo-ue"));
}

// 3. Despesa em I&D em Portugal por setor de execução, % do PIB, 1995–2025 (Eurostat rd_e_gerdtot)
{
  const J = jsonstat(path.join(RAW, "id-portugal-2025", "eurostat_rd_e_gerdtot.json"));
  const g = (geo, sec, u, t) => J.get({ geo, sectperf: sec, unit: u, time: String(t) });
  const f = (geo, sec, u, t) => J.flag({ geo, sectperf: sec, unit: u, time: String(t) });
  const Y = []; for (let y = 1995; y <= 2025; y++) Y.push(y);
  const rows = Y.map((y) => ({ cat: String(y), bes: g("PT", "BES", "PC_GDP", y), hes: g("PT", "HES", "PC_GDP", y), gov: g("PT", "GOV", "PC_GDP", y), pnp: g("PT", "PNP", "PC_GDP", y), tot: g("PT", "TOTAL", "PC_GDP", y), eu: g("EU27_2020", "TOTAL", "PC_GDP", y), besShare: r1((g("PT", "BES", "MIO_EUR", y) / g("PT", "TOTAL", "MIO_EUR", y)) * 100) }));
  assert(rows.every((r) => [r.bes, r.hes, r.gov, r.pnp, r.tot, r.eu].every((v) => v != null)), "valores em todos os anos (1995–2025) para os quatro setores, o total e a UE");
  const maxDiff = Math.max(...rows.map((r) => Math.abs(r.bes + r.hes + r.gov + r.pnp - r.tot)));
  assert(maxDiff <= 0.031, `soma dos setores = total, com diferença máxima de arredondamento ${r3(maxDiff)} pp`);
  const s = {
    updated: J.updated, flag25: f("PT", "TOTAL", "PC_GDP", 2025), tot25: g("PT", "TOTAL", "PC_GDP", 2025), tot15: g("PT", "TOTAL", "PC_GDP", 2015), tot09: g("PT", "TOTAL", "PC_GDP", 2009), tot05: g("PT", "TOTAL", "PC_GDP", 2005), tot24: g("PT", "TOTAL", "PC_GDP", 2024),
    bes25: g("PT", "BES", "PC_GDP", 2025), bes15: g("PT", "BES", "PC_GDP", 2015), bes05: g("PT", "BES", "PC_GDP", 2005), hes25: g("PT", "HES", "PC_GDP", 2025), hes15: g("PT", "HES", "PC_GDP", 2015), hes09: g("PT", "HES", "PC_GDP", 2009),
    eu25: g("EU27_2020", "TOTAL", "PC_GDP", 2025), euBes25: g("EU27_2020", "BES", "PC_GDP", 2025), euFlag25: f("EU27_2020", "TOTAL", "PC_GDP", 2025),
    mioTot25: g("PT", "TOTAL", "MIO_EUR", 2025), mioBes25: g("PT", "BES", "MIO_EUR", 2025), mioBes15: g("PT", "BES", "MIO_EUR", 2015), mioHes25: g("PT", "HES", "MIO_EUR", 2025), mioHes15: g("PT", "HES", "MIO_EUR", 2015),
    besShare25: rows.at(-1).besShare, besShare15: rows.find((r) => r.cat === "2015").besShare, besShare05: rows.find((r) => r.cat === "2005").besShare,
    maxTotYear: rows.reduce((a, b) => (b.tot > a.tot ? b : a)).cat, breaks: Y.filter((y) => ["TOTAL", "BES", "HES", "GOV", "PNP"].some((k) => (f("PT", k, "PC_GDP", y) || "").includes("b"))).join(","),
    estYears: Y.filter((y) => (f("PT", "TOTAL", "PC_GDP", y) || "").includes("e")).join(","),
  };
  s.besX = r1(s.mioBes25 / s.mioBes15); s.hesX = r1(s.mioHes25 / s.mioHes15);
  // anos em que a despesa das empresas (% PIB) ficou abaixo do ano anterior desde 2009
  s.besFell = rows.filter((r, i) => i > 0 && +r.cat >= 2009 && r.bes < rows[i - 1].bes).map((r) => r.cat).join(",");
  console.log("ID", JSON.stringify(s));
  SUMMARY.id = s;
  write("id-portugal-setores-1995-2025", {
    rows: rows.map(({ besShare, ...r }) => ({ ...r, besShareTxt: String(besShare).replace(".", ",") })),
    views: [{ id: "pib", label: "% do PIB", yLabel: "Despesa em I&D em Portugal por setor que a executa (% do PIB)", unit: "%", decimals: 2, marginLeft: [34, 42], yMax: 2.4,
      series: [{ key: "pnp", label: "Instituições privadas sem fins lucrativos", color: "--accent-3" }, { key: "gov", label: "Estado", color: "--muted" }, { key: "hes", label: "Ensino superior", color: "--ink-3" }, { key: "bes", label: "Empresas", color: "--accent-2" }],
      line: { key: "eu", label: "UE, total (% do PIB)" },
      tipExtra: [{ key: "tot", label: "Total em Portugal", suffix: "%" }, { key: "besShareTxt", label: "Parte das empresas", suffix: "%" }],
      labelEvery: 5, labelEveryNarrow: 10 }],
    summary: s,
  }, rawFiles("id-portugal-2025"));
}

// 4. Passagem de contrato a prazo a contrato permanente, média de três anos, UE, 2015 e 2025 (Eurostat ilc_lvhl36; detalhe anual em ilc_lvhl32)
{
  const J = jsonstat(path.join(RAW, "contratos-prazo-ue", "eurostat_ilc_lvhl36.json"));
  const K = jsonstat(path.join(RAW, "contratos-prazo-ue", "eurostat_ilc_lvhl32.json"));
  const g = (geo, t) => J.get({ geo, time: String(t) });
  const f = (geo, t) => J.flag({ geo, time: String(t) }) || "";
  const A = 2015, B = 2025;
  const ok = EU27.filter((c) => g(c, A) != null && g(c, B) != null && !f(c, A).includes("u") && !f(c, B).includes("u"));
  const out = EU27.filter((c) => !ok.includes(c));
  const rows = ok.map((c) => ({ label: NAMES[c], short: NAMES[c].replace("Países Baixos", "P. Baixos").replace("Luxemburgo", "Luxemb.").replace("Eslováquia", "Eslováq."), a: g(c, A), b: g(c, B), highlight: c === "PT" || undefined }));
  rows.push({ label: "UE", short: "UE", a: g("EU27_2020", A), b: g("EU27_2020", B) });
  const k = (ws, geo, t) => K.get({ wstatus: ws, wstatusp: "SAL_TEMP", geo, time: String(t) });
  const sorted = ok.map((c) => [c, g(c, B)]).sort((p, q) => q[1] - p[1]);
  const s = {
    updated: J.updated, pt15: g("PT", A), pt25: g("PT", B), pt19: g("PT", 2019), eu15: g("EU27_2020", A), eu15flag: f("EU27_2020", A), eu25: g("EU27_2020", B), es25: g("ES", B), es15: g("ES", A), it25: g("IT", B), fr25: g("FR", B),
    n: ok.length, excluded: out.join(","), rankPT: sorted.findIndex((x) => x[0] === "PT") + 1, top: sorted.slice(0, 5).map((x) => x[0] + ":" + x[1]).join(","), bottom: sorted.slice(-3).map((x) => x[0] + ":" + x[1]).join(","),
    ptPerm25: k("SAL_PERM", "PT", 2025), ptPerm24: k("SAL_PERM", "PT", 2024), ptPerm23: k("SAL_PERM", "PT", 2023), ptTemp25: k("SAL_TEMP", "PT", 2025), ptUne25: k("UNE", "PT", 2025), ptInac25: k("INAC", "PT", 2025), ptNsal25: k("NSAL", "PT", 2025),
    euPerm25: k("SAL_PERM", "EU27_2020", 2025), euTemp25: k("SAL_TEMP", "EU27_2020", 2025), euUne25: k("UNE", "EU27_2020", 2025), euInac25: k("INAC", "EU27_2020", 2025),
    ptRiseYears: Array.from({ length: 10 }, (_, i) => 2016 + i).filter((y) => g("PT", y) > g("PT", y - 1)).length,
  };
  s.ptpp = r1(s.pt25 - s.pt15); s.eupp = r1(s.eu25 - s.eu15); s.ptAvgCheck = r1((s.ptPerm23 + s.ptPerm24 + s.ptPerm25) / 3);
  s.ptSum25 = r1(s.ptPerm25 + s.ptTemp25 + s.ptUne25 + s.ptInac25 + s.ptNsal25);
  console.log("CONTRATOS", JSON.stringify(s));
  SUMMARY.contratos = s;
  write("contratos-prazo-permanente-ue-2015-2025", {
    rows,
    config: {
      aLabel: "2015", bLabel: "2025", unit: "%", decimals: 1, domain: [0, 70], itemLabel: "país", labelWidth: 120, labelWidthNarrow: 84,
      sorts: [["b", "Valor em 2025"], ["delta", "Subida desde 2015"]],
      howToRead: "Cada linha é um país da UE: das pessoas que num ano tinham um contrato de trabalho a prazo, a percentagem que no ano seguinte tinha um contrato permanente (média de três anos). O ponto cinzento é 2015 (média de 2013 a 2015), o ponto azul 2025 (média de 2023 a 2025). Portugal está a terracota.",
    },
    summary: s,
  }, rawFiles("contratos-prazo-ue"));
}

// 5. Data da plena floração das cerejeiras em Quioto, 812–2026 (Aono; Katata; via OWID)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "cerejeiras-quioto", "owid_catalog_cherry_blossom_2026-04-16.csv"), "utf8"));
  const pts = all.filter((r) => r.full_flowering_date !== "").map((r) => ({ y: +r.year, d: +r.full_flowering_date, avg: r.average_last_30_years === "" ? null : +r.average_last_30_years }));
  const byYear = new Map(all.map((r) => [+r.year, r]));
  const rows = all.map((r) => ({ x: +r.year, day: r.full_flowering_date === "" ? null : +r.full_flowering_date, avg: r.average_last_30_years === "" ? null : r1(+r.average_last_30_years) }));
  const minD = Math.min(...pts.map((p) => p.d));
  const avgs = rows.filter((r) => r.avg != null);
  const pre1850 = avgs.filter((r) => r.x <= 1850);
  const s = {
    nYears: pts.length, first: pts[0].y, last: pts.at(-1).y, minDay: minD, minYears: pts.filter((p) => p.d === minD).map((p) => p.y).join(","),
    earliest5: [...pts].sort((a, b) => a.d - b.d || b.y - a.y).slice(0, 6).map((p) => p.y + ":" + p.d).join(","),
    d2026: byYear.get(2026).full_flowering_date, d2021: byYear.get(2021).full_flowering_date, d2023: byYear.get(2023).full_flowering_date,
    avg2026: r1(+byYear.get(2026).average_last_30_years), avg1850: r1(+byYear.get(1850).average_last_30_years), avg1900: r1(+byYear.get(1900).average_last_30_years), avg1950: r1(+byYear.get(1950).average_last_30_years),
    pre1850Min: Math.min(...pre1850.map((r) => r.avg)), pre1850Max: Math.max(...pre1850.map((r) => r.avg)), avgMin: avgs.reduce((a, b) => (b.avg < a.avg ? b : a)).x,
    nBefore1400: pts.filter((p) => p.y < 1400).length, n1400_1800: pts.filter((p) => p.y >= 1400 && p.y < 1800).length, after1880Missing: Array.from({ length: 2026 - 1880 + 1 }, (_, i) => 1880 + i).filter((y) => !pts.some((p) => p.y === y)).length,
    since2000Before90: pts.filter((p) => p.y >= 2000 && p.d < 90).length, before2000Before90: pts.filter((p) => p.y < 2000 && p.d < 90).length,
  };
  console.log("CEREJEIRAS", JSON.stringify(s));
  SUMMARY.cerejeiras = s;
  write("cerejeiras-quioto-812-2026", {
    rows,
    config: {
      x: { min: 800, max: 2100, ticks: [800, 1000, 1200, 1400, 1600, 1800, 2000], tableLabel: "Ano" },
      y: { label: "Dia do ano da plena floração", suffix: "", decimals: 1, logDefault: false, linMin: 80, linMax: 130, linTicks: [80, 90, 100, 110, 120, 130] },
      scaleToggle: false, dots: false, gaps: true, labelMargin: [64, 96],
      series: [
        { key: "day", label: "Ano a ano", short: "Ano", color: "--ink-3", dotsOnly: true },
        { key: "avg", label: "Média de 30 anos", short: "Média", color: "--accent-2", width: 2.6 },
      ],
      annotations: [{ x: 2023, key: "day", text: "2023: dia 84 (25 de março)", short: "2023: dia 84", dx: -8, dy: 4, anchor: "end" }],
      howToRead: "Cada ponto é um ano com registo: o dia do ano (1 = 1 de janeiro; 90 = 31 de março num ano comum) em que as cerejeiras de Quioto estiveram em plena floração. A linha azul é a média dos 30 anos anteriores, calculada só quando há pelo menos dez registos nesse intervalo. Antes de 1880 faltam muitos anos. O eixo vertical começa no dia 80.",
    },
    summary: s,
  }, rawFiles("cerejeiras-quioto"));
}

// Números citados nos textos da edição
{
  const I = SUMMARY.idh, C = SUMMARY.crude, D = SUMMARY.id, K = SUMMARY.contratos, Q = SUMMARY.cerejeiras;
  assert(I.w2024 === 0.763 && I.w2025 === 0.764 && I.d2025 === 1 && I.d2024 === 3 && I.d2020 === -3 && I.d2022 === 12, "IDH mundial: 0,763 → 0,764; +1 milésima em 2025, +3 em 2024, −3 em 2020, +12 em 2022");
  assert(I.avgPre === 4.7 && I.minPre === 2 && I.yearsLE1 === "2020,2021,2025" && I.avg1019 === 4.5, "1990–2019: média de 4,7 milésimas/ano, mínimo 2; só 2020, 2021 e 2025 com ≤ 1; 2009–2019: 4,5");
  assert(I.pt2025 === 0.892 && Math.round((I.pt2025 - I.pt2024) * 1000) === 1 && Math.round((I.vh2025 - I.vh2024) * 1000) === 2 && Math.round((I.low2025 - I.low2024) * 1000) === 2, "Portugal 0,892 (+1); muito elevado +2; baixo +2");
  assert(C.minShare === "2026-05" && C.share2605 === 6 && C.share2025 === 12.4 && C.share2608 === 12.3 && C.first === "2009-01", "Golfo: 6,0% em maio de 2026, mínimo desde jan. 2009; 12,4% em 2025; 12,3% em agosto de 2026");
  assert(C.usMax === "2026-05" && C.us2605 === 7.54 && C.iqMin === "2026-06", "EUA: 7,54 Mt em maio de 2026, máximo desde 2009; Iraque no mínimo em junho de 2026");
  const gm = mt(2324), chk = Math.round(((C.gulfMarAug26 / C.gulfMarAug25) - 1) * 1000) / 10;
  assert(gm === 2.32 && C.iqChg === -49.6 && C.usChg === 28.7 && C.totChg === 0.6 && C.saChg === 0.8 && chk === C.gulfChg, "Golfo 2,32 Mt em maio; mar.–ago.: Iraque −49,6%, EUA +28,7%, total +0,6%, Arábia Saudita +0,8%");
  assert(C.usSh2605 === 19.5 && C.usShMax === "2026-05" && C.usSh2025 === 13.2, "EUA: 19,5% do petróleo bruto importado em maio de 2026 (máximo desde 2009), 13,2% em 2025");
  assert(C.noMarAug26 > C.noMarAug25, "Noruega: mais petróleo de março a agosto de 2026 do que em 2025");
  assert(D.tot25 === 1.81 && D.flag25 === "p" && D.tot15 === 1.25 && D.maxTotYear === "2025" && D.bes15 === 0.58 && D.bes25 === 1.15 && D.hes15 === 0.57 && D.hes25 === 0.51, "I&D: 1,81% (2025, p, máximo), 1,25% (2015); empresas 0,58 → 1,15; ensino superior 0,57 → 0,51");
  assert(Math.round(D.mioBes15) === 1037 && Math.round(D.mioBes25) === 3560 && D.besShare15 === 46.4 && D.besShare25 === 63.8 && D.eu25 === 2.23 && D.euFlag25 === "e", "Empresas: 1 037 → 3 560 milhões de euros; 46,4% → 63,8% do total; UE 2,23% (estimativa)");
  assert(r1(D.mioHes25) > r1(D.mioHes15) && Math.round((2.1 - D.tot15) * 100) === 85 && Math.round((D.eu25 - D.tot25) * 100) === 42, "Ensino superior gasta mais euros; distância à UE: 0,85 (2015) → 0,42 (2025)");
  assert(K.pt25 === 44.1 && K.pt15 === 26.2 && K.ptRiseYears === 10 && K.eu25 === 34.7 && K.ptUne25 === 12.1 && K.euUne25 === 7.3 && K.ptAvgCheck === 44.1, "Contratos: Portugal 26,2 → 44,1 (subiu em todos os anos), UE 34,7; desemprego 12,1 contra 7,3");
  assert(K.rankPT === 7 && K.n === 18 && K.es25 === 23.4 && K.it25 === 21.3 && K.ptTemp25 === 37.1 && K.euTemp25 === 50.7 && K.ptPerm23 === 38.7 && K.ptPerm24 === 48.7 && K.ptPerm25 === 45, "7.º de 18; Espanha 23,4; Itália 21,3; continua a prazo 37,1 contra 50,7; anuais 38,7/48,7/45,0");
  assert(Q.minDay === 84 && Q.minYears === "2023" && Q.d2021 === "85" && Q.earliest5.startsWith("2023:84,2021:85,") && Q.nYears === 838 && Q.first === 812, "Quioto: dia 84 em 2023, o mais cedo; 2021 segundo (85); 838 anos com registo desde 812");
  assert(Q.avg2026 === 94.2 && Q.avgMin === 2026 && Q.pre1850Min === 99.5 && Q.pre1850Max === 110 && Q.avg1950 === 103.3 && r1(Q.avg1950 - Q.avg2026) === 9.1, "Média de 30 anos: 94,2 em 2026 (mínimo); 99,5–110 até 1850; 103,3 em 1950 (nove dias)");
  assert(Q.nBefore1400 === 249 && Q.after1880Missing === 4, "249 registos antes de 1400; 4 anos em falta depois de 1880");
}
