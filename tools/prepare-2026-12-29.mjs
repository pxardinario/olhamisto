// Transformação reprodutível dos dados brutos da edição de 2026-12-29.
// Uso: node tools/prepare-2026-12-29.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: bars, columns, lines — ver assets/js/charts.js. A Chave do Dia usa raw/chave-aniversarios/.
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
  return { d, get, updated: d.updated };
}
const SUMMARY = {};

// 1. O euro em 2026: taxas de referência diárias do BCE (EXR, D.<moeda>.EUR.SP00.A)
{
  const dir = "euro-2026", id = "euro-moedas-2025-2026";
  const rows0 = parseCSV(fs.readFileSync(path.join(RAW, dir, "ecb_EXR_D_x_EUR_SP00_A_2024-12-20_2026-12-28.csv"), "utf8"));
  const R = {};
  for (const r of rows0) if (r.OBS_VALUE !== "") (R[r.CURRENCY] ??= {})[r.TIME_PERIOD] = +r.OBS_VALUE;
  const last = rows0.map((r) => r.TIME_PERIOD).sort().at(-1);
  assert(last === "2026-12-28", "euro: última observação a 28-12-2026");
  const T0 = "2024-12-31", T1 = "2025-12-31";
  const NAMES = {
    USD: ["Dólar dos EUA", "Dólar EUA"], CNY: ["Yuan (China)", "Yuan"], KRW: ["Won (Coreia do Sul)", "Won"], NOK: ["Coroa norueguesa", "Coroa NO"],
    HKD: ["Dólar de Hong Kong", "Dólar HK"], SGD: ["Dólar de Singapura", "Dólar SG"], ISK: ["Coroa islandesa", "Coroa IS"], MYR: ["Ringgit (Malásia)", "Ringgit"],
    AUD: ["Dólar australiano", "Dólar AU"], BRL: ["Real (Brasil)", "Real"], JPY: ["Iene (Japão)", "Iene"], INR: ["Rupia indiana", "Rupia IN"],
    ILS: ["Novo shekel (Israel)", "Shekel"], HUF: ["Forint (Hungria)", "Forint"], CAD: ["Dólar canadiano", "Dólar CA"], GBP: ["Libra esterlina", "Libra"],
    NZD: ["Dólar neozelandês", "Dólar NZ"], THB: ["Baht (Tailândia)", "Baht"], ZAR: ["Rand (África do Sul)", "Rand"], CHF: ["Franco suíço", "Franco CH"],
    PHP: ["Peso filipino", "Peso PH"], DKK: ["Coroa dinamarquesa", "Coroa DK"], IDR: ["Rupia indonésia", "Rupia ID"], MXN: ["Peso mexicano", "Peso MX"],
    CZK: ["Coroa checa", "Coroa CZ"], SEK: ["Coroa sueca", "Coroa SE"], RON: ["Leu romeno", "Leu"], PLN: ["Zloty (Polónia)", "Zloty"], TRY: ["Lira turca", "Lira"],
  };
  const cur = Object.keys(R).sort();
  assert(cur.length === 30 && cur.includes("BGN"), "euro: 30 moedas na descarga (inclui o lev búlgaro)");
  assert(R.BGN[last] == null && R.BGN[T1] === 1.9558, "euro: lev sem cotação em 2026 (Bulgária na zona euro desde 1-1-2026), 1,9558 em 31-12-2025");
  const codes = cur.filter((c) => c !== "BGN");
  assert(codes.length === 29 && codes.every((c) => NAMES[c]), "euro: 29 moedas com nome");
  for (const c of codes) assert(R[c][T0] > 0 && R[c][T1] > 0 && R[c][last] > 0, `euro: ${c} com taxa a ${T0}, ${T1} e ${last}`);
  const ch = (c, a, b) => (R[c][b] / R[c][a] - 1) * 100;
  const rows = codes.map((c) => ({ label: NAMES[c][0], short: NAMES[c][1], code: c, y2026: r1(ch(c, T1, last)), y2025: r1(ch(c, T0, T1)), highlight: c === "USD" || c === "CNY",
    note: `1 euro = ${String(R[c][T1]).replace(".", ",")} ${c} a 31-12-2025 e ${String(R[c][last]).replace(".", ",")} ${c} a 28-12-2026` }));
  const neg26 = rows.filter((r) => r.y2026 < 0).length, pos25 = rows.filter((r) => r.y2025 > 0).length;
  const usd26 = ch("USD", T1, last), usd25 = ch("USD", T0, T1), cny26 = ch("CNY", T1, last), krw26 = ch("KRW", T1, last), try26 = ch("TRY", T1, last), gbp26 = ch("GBP", T1, last), chf26 = ch("CHF", T1, last), jpy26 = ch("JPY", T1, last);
  const minK = rows.reduce((a, b) => (b.y2026 < a.y2026 ? b : a));
  // máximo e mínimo do dólar em 2026
  const usdDays = Object.keys(R.USD).filter((t) => t >= "2026-01-01").sort();
  const usdMax = usdDays.reduce((a, b) => (R.USD[b] > R.USD[a] ? b : a)), usdMin = usdDays.reduce((a, b) => (R.USD[b] < R.USD[a] ? b : a));
  // câmbio cruzado dólar–yuan implícito
  const cnyUsd0 = R.CNY[T1] / R.USD[T1], cnyUsd1 = R.CNY[last] / R.USD[last];
  const S = {
    usd2025start: R.USD[T0], usd2025end: R.USD[T1], usdLast: R.USD[last], usd26: r1(usd26), usd25: r1(usd25), cny26: r1(cny26), krw26: r1(krw26), try26: r1(try26), gbp26: r1(gbp26), chf26: r1(chf26), jpy26: r1(jpy26),
    neg26, pos25, n: rows.length, minCode: minK.code, usdMaxDate: usdMax, usdMax: R.USD[usdMax], usdMinDate: usdMin, usdMin: R.USD[usdMin],
    cnyPerUsd2025end: r2(cnyUsd0), cnyPerUsdLast: r2(cnyUsd1), usdCny26: r1((cnyUsd1 / cnyUsd0 - 1) * 100), last,
  };
  assert(S.usd26 === -9.1 && S.usd25 === 13.1, "euro: −9,1% face ao dólar em 2026; +13,1% em 2025");
  assert(S.usd2025start === 1.0389 && S.usd2025end === 1.175 && S.usdLast === 1.0677, "euro: 1 euro = 1,0389 USD a 31-12-2024, 1,175 a 31-12-2025 e 1,0677 a 28-12-2026");
  assert(S.usdMinDate === "2026-12-28" && S.usdMaxDate === "2026-01-28" && S.usdMax === 1.1974, "euro: mínimo de 2026 face ao dólar a 28-12 (1,0677); máximo a 28-01 (1,1974)");
  assert(S.cny26 === -13.3 && S.krw26 === -15.7 && S.minCode === "KRW", "euro: −13,3% face ao yuan e −15,7% face ao won (a maior descida)");
  assert(S.neg26 === 21 && S.n === 29, "euro: desceu face a 21 das 29 moedas em 2026");
  assert(S.try26 === 9.2, "euro: +9,2% face à lira turca em 2026");
  assert(S.pos25 === 21, "euro: subiu face a 21 das 29 moedas em 2025");
  assert(S.usdCny26 === -4.5 && S.cnyPerUsd2025end === 7 && S.cnyPerUsdLast === 6.68, "euro: o dólar perdeu 4,5% face ao yuan (de 7,00 para 6,68 yuan por dólar)");
  S.pln26 = r1(ch("PLN", T1, last)); S.ron26 = r1(ch("RON", T1, last));
  assert(S.pln26 === 5.3 && S.ron26 === 4.9, "euro: +5,3% face ao zloty e +4,9% face ao leu em 2026");
  SUMMARY[id] = S;
  write(id, {
    rows,
    config: {
      views: [
        { id: "y2026", label: "Em 2026", key: "y2026", axisLabel: "Variação do valor do euro de 31-12-2025 a 28-12-2026 (%)", axisShort: "Variação em 2026 (%)", ref: 0 },
        { id: "y2025", label: "Em 2025", key: "y2025", axisLabel: "Variação do valor do euro de 31-12-2024 a 31-12-2025 (%)", axisShort: "Variação em 2025 (%)", ref: 0 },
      ],
      unit: "%", decimals: 1, posLabel: "O euro valorizou-se", negLabel: "O euro desvalorizou-se", highlightColor: "--ink", highlightLabel: "Dólar dos EUA e yuan",
      sorts: [["value", "Pela variação"], ["label", "Por ordem alfabética"]],
      howToRead: "Cada barra é uma moeda e mostra quanto mudou o valor do euro nessa moeda: à direita do zero, um euro passou a comprar mais unidades dessa moeda; à esquerda, menos. O botão alterna entre 2026 (até 28 de dezembro) e 2025. Taxas de referência do Banco Central Europeu.",
    },
    summary: S,
  }, rawFiles(dir));
}

// 2. Preços dos alimentos ao consumidor por produto: novembro de 2026 face a novembro de 2019 (Eurostat prc_fpmt_m, HICP, 2025 = 100)
{
  const dir = "alimentos-2019-2026", id = "alimentos-precos-produto-portugal-2019-2026";
  const J = jsonstat(path.join(RAW, dir, "eurostat_prc_fpmt_m_HICP_I25_PT_ES_EU27_2019-2026.json"));
  assert(J.updated.startsWith("2026-12-22"), "alimentos: conjunto atualizado a 22-12-2026");
  const v = (geo, c, t) => J.get({ geo, coicop18: c, indx: "HICP", unit: "I25", freq: "M", time: t });
  const ch = (geo, c) => { const a = v(geo, c, "2019-11"), b = v(geo, c, "2026-11"); return a && b ? (b / a - 1) * 100 : null; };
  const P = [
    ["CP01148", "Ovos", "Ovos"], ["CP011221", "Carne de bovino", "Bovino"], ["CP011223", "Carne de ovino e caprino", "Ovino/caprino"], ["CP01142", "Leite magro", "Leite magro"],
    ["CP01141", "Leite gordo", "Leite gordo"], ["CP01115", "Massas alimentícias", "Massas"], ["CP01162", "Citrinos", "Citrinos"], ["CP011751", "Batatas", "Batatas"],
    ["CP01185", "Chocolate e cacau", "Chocolate"], ["CP0117", "Legumes e hortícolas", "Legumes"], ["CP011224", "Carne de aves", "Aves"],
    ["CP0113", "Peixe e marisco", "Peixe"], ["CP011513", "Azeite", "Azeite"], ["CP01111", "Cereais", "Cereais"], ["CP01152", "Manteiga", "Manteiga"],
    ["CP0123", "Chá e outras infusões", "Chá"], ["CP01181", "Açúcar", "Açúcar"], ["CP01145", "Queijo", "Queijo"], ["CP01193", "Condimentos e molhos", "Molhos"],
    ["CP0122", "Café", "Café"], ["CP011225", "Carne de coelho e lebre", "Coelho"], ["CP011222", "Carne de porco", "Porco"], ["CP0121", "Sumos", "Sumos"],
    ["CP01186", "Gelados", "Gelados"], ["CP01146", "Iogurtes", "Iogurtes"], ["CP0213", "Cerveja", "Cerveja"], ["CP02121", "Vinho", "Vinho"], ["CP01168", "Frutos de casca rija", "Frutos secos"],
  ];
  for (const [c] of P) assert(ch("PT", c) != null && ch("ES", c) != null, `alimentos: ${c} com valor em Portugal e Espanha em nov. 2019 e nov. 2026`);
  const total = { label: "Alimentação (total)", short: "Alimentação", code: "CP011", pt: r1(ch("PT", "CP011")), es: r1(ch("ES", "CP011")), highlight: true };
  const rows = [total, ...P.map(([c, label, short]) => ({ label, short, code: c, pt: r1(ch("PT", c)), es: r1(ch("ES", c)), highlight: false }))];
  const prod = rows.slice(1), byPt = [...prod].sort((a, b) => b.pt - a.pt);
  const above = prod.filter((r) => r.pt > total.pt).length;
  const S = {
    ptFood: total.pt, esFood: total.es, euFood: r1(ch("EU27_2020", "CP011")), ptEggs: r1(ch("PT", "CP01148")), ptBeef: r1(ch("PT", "CP011221")), ptLamb: r1(ch("PT", "CP011223")),
    ptWine: r1(ch("PT", "CP02121")), ptBeer: r1(ch("PT", "CP0213")), ptYog: r1(ch("PT", "CP01146")), ptNuts: r1(ch("PT", "CP01168")), ptFish: r1(ch("PT", "CP0113")),
    ptCoffee: r1(ch("PT", "CP0122")), ptOlive: r1(ch("PT", "CP011513")), ptPork: r1(ch("PT", "CP011222")), ptPoultry: r1(ch("PT", "CP011224")),
    esBeef: r1(ch("ES", "CP011221")), esEggs: r1(ch("ES", "CP01148")), euEggs: r1(ch("EU27_2020", "CP01148")), esWine: r1(ch("ES", "CP02121")),
    top1: byPt[0].code, top2: byPt[1].code, top3: byPt[2].code, bottom: byPt.at(-1).code, nProducts: prod.length, aboveTotal: above,
    ptBreadMissingEs: v("ES", "CP011131", "2019-11") == null,
  };
  assert(S.ptFood === 40.7 && S.esFood === 40.1 && S.euFood === 39.6, "alimentos: +40,7% em Portugal, +40,1% em Espanha, +39,6% na UE");
  assert(S.ptEggs === 90.1 && S.ptBeef === 81.7 && S.ptLamb === 78.6, "alimentos: ovos +90,1%, bovino +81,7%, ovino e caprino +78,6%");
  assert(S.top1 === "CP01148" && S.top2 === "CP011221" && S.top3 === "CP011223" && S.bottom === "CP01168", "alimentos: ovos, bovino e ovino no topo; frutos de casca rija no fundo");
  assert(S.ptWine === 7 && S.ptBeer === 8.7 && S.ptYog === 11.4 && S.ptNuts === -0.5, "alimentos: vinho +7,0%, cerveja +8,7%, iogurtes +11,4%, frutos de casca rija −0,5%");
  assert(S.esBeef === 64 && S.esEggs === 89.9 && S.euEggs === 62.2, "alimentos: Espanha bovino +64,0% e ovos +89,9%; UE ovos +62,2%");
  assert(S.ptFish === 44.9 && S.ptPork === 30.8 && S.ptPoultry === 45.4 && S.ptCoffee === 31.8, "alimentos: peixe +44,9%, porco +30,8%, aves +45,4%, café +31,8%");
  assert(S.nProducts === 28, "alimentos: 28 produtos no gráfico");
  SUMMARY[id] = S;
  write(id, {
    rows,
    config: {
      views: [
        { id: "pt", label: "Portugal", key: "pt", axisLabel: "Variação dos preços no consumidor, nov. 2026 face a nov. 2019 (%)", axisShort: "Variação desde nov. 2019 (%)", ref: total.pt, refLabel: `Alimentação: +${String(total.pt).replace(".", ",")}%` },
        { id: "es", label: "Espanha", key: "es", axisLabel: "Variação dos preços no consumidor, nov. 2026 face a nov. 2019 (%)", axisShort: "Variação desde nov. 2019 (%)", ref: total.es, refLabel: `Alimentação: +${String(total.es).replace(".", ",")}%` },
      ],
      unit: "%", decimals: 1, posLabel: "Subida", negLabel: "Descida", highlightColor: "--ink", highlightLabel: "Alimentação (total)", pinned: ["Alimentação (total)"],
      sorts: [["value", "Pela subida"], ["label", "Por ordem alfabética"]],
      howToRead: "Cada barra é um produto e mostra quanto subiu o seu preço no consumidor entre novembro de 2019 e novembro de 2026. A barra escura, no topo, e a linha tracejada são o conjunto da alimentação: os produtos com barra mais comprida do que a linha subiram mais do que a média. O botão mostra os mesmos produtos em Espanha.",
    },
    summary: S,
  }, rawFiles(dir));
}

// 3. Neve no hemisfério norte por mês: 1972–1981 face a 2016–2025 (Rutgers Global Snow Lab, via catálogo da OWID)
{
  const dir = "neve-hemisferio-norte", id = "neve-hemisferio-norte-1972-2025";
  const all = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_catalog_snow_cover_extent.csv"), "utf8")).filter((r) => r.location === "Northern Hemisphere");
  const V = {};
  for (const r of all) { const [y, m] = r.date.split("-").map(Number); (V[m] ??= {})[y] = +r.snow_cover_extent / 1e6; }
  const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const MS = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  const yrs = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const first = Math.min(...all.map((r) => +r.date.slice(0, 4)));
  assert(first === 1972, "neve: série da cópia da OWID começa em 1972");
  const rows = MES.map((nome, i) => {
    const m = i + 1;
    for (const y of [...yrs(1972, 1981), ...yrs(2016, 2025)]) if (!(V[m][y] > 0)) assert(false, `neve: ${nome} ${y} com valor`);
    const a = mean(yrs(1972, 1981).map((y) => V[m][y])), b = mean(yrs(2016, 2025).map((y) => V[m][y]));
    return { cat: MS[i], nome, antes: r2(a), depois: r2(b), dif: r2(b - a), pct: r1((b / a - 1) * 100) };
  });
  assert(true, "neve: todos os meses de 1972–1981 e 2016–2025 com valor");
  const byPct = [...rows].sort((p, q) => p.pct - q.pct);
  const jun = rows[5], jul = rows[6], mai = rows[4], nov = rows[10], out = rows[9], ago = rows[7];
  const annual = (ys) => mean(ys.map((y) => mean(MES.map((_, i) => V[i + 1][y]))));
  const jun2026 = V[6][2026];
  const junRank2026 = Object.values(V[6]).filter((x) => x < jun2026).length + 1;
  const junMinY = +Object.keys(V[6]).reduce((a, b) => (V[6][b] < V[6][a] ? b : a));
  const lastDate = all.map((r) => r.date).sort().at(-1);
  const S = {
    jun72: jun.antes, jun16: jun.depois, junPct: jun.pct, julPct: jul.pct, maiPct: mai.pct, agoPct: ago.pct, novPct: nov.pct, outPct: out.pct,
    minMonth: byPct[0].nome, jun2026: r2(jun2026), junRank2026, junN: Object.keys(V[6]).length, junMinY, junMin: r2(V[6][junMinY]),
    annual72: r1(annual(yrs(1972, 1981))), annual16: r1(annual(yrs(2016, 2025))), annualPct: r1((annual(yrs(2016, 2025)) / annual(yrs(1972, 1981)) - 1) * 100),
    rising: rows.filter((r) => r.pct > 0).map((r) => r.cat), lastDate,
  };
  assert(S.jun72 === 12.31 && S.jun16 === 6.54 && S.junPct === -46.9, "neve: junho de 12,31 para 6,54 milhões de km² (−46,9%)");
  assert(S.julPct === -48.9 && S.minMonth === "julho" && S.agoPct === -33.4, "neve: julho −48,9% (a maior descida); agosto −33,4%");
  assert(S.maiPct === -18.7, "neve: maio −18,7%");
  assert(S.novPct === 10.6 && S.outPct === 9.3 && S.rising.join() === "jan.,out.,nov.,dez.", "neve: novembro +10,6% e outubro +9,3%; sobem só janeiro, outubro, novembro e dezembro");
  assert(S.annualPct === -4.3 && S.annual72 === 25.7 && S.annual16 === 24.6, "neve: média anual de 25,7 para 24,6 milhões de km² (−4,3%)");
  assert(S.jun2026 === 6.23 && S.junMinY === 2012 && S.junMin === 4.92, "neve: junho de 2026 com 6,23 milhões de km²; mínimo em 2012 (4,92)");
  S.janPct = rows[0].pct; S.fevPct = rows[1].pct;
  assert(S.janPct === 1 && S.fevPct === -3.1, "neve: janeiro +1,0% e fevereiro −3,1%");
  assert(S.lastDate === "2026-11-15", "neve: último mês na cópia da OWID é novembro de 2026");
  SUMMARY[id] = S;
  write(id, {
    rows,
    views: [
      { id: "pct", label: "Variação (%)", yLabel: "Área coberta de neve no hemisfério norte, média de 2016–2025 face à de 1972–1981 (%)", unit: "%", decimals: 1, marginLeft: [36, 44], valueLabels: true, valueLabelsNarrow: false,
        series: [{ key: "pct", label: "Variação face a 1972–1981", color: "--accent-2", negColor: "--accent-3" }],
        tipExtra: [{ label: "1972–1981 (milhões de km²)", key: "antes", suffix: "" }, { label: "2016–2025 (milhões de km²)", key: "depois", suffix: "" }] },
      { id: "dif", label: "Milhões de km²", yLabel: "Área coberta de neve no hemisfério norte, diferença entre as médias de 2016–2025 e 1972–1981 (milhões de km²)", unit: "", decimals: 2, marginLeft: [36, 44], valueLabels: true, valueLabelsNarrow: false,
        series: [{ key: "dif", label: "Diferença face a 1972–1981 (milhões de km²)", color: "--accent-2", negColor: "--accent-3" }],
        tipExtra: [{ label: "1972–1981 (milhões de km²)", key: "antes", suffix: "" }, { label: "2016–2025 (milhões de km²)", key: "depois", suffix: "" }] },
    ],
    howToRead: "Cada coluna é um mês do ano. Compara a área média coberta de neve nesse mês na década de 2016–2025 com a da década de 1972–1981: abaixo do zero, há hoje menos neve; acima, mais. O botão alterna entre a variação em percentagem e em milhões de quilómetros quadrados.",
    summary: S,
  }, rawFiles(dir));
}

// 4. Taxa de poupança bruta das famílias (Eurostat nasa_10_ki, SRG_S14_S15, % do rendimento disponível bruto ajustado)
{
  const dir = "poupanca-familias", id = "poupanca-familias-portugal-1995-2025";
  const J = jsonstat(path.join(RAW, dir, "eurostat_nasa_10_ki_SRG_S14_S15_2026-11-16.json"));
  assert(J.updated.startsWith("2026-11-16"), "poupança: conjunto atualizado a 16-11-2026");
  const v = (geo, y) => J.get({ geo, time: String(y) });
  const st = (geo, y) => J.d.status?.[(() => { let k = 0, s = 1; const c = { freq: "A", unit: "PC", na_item: "SRG_S14_S15", sector: "S14_S15", geo, time: String(y) }; const str = []; for (let i = J.d.id.length - 1; i >= 0; i--) { str[i] = s; s *= J.d.size[i]; } J.d.id.forEach((dim, i) => { k += J.d.dimension[dim].category.index[c[dim]] * str[i]; }); return k; })()] || "";
  const years = Array.from({ length: 31 }, (_, i) => 1995 + i);
  for (const y of years) assert(v("PT", y) != null && v("ES", y) != null, `poupança: Portugal e Espanha com valor em ${y}`);
  assert(v("EU27_2020", 1998) == null && v("EU27_2020", 1999) != null, "poupança: UE-27 só desde 1999");
  const rows = years.map((y) => ({ x: y, label: String(y), pt: r1(v("PT", y)), ue: v("EU27_2020", y) == null ? null : r1(v("EU27_2020", y)), es: r1(v("ES", y)) }));
  const pt = Object.fromEntries(years.map((y) => [y, v("PT", y)]));
  const since = (y0) => years.filter((y) => y > 2002 && y !== y0).every((y) => pt[y] < pt[y0]);
  const minY = years.reduce((a, b) => (pt[b] < pt[a] ? b : a));
  const S = {
    pt2024: r1(pt[2024]), pt2025: r1(pt[2025]), pt2025flag: st("PT", 2025), pt2024flag: st("PT", 2024), pt2019: r1(pt[2019]), pt2020: r1(pt[2020]), pt2002: r1(pt[2002]), pt1995: r1(pt[1995]),
    ptMinY: minY, ptMin: r1(pt[minY]), eu2025: r1(v("EU27_2020", 2025)), eu2024: r1(v("EU27_2020", 2024)), eu2019: r1(v("EU27_2020", 2019)), es2025: r1(v("ES", 2025)),
    highestSince2002: since(2024), gapEu2019: r1(v("EU27_2020", 2019) - pt[2019]), gapEu2025: r1(v("EU27_2020", 2025) - pt[2025]),
  };
  assert(S.pt2024 === 12.9 && S.pt2025 === 12.3 && S.pt2025flag === "p" && S.pt2024flag === "", "poupança: Portugal 12,9% em 2024 e 12,3% (provisório) em 2025");
  assert(S.highestSince2002 && S.pt2002 === 13, "poupança: 2024 é o valor mais alto desde 2002 (13,0%), acima de todos os anos de 2003 a 2025");
  assert(S.pt2020 === 12.1 && S.pt2019 === 7, "poupança: 7,0% em 2019 e 12,1% em 2020");
  assert(S.ptMinY === 2017 && S.ptMin === 6.5, "poupança: mínimo de 6,5% em 2017 (6,6% em 2014)");
  assert(S.eu2025 === 14.3 && S.eu2019 === 12.2 && S.gapEu2019 === 5.2 && S.gapEu2025 === 2, "poupança: UE 12,2% em 2019 e 14,3% em 2025; distância de 5,2 para 2,0 pontos");
  S.pt2022 = r1(pt[2022]);
  assert(S.pt2022 === 7.3, "poupança: 7,3% em 2022");
  assert(S.pt1995 === 14.3 && S.es2025 === 11.9, "poupança: Portugal 14,3% em 1995; Espanha 11,9% em 2025");
  SUMMARY[id] = S;
  write(id, {
    rows,
    config: {
      x: { min: 1995, max: 2025, ticks: [1995, 2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Ano" },
      y: { label: "Taxa de poupança bruta das famílias (% do rendimento disponível bruto)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 20, linTicks: [0, 5, 10, 15, 20] },
      series: [
        { key: "pt", label: "Portugal", short: "Portugal", color: "--accent", width: 3 },
        { key: "ue", label: "UE-27 (desde 1999)", short: "UE-27", color: "--ink-3", width: 1.8, dash: true },
        { key: "es", label: "Espanha", short: "Espanha", color: "--accent-2", width: 2 },
      ],
      dots: false, labelMargin: [72, 96], shortEndLabels: true, labelAtLastX: true,
      shade: [{ from: 2020, to: 2021, label: "Pandemia", short: "Pandemia", top: true }],
      annotations: [
        { x: 2017, key: "pt", text: "2017: 6,5%", short: "6,5%", anchor: "middle", dx: 0, dy: 16 },
        { x: 2024, key: "pt", text: "2024: 12,9%", short: "12,9%", anchor: "end", dx: -6, dy: -10 },
      ],
      howToRead: "Parte do rendimento disponível que as famílias não gastaram em consumo, ano a ano. A faixa cinzenta marca os anos da pandemia (2020 e 2021). O valor de Portugal em 2025 é provisório. A linha tracejada é a UE-27, que o Eurostat só calcula desde 1999.",
    },
    summary: S,
  }, rawFiles(dir));
}

// Chave do Dia: o paradoxo do aniversário (probabilidades exatas + nascimentos nos EUA, SSA 2000–2014, via FiveThirtyEight)
{
  const dir = "chave-aniversarios";
  // probabilidade de pelo menos uma coincidência entre n pessoas, com 365 dias igualmente prováveis
  const pShared = (n) => { let q = 1; for (let i = 0; i < n; i++) q *= (365 - i) / 365; return 1 - q; };
  const pMine = (n) => 1 - (364 / 365) ** n; // alguém entre n outras pessoas faz anos no mesmo dia que uma pessoa dada
  let n50 = 1; while (pShared(n50) < 0.5) n50++;
  let n50mine = 1; while (pMine(n50mine) < 0.5) n50mine++;
  const B = parseCSV(fs.readFileSync(path.join(RAW, dir, "US_births_2000-2014_SSA.csv"), "utf8")).map((r) => ({ y: +r.year, m: +r.month, d: +r.date_of_month, b: +r.births }));
  const byDay = {};
  for (const r of B) if (!(r.m === 2 && r.d === 29)) (byDay[`${r.m}-${r.d}`] ??= []).push(r.b);
  const avg = Object.entries(byDay).map(([k, a]) => [k, mean(a), a.length]);
  assert(avg.length === 365 && avg.every(([, , n]) => n === 15), "chave: 365 dias do calendário, 15 anos cada (2000–2014, sem 29 de fevereiro)");
  avg.sort((a, b) => a[1] - b[1]);
  const lo = avg[0], hi = avg.at(-1), avgAll = mean(B.filter((r) => !(r.m === 2 && r.d === 29)).map((r) => r.b));
  // probabilidade exata com a distribuição real dos nascimentos por dia do calendário (inclui 29 de fevereiro): 1 − n!·e_n(p)
  const tot = {}; for (const r of B) tot[`${r.m}-${r.d}`] = (tot[`${r.m}-${r.d}`] || 0) + r.b;
  const p = Object.values(tot), Z = sum(p), pr = p.map((x) => x / Z);
  const realShared = (n) => { const e = new Array(n + 1).fill(0); e[0] = 1; for (const x of pr) for (let k = n; k >= 1; k--) e[k] += e[k - 1] * x; let f = 1; for (let k = 2; k <= n; k++) f *= k; return 1 - f * e[n]; };
  const S = {
    n50, p23: r1(pShared(23) * 100), pairs23: (23 * 22) / 2, p23mine22: r1(pMine(22) * 100), n50mine, p50: r1(pShared(50) * 100), p57: r1(pShared(57) * 100), p70: r2(pShared(70) * 100),
    real23: r2(realShared(23) * 100), uni23: r2(pShared(23) * 100),
    loDay: lo[0], loAvg: Math.round(lo[1]), hiDay: hi[0], hiAvg: Math.round(hi[1]), avgDay: Math.round(avgAll), births: sum(B.map((r) => r.b)),
  };
  assert(S.n50 === 23 && S.p23 === 50.7 && S.pairs23 === 253, "chave: 23 pessoas chegam para passar os 50% (50,7%), 253 pares");
  assert(S.p23mine22 === 5.9 && S.n50mine === 253, "chave: entre 22 outras pessoas, 5,9% de alguém fazer anos no mesmo dia que uma pessoa dada; 253 para chegar a 50%");
  assert(S.p50 === 97 && S.p70 === 99.92, "chave: 50 pessoas, 97,0%; 70 pessoas, 99,92%");
  assert(S.loDay === "12-25" && S.loAvg === 6438 && S.hiDay === "9-12" && S.hiAvg === 12735 && S.avgDay === 11351, "chave: 25 de dezembro, 6 438 nascimentos em média; 12 de setembro, 12 735; média 11 351");
  assert(S.real23 > S.uni23 && S.real23 < S.uni23 + 0.5, `chave: com a distribuição real dos EUA, 23 pessoas dão ${S.real23}% (contra ${S.uni23}%)`);
  SUMMARY.chave = S;
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-29.json"), JSON.stringify(SUMMARY, null, 1));
console.log(JSON.stringify(SUMMARY, null, 1));
