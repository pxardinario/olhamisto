// Transformação reprodutível dos dados brutos da edição de 2026-12-03.
// Uso: node tools/prepare-2026-12-03.mjs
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

// 1. Carros novos 100% elétricos (a bateria) em % das matrículas de ligeiros de passageiros novos, UE, 2019 e 2025
{
  const J = jsonstat(path.join(RAW, "carros-eletricos-ue", "eurostat_road_eqr_carpda.json"));
  const NAMES = { BE: "Bélgica", BG: "Bulgária", CZ: "Chéquia", DK: "Dinamarca", DE: "Alemanha", EE: "Estónia", IE: "Irlanda", EL: "Grécia", ES: "Espanha", FR: "França", HR: "Croácia", IT: "Itália", CY: "Chipre", LV: "Letónia", LT: "Lituânia", LU: "Luxemburgo", HU: "Hungria", MT: "Malta", NL: "Países Baixos", AT: "Áustria", PL: "Polónia", PT: "Portugal", RO: "Roménia", SI: "Eslovénia", SK: "Eslováquia", FI: "Finlândia", SE: "Suécia" };
  const g = (geo, m, t) => J.get({ geo, mot_nrg: m, time: t });
  const share = (geo, t) => r1((g(geo, "ELC", t) / g(geo, "TOTAL", t)) * 100);
  const EU = Object.keys(NAMES);
  assert(EU.length === 27 && EU.every((c) => g(c, "TOTAL", "2025") > 0 && g(c, "ELC", "2025") != null && g(c, "TOTAL", "2019") > 0 && g(c, "ELC", "2019") != null), "27 países da UE com total e elétricos em 2019 e 2025");
  const rows = EU.map((c) => ({ label: NAMES[c], short: NAMES[c].replace("Países Baixos", "P. Baixos").replace("Luxemburgo", "Luxemb."), a: share(c, "2019"), b: share(c, "2025"), highlight: c === "PT" || undefined }));
  rows.push({ label: "UE", short: "UE", a: share("EU27_2020", "2019"), b: share("EU27_2020", "2025") });
  const s25 = EU.map((c) => [c, share(c, "2025")]).sort((p, q) => q[1] - p[1]);
  const s19 = EU.map((c) => [c, share(c, "2019")]).sort((p, q) => q[1] - p[1]);
  const flagsPT = ["ELC", "TOTAL"].map((m) => J.flag({ geo: "PT", mot_nrg: m, time: "2025" }));
  const phev = (geo, t) => r1(((g(geo, "ELC_PET_PI", t) + g(geo, "ELC_DIE_PI", t)) / g(geo, "TOTAL", t)) * 100);
  const s = {
    updated: J.updated, pt19: share("PT", "2019"), pt24: share("PT", "2024"), pt25: share("PT", "2025"), eu19: share("EU27_2020", "2019"), eu24: share("EU27_2020", "2024"), eu25: share("EU27_2020", "2025"),
    ptElc25: g("PT", "ELC", "2025"), ptTot25: g("PT", "TOTAL", "2025"), ptElc19: g("PT", "ELC", "2019"), ptTot19: g("PT", "TOTAL", "2019"),
    rankPT25: s25.findIndex((x) => x[0] === "PT") + 1, rankPT19: s19.findIndex((x) => x[0] === "PT") + 1, top25: s25.slice(0, 8).map((x) => x[0]).join(","),
    es25: share("ES", "2025"), it25: share("IT", "2025"), fr25: share("FR", "2025"), de25: share("DE", "2025"), dk25: share("DK", "2025"), nl25: share("NL", "2025"), el25: share("EL", "2025"), hr25: share("HR", "2025"), pl25: share("PL", "2025"),
    ptPhev25: phev("PT", "2025"), flagsPT: flagsPT.join(","),
    euElc25: g("EU27_2020", "ELC", "2025"), euTot25: g("EU27_2020", "TOTAL", "2025"),
  };
  console.log(JSON.stringify(s));
  assert(s.pt19 === 3.1 && s.pt24 === 19.9 && s.pt25 === 23.3, "Portugal: 3,1% (2019), 19,9% (2024), 23,3% (2025)");
  assert(s.ptElc25 === 52436 && s.ptTot25 === 225243, "Portugal 2025: 52 436 elétricos em 225 243 carros novos");
  assert(s.eu19 === 1.9 && s.eu24 === 13.5 && s.eu25 === 17.3, "UE: 1,9% (2019), 13,5% (2024), 17,3% (2025)");
  assert(s.rankPT25 === 8 && s.top25 === "DK,NL,MT,FI,SE,BE,LU,PT", "Portugal em 8.º na UE em 2025, depois de Dinamarca, Países Baixos, Malta, Finlândia, Suécia, Bélgica e Luxemburgo");
  assert(s.dk25 === 67.8 && s.nl25 === 40.2 && s.fr25 === 19.4 && s.de25 === 19.1 && s.es25 === 8.7 && s.it25 === 6.1 && s.el25 === 6.2 && s.hr25 === 1.9 && s.pl25 === 7.2, "2025: Dinamarca 67,8; Países Baixos 40,2; França 19,4; Alemanha 19,1; Espanha 8,7; Itália 6,1; Grécia 6,2; Polónia 7,2; Croácia 1,9");
  s.ptVsEs = r1(s.pt25 / s.es25); s.ptVsIt = r1(s.pt25 / s.it25); s.dk19 = share("DK", "2019");
  assert(s.ptVsEs === 2.7 && s.ptVsIt === 3.8 && s.dk19 === 2.4 && s.ptPhev25 === 15.1 && s.rankPT19 === 4, "Portugal: 2,7 vezes Espanha e 3,8 vezes Itália; Dinamarca 2,4% em 2019; híbridos plug-in 15,1% em Portugal (2025)");
  assert(s.flagsPT === "b,b", "Portugal 2025 com marca «b» (quebra de série: veículos para fins especiais incluídos em M1)");
  write("carros-eletricos-ue-2019-2025", {
    rows,
    config: {
      aLabel: "2019", bLabel: "2025", unit: "%", decimals: 1, domain: [0, 70], ref: s.eu25, refLabel: `UE em 2025: ${fmt1(s.eu25)}%`,
      itemLabel: "país", labelWidth: 120, labelWidthNarrow: 84,
      sorts: [["b", "Valor em 2025"], ["delta", "Subida desde 2019"]],
      howToRead: "Cada linha é um país da UE: percentagem dos automóveis ligeiros de passageiros novos matriculados no ano que eram 100% elétricos (a bateria; os híbridos plug-in não contam). O ponto cinzento é 2019, o ponto azul 2025. Portugal está a terracota; a linha tracejada é a média da UE em 2025.",
    },
    summary: s,
  }, rawFiles("carros-eletricos-ue"));
}

// 2. Contentores movimentados nos portos (milhares de TEU), 2005–2025: Sines, Leixões, Lisboa, Gdansk, Roterdão
{
  const J = jsonstat(path.join(RAW, "portos-contentores-ue", "eurostat_mar_mg_am_pvh.json"));
  const v = (p, t) => J.get({ rep_mar: p, time: String(t) });
  const years = Object.keys(J.d.dimension.time.category.index).map(Number);
  assert(years[0] === 2005 && years.at(-1) === 2025 && years.length === 21, "21 anos, 2005–2025");
  const P = { sines: "PT_0PTSIE", leix: "PT_0PTLEI", lis: "PT_0PTLIS", gdn: "PL_0PLGDN", rtm: "NL_0NLRTM" };
  for (const [k, c] of Object.entries(P)) assert(years.every((y) => v(c, y) != null), `${k}: valor em todos os anos`);
  const rows = years.map((y) => ({ x: y, ...Object.fromEntries(Object.entries(P).map(([k, c]) => [k, v(c, y)])) }));
  const ports = Object.keys(J.d.dimension.rep_mar.category.index).filter((c) => c !== "TOP_20");
  const with25 = ports.filter((c) => v(c, 2025) != null && v(c, 2025) > 0).sort((a, b) => v(b, 2025) - v(a, 2025));
  const sumTop = with25.reduce((a, c) => a + v(c, 2025), 0);
  const maxS = years.reduce((a, y) => (v(P.sines, y) > v(P.sines, a) ? y : a), 2005);
  const crossY = years.find((y) => v(P.sines, y) > v(P.leix, y) + v(P.lis, y));
  const s = {
    updated: J.updated, sines05: v(P.sines, 2005), sines10: v(P.sines, 2010), sines15: v(P.sines, 2015), sines19: v(P.sines, 2019), sines24: v(P.sines, 2024), sines25: v(P.sines, 2025), sinesMaxY: maxS,
    leix05: v(P.leix, 2005), leix25: v(P.leix, 2025), lis05: v(P.lis, 2005), lis25: v(P.lis, 2025), lisMax: Math.max(...years.map((y) => v(P.lis, y))),
    gdn05: v(P.gdn, 2005), gdn25: v(P.gdn, 2025), rtm05: v(P.rtm, 2005), rtm25: v(P.rtm, 2025), top20_25: v("TOP_20", 2025), top20_05: v("TOP_20", 2005),
    sinesMult: r1(v(P.sines, 2025) / v(P.sines, 2005)), gdnMult: r1(v(P.gdn, 2025) / v(P.gdn, 2005)), sines2425: r1((v(P.sines, 2025) / v(P.sines, 2024) - 1) * 100),
    crossY, sinesVsOthers25: r1(v(P.sines, 2025) / (v(P.leix, 2025) + v(P.lis, 2025))), n25: with25.length, rankSines25: with25.indexOf(P.sines) + 1, sumTop25: sumTop,
    gioia24: v("IT_0ITGIT", 2024), gioia25: v("IT_0ITGIT", 2025), top20growth: r1((v("TOP_20", 2025) / v("TOP_20", 2005) - 1) * 100),
  };
  console.log(JSON.stringify(s));
  assert(s.sines05 === 51 && s.sines10 === 382 && s.sines15 === 1332 && s.sines19 === 1423 && s.sines24 === 1910 && s.sines25 === 1719 && s.sinesMaxY === 2024, "Sines: 51 (2005), 382 (2010), 1 332 (2015), 1 423 (2019), máximo 1 910 (2024), 1 719 (2025) mil TEU");
  assert(s.sines2425 === -10 && s.sinesMult === 33.7, "Sines: −10,0% em 2025; 33,7 vezes o volume de 2005");
  assert(s.leix05 === 352 && s.leix25 === 651 && s.lis05 === 512 && s.lis25 === 482 && s.lisMax === 556, "Leixões 352 → 651; Lisboa 512 → 482 (máximo de 556 em 2008)");
  assert(s.crossY === 2014 && s.sinesVsOthers25 === 1.5, "Sines passa Leixões + Lisboa juntos em 2014; em 2025 movimenta 1,5 vezes os dois");
  assert(s.gdn05 === 63 && s.gdn25 === 2583 && s.rtm05 === 9195 && s.rtm25 === 13811, "Gdansk 63 → 2 583; Roterdão 9 195 → 13 811");
  s.rtmRise = r1((s.rtm25 / s.rtm05 - 1) * 100);
  assert(s.rtmRise === 50.2 && s.gdnMult === 41, "Roterdão +50,2% de 2005 a 2025; Gdansk 41 vezes");
  assert(s.n25 === 30 && s.rankSines25 === 13, "30 portos da lista com valor em 2025 (os que estiveram entre os 20 maiores em algum ano); Sines em 13.º");
  console.log("portos 2025:", with25.map((c) => J.d.dimension.rep_mar.category.label[c] + " " + v(c, 2025)).join("; "));
  write("portos-contentores-sines-2005-2025", {
    rows,
    config: {
      x: { min: 2005, max: 2025, ticks: [2005, 2010, 2015, 2020, 2025], tableLabel: "Ano" },
      y: { label: "Milhares de TEU movimentados", suffix: "", decimals: 0, logDefault: true, logMin: 40, logMax: 20000, linMin: 0, linMax: 15000, logTicks: [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000], linTicks: [0, 2500, 5000, 7500, 10000, 12500, 15000] },
      scaleToggle: true, dots: false, labelMargin: [66, 112],
      series: [
        { key: "rtm", label: "Roterdão", short: "Rot.", color: "--ink-3", width: 1.6 },
        { key: "gdn", label: "Gdansk", short: "Gdan.", color: "--accent-2", width: 2 },
        { key: "sines", label: "Sines", short: "Sines", color: "--accent", width: 2.8 },
        { key: "leix", label: "Leixões", short: "Leix.", color: "--ink", width: 1.6, dash: true },
        { key: "lis", label: "Lisboa", short: "Lisb.", color: "--ink-2", width: 1.6 },
      ],
      annotations: [
        { x: 2005, key: "sines", text: "2005: 51 mil", short: "51 mil", dx: 6, dy: 16, anchor: "start", strong: true, logOnly: true },
        { x: 2024, key: "sines", text: "2024: 1,91 milhões", short: "1,91 M", dx: -6, dy: -10, anchor: "end", strong: true },
      ],
      howToRead: "Cada linha é um porto: contentores carregados e descarregados por ano, em milhares de TEU (a unidade é um contentor de 20 pés; um de 40 pés conta como dois). Na escala logarítmica, que aparece primeiro, a mesma inclinação significa o mesmo ritmo de crescimento; a escala linear mostra os volumes absolutos. Sines está a terracota.",
    },
    summary: s,
  }, rawFiles("portos-contentores-ue"));
}

// 3. Asteroides próximos da Terra conhecidos, por tamanho, 2000–2025 (acumulado no fim de cada ano)
{
  const all = parseCSV(fs.readFileSync(path.join(RAW, "asteroides-neo", "owid_cneos_near_earth_asteroids.csv"), "utf8")).map((r) => ({ y: +r.year, big: +r.larger_than_1km, mid: +r.between_140m_and_1km, small: +r.smaller_than_140m }));
  const meta = JSON.parse(fs.readFileSync(path.join(RAW, "asteroides-neo", "near_earth_asteroids.meta.json"), "utf8"));
  const lic = Object.values(meta.fields).find((f) => f.origins?.length).origins[0].license.name;
  assert(lic === "CC0", "licença CC0 (NASA)");
  const Y = Object.fromEntries(all.map((r) => [r.y, r]));
  const yrs = all.map((r) => r.y).filter((y) => y >= 2000);
  assert(yrs.length === 26 && yrs.every((y, i) => y === 2000 + i), "anos seguidos de 2000 a 2025");
  assert(all.every((r, i) => i === 0 || (r.big >= all[i - 1].big && r.mid >= all[i - 1].mid && r.small >= all[i - 1].small)), "séries acumuladas nunca descem");
  const rows = yrs.map((y) => ({ cat: String(y), big: Y[y].big, mid: Y[y].mid, small: Y[y].small, total: Y[y].big + Y[y].mid + Y[y].small, ge140: Y[y].big + Y[y].mid }));
  const L = Y[2025];
  const s = {
    big05: Y[2005].big, big10: Y[2010].big, big20: Y[2020].big, big25: L.big, mid05: Y[2005].mid, mid20: Y[2020].mid, mid25: L.mid, small05: Y[2005].small, small25: L.small,
    tot00: Y[2000].big + Y[2000].mid + Y[2000].small, tot05: Y[2005].big + Y[2005].mid + Y[2005].small, tot25: L.big + L.mid + L.small, ge140_05: Y[2005].big + Y[2005].mid, ge140_20: Y[2020].big + Y[2020].mid, ge140_25: L.big + L.mid,
    bigAdd1525: L.big - Y[2015].big, midAdd1525: L.mid - Y[2015].mid, smallAdd1525: L.small - Y[2015].small,
    est140_nasa2017: 25000, est140_neomod3: 20000, est1km_neomod3: 830,
  };
  s.pct140_nasa = r1((s.ge140_25 / 25000) * 100); s.pct140_neomod = r1((s.ge140_25 / 20000) * 100); s.pct140_2020_nasa = r1((s.ge140_20 / 25000) * 100);
  s.smallShare25 = r1((L.small / s.tot25) * 100);
  console.log(JSON.stringify(s));
  assert(s.big25 === 877 && s.mid25 === 10624 && s.small25 === 28706 && s.tot25 === 40207 && s.ge140_25 === 11501, "fim de 2025: 877 com mais de 1 km, 10 624 de 140 m a 1 km, 28 706 com menos de 140 m; 40 207 no total; 11 501 com 140 m ou mais");
  assert(s.big05 === 606 && s.mid05 === 1866 && s.ge140_05 === 2472 && s.big20 === 861 && s.ge140_20 === 9399, "2005: 606 maiores de 1 km, 2 472 com 140 m ou mais; 2020: 861 e 9 399");
  assert(s.pct140_nasa === 46 && s.pct140_neomod === 57.5 && s.pct140_2020_nasa === 37.6, "com 140 m ou mais: 46% de 25 mil (NASA 2017) ou 57,5% de 20 mil (NEOMOD3, 2024); em 2020, 37,6% de 25 mil");
  assert(s.bigAdd1525 === 46 && s.smallShare25 === 71.4, "maiores de 1 km: só mais 46 desde 2015; os menores de 140 m são 71,4% dos conhecidos");
  write("asteroides-proximos-terra-2000-2025", {
    rows,
    views: [
      { id: "todos", label: "Todos os tamanhos", yLabel: "Asteroides próximos da Terra conhecidos no fim de cada ano, por tamanho", unit: "", decimals: 0, marginLeft: [44, 52],
        series: [{ key: "big", label: "Mais de 1 km", color: "--ink" }, { key: "mid", label: "De 140 m a 1 km", color: "--accent-2" }, { key: "small", label: "Menos de 140 m", color: "--muted" }],
        labelEvery: 5, labelEveryNarrow: 10,
        tipExtra: [{ key: "total", label: "Total", suffix: "" }, { key: "ge140", label: "Com 140 m ou mais", suffix: "" }] },
      { id: "grandes", label: "Só os maiores de 1 km", yLabel: "Asteroides próximos da Terra com mais de 1 km conhecidos no fim de cada ano", unit: "", decimals: 0, marginLeft: [34, 44], yMax: 1000,
        series: [{ key: "big", label: "Mais de 1 km", color: "--ink" }], labelEvery: 5, labelEveryNarrow: 10,
        notes: [{ cat: "2005", text: "2005: lei dos EUA pede 90% dos de 140 m ou mais até 2020", short: "2005: meta de 2020" }] },
    ],
    summary: s,
  }, rawFiles("asteroides-neo"));
}

// 4. Nados-vivos fora do casamento (%), Portugal, 1970–2025
{
  const d = JSON.parse(fs.readFileSync(path.join(RAW, "nascimentos-fora-casamento", "ine_0001295.json"), "utf8"))[0];
  const yrs = Object.keys(d.Dados).map(Number).sort((a, b) => a - b);
  assert(yrs[0] === 1970 && yrs.at(-1) === 2025 && yrs.length === 56, "56 anos seguidos, 1970–2025");
  const val = (y) => Number(d.Dados[String(y)][0].valor);
  assert(yrs.every((y) => d.Dados[String(y)].length === 1 && d.Dados[String(y)][0].geocod === "PT"), "um valor por ano, Portugal");
  const rows = yrs.map((y) => ({ x: y, pct: val(y) }));
  const R = JSON.parse(fs.readFileSync(path.join(RAW, "nascimentos-fora-casamento", "ine_0012452.json"), "utf8"))[0];
  const reg = (y, c) => Number(R.Dados[String(y)].find((r) => r.geocod === c).valor);
  const nuts3 = R.Dados["2025"].filter((r) => r.geocod.length === 3).filter((r, i, a) => a.findIndex((q) => q.geodsg === r.geodsg) === i);
  const lo = nuts3.reduce((a, r) => (+r.valor < +a.valor ? r : a)), hi = nuts3.reduce((a, r) => (+r.valor > +a.valor ? r : a));
  const C = JSON.parse(fs.readFileSync(path.join(RAW, "nascimentos-fora-casamento", "ine_0012451.json"), "utf8"))[0];
  const coab = (y) => Number(C.Dados[String(y)].find((r) => r.geocod === "PT").valor);
  const maxY = yrs.reduce((a, y) => (val(y) > val(a) ? y : a), 1970);
  const s = {
    v1970: val(1970), v1974: val(1974), v1980: val(1980), v1990: val(1990), v2000: val(2000), v2010: val(2010), v2014: val(2014), v2015: val(2015), v2021: val(2021), v2022: val(2022), v2025: val(2025), maxY, max: val(maxY),
    firstOver50: yrs.find((y) => val(y) > 50), firstOver25: yrs.find((y) => val(y) > 25), pp0010: r1(val(2010) - val(2000)), pp7090: r1(val(1990) - val(1970)),
    regNorte: reg(2025, "11"), regAlentejo: reg(2025, "1C"), regLisboa: reg(2025, "1A"), regPT: reg(2025, "PT"), nuts3Lo: `${lo.geodsg} ${lo.valor}`, nuts3Hi: `${hi.geodsg} ${hi.valor}`, nNuts3: nuts3.length,
    coab21: coab(2021), coab25: coab(2025),
  };
  s.coabAll25 = r1((s.v2025 * s.coab25) / 100);
  console.log(JSON.stringify(s));
  assert(s.v1970 === 6.91 && s.v1980 === 9.2 && s.v1990 === 14.71 && s.v2000 === 22.22 && s.v2010 === 41.27 && s.v2025 === 59.16, "1970 6,91%; 1980 9,2%; 1990 14,71%; 2000 22,22%; 2010 41,27%; 2025 59,16%");
  assert(s.maxY === 2022 && s.max === 60.15 && s.v2021 === 60.04 && s.firstOver50 === 2015 && s.v2015 === 50.71 && s.firstOver25 === 2002, "máximo em 2022 (60,15%); acima de metade desde 2015 (50,71%); acima de um quarto desde 2002");
  assert(s.pp0010 === 19.1 && s.pp7090 === 7.8, "2000–2010: +19,1 pontos; 1970–1990: +7,8 pontos");
  assert(s.regPT === 59.2 && s.regNorte === 55.1 && s.regAlentejo === 68.1 && s.regLisboa === 58 && s.nNuts3 === 26 && s.nuts3Lo === "Ave 50.6" && s.nuts3Hi === "Alto Alentejo 75.3", "2025 por região: Norte 55,1; Grande Lisboa 58,0; Alentejo 68,1; NUTS III entre Ave (50,6) e Alto Alentejo (75,3)");
  assert(s.coab21 === 70.4 && s.coab25 === 73.6 && s.coabAll25 === 43.5, "nascidos fora do casamento com pais a viver juntos: 70,4% (2021) e 73,6% (2025) — cerca de 43,5% de todos os nascimentos de 2025");
  write("nascimentos-fora-casamento-1970-2025", {
    rows,
    config: {
      x: { min: 1970, max: 2025, ticks: [1970, 1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025], tableLabel: "Ano" },
      y: { label: "Nados-vivos fora do casamento (% do total)", suffix: "%", decimals: 1, logDefault: false, linMin: 0, linMax: 70, linTicks: [0, 10, 20, 30, 40, 50, 60, 70] },
      scaleToggle: false, dots: false,
      series: [{ key: "pct", label: "Fora do casamento", short: "Fora", color: "--accent", width: 2.6 }],
      refLine: { value: 50, label: "metade dos nascimentos", short: "metade", at: 1980 },
      annotations: [
        { x: 1970, key: "pct", text: "1970: 6,9%", short: "6,9%", dx: 4, dy: -10, anchor: "start", strong: true },
        { x: 2015, key: "pct", text: "2015: 50,7%", short: "50,7%", dx: -8, dy: -10, anchor: "end", strong: true },
        { x: 2025, key: "pct", text: "2025: 59,2%", short: "59,2%", dx: -4, dy: -12, anchor: "end", strong: true },
      ],
    },
    summary: s,
  }, rawFiles("nascimentos-fora-casamento"));
}
