// Transformação reprodutível dos dados brutos da edição de 2026-12-04.
// Uso: node tools/prepare-2026-12-04.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: dumbbell, lines, columns — ver assets/js/charts.js.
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


const fmt1 = (x) => String(x).replace(".", ",");
const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
const EU27 = Object.keys(NAMES);

// 1. Quota das renováveis no consumo final bruto de energia, UE, 2015 e 2025, e meta de 42,5% para 2030
{
  const J = jsonstat(path.join(RAW, "renovaveis-ue-2025", "eurostat_nrg_ind_ren.json"));
  const g = (geo, t) => J.get({ geo, time: String(t) });
  assert(EU27.every((c) => g(c, 2015) != null && g(c, 2025) != null), "27 países com valor em 2015 e 2025");
  assert([...EU27, "EU27_2020"].every((c) => J.flag({ geo: c, time: "2025" }) === "p"), "2025 provisório («p») em todos os países e na UE");
  const rows = EU27.map((c) => ({ label: NAMES[c], short: NAMES[c].replace("Países Baixos", "P. Baixos").replace("Luxemburgo", "Luxemb."), a: g(c, 2015), b: g(c, 2025), highlight: c === "PT" || undefined }));
  rows.push({ label: "UE", short: "UE", a: g("EU27_2020", 2015), b: g("EU27_2020", 2025) });
  const above = EU27.filter((c) => g(c, 2025) >= 42.5).sort((p, q) => g(q, 2025) - g(p, 2025));
  const s25 = EU27.map((c) => [c, g(c, 2025)]).sort((p, q) => q[1] - p[1]);
  const fell = EU27.filter((c) => g(c, 2025) < g(c, 2024));
  const s = {
    updated: J.updated, eu04: g("EU27_2020", 2004), eu05: g("EU27_2020", 2005), eu15: g("EU27_2020", 2015), eu20: g("EU27_2020", 2020), eu24: g("EU27_2020", 2024), eu25: g("EU27_2020", 2025),
    pt05: g("PT", 2005), pt15: g("PT", 2015), pt24: g("PT", 2024), pt25: g("PT", 2025), rankPT25: s25.findIndex((x) => x[0] === "PT") + 1,
    above: above.join(","), nAbove: above.length, se25: g("SE", 2025), fi25: g("FI", 2025), dk25: g("DK", 2025), lv25: g("LV", 2025), at25: g("AT", 2025), ee25: g("EE", 2025),
    be25: g("BE", 2025), ie25: g("IE", 2025), lu15: g("LU", 2015), lu25: g("LU", 2025), nl15: g("NL", 2015), nl25: g("NL", 2025), fell: fell.join(","),
  };
  s.needPP = r1(42.5 - s.eu25); s.need5y = r1(s.needPP / 5); s.pp1525 = r1(s.eu25 - s.eu15); s.pp0525 = r1(s.eu25 - s.eu05); s.pace1525 = r1(s.pp1525 / 10); s.pp2425 = r1(s.eu25 - s.eu24);
  s.ptpp1525 = r1(s.pt25 - s.pt15); s.ptpp2425 = r1(s.pt25 - s.pt24);
  console.log(JSON.stringify(s));
  assert(s.eu05 === 10.182 && s.eu15 === 17.82 && s.eu24 === 25.241 && s.eu25 === 26.2, "UE: 10,2% (2005), 17,8% (2015), 25,2% (2024), 26,2% (2025, provisório)");
  assert(s.needPP === 16.3 && s.need5y === 3.3 && s.pp1525 === 8.4 && s.pace1525 === 0.8 && s.pp0525 === 16 && s.pp2425 === 1, "Faltam 16,3 pp (3,3 por ano); +8,4 pp em 2015–2025 (0,8 por ano); +16,0 pp em 2005–2025; +1,0 pp em 2025");
  assert(s.pt15 === 30.514 && s.pt24 === 36.319 && s.pt25 === 36.7 && s.ptpp1525 === 6.2 && s.rankPT25 === 8, "Portugal: 30,5% (2015), 36,3% (2024), 36,7% (2025), +6,2 pp, 8.º na UE");
  assert(s.above === "SE,FI,DK,LV,AT" && s.ee25 === 42.3, "Acima de 42,5% em 2025: Suécia, Finlândia, Dinamarca, Letónia, Áustria; Estónia 42,3%");
  assert(s25.at(-1)[0] === "BE", "Bélgica com a quota mais baixa da UE em 2025");
  assert(s.se25 === 65.4 && s.be25 === 14.9 && s.ie25 === 17.2, "Suécia 65,4%; Bélgica 14,9%; Irlanda 17,2%");
  write("renovaveis-ue-2015-2025", {
    rows,
    config: {
      aLabel: "2015", bLabel: "2025 (provisório)", unit: "%", decimals: 1, domain: [0, 70], ref: 42.5, refLabel: "Meta 2030: 42,5%",
      itemLabel: "país", labelWidth: 120, labelWidthNarrow: 84,
      sorts: [["b", "Valor em 2025"], ["delta", "Subida desde 2015"]],
      howToRead: "Cada linha é um país da UE: percentagem do consumo final bruto de energia (eletricidade, aquecimento e arrefecimento, transportes) que vem de fontes renováveis. O ponto cinzento é 2015, o ponto azul 2025. Portugal está a terracota. A linha tracejada é a meta de 42,5% para 2030, que se aplica à UE no conjunto, não a cada país.",
    },
    summary: s,
  }, rawFiles("renovaveis-ue-2025"));
}

// 2. Inflação homóloga (IHPC), zona euro por componente e Portugal, jan. 2024 – nov. 2026
{
  const J = jsonstat(path.join(RAW, "inflacao-nov-2026", "eurostat_prc_hicp_minr.json"));
  const months = Object.keys(J.d.dimension.time.category.index);
  assert(months[0] === "2024-01" && months.at(-1) === "2026-11" && months.length === 35, "35 meses, jan. 2024 – nov. 2026");
  const g = (geo, c, t) => J.get({ geo, coicop18: c, time: t });
  const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  const rows = months.map((t) => { const [y, m] = t.split("-").map(Number); return { x: y + (m - 1) / 12, label: `${MES[m - 1]} ${y}`, ea: g("EA", "TOTAL", t), nrg: g("EA", "NRG", t), food: g("EA", "FOOD", t), serv: g("EA", "SERV", t) }; });
  assert(rows.every((r) => [r.ea, r.nrg, r.food, r.serv].every((v) => v != null)), "valores em todos os meses para as quatro séries");
  const ea = Object.fromEntries(months.map((t) => [t, g("EA", "TOTAL", t)]));
  // último mês antes de novembro em que a taxa desceu face ao mês anterior
  let lastFall = null; for (let i = months.length - 2; i > 0; i--) if (ea[months[i]] < ea[months[i - 1]]) { lastFall = months[i]; break; }
  const maxEA = Math.max(...months.map((t) => ea[t]));
  const firstMaxEA = months.find((t) => ea[t] === maxEA);
  const s = {
    updated: J.updated, ea2511: ea["2025-11"], ea2601: ea["2026-01"], ea2602: ea["2026-02"], ea2605: ea["2026-05"], ea2606: ea["2026-06"], ea2609: ea["2026-09"], ea2610: ea["2026-10"], ea2611: ea["2026-11"], lastFall, maxEA, firstMaxEA,
    nrg2601: g("EA", "NRG", "2026-01"), nrg2610: g("EA", "NRG", "2026-10"), nrg2611: g("EA", "NRG", "2026-11"), food2610: g("EA", "FOOD", "2026-10"), food2611: g("EA", "FOOD", "2026-11"), serv2610: g("EA", "SERV", "2026-10"), serv2611: g("EA", "SERV", "2026-11"),
    igd2610: g("EA", "IGD_NNRG", "2026-10"), igd2611: g("EA", "IGD_NNRG", "2026-11"),
    pt2610: g("PT", "TOTAL", "2026-10"), pt2611: g("PT", "TOTAL", "2026-11"), ptnrg2610: g("PT", "NRG", "2026-10"), ptnrg2611: g("PT", "NRG", "2026-11"),
    flagEA2611: J.flag({ geo: "EA", coicop18: "TOTAL", time: "2026-11" }), flagPT2611: J.flag({ geo: "PT", coicop18: "TOTAL", time: "2026-11" }),
  };
  console.log(JSON.stringify(s));
  assert(s.ea2610 === 4 && s.ea2611 === 3.7 && s.maxEA === 4 && s.firstMaxEA === "2026-10", "Zona euro: 4,0% em outubro (máximo do período), 3,7% em novembro");
  assert(s.lastFall === "2026-06" && s.ea2605 === 3.2 && s.ea2606 === 2.8, "Última descida antes de novembro: junho de 2026 (3,2% → 2,8%)");
  assert(s.flagEA2611 === "e" && s.flagPT2611 === "e", "novembro de 2026 com a marca «e» (estimativa) na zona euro e em Portugal");
  { const K = jsonstat(path.join(RAW, "inflacao-nov-2026", "eurostat_prc_hicp_minr_ea_2023.json")); const t23 = Object.keys(K.d.dimension.time.category.index); const above = t23.filter((t) => K.get({ geo: "EA", coicop18: "TOTAL", time: t }) > 4); s.lastAbove4 = above.at(-1); s.ea2309 = K.get({ geo: "EA", coicop18: "TOTAL", time: "2023-09" }); }
  assert(s.lastAbove4 === "2023-09" && s.ea2309 === 4.3 && months.every((t) => ea[t] <= 4), "4,0% em outubro de 2026 é o valor mais alto desde setembro de 2023 (4,3%)");
  assert(s.ea2601 === 1.7 && s.ea2602 === 1.9, "Zona euro: 1,7% em janeiro de 2026, 1,9% em fevereiro");
  assert(s.nrg2610 === 21 && s.nrg2611 === 18.1 && s.nrg2601 === -4, "Energia: −4,0% em janeiro, 21,0% em outubro, 18,1% em novembro");
  assert(s.food2611 === 1.7 && s.serv2610 === 3.3 && s.serv2611 === 3.1, "Alimentação 1,7% em novembro; serviços 3,3% → 3,1%");
  assert(s.pt2610 === 3.9 && s.pt2611 === 3.4 && s.ptnrg2610 === 19.1 && s.ptnrg2611 === 15.5, "Portugal: 3,9% → 3,4%; energia 19,1% → 15,5%");
  write("inflacao-zona-euro-2024-2026", {
    rows,
    config: {
      x: { min: 2024, max: 2026 + 10 / 12, ticks: [2024, 2025, 2026], tableLabel: "Mês" },
      y: { label: "Inflação homóloga (%)", suffix: "%", decimals: 1, logDefault: false, linMin: -8, linMax: 24, linTicks: [-5, 0, 5, 10, 15, 20] },
      scaleToggle: false, dots: false, labelMargin: [70, 120],
      series: [
        { key: "food", label: "Alimentação", short: "Alim.", color: "--ink-3", width: 1.6 },
        { key: "serv", label: "Serviços", short: "Serv.", color: "--ink-2", width: 1.6, dash: true },
        { key: "nrg", label: "Energia", short: "Energ.", color: "--accent-2", width: 2.2 },
        { key: "ea", label: "Zona euro (total)", short: "ZE", color: "--ink", width: 2.8 },
      ],
      annotations: [
        { x: 2026 + 9 / 12, key: "nrg", text: "out. 2026: 21,0%", short: "21,0%", dx: -8, dy: -6, anchor: "end" },
      ],
      howToRead: "Cada linha é a variação dos preços face ao mesmo mês do ano anterior. A linha preta é a inflação total da zona euro; a azul, a da energia; a cinzenta, a da alimentação (inclui bebidas alcoólicas e tabaco); a tracejada, a dos serviços. Novembro de 2026 é uma estimativa rápida.",
    },
    summary: s,
  }, rawFiles("inflacao-nov-2026"));
}

// 3. Modelos de IA notáveis por disponibilidade dos pesos, EUA e China, 2019–2026
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "ia-pesos-abertos", "owid_catalog_epoch_2025-03-12.csv"), "utf8"));
  const meta = JSON.parse(fs.readFileSync(path.join(RAW, "ia-pesos-abertos", "owid_catalog_epoch_2025-03-12.meta.json"), "utf8"));
  const lic = meta.fields.weights_availability.origins[0].license.name;
  assert(lic === "CC BY 4.0", "licença da Epoch AI: CC BY 4.0");
  const lastDate = all.map((r) => r.publication_date).sort().at(-1);
  const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
  const cnt = (country, y, w) => all.filter((r) => r.country_group === country && +r.publication_date.slice(0, 4) === y && (w ? r.weights_availability === w : true)).length;
  const recent = all.filter((r) => +r.publication_date.slice(0, 4) >= 2019);
  const uncl = recent.filter((r) => !["Open weights", "API or hosted access only", "Not released"].includes(r.weights_availability));
  assert(uncl.length === 1 && uncl[0].model === "MaskGIT (ImageNet)" && uncl[0].country_group === "United States", "desde 2019, só um modelo sem disponibilidade dos pesos classificada (MaskGIT, EUA, 2022), excluído das contagens");
  const mk = (c) => years.map((y) => ({ y, open: cnt(c, y, "Open weights"), api: cnt(c, y, "API or hosted access only"), nr: cnt(c, y, "Not released"), tot: cnt(c, y, "Open weights") + cnt(c, y, "API or hosted access only") + cnt(c, y, "Not released") }));
  const us = mk("United States"), cn = mk("China");
  const rows = years.map((y, i) => ({ cat: y === 2026 ? "2026*" : String(y), us_open: us[i].open, us_api: us[i].api, us_nr: us[i].nr, us_tot: us[i].tot, us_pct: r1((us[i].open / us[i].tot) * 100), cn_open: cn[i].open, cn_api: cn[i].api, cn_nr: cn[i].nr, cn_tot: cn[i].tot, cn_pct: cn[i].tot ? r1((cn[i].open / cn[i].tot) * 100) : null }));
  const R = Object.fromEntries(rows.map((r) => [r.cat, r]));
  const allY = (y) => recent.filter((r) => +r.publication_date.slice(0, 4) === y);
  const s = {
    lastDate, license: lic,
    us19: R["2019"], us23: R["2023"], us24: R["2024"], us25: R["2025"], us26: R["2026*"], cn23: R["2023"].cn_open + "/" + R["2023"].cn_tot, cn25: R["2025"].cn_open + "/" + R["2025"].cn_tot, cn26: R["2026*"].cn_open + "/" + R["2026*"].cn_tot,
    usOpen2526: R["2025"].us_open + R["2026*"].us_open, cnOpen2526: R["2025"].cn_open + R["2026*"].cn_open, usTot2526: R["2025"].us_tot + R["2026*"].us_tot, cnTot2526: R["2025"].cn_tot + R["2026*"].cn_tot,
    all26: allY(2026).length, allOpen26: allY(2026).filter((r) => r.weights_availability === "Open weights").length,
  };
  s.cnShareOfOpen26 = r1((R["2026*"].cn_open / s.allOpen26) * 100);
  console.log(JSON.stringify({ ...s, us19: undefined, us23: undefined, us24: undefined, us25: undefined, us26: undefined }), JSON.stringify(rows));
  assert(lastDate.startsWith("2026-11-10"), "último modelo da tabela publicado a 10-11-2026");
  assert(R["2026*"].us_open === 4 && R["2026*"].us_tot === 59 && R["2026*"].us_api === 50 && R["2026*"].us_pct === 6.8, "EUA 2026: 4 de 59 com pesos abertos (6,8%), 50 só por API");
  assert(R["2023"].us_open === 22 && R["2023"].us_tot === 66 && R["2023"].us_pct === 33.3 && R["2023"].us_api === 20, "EUA 2023: 22 de 66 com pesos abertos (33,3%), 20 só por API");
  assert(R["2019"].us_open === 22 && R["2019"].us_tot === 40 && R["2019"].us_api === 0, "EUA 2019: 22 de 40 com pesos abertos, nenhum só por API");
  assert(R["2026*"].cn_open === 23 && R["2026*"].cn_tot === 34 && R["2026*"].cn_pct === 67.6 && R["2025"].cn_open === 27 && R["2025"].cn_tot === 34, "China: 27 de 34 em 2025 e 23 de 34 em 2026 com pesos abertos (67,6%)");
  assert(R["2023"].cn_open === 12 && R["2023"].cn_tot === 19, "China 2023: 12 de 19 com pesos abertos");
  assert(s.all26 === 103 && s.allOpen26 === 36 && s.cnShareOfOpen26 === 63.9, "2026, todos os países: 103 modelos, 36 com pesos abertos, 63,9% destes chineses");
  write("ia-pesos-abertos-eua-china-2019-2026", {
    rows,
    views: [
      { id: "eua", label: "EUA", yLabel: "Modelos de IA notáveis dos EUA por ano, segundo o acesso aos pesos", unit: "", decimals: 0, marginLeft: [30, 40], yMax: 70,
        series: [{ key: "us_open", label: "Pesos abertos", color: "--accent-2" }, { key: "us_api", label: "Só por API ou serviço", color: "--ink" }, { key: "us_nr", label: "Não disponibilizado", color: "--muted" }].reverse(),
        tipExtra: [{ key: "us_tot", label: "Total", suffix: "" }, { key: "us_pct", label: "Com pesos abertos", suffix: "%" }] },
      { id: "china", label: "China", yLabel: "Modelos de IA notáveis da China por ano, segundo o acesso aos pesos", unit: "", decimals: 0, marginLeft: [30, 40], yMax: 70,
        series: [{ key: "cn_open", label: "Pesos abertos", color: "--accent-2" }, { key: "cn_api", label: "Só por API ou serviço", color: "--ink" }, { key: "cn_nr", label: "Não disponibilizado", color: "--muted" }].reverse(),
        tipExtra: [{ key: "cn_tot", label: "Total", suffix: "" }, { key: "cn_pct", label: "Com pesos abertos", suffix: "%" }] },
    ],
    summary: s,
  }, rawFiles("ia-pesos-abertos"));
}

// 4. Terra agrícola e produção alimentar do mundo, índice 2000 = 100, 1961–2024
{
  const land = parseCSV(fs.readFileSync(path.join(RAW, "terra-agricola-mundo", "owid_faostat_agriculture_land_use_evolution_world.csv"), "utf8"));
  const qi = parseCSV(fs.readFileSync(path.join(RAW, "terra-agricola-mundo", "owid_faostat_qi_world.csv"), "utf8")).filter((r) => r.element_code === "000432" || r.element_code === "432");
  const L = Object.fromEntries(land.map((r) => [+r.year, { ag: +r.agriculture_area, crop: +r.cropland_area, past: +r.pasture_area }]));
  const Q = (item) => Object.fromEntries(qi.filter((r) => r.item === item).map((r) => [+r.year, +r.value]));
  const food = Q("Food"), agri = Q("Agriculture");
  const years = Object.keys(food).map(Number).filter((y) => L[y]).sort((a, b) => a - b);
  assert(years[0] === 1971 && years.at(-1) === 2024 && years.length === 54, "54 anos com terra e produção, 1971–2024 (a tabela de terra da cópia começa em 1971)");
  const peak = years.reduce((a, y) => (L[y].ag > L[a].ag ? y : a), years[0]);
  const ix = (v, b) => r1((v / b) * 100);
  const rows = years.map((y) => ({ x: y, food: ix(food[y], food[2000]), ag: ix(L[y].ag, L[2000].ag), crop: ix(L[y].crop, L[2000].crop), past: ix(L[y].past, L[2000].past) }));
  const s = {
    peak, ag2000: L[2000].ag, ag2024: L[2024].ag, crop2000: L[2000].crop, crop2024: L[2024].crop, past2000: L[2000].past, past2024: L[2024].past, ag1971: L[1971].ag,
    food1971: food[1971], food2000: food[2000], food2024: food[2024], agri2000: agri[2000], agri2024: agri[2024],
  };
  s.agChg = r1((s.ag2024 / s.ag2000 - 1) * 100); s.cropChg = r1((s.crop2024 / s.crop2000 - 1) * 100); s.pastChg = r1((s.past2024 / s.past2000 - 1) * 100);
  s.foodChg = Math.round((s.food2024 / s.food2000 - 1) * 100); s.agriChg = Math.round((s.agri2024 / s.agri2000 - 1) * 100);
  s.lostMha = Math.round((s.ag2000 - s.ag2024) / 1e6); s.agBnHa2024 = Math.round(s.ag2024 / 1e7) / 100; s.agBnHa2000 = Math.round(s.ag2000 / 1e7) / 100;
  s.food7100 = Math.round((s.food2000 / s.food1971 - 1) * 100); s.ag7100 = r1((s.ag2000 / s.ag1971 - 1) * 100);
  s.ptTimes = r1((s.ag2000 - s.ag2024) / 9.2e6);
  console.log(JSON.stringify(s));
  assert(peak === 2000, "máximo da superfície agrícola mundial em 2000");
  assert(s.agBnHa2000 === 4.79 && s.agBnHa2024 === 4.69 && s.agChg === -2.1 && s.lostMha === 103, "Superfície agrícola: 4,79 mil milhões de ha (2000) → 4,69 (2024), −2,1%, menos 103 milhões de ha");
  assert(s.cropChg === 6.3 && s.pastChg === -5.9, "Cultivo +6,3%; pastagens −5,9% (2000–2024)");
  assert(s.foodChg === 66 && s.agriChg === 66, "Produção alimentar e agrícola: +66% (2000–2024)");
  assert(s.food7100 === 86 && s.ag7100 === 4.4, "1971–2000: produção alimentar +86%, superfície agrícola +4,4%");
  write("terra-agricola-producao-mundo-1961-2024", {
    rows,
    config: {
      x: { min: 1971, max: 2024, ticks: [1971, 1980, 1990, 2000, 2010, 2024], tableLabel: "Ano" },
      y: { label: "Índice, 2000 = 100", suffix: "", decimals: 1, logDefault: false, linMin: 0, linMax: 180, linTicks: [0, 40, 80, 120, 160] },
      scaleToggle: false, dots: false, labelMargin: [84, 172],
      refLine: { value: 100, label: "Nível de 2000", short: "2000", at: 1977 },
      series: [
        { key: "past", label: "Pastagens", short: "Past.", color: "--ink-3", width: 1.6, dash: true },
        { key: "crop", label: "Terra de cultivo", short: "Cultivo", color: "--ink-2", width: 1.6 },
        { key: "ag", label: "Terra agrícola", short: "Terra", color: "--ink", width: 2.6 },
        { key: "food", label: "Produção alimentar", short: "Comida", color: "--accent-2", width: 2.6 },
      ],
      annotations: [
        { x: 2000, key: "ag", text: "2000: máximo da terra agrícola", short: "máximo", dx: 0, dy: -12, anchor: "middle" },
      ],
      howToRead: "Todas as linhas estão em índice, com o valor de 2000 igual a 100: acima de 100 é mais do que em 2000, abaixo é menos. A linha azul é a produção alimentar mundial em volume; a preta, a terra agrícola total, que soma a terra de cultivo e as pastagens permanentes (linhas cinzentas).",
    },
    summary: s,
  }, rawFiles("terra-agricola-mundo"));
}

// 5. Explorações agrícolas em Portugal por idade do gestor, 2010–2023
{
  const J = jsonstat(path.join(RAW, "agricultores-idade-pt", "eurostat_ef_m_farmang.json"));
  const g = (geo, unit, t, age) => J.get({ geo, unit, time: String(t), age });
  const years = [2010, 2013, 2016, 2020, 2023];
  const grp = (geo, unit, t) => {
    const v = (a) => g(geo, unit, t, a) ?? 0;
    const tot = g(geo, unit, t, "TOTAL");
    const y3544 = t <= 2013 ? v("Y35-44") : v("Y35-39") + v("Y40-44");
    const parts = { lt35: v("Y_LT25") + v("Y25-34"), a3544: y3544, a4554: v("Y45-54"), a5564: v("Y55-64"), ge65: v("Y_GE65") };
    const sum = Object.values(parts).reduce((a, b) => a + b, 0);
    return { tot, sum, ...Object.fromEntries(Object.entries(parts).map(([k, x]) => [k, r1((x / tot) * 100)])), raw: parts };
  };
  for (const t of years) for (const u of ["HLD", "HA"]) { const x = grp("PT", u, t); assert(Math.abs(x.sum - x.tot) / x.tot < 0.001, `PT ${u} ${t}: soma dos escalões = total (±0,1%; arredondamentos)`); }
  const mkRows = (u) => years.map((t) => { const x = grp("PT", u, t); return { cat: String(t), lt35: x.lt35, a3544: x.a3544, a4554: x.a4554, a5564: x.a5564, ge65: x.ge65, tot: x.tot }; });
  const hld = mkRows("HLD"), ha = mkRows("HA");
  const rows = years.map((t, i) => ({ cat: String(t), h_lt35: hld[i].lt35, h_3544: hld[i].a3544, h_4554: hld[i].a4554, h_5564: hld[i].a5564, h_ge65: hld[i].ge65, h_tot: hld[i].tot, a_lt35: ha[i].lt35, a_3544: ha[i].a3544, a_4554: ha[i].a4554, a_5564: ha[i].a5564, a_ge65: ha[i].ge65, a_tot: ha[i].tot }));
  // comparação entre países, 2023 (explorações)
  const A = jsonstat(path.join(RAW, "agricultores-idade-pt", "eurostat_ef_m_farmang_todos_paises_hld.json"));
  const sh = (geo, t) => { const tot = A.get({ geo, time: String(t), age: "TOTAL" }), o = A.get({ geo, time: String(t), age: "Y_GE65" }); return tot && o != null ? r1((o / tot) * 100) : null; };
  const with23 = EU27.filter((c) => sh(c, 2023) != null).sort((p, q) => sh(q, 2023) - sh(p, 2023));
  const missing23 = EU27.filter((c) => sh(c, 2023) == null);
  const pt23 = grp("PT", "HLD", 2023), pt10 = grp("PT", "HLD", 2010), pa23 = grp("PT", "HA", 2023);
  const s = {
    updated: J.updated, pt10_ge65: pt10.ge65, pt13_ge65: hld[1].ge65, pt16_ge65: hld[2].ge65, pt20_ge65: hld[3].ge65, pt23_ge65: pt23.ge65, pt23_lt35: pt23.lt35, pt10_lt35: pt10.lt35,
    pt23_lt45: r1(((pt23.raw.lt35 + pt23.raw.a3544) / pt23.tot) * 100), pt23_n: pt23.tot, pt23_n65: pt23.raw.ge65, pt10_n: pt10.tot, pt23_ha_ge65: pa23.ge65, pt23_ha_lt35: pa23.lt35, pt23_ha: pa23.tot,
    eu20_ge65: grp("EU27_2020", "HLD", 2020).ge65, eu20_lt35: grp("EU27_2020", "HLD", 2020).lt35, cy23: sh("CY", 2023),
    n23: with23.length, rankPT23: with23.indexOf("PT") + 1, missing23: missing23.join(","), top3: with23.slice(0, 3).join(","), de23: sh("DE", 2023), fr23: sh("FR", 2023), at23: sh("AT", 2023),
  };
  s.dropFarms = Math.round((1 - pt23.tot / pt10.tot) * 100);
  console.log(JSON.stringify(s));
  assert(s.pt10_ge65 === 46.5 && s.pt13_ge65 === 50.1 && s.pt16_ge65 === 52 && s.pt20_ge65 === 50.3 && s.pt23_ge65 === 51.9, "Portugal, gestores com 65 ou mais anos: 46,5% (2010), 50,1% (2013), 52,0% (2016), 50,3% (2020), 51,9% (2023)");
  assert(s.pt23_lt35 === 2.3 && s.pt10_lt35 === 2.6 && s.pt23_lt45 === 9.3, "Menos de 35 anos: 2,6% (2010), 2,3% (2023); menos de 45: 9,3% (2023)");
  assert(s.pt23_n === 261500 && s.pt23_n65 === 135710 && s.pt10_n === 305270 && s.dropFarms === 14, "261 500 explorações em 2023 (135 710 com gestor de 65 ou mais), contra 305 270 em 2010 (−14%)");
  assert(s.pt23_ha_ge65 === 34 && s.pt23_ha_lt35 === 4.5, "Superfície gerida por quem tem 65 ou mais: 34,0%; por menos de 35: 4,5% (2023)");
  assert(s.eu20_ge65 === 33.2 && s.eu20_lt35 === 6.5, "UE 2020: 33,2% com 65 ou mais; 6,5% com menos de 35");
  assert(s.n23 === 20 && s.rankPT23 === 2 && s.top3 === "CY,PT,MT" && s.cy23 === 52.3 && s.missing23 === "BG,EL,ES,IT,LT,PL,SI", "2023: 20 países da UE com dados; Portugal 2.º, depois de Chipre (52,3%); sem dados: Bulgária, Grécia, Espanha, Itália, Lituânia, Polónia, Eslovénia");
  const SER = (p) => [{ key: p + "lt35", label: "Menos de 35 anos", color: "--ink" }, { key: p + "3544", label: "35 a 44", color: "--ink-2" }, { key: p + "4554", label: "45 a 54", color: "--ink-3" }, { key: p + "5564", label: "55 a 64", color: "--muted" }, { key: p + "ge65", label: "65 ou mais", color: "--accent-2" }];
  write("agricultores-idade-portugal-2010-2023", {
    rows,
    views: [
      { id: "exploracoes", label: "Explorações", yLabel: "Explorações agrícolas em Portugal por idade do gestor (% do total)", unit: "%", decimals: 1, marginLeft: [30, 40], series: SER("h_"), tipExtra: [{ key: "h_tot", label: "Explorações", suffix: "" }] },
      { id: "superficie", label: "Superfície agrícola", yLabel: "Superfície agrícola utilizada em Portugal por idade do gestor (% do total)", unit: "%", decimals: 1, marginLeft: [30, 40], series: SER("a_"), tipExtra: [{ key: "a_tot", label: "Hectares", suffix: "" }] },
    ],
    summary: s,
  }, rawFiles("agricultores-idade-pt"));
}
