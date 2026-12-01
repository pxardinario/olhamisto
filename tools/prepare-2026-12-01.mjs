// Transformação reprodutível dos dados brutos da edição de 2026-12-01.
// Uso: node tools/prepare-2026-12-01.mjs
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
const MESES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

// 1. Produtividade nominal do trabalho por hora, em PPC, % da UE27: 1995 (ou primeiro ano) e 2025
{
  const J = jsonstat(path.join(RAW, "produtividade-hora-ue", "eurostat_nama_10_lp_ulc.json"));
  const g = (geo, t, item = "NLPR_HW") => J.get({ na_item: item, geo, time: String(t), unit: "PC_EU27_2020_MPPS_CP" });
  const fl = (geo, t) => J.flag({ na_item: "NLPR_HW", geo, time: String(t), unit: "PC_EU27_2020_MPPS_CP" });
  const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
  const EU = Object.keys(NAMES);
  assert(EU.length === 27, "27 Estados-membros");
  assert(EU.every((c) => g(c, 2025) != null), "todos os países têm 2025");
  const first = (c) => (g(c, 1995) != null ? 1995 : [...Array(31).keys()].map((i) => 1995 + i).find((y) => g(c, y) != null));
  assert(EU.filter((c) => first(c) !== 1995).join() === "EE", "só a Estónia não tem 1995 (primeiro ano: 2000)");
  const rows = EU.map((c) => ({ label: NAMES[c] + (first(c) !== 1995 ? " (desde " + first(c) + ")" : ""), short: NAMES[c] + (first(c) !== 1995 ? "*" : ""), a: g(c, first(c)), b: g(c, 2025), highlight: c === "PT" || undefined, geo: c, first: first(c), flag2025: fl(c, 2025) }));
  const pt95 = g("PT", 1995), pt25 = g("PT", 2025), pt24 = g("PT", 2024);
  const below95 = EU.filter((c) => c !== "PT" && g(c, first(c)) < (first(c) === 1995 ? pt95 : g("PT", first(c))));
  const below25 = EU.filter((c) => c !== "PT" && g(c, 2025) < pt25);
  const passed = below95.filter((c) => g(c, 2025) > pt25);
  // ano em que cada país passou Portugal pela última vez (e ficou à frente até 2025)
  const passYear = (c) => { let y = 2025; while (y > first(c) && g(c, y - 1) > g("PT", y - 1)) y--; return y; };
  const s = {
    pt1995: pt95, pt2000: g("PT", 2000), pt2024: pt24, pt2025: pt25, pl1995: g("PL", 1995), pl2024: g("PL", 2024), pl2025: g("PL", 2025),
    ro1995: g("RO", 1995), ro2025: g("RO", 2025), cz1995: g("CZ", 1995), cz2025: g("CZ", 2025), el1995: g("EL", 1995), el2025: g("EL", 2025), es1995: g("ES", 1995), es2025: g("ES", 2025),
    lt1995: g("LT", 1995), lt2025: g("LT", 2025), hu2025: g("HU", 2025), si2025: g("SI", 2025), sk2025: g("SK", 2025), ee2000: g("EE", 2000), ee2025: g("EE", 2025),
    below1995: below95.length, below2025: below25.length, passed: passed.length, passedList: passed.map((c) => NAMES[c]).join(", "),
    below2025List: below25.map((c) => NAMES[c]).join(", "),
    rankFromTop2025: EU.filter((c) => g(c, 2025) > pt25).length + 1,
    ptPer2025: g("PT", 2025, "NLPR_PER"), plPer2025: g("PL", 2025, "NLPR_PER"), ptPer1995: g("PT", 1995, "NLPR_PER"),
    plPassYear: passYear("PL"), czPassYear: passYear("CZ"), passYears: passed.map((c) => `${NAMES[c]} ${passYear(c)}`).join(", "),
    ptFlag2025: fl("PT", 2025), plFlag2025: fl("PL", 2025),
    updated: J.updated,
  };
  assert(pt95 === 68.3 && pt25 === 66.7 && pt24 === 68, "Portugal: 68,3% da UE em 1995, 68,0% em 2024, 66,7% em 2025");
  assert(s.pl1995 === 39.3 && s.pl2024 === 66.1 && s.pl2025 === 68.4, "Polónia: 39,3% em 1995, 66,1% em 2024, 68,4% em 2025");
  assert(s.plPassYear === 2025, "a Polónia passou Portugal em 2025 (primeiro ano à frente)");
  assert(EU.filter((c) => c === "PL").every(() => [...Array(30).keys()].every((i) => g("PL", 1995 + i) < g("PT", 1995 + i))), "a Polónia esteve sempre abaixo de Portugal de 1995 a 2024");
  assert(s.below1995 === 11 && s.below2025 === 3 && s.passed === 9, "onze países abaixo de Portugal no primeiro ano (1995; Estónia em 2000), três em 2025; nove ultrapassaram-no");
  assert(s.passYears === "Chéquia 2003, Estónia 2017, Croácia 2021, Lituânia 2018, Hungria 2018, Polónia 2025, Roménia 2020, Eslovénia 1996, Eslováquia 2007", "anos em que cada um passou Portugal (e ficou à frente)");
  assert(s.below2025List === "Bulgária, Grécia, Letónia", "abaixo de Portugal em 2025: Bulgária, Grécia e Letónia");
  assert(s.rankFromTop2025 === 24, "Portugal é o 24.º dos 27 em 2025");
  assert(s.ro1995 === 23.7 && s.ro2025 === 76.1 && s.el1995 === 72.8 && s.el2025 === 54.1, "Roménia 23,7 → 76,1; Grécia 72,8 → 54,1");
  assert(s.ptFlag2025 === "p" && s.plFlag2025 === "p", "2025 provisório em Portugal e na Polónia");
  assert(s.ptPer2025 === 79.5 && s.plPer2025 === 84.8, "por pessoa empregada, 2025: Portugal 79,5, Polónia 84,8");
  write("produtividade-hora-ue-1995-2025", {
    rows: rows.map(({ geo, first, flag2025, ...r }) => r),
    config: {
      aLabel: "1995", bLabel: "2025", unit: "", decimals: 1, domain: [0, 220], ref: 100, refLabel: "UE = 100",
      itemLabel: "país", labelWidth: 150, labelWidthNarrow: 96,
      sorts: [["b", "Valor em 2025"], ["delta", "Variação desde 1995"]],
      howToRead: "Cada linha é um país da UE: produtividade do trabalho por hora trabalhada, em percentagem da média da UE (= 100), medida em padrões de poder de compra. O ponto cinzento é 1995 (na Estónia, 2000), o ponto azul 2025 (provisório em vários países, incluindo Portugal e a Polónia). Portugal está a terracota. A Irlanda e o Luxemburgo estão inflacionados pela contabilidade de multinacionais e de trabalhadores transfronteiriços.",
    },
    summary: s,
  }, rawFiles("produtividade-hora-ue"));
}

// 2. Fatia do rendimento antes de impostos do 1% mais rico: Portugal, França, EUA, 1936–2022
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "top1-rendimento-wid", "wid_inequality_before_tax.csv"), "utf8"));
  assert(all.every((r) => r.welfare_type === "before tax" && r.extrapolated === "no"), "só rendimento antes de impostos, sem extrapolação");
  const ser = (c, k = "share_top_1") => Object.fromEntries(all.filter((r) => r.country === c && r[k] !== "").map((r) => [+r.year, +r[k]]));
  const pt = ser("Portugal"), fr = ser("France"), us = ser("United States"), pt10 = ser("Portugal", "share_top_10"), pt50 = ser("Portugal", "share_bottom_50");
  const ptYears = Object.keys(pt).map(Number);
  assert(ptYears[0] === 1936 && ptYears.at(-1) === 2022 && ptYears.length === 87, "Portugal: 87 anos seguidos, 1936–2022");
  const rows = [];
  for (let y = 1936; y <= 2022; y++) rows.push({ x: y, pt: pt[y] ?? null, fr: fr[y] ?? null, us: us[y] ?? null });
  const min = ptYears.reduce((a, y) => (pt[y] < pt[a] ? y : a));
  const max = ptYears.reduce((a, y) => (pt[y] > pt[a] ? y : a));
  const s = {
    pt1936: pt[1936], pt1950: pt[1950], pt1973: pt[1973], pt1974: pt[1974], pt1975: pt[1975], pt1979: pt[1979], ptMinYear: min, ptMin: pt[min], ptMaxYear: max, ptMax: pt[max],
    pt1990: pt[1990], pt2000: pt[2000], pt2007: pt[2007], pt2019: pt[2019], pt2020: pt[2020], pt2022: pt[2022],
    fr1936: fr[1936], fr1981: fr[1981], fr2022: fr[2022], us1936: us[1936], us1981: us[1981], us2022: us[2022],
    pt10_1936: pt10[1936], pt10_1981: pt10[1981], pt10_2022: pt10[2022], pt50_1981: pt50[1981], pt50_2022: pt50[2022], pt50_1979: pt50[1979], pt50_1980: pt50[1980],
    ptRise1981_2022: r1(pt[2022] - pt[1981]), ptFall1936_1981: r1(pt[1936] - pt[1981]), ptFall1974_1979: r1(pt[1974] - pt[1979]),
  };
  assert(s.pt1936 === 16.16 && s.ptMaxYear === 1936, "Portugal: máximo da série em 1936, 16,16%");
  assert(s.ptMinYear === 1981 && s.ptMin === 6.43, "Portugal: mínimo em 1981, 6,43%");
  assert(s.pt1974 === 10.72 && s.pt1979 === 6.77 && s.ptFall1974_1979 === 4, "1974 → 1979: de 10,72% para 6,77% (menos 4 pontos)");
  assert(s.pt2022 === 10.37 && s.ptRise1981_2022 === 3.9, "2022: 10,37%, mais 3,9 pontos do que em 1981");
  assert(s.pt2019 === s.pt2020, "2019 e 2020 têm o mesmo valor no WID (assinalar na nota)");
  assert(s.fr1936 === 17.39 && s.fr2022 === 12.1 && s.us1936 === 20.94 && s.us2022 === 20.73, "França 17,39 → 12,1; EUA 20,94 → 20,73");
  assert(s.pt10_2022 === 35.44 && s.pt10_1981 === 27.93 && s.pt50_2022 === 20.4, "10% mais ricos: 27,93% (1981) e 35,44% (2022); 50% mais pobres: 20,4% (2022)");
  write("top1-rendimento-portugal-1936-2022", {
    rows,
    config: {
      x: { min: 1936, max: 2022, ticks: [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2022], tableLabel: "Ano" },
      y: { label: "Fatia do rendimento antes de impostos recebida pelo 1% mais rico (%)", suffix: "%", decimals: 1, linMin: 0, linMax: 22, logDefault: false, linTicks: [0, 5, 10, 15, 20] },
      scaleToggle: false, dots: false, gaps: true,
      series: [
        { key: "us", label: "EUA", short: "EUA", color: "--ink-3", width: 1.6 },
        { key: "fr", label: "França", short: "Fra.", color: "--accent-2", width: 2 },
        { key: "pt", label: "Portugal", short: "Port.", color: "--accent", width: 2.6 },
      ],
      labelMargin: [62, 96],
      shade: [{ from: 1974, to: 1975, label: "1974–75", short: "1974", top: true }],
      annotations: [
        { x: 1981, key: "pt", text: "1981: 6,4%", short: "6,4%", dx: 0, dy: 18, anchor: "middle", strong: true },
      ],
      howToRead: "Cada linha mostra que parte de todo o rendimento antes de impostos de um país foi recebida pelo 1% de adultos com mais rendimento. Se o rendimento fosse igual para todos, seriam 1%. Os anos sem estimativa ficam em branco. Para Portugal, a série é contínua de 1936 a 2022; as variações bruscas de um ano para o outro nos anos 1960 refletem a fonte e devem ser lidas com cautela.",
    },
    summary: s,
  }, rawFiles("top1-rendimento-wid"));
}

// 3. Percentagem de stocks de peixe sobre-explorados no mundo, 1974–2023 (FAO, ODS 14.4.1)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "sobrepesca-fao", "share_of_sustainable_and_overexploited_fish.csv"), "utf8"));
  const W = Object.fromEntries(all.filter((r) => r.country === "World").map((r) => [+r.year, +r.overexploited_fish]));
  const years = Object.keys(W).map(Number);
  assert(years[0] === 1974 && years.at(-1) === 2023 && years.length === 49 && !(2022 in W), "mundo: 1974–2021 e 2023 (sem 2022)");
  assert(all.filter((r) => r.country === "World").every((r) => Math.abs(+r.sustainable_fish + +r.overexploited_fish - 100) < 0.01), "sustentáveis + sobre-explorados = 100% em todos os anos");
  const area = (n, y) => { const r = all.find((q) => q.country === n && +q.year === y); return r ? r1(+r.overexploited_fish) : null; };
  const rows = [];
  for (let y = 1974; y <= 2023; y++) rows.push({ cat: String(y), over: W[y] == null ? null : r1(W[y]) });
  const s = {
    w1974: r1(W[1974]), w1978: r1(W[1978]), w1989: r1(W[1989]), w1990: r1(W[1990]), w2000: r1(W[2000]), w2008: r1(W[2008]), w2019: r1(W[2019]), w2021: r1(W[2021]), w2023: r1(W[2023]),
    sust2023: r1(100 - W[2023]), sust2021: r1(100 - W[2021]),
    med2023: area("Mediterranean and Black Sea (FAO)", 2023), med2021: area("Mediterranean and Black Sea (FAO)", 2021), nea2023: area("Northeast Atlantic (FAO)", 2023),
    ratio: r1(W[2023] / W[1974]),
  };
  assert(s.w1974 === 10 && s.w2023 === 37.6 && s.w2019 === 35.4 && s.w2021 === 35.5, "mundo: 10,0% (1974), 35,4% (2019), 35,5% (2021), 37,6% (2023)");
  assert(s.sust2023 === 62.4, "62,4% de stocks sustentáveis em 2023 (igual ao SOFIA 2026)");
  assert(s.med2023 === 54.3 && s.nea2023 === 32.7, "2023: Mediterrâneo e mar Negro 54,3%; Atlântico Nordeste 32,7%");
  assert(s.w1978 === 8.5 && s.w1989 === 26.6 && s.w1990 === 18.1, "mínimo de 8,5% em 1978; 26,6% em 1989 e 18,1% em 1990");
  write("sobrepesca-stocks-mundo-1974-2023", {
    rows,
    views: [{
      id: "over", label: "Sobre-explorados", yLabel: "Stocks de peixe marinho sobre-explorados (abaixo do nível biologicamente sustentável), no mundo (% dos stocks avaliados)", unit: "%", decimals: 1, marginLeft: [30, 40], yMax: 50,
      labelEvery: 5, labelEveryNarrow: 10,
      series: [{ key: "over", label: "Stocks sobre-explorados (%)", color: "--accent-2" }],
      notes: [{ cat: "2021", text: "2021 e 2023: avaliação alargada a cerca de 2 600 stocks", short: "Mais stocks" }],
    }],
    summary: s,
  }, rawFiles("sobrepesca-fao"));
}

// 4. Expectativas de evolução dos preços nos próximos 12 meses (saldo, corrigido de sazonalidade), 2005–nov. 2026
{
  const J = jsonstat(path.join(RAW, "expectativas-precos", "eurostat_ei_bsco_m_BS-PT-NY.json"));
  const g = (geo, t) => J.get({ geo, time: t });
  const months = Object.keys(J.d.dimension.time.category.index).filter((t) => t >= "2005-01");
  assert(months.at(-1) === "2026-11", "último mês: novembro de 2026");
  const KEYS = { pt: "PT", eu: "EU27_2020", de: "DE", fr: "FR", es: "ES", it: "IT" };
  const rows = months.map((t) => { const [y, m] = t.split("-"); const r = { x: +y + (+m - 1) / 12, label: `${MESES[+m - 1]} ${y}` }; for (const [k, geo] of Object.entries(KEYS)) r[k] = g(geo, t); return r; });
  const miss = rows.flatMap((r) => Object.keys(KEYS).filter((k) => r[k] == null).map((k) => `${k} ${r.label}`));
  assert(miss.join() === "it abr. 2020", "séries completas desde janeiro de 2005, exceto a Itália em abril de 2020 (inquérito suspenso)");
  const ptAll = Object.keys(J.d.dimension.time.category.index).filter((t) => g("PT", t) != null);
  const ptMax = ptAll.reduce((a, t) => (g("PT", t) > g("PT", a) ? t : a));
  const higherThanMar26 = ptAll.filter((t) => g("PT", t) > g("PT", "2026-03"));
  const s = {
    ptFirst: ptAll[0], ptMaxT: ptMax, ptMax: g("PT", ptMax), above70: higherThanMar26.join(","),
    pt2602: g("PT", "2026-02"), pt2603: g("PT", "2026-03"), pt2604: g("PT", "2026-04"), pt2611: g("PT", "2026-11"), pt2511: g("PT", "2025-11"), pt2601: g("PT", "2026-01"),
    eu2602: g("EU27_2020", "2026-02"), eu2603: g("EU27_2020", "2026-03"), eu2604: g("EU27_2020", "2026-04"), eu2611: g("EU27_2020", "2026-11"), eu2511: g("EU27_2020", "2025-11"), eu2203: g("EU27_2020", "2022-03"),
    de2603: g("DE", "2026-03"), fr2603: g("FR", "2026-03"), es2603: g("ES", "2026-03"), it2603: g("IT", "2026-03"),
    de2611: g("DE", "2026-11"), fr2611: g("FR", "2026-11"), es2611: g("ES", "2026-11"), it2611: g("IT", "2026-11"),
    ptJump: r1(g("PT", "2026-03") - g("PT", "2026-02")), euJump: r1(g("EU27_2020", "2026-03") - g("EU27_2020", "2026-02")),
    ptGap2611: r1(g("PT", "2026-11") - g("EU27_2020", "2026-11")), ptGap2511: r1(g("PT", "2025-11") - g("EU27_2020", "2025-11")),
    ptPre2022Max: Math.max(...ptAll.filter((t) => t < "2022-01").map((t) => g("PT", t))),
    ptAboveEUshare2005: r1((rows.filter((r) => r.pt > r.eu).length / rows.length) * 100), nRows: rows.length,
    updated: J.updated,
  };
  assert(s.ptFirst === "1986-06" && s.ptMaxT === "2022-03" && s.ptMax === 80, "Portugal: série desde junho de 1986; máximo de 80,0 em março de 2022");
  assert(s.above70 === "2022-03", "desde 1986, só março de 2022 ficou acima de março de 2026");
  assert(s.pt2602 === 46.2 && s.pt2603 === 70.2 && s.ptJump === 24, "Portugal: 46,2 em fevereiro e 70,2 em março de 2026 (+24 pontos)");
  assert(s.eu2602 === 25.1 && s.eu2603 === 41.3 && s.euJump === 16.2, "UE: 25,1 → 41,3 (+16,2)");
  assert(s.pt2611 === 39.4 && s.eu2611 === 29.9 && s.ptGap2611 === 9.5, "novembro de 2026: Portugal 39,4, UE 29,9");
  assert(Math.min(...rows.flatMap((r) => Object.keys(KEYS).map((k) => r[k] ?? 0))) === -25.4, "mínimo de todas as séries: −25,4 (Itália, julho de 2009), dentro da escala de −30 a 90");
  assert(s.ptPre2022Max === 62.4, "antes de 2022, o máximo português foi 62,4 (setembro de 2011)");
  write("expectativas-precos-consumidores-2005-2026", {
    rows,
    config: {
      x: { min: 2005, max: 2026 + 10 / 12, ticks: [2005, 2008, 2011, 2014, 2017, 2020, 2023, 2026], tableLabel: "Mês" },
      y: { label: "Expectativas sobre os preços a 12 meses (saldo)", suffix: "", decimals: 1, linMin: -30, linMax: 90, logDefault: false, linTicks: [-20, 0, 20, 40, 60, 80] },
      scaleToggle: false, dots: false, gaps: true,
      series: [
        { key: "de", label: "Alemanha", short: "Ale.", color: "--muted", width: 1.2 },
        { key: "fr", label: "França", short: "Fra.", color: "--muted", width: 1.2 },
        { key: "es", label: "Espanha", short: "Esp.", color: "--muted", width: 1.2 },
        { key: "it", label: "Itália", short: "Itá.", color: "--muted", width: 1.2 },
        { key: "eu", label: "UE", short: "UE", color: "--accent-2", width: 2.2 },
        { key: "pt", label: "Portugal", short: "Port.", color: "--accent", width: 2.4 },
      ],
      labelMargin: [56, 92],
      annotations: [
        { x: 2022 + 2 / 12, key: "pt", text: "mar. 2022: 80,0", short: "80,0", dx: -8, dy: -6, anchor: "end", strong: true },
        { x: 2026 + 2 / 12, key: "pt", text: "mar. 2026: 70,2", short: "70,2", dx: -8, dy: -8, anchor: "end", strong: true },
      ],
      howToRead: "O saldo é a diferença ponderada entre quem espera que os preços subam e quem espera que desçam ou fiquem iguais, numa escala de −100 a +100; não é uma taxa de inflação. Valores mais altos querem dizer que mais consumidores esperam subidas mais fortes. As linhas cinzentas são a Alemanha, a França, a Espanha e a Itália.",
    },
    summary: s,
  }, rawFiles("expectativas-precos"));
}
