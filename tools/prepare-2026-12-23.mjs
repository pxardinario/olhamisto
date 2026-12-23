// Transformação reprodutível dos dados brutos da edição de 2026-12-23.
// Uso: node tools/prepare-2026-12-23.mjs
// Lê raw/<peça>/* e escreve site/data/datasets/<id>/data.json; copia os brutos para site/data/datasets/<id>/raw/.
// Renderizadores genéricos usados: dumbbell, lines (com vistas e formato de horas), bars — ver assets/js/charts.js.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "site", "data", "datasets");

const r1 = (x) => Math.round(x * 10) / 10;
const sum = (a) => a.reduce((p, q) => p + q, 0);
function assert(cond, msg) { if (!cond) { console.error("FALHOU:", msg); process.exitCode = 1; } else console.log("ok:", msg); }
function write(id, data, rawFiles) {
  const dir = path.join(OUT, id);
  fs.mkdirSync(path.join(dir, "raw"), { recursive: true });
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data, null, 1));
  for (const f of rawFiles) fs.copyFileSync(f, path.join(dir, "raw", path.basename(f)));
}
const rawFiles = (dir) => fs.readdirSync(path.join(RAW, dir)).map((f) => path.join(RAW, dir, f));
// CSV simples com campos entre aspas
function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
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
const SUMMARY = {};
const pt1 = (x, d = 1) => x.toFixed(d).replace(".", ",");
const EU27 = ["BE", "BG", "CZ", "DK", "DE", "EE", "IE", "EL", "ES", "FR", "HR", "IT", "CY", "LV", "LT", "LU", "HU", "MT", "NL", "AT", "PL", "PT", "RO", "SI", "SK", "FI", "SE"];
const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia", EU27_2020: "UE" };

// 1. Beber álcool todos os dias, EU-SILC 2025 (Eurostat ilc_hch23)
const pct = (a, b) => (b / a - 1) * 100;
const r2 = (x) => Math.round(x * 100) / 100;

// 1. Receitas de viagens e turismo (exportações de serviços de viagens) em % do PIB, UE, 2013–2025
{
  const dir = "receitas-turismo-ue";
  const T = jsonstat(path.join(RAW, dir, "eurostat_bop_its6_det_SD_CRE_2026-12-23.json"));
  const G = jsonstat(path.join(RAW, dir, "eurostat_nama_10_gdp_B1GQ_CP_MEUR_2026-12-23.json"));
  const cre = (g, t) => T.get({ bop_item: "SD", partner: "WRL_REST", currency: "MIO_EUR", stk_flow: "CRE", geo: g, time: String(t) });
  const gdp = (g, t) => G.get({ na_item: "B1GQ", unit: "CP_MEUR", geo: g, time: String(t) });
  const share = (g, t) => (cre(g, t) == null || gdp(g, t) == null ? null : (100 * cre(g, t)) / gdp(g, t));
  const rows = [];
  for (const g of EU27) {
    const a = share(g, 2013), b = share(g, 2025), c = share(g, 2019);
    if (a == null || b == null) { console.log("sem dados:", g, a, b); continue; }
    rows.push({ label: NAMES[g], code: g, a: r2(a), b: r2(b), c: c == null ? null : r2(c), highlight: g === "PT", flag2025: T.flag({ bop_item: "SD", partner: "WRL_REST", currency: "MIO_EUR", stk_flow: "CRE", geo: g, time: "2025" }) || undefined });
  }
  const rank = [...rows].sort((p, q) => q.b - p.b);
  const s = {
    pt2010: r1(share("PT", 2010)), pt2013: r1(share("PT", 2013)), cre2013: cre("PT", 2013), pt2019: r1(share("PT", 2019)), pt2020: r1(share("PT", 2020)), pt2025: r1(share("PT", 2025)), pt2024: r1(share("PT", 2024)),
    ptCre2010: cre("PT", 2010), ptCre2025: cre("PT", 2025), ptGdp2025: gdp("PT", 2025),
    eu2025: r1(share("EU27_2020", 2025)), eu2013: r1(share("EU27_2020", 2013)), es2025: r1(share("ES", 2025)), el2025: r2(share("EL", 2025)), pt2025_2: r2(share("PT", 2025)),
    hr2025: r1(share("HR", 2025)), mt2025: r1(share("MT", 2025)), cy2025: r1(share("CY", 2025)), de2025: r1(share("DE", 2025)),
    ptRank2025: rank.findIndex((q) => q.code === "PT") + 1, n: rows.length, top: rank.slice(0, 6).map((q) => `${q.code} ${q.b}`),
    ptRank2013: [...rows].sort((p, q) => q.a - p.a).findIndex((q) => q.code === "PT") + 1,
    ptMult: r1(cre("PT", 2025) / cre("PT", 2013)), ptGdpMult: r1(gdp("PT", 2025) / gdp("PT", 2013)),
    euCre2025: cre("EU27_2020", 2025), ptShareOfEu: r1((100 * cre("PT", 2025)) / cre("EU27_2020", 2025)),
    updatedBop: T.updated, updatedGdp: G.updated,
  };
  assert(s.n === 27, "turismo: os 27 países com 2010 e 2025");
  assert(s.pt2010 === 4.2 && s.pt2019 === 8.5 && s.pt2025 === 9.4 && s.pt2020 === 3.9, "turismo: Portugal 4,2% (2010), 8,5% (2019), 3,9% (2020), 9,4% (2025)");
  assert(s.ptCre2025 === 29120 && s.ptCre2010 === 7601, "turismo: Portugal 29 120 M€ em 2025 e 7 601 M€ em 2010");
  assert(s.ptRank2025 === 5 && s.top.slice(0, 4).join() === "HR 16.27,MT 11.72,CY 11.18,EL 9.46", "turismo: Portugal em 5.º, depois de Croácia, Malta, Chipre e Grécia");
  assert(s.el2025 === 9.46 && s.pt2025_2 === 9.44, "turismo: Grécia 9,46% e Portugal 9,44% (praticamente empatados)");
  assert(s.eu2025 === 2.6 && s.es2025 === 6.2 && s.hr2025 === 16.3, "turismo: UE 2,6%, Espanha 6,2%, Croácia 16,3%");
  assert(s.ptMult === 3.2 && s.ptGdpMult === 1.8 && s.cre2013 === 9157 && s.pt2013 === 5.4, "turismo: de 2013 (9 157 M€, 5,4% do PIB) a 2025, receitas ×3,2 e PIB nominal ×1,8");
  assert(s.ptRank2013 === 9 && s.pt2024 === 9.5 && s.ptShareOfEu === 5.8, "turismo: Portugal 9.º em 2013; 9,5% em 2024 (máximo); 5,8% das receitas da UE");
  s.pt2023 = r1(share("PT", 2023)); s.ptGdpShareEU = r1((100 * gdp("PT", 2025)) / gdp("EU27_2020", 2025));
  assert(s.pt2023 === 9.4 && s.pt2023 > s.pt2019, "turismo: em 2023 (9,4%) já acima de 2019 (8,5%)");
  assert(s.ptGdpShareEU === 1.6, "turismo: Portugal pesa 1,6% do PIB da UE em 2025");
  SUMMARY.turismo = s;
  write("receitas-turismo-pib-ue-2013-2025", {
    rows,
    config: { aLabel: "2013", bLabel: "2025", cLabel: "2019", unit: "%", decimals: 1, domain: [0, 20], ref: s.eu2025, refLabel: `UE 2025: ${pt1(s.eu2025)}%`,
      labelWidth: 110, labelWidthNarrow: 84, sorts: [["b", "Valor em 2025"], ["delta", "Subida desde 2013 (p.p.)"]],
      howToRead: "Cada linha é um país: o que os viajantes estrangeiros gastaram nele (exportações de serviços de viagens da balança de pagamentos), em percentagem do PIB do próprio país. O ponto cinzento é 2013, o anel 2019 e o ponto azul 2025. A linha tracejada é a UE em 2025. Portugal está a terracota." },
    summary: s,
  }, rawFiles(dir));
}

// 2. Nascer e pôr do Sol em Lisboa, 1 de novembro de 2026 a 28 de fevereiro de 2027 (cálculo com as equações da NOAA)
{
  const dir = "sol-lisboa-inverno";
  const LAT = 38.7223, LON = -9.1393; // Lisboa (Praça do Comércio, aprox.); hora legal de inverno = UTC
  const rad = (d) => (d * Math.PI) / 180, deg = (q) => (q * 180) / Math.PI;
  function sun(day) {
    const jd0 = day.getTime() / 86400000 + 2440587.5;
    const calc = (min) => {
      const t = (jd0 + min / 1440 - 2451545) / 36525;
      const L0 = (((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360) + 360) % 360, M = 357.52911 + t * (35999.05029 - 0.0001537 * t), e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
      const C = Math.sin(rad(M)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * M)) * 0.000289;
      const app = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * t));
      const mo = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60, oc = mo + 0.00256 * Math.cos(rad(125.04 - 1934.136 * t));
      const dec = deg(Math.asin(Math.sin(rad(oc)) * Math.sin(rad(app)))), y = Math.tan(rad(oc / 2)) ** 2;
      const eq = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
      const ha = deg(Math.acos(Math.cos(rad(90.833)) / (Math.cos(rad(LAT)) * Math.cos(rad(dec))) - Math.tan(rad(LAT)) * Math.tan(rad(dec))));
      return { noon: 720 - 4 * LON - eq, ha };
    };
    const a = calc(720); const noon = calc(a.noon).noon;
    let rise = a.noon - 4 * a.ha, set = a.noon + 4 * a.ha;
    for (let i = 0; i < 4; i++) { const r = calc(rise); rise = r.noon - 4 * r.ha; const q = calc(set); set = q.noon + 4 * q.ha; }
    return { rise, set, noon };
  }
  const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const hm = (min) => { const m = Math.round(min); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`; };
  const start = Date.UTC(2026, 10, 1), end = Date.UTC(2027, 1, 28);
  const rows = [], csv = ["data,nascer_utc_min,por_utc_min,meio_dia_solar_utc_min,duracao_min"];
  for (let t = start, i = 0; t <= end; t += 86400000, i++) {
    const day = new Date(t), s = sun(day);
    const iso = day.toISOString().slice(0, 10);
    csv.push([iso, s.rise.toFixed(2), s.set.toFixed(2), s.noon.toFixed(2), (s.set - s.rise).toFixed(2)].join(","));
    rows.push({ x: i, label: `${day.getUTCDate()} ${MES[day.getUTCMonth()]} ${day.getUTCFullYear()}`, iso, rise: +(s.rise / 60).toFixed(4), set: +(s.set / 60).toFixed(4), len: +((s.set - s.rise) / 60).toFixed(4), noon: +(s.noon / 60).toFixed(4) });
  }
  fs.mkdirSync(path.join(RAW, dir), { recursive: true });
  fs.writeFileSync(path.join(RAW, dir, "calculo_noaa_lisboa_2026-11-01_2027-02-28.csv"), csv.join("\n") + "\n");
  const by = (k, f) => rows.reduce((p, q) => (f(q[k], p[k]) ? q : p));
  const minSet = by("set", (a, b) => a < b), maxRise = by("rise", (a, b) => a > b), minLen = by("len", (a, b) => a < b);
  const at = (iso) => rows.find((q) => q.iso === iso);
  const sol = at("2026-12-21"), d1 = at("2026-12-01"), j1 = at("2027-01-01");
  // dias em que o pôr do Sol arredondado ao minuto é igual ao mínimo
  const setMinRounded = Math.round(minSet.set * 60), riseMaxRounded = Math.round(maxRise.rise * 60);
  const setTies = rows.filter((q) => Math.round(q.set * 60) === setMinRounded).map((q) => q.iso), riseTies = rows.filter((q) => Math.round(q.rise * 60) === riseMaxRounded).map((q) => q.iso);
  const s = {
    earliestSet: minSet.iso, earliestSetHM: hm(minSet.set * 60), latestRise: maxRise.iso, latestRiseHM: hm(maxRise.rise * 60), shortest: minLen.iso, shortestHM: hm(minLen.len * 60),
    solRise: hm(sol.rise * 60), solSet: hm(sol.set * 60), solLen: hm(sol.len * 60), solSetMinusMin: Math.round((sol.set - minSet.set) * 60), riseMaxMinusSol: Math.round((maxRise.rise - sol.rise) * 60),
    noonDec1: hm(d1.noon * 60), noonJan1: hm(j1.noon * 60), noonShiftDecMin: Math.round((j1.noon - d1.noon) * 60), setTies, riseTies,
    lenJan31: hm(at("2027-01-31").len * 60), setJan31: hm(at("2027-01-31").set * 60), riseJan31: hm(at("2027-01-31").rise * 60),
    gainSetSolToJan31: Math.round((at("2027-01-31").set - sol.set) * 60), gainRiseSolToJan31: Math.round((sol.rise - at("2027-01-31").rise) * 60),
  };
  assert(s.earliestSet === "2026-12-07" && s.earliestSetHM === "17h15", "sol: pôr do Sol mais cedo a 7 de dezembro, 17h15");
  assert(s.latestRise === "2027-01-05" && s.latestRiseHM === "7h55", "sol: nascer do Sol mais tarde a 5 de janeiro, 7h55");
  assert(s.shortest === "2026-12-21" && s.shortestHM === "9h27", "sol: dia mais curto a 21 de dezembro, 9h27 de Sol");
  assert(s.solRise === "7h51" && s.solSet === "17h18" && s.solSetMinusMin === 4 && s.riseMaxMinusSol === 4, "sol: no solstício nasce às 7h51 e põe-se às 17h18; o pôr já está 4 min mais tarde do que o mínimo e o nascer ainda vai atrasar 4 min");
  assert(s.noonDec1 === "12h26" && s.noonJan1 === "12h40" && s.noonShiftDecMin === 14, "sol: o meio-dia solar passa de 12h26 (1 dez) para 12h40 (1 jan), 14 minutos");
  assert(s.gainSetSolToJan31 === 38 && s.gainRiseSolToJan31 === 7, "sol: de 21 dez a 31 jan, o pôr atrasa 38 min e o nascer adianta só 7 min");
  SUMMARY.sol = s;
  const ticks = [0, 30, 61, 92, 119], tickLabels = { 0: "1 nov", 30: "1 dez", 61: "1 jan", 92: "1 fev", 119: "28 fev" };
  const ix = (iso) => at(iso).x;
  write("sol-lisboa-inverno-2026-2027", {
    rows,
    config: {
      x: { min: 0, max: 119, ticks, tickLabels, tableLabel: "Dia" },
      y: { label: "Hora do pôr do Sol em Lisboa (hora legal)", format: "hm", decimals: 2, linMin: 17, linMax: 18.25, linTicks: [17, 17.25, 17.5, 17.75, 18, 18.25] },
      series: [{ key: "set", label: "Pôr do Sol", color: "--accent", width: 2.6 }],
      views: [
        { id: "set", label: "Pôr do Sol", y: { label: "Hora do pôr do Sol em Lisboa (hora legal)", format: "hm", decimals: 2, linMin: 17, linMax: 18.25, linTicks: [17, 17.25, 17.5, 17.75, 18, 18.25] },
          series: [{ key: "set", label: "Pôr do Sol", color: "--accent", width: 2.6 }],
          annotations: [{ x: ix(s.earliestSet), key: "set", text: `7 dez: ${s.earliestSetHM}, o pôr do Sol mais cedo`, short: `7 dez: ${s.earliestSetHM}`, anchor: "end", dx: 4, dy: 22, strong: true }, { x: ix("2026-12-21"), key: "set", text: `Solstício (21 dez): ${s.solSet}`, short: `21 dez: ${s.solSet}`, anchor: "start", dx: 10, dy: 20 }] },
        { id: "rise", label: "Nascer do Sol", y: { label: "Hora do nascer do Sol em Lisboa (hora legal)", format: "hm", decimals: 2, linMin: 7, linMax: 8.25, linTicks: [7, 7.25, 7.5, 7.75, 8, 8.25] },
          series: [{ key: "rise", label: "Nascer do Sol", color: "--accent", width: 2.6 }],
          annotations: [{ x: ix(s.latestRise), key: "rise", text: `5 jan: ${s.latestRiseHM}, o nascer mais tarde`, short: `5 jan: ${s.latestRiseHM}`, anchor: "start", dx: 6, dy: -12, strong: true }, { x: ix("2026-12-21"), key: "rise", text: `Solstício: ${s.solRise}`, short: `21 dez: ${s.solRise}`, anchor: "end", dx: -8, dy: -10 }] },
        { id: "len", label: "Duração do dia", y: { label: "Tempo entre o nascer e o pôr do Sol em Lisboa (horas e minutos)", format: "hm", decimals: 2, linMin: 9, linMax: 11.5, linTicks: [9, 9.5, 10, 10.5, 11, 11.5] },
          series: [{ key: "len", label: "Duração do dia", color: "--accent-2", width: 2.6 }],
          annotations: [{ x: ix(s.shortest), key: "len", text: `21 dez: ${s.shortestHM}, o dia mais curto`, short: `21 dez: ${s.shortestHM}`, anchor: "middle", dx: 0, dy: 20, strong: true }] },
      ],
      shade: [{ from: ix("2026-12-21") - 0.5, to: ix("2026-12-21") + 0.5, exact: true }],
      howToRead: "A linha mostra, dia a dia, a hora a que o Sol se põe (ou nasce) em Lisboa, calculada para Lisboa com um horizonte plano. Os botões mudam entre pôr do Sol, nascer do Sol e duração do dia. A faixa cinzenta marca o solstício de inverno, 21 de dezembro. As três curvas não têm o extremo (o pôr mais cedo, o nascer mais tarde, o dia mais curto) no mesmo dia.",
    },
    summary: s,
  }, rawFiles(dir));
}

// 3. pH da superfície do oceano na estação ALOHA (Havai), 1988–2024
{
  const dir = "ph-oceano-aloha";
  const raw = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_catalog_ocean_ph_levels_2026-12-10.csv"), "utf8")).filter((q) => q.ocean_ph !== "");
  const obs = raw.map((q) => ({ date: q.date, y: +q.date.slice(0, 4), ph: +q.ocean_ph }));
  const years = [...new Set(obs.map((q) => q.y))].filter((y) => y >= 1989 && y <= 2024);
  const annual = Object.fromEntries(years.map((y) => { const v = obs.filter((q) => q.y === y).map((q) => q.ph); return [y, { mean: sum(v) / v.length, n: v.length }]; }));
  // regressão linear de todas as observações (anos decimais)
  const dec = (d) => { const [Y, M, D] = d.split("-").map(Number); return Y + (Date.UTC(Y, M - 1, D) - Date.UTC(Y, 0, 1)) / (365.25 * 86400000); };
  const X = obs.map((q) => dec(q.date)), Yv = obs.map((q) => q.ph), mx = sum(X) / X.length, my = sum(Yv) / Yv.length;
  const slope = sum(X.map((x, i) => (x - mx) * (Yv[i] - my))) / sum(X.map((x) => (x - mx) ** 2));
  const rows = [];
  for (const q of obs) rows.push({ x: +dec(q.date).toFixed(3), label: q.date, obs: q.ph, mean: null });
  for (const y of years) rows.push({ x: y + 0.5, label: `Média de ${y} (${annual[y].n} valores)`, obs: null, mean: +annual[y].mean.toFixed(4) });
  rows.sort((a, b) => a.x - b.x);
  const m3 = (a, b) => { const v = []; for (let y = a; y <= b; y++) v.push(annual[y].mean); return sum(v) / v.length; };
  const p0 = m3(1989, 1991), p1 = m3(2022, 2024);
  const s = {
    nObs: obs.length, first: obs[0].date, last: obs.at(-1).date, mean1989: +annual[1989].mean.toFixed(3), mean2024: +annual[2024].mean.toFixed(3), n2024: annual[2024].n, n2022: annual[2022].n,
    p8991: +p0.toFixed(3), p2224: +p1.toFixed(3), drop: +(p0 - p1).toFixed(3), hPlusPct: Math.round((10 ** (p0 - p1) - 1) * 100), slopeDecade: +(slope * 10).toFixed(4),
    minYear: years.reduce((p, y) => (annual[y].mean < annual[p].mean ? y : p)), maxYear: years.reduce((p, y) => (annual[y].mean > annual[p].mean ? y : p)),
  };
  assert(s.nObs === 346 && s.first === "1988-10-31" && s.last === "2024-12-20", "ph: 346 medições, de 31-10-1988 a 20-12-2024");
  assert(s.p8991 === 8.112 && s.p2224 === 8.04 && s.drop === 0.072, "ph: média 1989–1991 8,112; 2022–2024 8,040; descida de 0,072");
  assert(s.hPlusPct === 18, "ph: a concentração de iões de hidrogénio subiu cerca de 18%");
  assert(s.slopeDecade === -0.0194, "ph: tendência de −0,019 por década (todas as medições)");
  assert(s.minYear === 2023 && s.maxYear === 1990, "ph: média anual mais alta em 1990 e mais baixa em 2023");
  const decm = (a, b) => +m3(a, b).toFixed(3);
  s.d1990s = decm(1990, 1999); s.d2000s = decm(2000, 2009); s.d2010s = decm(2010, 2019); s.d2020s = decm(2020, 2024);
  assert(s.d1990s > s.d2000s && s.d2000s > s.d2010s && s.d2010s > s.d2020s, `ph: cada década mais baixa do que a anterior (${s.d1990s}, ${s.d2000s}, ${s.d2010s}, ${s.d2020s})`);
  assert(annual[2021].mean > annual[2019].mean && annual[2021].mean > annual[2020].mean, "ph: 2021 acima de 2019 e 2020 (oscilação)");
  SUMMARY.ph = s;
  write("ph-oceano-aloha-1988-2024", {
    rows,
    config: {
      x: { min: 1988, max: 2025, ticks: [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Data" },
      y: { label: "pH da água à superfície (escala começa em 8,00)", decimals: 3, linMin: 8, linMax: 8.15, linTicks: [8, 8.03, 8.06, 8.09, 8.12, 8.15] },
      series: [{ key: "obs", label: "Valor de cada cruzeiro", color: "--ink-3", dotsOnly: true, noEndLabel: true }, { key: "mean", label: "Média anual", color: "--accent-2", width: 2.6 }],
      labelMargin: [64, 104], shortEndLabels: false, labelAtLastX: true,
      annotations: [{ x: 1990.5, key: "mean", text: `1989–1991: ${pt1(s.p8991, 3)}`, short: pt1(s.p8991, 3), anchor: "start", dx: 6, dy: -12 }, { x: 2023.5, key: "mean", text: `2022–2024: ${pt1(s.p2224, 3)}`, short: pt1(s.p2224, 3), anchor: "end", dx: -6, dy: 18 }],
      howToRead: "Cada ponto cinzento é o pH da água do mar à superfície num cruzeiro de investigação à estação ALOHA, a norte de Oahu (Havai). A linha azul liga as médias de cada ano. Os valores são calculados a partir de outras medições do sistema de carbonatos. O pH desce quando a água fica mais ácida; a escala vertical começa em 8,00 para mostrar a variação.",
    },
    summary: s,
  }, rawFiles(dir));
}

// 4. Preços reais de matérias-primas: média de 1850–1859 contra 2011–2020 (Jacks, 2019)
{
  const dir = "materias-primas-precos-reais";
  const raw = parseCSV(fs.readFileSync(path.join(RAW, dir, "owid_catalog_commodity_prices_2023-06-07.csv"), "utf8"));
  const PT = { beef: "Carne de vaca", hides: "Couros", lamb: "Carne de borrego", pork: "Carne de porco", coal: "Carvão", barley: "Cevada", corn: "Milho", rice: "Arroz", rye: "Centeio", wheat: "Trigo", copper: "Cobre", lead: "Chumbo", nickel: "Níquel", steel: "Aço", tin: "Estanho", zinc: "Zinco", gold: "Ouro", silver: "Prata", cocoa: "Cacau", coffee: "Café", cotton: "Algodão", palm_oil: "Óleo de palma", sugar: "Açúcar", tea: "Chá", tobacco: "Tabaco", wool: "Lã" };
  const GROUP = { beef: "Animais", hides: "Animais", lamb: "Animais", pork: "Animais", coal: "Energia", barley: "Cereais", corn: "Cereais", rice: "Cereais", rye: "Cereais", wheat: "Cereais", copper: "Metais", lead: "Metais", nickel: "Metais", steel: "Metais", tin: "Metais", zinc: "Metais", gold: "Metais preciosos", silver: "Metais preciosos", cocoa: "Culturas tropicais e outras", coffee: "Culturas tropicais e outras", cotton: "Culturas tropicais e outras", palm_oil: "Culturas tropicais e outras", sugar: "Culturas tropicais e outras", tea: "Culturas tropicais e outras", tobacco: "Culturas tropicais e outras", wool: "Animais" };
  const cols = Object.keys(raw[0]).filter((k) => !["country", "year"].includes(k));
  const avg = (k, a, b) => { const v = raw.filter((q) => +q.year >= a && +q.year <= b && q[k] !== "").map((q) => +q[k]); return v.length === b - a + 1 ? sum(v) / v.length : null; };
  const full = cols.filter((k) => avg(k, 1850, 1859) != null && avg(k, 2011, 2020) != null);
  const rows = full.map((k) => ({ label: PT[k], code: k, group: GROUP[k], a: r1(avg(k, 1850, 1859)), b: r1(avg(k, 2011, 2020)), chg: r1(pct(avg(k, 1850, 1859), avg(k, 2011, 2020))) }));
  const down = rows.filter((q) => q.chg < 0), up = rows.filter((q) => q.chg > 0);
  const g = (k) => rows.find((q) => q.code === k).chg;
  const med = (() => { const v = rows.map((q) => q.chg).sort((a, b) => a - b); return (v[12] + v[13]) / 2; })();
  const s = { n: rows.length, down: down.length, up: up.length, upList: up.map((q) => q.code).sort(), sugar: g("sugar"), wheat: g("wheat"), rice: g("rice"), tea: g("tea"), nickel: g("nickel"), gold: g("gold"), beef: g("beef"), coal: g("coal"), steel: g("steel"), tin: g("tin"), lamb: g("lamb"), copper: g("copper"), coffee: g("coffee"), median: r1(med),
    years: [raw[0].year, raw.at(-1).year], petroleum1900: +raw.find((q) => q.year === "1900").petroleum, petroleum2011_2020: r1(avg("petroleum", 2011, 2020)) };
  assert(s.n === 26 && s.down === 20 && s.up === 6, "matérias-primas: 26 com dados completos; 20 mais baratas, 6 mais caras");
  assert(s.upList.join() === "beef,coal,gold,lamb,steel,tin", "matérias-primas: mais caras — carne de vaca, carne de borrego, carvão, aço, estanho, ouro");
  assert(s.sugar === -91 && s.wheat === -75.2 && s.rice === -82.1 && s.tea === -83.9 && s.nickel === -86.6, "matérias-primas: açúcar −91%, níquel −86,6%, chá −83,9%, arroz −82,1%, trigo −75,2%");
  assert(s.gold === 122.7 && s.beef === 113.8, "matérias-primas: ouro +122,7%, carne de vaca +113,8%");
  assert(s.median === -66.4, "matérias-primas: variação mediana −66,4%");
  assert(s.years.join() === "1850,2020", "matérias-primas: série de 1850 a 2020");
  s.nCols = cols.length; s.petroRatio = r1(s.petroleum2011_2020 / s.petroleum1900);
  assert(s.nCols === 40 && s.petroRatio === 4.3, "matérias-primas: 40 matérias-primas no conjunto; petróleo 2011–2020 = 4,3 vezes 1900");
  SUMMARY.materias = s;
  write("materias-primas-precos-reais-1850-2020", {
    rows: rows.map((q) => ({ ...q, short: q.label.replace("Carne de ", "C. ") })),
    config: {
      views: [{ id: "chg", label: "Variação do preço real", key: "chg", axisLabel: "Variação do preço real, média de 2011–2020 face a 1850–1859 (%)", axisShort: "Variação do preço real (%)" }],
      unit: "%", decimals: 0, posLabel: "Mais cara", negLabel: "Mais barata", sorts: [["value", "Por variação"], ["label", "Por nome"]],
      howToRead: "Cada barra compara o preço de uma matéria-prima, já descontada a inflação, na média de 2011 a 2020 com a média de 1850 a 1859. Barras para a esquerda: ficou mais barata em termos reais; para a direita: mais cara. −50% quer dizer metade do preço real; +100%, o dobro.",
    },
    summary: s,
  }, rawFiles(dir));
}

fs.writeFileSync(path.join(ROOT, "raw", "summary-2026-12-23.json"), JSON.stringify(SUMMARY, null, 1));
