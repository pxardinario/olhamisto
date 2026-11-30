// Transformação reprodutível dos dados brutos da edição de 2026-11-30.
// Uso: node tools/prepare-2026-11-30.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: columns, lines — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r0 = (x) => Math.round(x);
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
const num = (s) => (s === "" || s == null ? null : +s);
function jsonstat(file) {
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  const strides = []; let s = 1;
  for (let i = d.id.length - 1; i >= 0; i--) { strides[i] = s; s *= d.size[i]; }
  const get = (c) => {
    let k = 0;
    d.id.forEach((dim, i) => {
      const idx = d.dimension[dim].category.index;
      const code = c[dim] ?? (d.size[i] === 1 ? Object.keys(idx)[0] : undefined);
      if (code === undefined || idx[code] === undefined) throw new Error(`dimensão ${dim}: código ${code} em falta`);
      k += idx[code] * strides[i];
    });
    const v = d.value[String(k)];
    return v == null ? null : v;
  };
  return { d, get, updated: d.updated };
}
const MESES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

// 1. Eletricidade em Portugal: produção líquida mensal por fonte, 2023–set. 2026, e meses com o sol em primeiro (2017–2026)
{
  const J = jsonstat(path.join(RAW, "eletricidade-solar-pt", "eurostat_nrg_cb_pem_PT.json"));
  const g = (siec, t) => J.get({ siec, time: t });
  const months = Object.keys(J.d.dimension.time.category.index).filter((t) => t >= "2017-01");
  assert(months.at(-1) === "2026-09", "último mês disponível: setembro de 2026");
  // fontes: solar (RA400), eólica (RA300), hídrica (RA100, inclui bombagem pura RA130), gás natural (G3000), resto = total − soma
  const parts = (t) => {
    const tot = g("TOTAL", t), sol = g("RA400", t), wind = g("RA300", t), hyd = g("RA100", t), gas = g("G3000", t), coal = g("C0000", t) || 0;
    return { t, tot, sol, wind, hyd, gas, coal, oth: tot - sol - wind - hyd - gas };
  };
  const P = months.map(parts);
  assert(P.every((p) => [p.tot, p.sol, p.wind, p.hyd, p.gas].every((v) => v != null)), "todas as fontes com valor em todos os meses desde 2017");
  assert(P.every((p) => p.oth >= -0.5), "o resto (total menos as quatro fontes) nunca é negativo");
  // meses em que o sol foi a maior fonte (comparado com eólica, hídrica, gás e cada uma das outras categorias de primeiro nível)
  const others = ["C0000", "G3000", "O4000XBIO", "CF_R", "CF_NR_OTH", "RA100", "RA300", "RA200", "RA500_5160", "N9000", "X9900"];
  const solarTop = P.filter((p) => others.every((k) => (g(k, p.t) || 0) < p.sol)).map((p) => p.t);
  assert(solarTop.join() === "2024-08,2025-07,2025-08,2026-06,2026-07,2026-08", "o sol foi a primeira fonte em ago. 2024, jul.–ago. 2025 e jun.–ago. 2026");
  assert(P.filter((p) => p.t.startsWith("2026")).every((p) => p.coal === 0), "sem carvão em 2026");
  const share = (p, k) => r1((p[k] / p.tot) * 100);
  const NAMES = { RA400: "solar", RA300: "eólica", RA100: "hídrica", G3000: "gás natural", CF_R: "biomassa e outros renováveis combustíveis", O4000XBIO: "petróleo", C0000: "carvão", CF_NR_OTH: "outros combustíveis" };
  const topOf = (t) => Object.keys(NAMES).reduce((a, k) => ((g(k, t) || 0) > (g(a, t) || 0) ? k : a), "RA400").replace(/.*/, (k) => NAMES[k]);
  const sumY = (y, k, m1 = 1, m2 = 9) => P.filter((p) => p.t.startsWith(String(y)) && +p.t.slice(5) >= m1 && +p.t.slice(5) <= m2).reduce((a, p) => a + p[k], 0);
  const shY = (y, k, m1, m2) => r1((sumY(y, k, m1, m2) / sumY(y, "tot", m1, m2)) * 100);
  const byT = Object.fromEntries(P.map((p) => [p.t, p]));
  const rows = P.filter((p) => p.t >= "2023-01").map((p) => {
    const [y, m] = p.t.split("-");
    return {
      cat: `${MESES[+m - 1]} ${y.slice(2)}`, t: p.t,
      gas: r0(p.gas), oth: r0(p.oth), hyd: r0(p.hyd), wind: r0(p.wind), sol: r0(p.sol),
      gasP: share(p, "gas"), othP: r1(100 - share(p, "gas") - share(p, "hyd") - share(p, "wind") - share(p, "sol")), hydP: share(p, "hyd"), windP: share(p, "wind"), solP: share(p, "sol"),
      total: r0(p.tot), first: topOf(p.t),
    };
  });
  const s = {
    solarTopMonths: solarTop.length, solar2026Top: solarTop.filter((t) => t.startsWith("2026")).length,
    sol202607: share(byT["2026-07"], "sol"), sol201907: share(byT["2019-07"], "sol"), sol202606: share(byT["2026-06"], "sol"),
    sol202606GWh: r0(byT["2026-06"].sol), hyd202606GWh: r0(byT["2026-06"].hyd), sol202607GWh: r0(byT["2026-07"].sol), hyd202607GWh: r0(byT["2026-07"].hyd),
    solJanSep2026: shY(2026, "sol"), solJanSep2019: shY(2019, "sol"), solJanSep2025: shY(2025, "sol"),
    solSummer2026: shY(2026, "sol", 6, 8), solSummer2019: shY(2019, "sol", 6, 8),
    gasJanSep2026: shY(2026, "gas"), gasJanSep2022: shY(2022, "gas"),
    solGWhJanSep2026: r0(sumY(2026, "sol")), solGWhJanSep2019: r0(sumY(2019, "sol")),
    solMultiple: r1(sumY(2026, "sol") / sumY(2019, "sol")),
    sol202601: share(byT["2026-01"], "sol"), sol202601GWh: r0(byT["2026-01"].sol), sol202607vsJan: r1(byT["2026-07"].sol / byT["2026-01"].sol),
    hydJanSep2021: r0(sumY(2021, "hyd")), hydJanSep2022: r0(sumY(2022, "hyd")),
    updated: J.updated,
  };
  assert(s.hydJanSep2022 < s.hydJanSep2021 / 2 && s.gasJanSep2026 === 15 && s.gasJanSep2022 === 36.8, "2022: hídrica de jan.–set. abaixo de metade da de 2021; gás 36,8% (2022) e 15,0% (2026)");
  assert(rows.filter((r) => r.first === "solar").length === 6 && rows.find((r) => r.t === "2026-09").first === "hídrica", "rótulo da primeira fonte coerente (seis meses de sol; setembro de 2026 hídrica)");
  assert(s.sol202607 === 29.8 && s.sol201907 === 3.3, "julho: 29,8% em 2026 contra 3,3% em 2019");
  assert(s.solJanSep2026 === 19.3 && s.solJanSep2019 === 2.9 && s.solJanSep2025 === 17.8, "janeiro–setembro: 19,3% (2026), 17,8% (2025), 2,9% (2019)");
  assert(s.solSummer2026 === 29.2 && s.solSummer2019 === 3.6 && s.sol202606 === 29.7, "junho–agosto: 29,2% em 2026, 3,6% em 2019; junho de 2026: 29,7%");
  assert(s.solMultiple === 7.3, "a produção solar de jan.–set. multiplicou-se por 7,3 entre 2019 e 2026");
  assert(s.sol202601 === 5.8 && s.sol202607vsJan === 3.7, "janeiro de 2026: 5,8%; julho produziu 3,7 vezes mais do que janeiro");
  write("eletricidade-solar-portugal-2023-2026", {
    rows,
    views: [
      {
        id: "pct", label: "Em % do total", yLabel: "Produção líquida de eletricidade em Portugal, por fonte (% do total do mês)", unit: "%", decimals: 1, marginLeft: [34, 44], yMax: 100,
        labelEvery: 3, labelEveryNarrow: 12,
        series: [
          { key: "gasP", label: "Gás natural", color: "--ink-3" },
          { key: "othP", label: "Outras (biomassa, resíduos, petróleo)", color: "--muted" },
          { key: "hydP", label: "Hídrica", color: "--accent-2" },
          { key: "windP", label: "Eólica", color: "--accent-4" },
          { key: "solP", label: "Solar", color: "--accent-3" },
        ],
        tipExtra: [{ key: "first", label: "Primeira fonte do mês", suffix: "" }],
        notes: [{ cat: "jun. 26", text: "Junho a agosto de 2026: o sol à frente", short: "Sol à frente" }],
      },
      {
        id: "gwh", label: "Em GWh", yLabel: "Produção líquida de eletricidade em Portugal, por fonte (GWh por mês)", unit: " GWh", decimals: 0, marginLeft: [40, 50],
        labelEvery: 3, labelEveryNarrow: 12,
        series: [
          { key: "gas", label: "Gás natural", color: "--ink-3" },
          { key: "oth", label: "Outras (biomassa, resíduos, petróleo)", color: "--muted" },
          { key: "hyd", label: "Hídrica", color: "--accent-2" },
          { key: "wind", label: "Eólica", color: "--accent-4" },
          { key: "sol", label: "Solar", color: "--accent-3" },
        ],
        tipExtra: [{ key: "total", label: "Total (GWh)", suffix: "" }],
        notes: [{ cat: "jun. 26", text: "Junho a agosto de 2026: o sol à frente", short: "Sol à frente" }],
      },
    ],
    summary: s,
  }, rawFiles("eletricidade-solar-pt"));
}

// 2. Robotáxis na Califórnia: viagens concluídas por mês, mar. 2022 – set. 2026
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "robotaxis-california", "robotaxis.csv"), "utf8"));
  assert(all.length === 55 && all[0].date === "2022-03-31" && all.at(-1).date === "2026-09-30", "55 meses, de março de 2022 a setembro de 2026");
  const rows = all.map((r) => { const [y, m] = r.date.split("-"); return { cat: `${MESES[+m - 1]} ${y.slice(2)}`, t: `${y}-${m}`, trips: +r.totaltrips, pax: +r.totalpassengerscarried, perDay: r0(+r.totaltrips / new Date(+y, +m, 0).getDate()) }; });
  const T = (t) => rows.find((r) => r.t === t);
  const max = rows.reduce((a, r) => (r.trips > a.trips ? r : a));
  const s = {
    first: T("2022-03").trips, jul23: T("2023-07").trips, aug23: T("2023-08").trips, sep23: T("2023-09").trips,
    sep24: T("2024-09").trips, sep25: T("2025-09").trips, sep26: T("2026-09").trips, max: max.trips, maxT: max.t,
    perDaySep26: T("2026-09").perDay, multipleFirst: r0(T("2026-09").trips / T("2022-03").trips), growthYoY: r0((T("2026-09").trips / T("2025-09").trips - 1) * 100),
    growth2425: r0((T("2025-09").trips / T("2024-09").trips - 1) * 100),
    paxSep26: T("2026-09").pax,
    total2025: rows.filter((r) => r.t.startsWith("2025")).reduce((a, r) => a + r.trips, 0),
    janSep2026: rows.filter((r) => r.t.startsWith("2026")).reduce((a, r) => a + r.trips, 0),
    janSep2025: rows.filter((r) => r.t.startsWith("2025") && +r.t.slice(5) <= 9).reduce((a, r) => a + r.trips, 0),
    jun25: T("2025-06").trips, may25: T("2025-05").trips,
  };
  s.growthJanSep = r0((s.janSep2026 / s.janSep2025 - 1) * 100);
  assert(s.first === 3753 && s.sep26 === 1528823 && s.max === 1528823 && s.maxT === "2026-09", "3 753 viagens em março de 2022; 1 528 823 em setembro de 2026, o máximo");
  assert(s.multipleFirst === 407, "setembro de 2026 = 407 vezes março de 2022");
  assert(s.jul23 === 1865 && s.aug23 === 22470 && s.sep23 === 49153, "julho de 2023: 1 865; agosto: 22 470; setembro: 49 153");
  assert(s.perDaySep26 === 50961, "cerca de 51 mil viagens por dia em setembro de 2026");
  assert(s.growthYoY === 50 && s.growth2425 === 187, "setembro: +187% em 2025 e +50% em 2026 face ao ano anterior");
  assert(s.growthJanSep === 81 && s.janSep2026 === 12209292 && s.total2025 === 10477651, "janeiro–setembro de 2026: 12,2 milhões de viagens, +81% face a 2025 e mais do que todo o ano de 2025 (10,5 milhões)");
  write("robotaxis-california-2022-2026", {
    rows: rows.map(({ t, ...r }) => r),
    views: [{
      id: "trips", label: "Viagens por mês", yLabel: "Viagens concluídas com passageiros em robotáxis na Califórnia, por mês", unit: "", decimals: 0, marginLeft: [52, 66],
      labelEvery: 6, labelEveryNarrow: 12,
      series: [{ key: "trips", label: "Viagens", color: "--accent-2" }],
      tipExtra: [{ key: "perDay", label: "Média por dia", suffix: "" }, { key: "pax", label: "Passageiros", suffix: "" }],
      notes: [{ cat: "ago. 23", text: "Agosto de 2023: autorizado o serviço pago sem condutor, a qualquer hora", short: "Sem condutor" }],
    }],
    summary: s,
  }, rawFiles("robotaxis-california"));
}

// 3. Alfabetização, 1900–1950 (UNESCO 1953 e 1957, via OWID)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "literacia-1900-1950", "historic_literacy_omm.csv"), "utf8"));
  const C = { pt: "Portugal", es: "Spain", it: "Italy", gr: "Greece", bg: "Bulgaria", fi: "Finland", fr: "France", br: "Brazil" };
  const pts = (c) => all.filter((r) => r.country === c && +r.year >= 1900 && +r.year <= 1950).map((r) => ({ year: +r.year, v: r1(+r.literacy_rate), src: r.source }));
  const P = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, pts(c)]));
  assert(Object.values(P).every((a) => a.every((q) => /^UNESCO \(195[37]\)$/.test(q.src))), "todos os pontos de 1900–1950 vêm da UNESCO (1953 ou 1957)");
  assert(Object.values(P).every((a) => a.filter((q) => q.year === 1950).every((q) => q.src === "UNESCO (1957)")), "1950 vem sempre de UNESCO (1957)");
  const years = [...new Set(Object.values(P).flat().map((q) => q.year))].sort((a, b) => a - b);
  const rows = years.map((y) => { const r = { x: y }; for (const k of Object.keys(C)) r[k] = P[k].find((q) => q.year === y)?.v ?? null; return r; });
  const v = (k, y) => P[k].find((q) => q.year === y)?.v;
  const s = {
    pt1900: v("pt", 1900), pt1911: v("pt", 1911), pt1920: v("pt", 1920), pt1930: v("pt", 1930), pt1940: v("pt", 1940), pt1950: v("pt", 1950),
    es1900: v("es", 1900), es1940: v("es", 1940), es1950: v("es", 1950), it1901: v("it", 1901), it1931: v("it", 1931), it1950: v("it", 1950),
    gr1907: v("gr", 1907), gr1950: v("gr", 1950), bg1900: v("bg", 1900), bg1934: v("bg", 1934), bg1950: v("bg", 1950),
    fi1900: v("fi", 1900), fi1930: v("fi", 1930), fr1901: v("fr", 1901), br1900: v("br", 1900), br1940: v("br", 1940), br1950: v("br", 1950),
  };
  s.ptGain1900_40 = r1(s.pt1940 - s.pt1900); s.fiGain1900_30 = r1(s.fi1930 - s.fi1900); s.bgGain1900_34 = r1(s.bg1934 - s.bg1900); s.esGain1900_40 = r1(s.es1940 - s.es1900);
  s.grGain1907_28 = r1(v("gr", 1928) - s.gr1907); s.itGain1901_31 = r1(s.it1931 - s.it1901); s.brGain1900_40 = r1(s.br1940 - s.br1900);
  assert(s.grGain1907_28 === 18.6 && s.itGain1901_31 === 26.6 && s.brGain1900_40 === 9.2, "Grécia +18,6 em 21 anos; Itália +26,6 em 30; Brasil +9,2 em 40 (o único que subiu menos)");
  s.ptIll1900 = r1(100 - s.pt1900); s.ptIll1940 = r1(100 - s.pt1940); s.ptIll1950 = r1(100 - s.pt1950);
  assert(s.pt1900 === 26.6 && s.pt1940 === 49.6 && s.pt1950 === 57.5, "Portugal: 26,6% (1900), 49,6% (1940), 57,5% (1950)");
  assert(s.ptGain1900_40 === 23 && s.esGain1900_40 === 35.5 && s.fiGain1900_30 === 45.3 && s.bgGain1900_34 === 39, "ganhos: Portugal +23 pontos em 40 anos; Espanha +35,5; Finlândia +45,3 em 30; Bulgária +39 em 34");
  assert(s.es1900 === 41.3 && s.bg1900 === 29.6 && s.fi1900 === 38.8 && s.br1900 === 34.7 && s.it1901 === 51.8 && s.fr1901 === 83.5, "pontos de partida por volta de 1900");
  assert(s.es1950 === 82.5 && s.it1950 === 87.5 && s.gr1950 === 72.5 && s.bg1950 === 77.5 && s.br1950 === 47.5, "1950 (pontos médios dos intervalos da UNESCO de 1957)");
  write("alfabetizacao-portugal-europa-1900-1950", {
    rows,
    config: {
      x: { min: 1900, max: 1950, ticks: [1900, 1910, 1920, 1930, 1940, 1950], tableLabel: "Ano" },
      y: { label: "População que sabe ler (% dos recenseados com idade mínima, que varia por país)", suffix: "%", decimals: 1, linMin: 0, linMax: 100, logDefault: false, linTicks: [0, 25, 50, 75, 100] },
      scaleToggle: false, dots: true, gaps: false,
      series: [
        { key: "fr", label: "França", short: "Fra.", color: "--muted", width: 1.6 },
        { key: "it", label: "Itália", short: "Itá.", color: "--muted", width: 1.6 },
        { key: "fi", label: "Finlândia", short: "Fin.", color: "--muted", width: 1.6 },
        { key: "gr", label: "Grécia", short: "Gré.", color: "--muted", width: 1.6 },
        { key: "bg", label: "Bulgária", short: "Bul.", color: "--muted", width: 1.6 },
        { key: "br", label: "Brasil", short: "Bra.", color: "--muted", width: 1.6 },
        { key: "es", label: "Espanha", short: "Esp.", color: "--accent-2", width: 2.2 },
        { key: "pt", label: "Portugal", short: "Port.", color: "--accent", width: 2.6 },
      ],
      labelMargin: [56, 96],
      annotations: [
        { x: 1900, key: "pt", text: "1900: 26,6%", short: "26,6%", dx: 6, dy: 18, anchor: "start", strong: true },
        { x: 1940, key: "pt", text: "1940: 49,6%", short: "49,6%", dx: -8, dy: -10, anchor: "end", strong: true },
      ],
      howToRead: "Cada ponto é um recenseamento (de 1900 a 1948) e cada linha liga os recenseamentos de um país. O ponto de 1950 é uma estimativa por intervalo da UNESCO de 1957 (usa-se o meio do intervalo). Como a idade mínima e o critério de «saber ler» mudam de país para país, a comparação entre linhas é aproximada; a evolução dentro de cada país é mais fiável.",
    },
    summary: s,
  }, rawFiles("literacia-1900-1950"));
}
