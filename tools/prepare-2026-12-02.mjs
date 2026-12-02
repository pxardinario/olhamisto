// Transformação reprodutível dos dados brutos da edição de 2026-12-02.
// Uso: node tools/prepare-2026-12-02.mjs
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

const pct = (s) => Number(String(s).replace("%", ""));

// 1. Uso de IA generativa pela população em idade ativa, por país: 1.º semestre de 2025 e 2.º trimestre de 2026 (Microsoft)
{
  const txt = fs.readFileSync(path.join(RAW, "ia-difusao-microsoft", "AI_Diffusion_Q22026_Update.csv"), "latin1");
  const all = parseCSV(txt);
  const H = Object.keys(all[0]);
  assert(H.join("|") === "Economy|H1 2025 AI Diffusion|H2 2025 AI Diffusion|Q1 2026 AI Diffusion|Q2 2026 AI Diffusion", "colunas: economia + quatro períodos (1.º sem. 2025, 2.º sem. 2025, 1.º trim. 2026, 2.º trim. 2026)");
  assert(all.length === 147, "147 economias");
  const by = Object.fromEntries(all.map((r) => [r.Economy, { h1: pct(r["H1 2025 AI Diffusion"]), h2: pct(r["H2 2025 AI Diffusion"]), q1: pct(r["Q1 2026 AI Diffusion"]), q2: pct(r["Q2 2026 AI Diffusion"]) }]));
  const NAMES = {
    "France": "França", "Spain": "Espanha", "Netherlands": "Países Baixos", "Belgium": "Bélgica", "Sweden": "Suécia", "Austria": "Áustria", "Hungary": "Hungria", "Denmark": "Dinamarca", "Germany": "Alemanha", "Poland": "Polónia", "Italy": "Itália", "Czech Republic": "Chéquia", "Bulgaria": "Bulgária", "Finland": "Finlândia", "Slovenia": "Eslovénia", "Portugal": "Portugal", "Slovakia": "Eslováquia", "Croatia": "Croácia", "Lithuania": "Lituânia", "Greece": "Grécia", "Romania": "Roménia", "Ireland": "Irlanda",
  };
  const OTHER = { "United Arab Emirates": "Emirados Árabes Unidos", "Singapore": "Singapura", "Norway": "Noruega", "United Kingdom": "Reino Unido", "Switzerland": "Suíça", "South Korea": "Coreia do Sul", "United States": "EUA", "Japan": "Japão", "Brazil": "Brasil", "India": "Índia", "China": "China" };
  const EU = Object.keys(NAMES);
  assert(EU.length === 22 && EU.every((c) => by[c]), "22 países da UE na base");
  assert(["Cyprus", "Estonia", "Latvia", "Luxembourg", "Malta"].every((c) => !by[c]), "Chipre, Estónia, Letónia, Luxemburgo e Malta não estão na base");
  assert(Object.keys(OTHER).every((c) => by[c]), "países de comparação fora da UE presentes");
  const pt = by.Portugal;
  const euAbove = EU.filter((c) => c !== "Portugal" && by[c].q2 > pt.q2).length;
  const allAbove = all.filter((r) => by[r.Economy].q2 > pt.q2).length;
  const rows = [...EU, ...Object.keys(OTHER)].map((c) => ({ label: NAMES[c] || OTHER[c], short: (NAMES[c] || OTHER[c]).replace("Emirados Árabes Unidos", "Emirados").replace("Países Baixos", "P. Baixos"), a: by[c].h1, b: by[c].q2, highlight: c === "Portugal" || undefined }));
  // texto do relatório: mundo, Norte e Sul globais
  const rep = fs.readFileSync(path.join(RAW, "ia-difusao-microsoft", "Microsoft-AI-Diffusion-Report-2026-Q2.txt"), "utf8");
  const rl = (name) => (rep.match(new RegExp("^" + name + "\\s+([\\d.]+)%\\s+([\\d.]+)%\\s+([\\d.]+)%", "m")) || []).slice(1).map(Number);
  const world = rl("World"), north = rl("Global North"), south = rl("Global South");
  const s = {
    pt_h1: pt.h1, pt_h2: pt.h2, pt_q1: pt.q1, pt_q2: pt.q2, es_q2: by.Spain.q2, fr_q2: by.France.q2, ie_q2: by.Ireland.q2, us_q2: by["United States"].q2, de_q2: by.Germany.q2, it_q2: by.Italy.q2, el_q2: by.Greece.q2, ro_q2: by.Romania.q2, pl_q2: by.Poland.q2, ae_q2: by["United Arab Emirates"].q2, sg_q2: by.Singapore.q2, no_q2: by.Norway.q2, cn_q2: by.China.q2, in_q2: by.India.q2, kr_q2: by["South Korea"].q2, kr_h1: by["South Korea"].h1, jp_q2: by.Japan.q2, uk_q2: by["United Kingdom"].q2, es_h1: by.Spain.h1, fr_h1: by.France.h1, us_h1: by["United States"].h1,
    euAbove, euCount: EU.length, allAbove, nEconomies: all.length,
    euBelow: EU.filter((c) => by[c].q2 < pt.q2).map((c) => NAMES[c]).join(", "),
    world, north, south,
    ptGapEs: r1(by.Spain.q2 - pt.q2), ptRiseH1Q2: r1(pt.q2 - pt.h1), esRiseH1Q2: r1(by.Spain.q2 - by.Spain.h1), frRiseH1Q2: r1(by.France.q2 - by.France.h1),
  };
  assert(s.pt_h1 === 22.4 && s.pt_q2 === 27.4 && s.ptRiseH1Q2 === 5, "Portugal: 22,4% (1.º sem. 2025) e 27,4% (2.º trim. 2026)");
  assert(s.es_q2 === 45.1 && s.fr_q2 === 49.6 && s.ie_q2 === 49.9 && s.us_q2 === 33 && s.pl_q2 === 32.3 && s.de_q2 === 32.3 && s.it_q2 === 31.4, "2.º trim. 2026: Espanha 45,1; França 49,6; Irlanda 49,9; EUA 33,0; Polónia e Alemanha 32,3; Itália 31,4");
  assert(s.euAbove === 16 && s.euBelow === "Eslováquia, Croácia, Lituânia, Grécia, Roménia", "16 dos 22 países da UE na base acima de Portugal; abaixo: Eslováquia, Croácia, Lituânia, Grécia, Roménia");
  assert(s.world.join() === "16.3,17.8,18.8" && s.north.join() === "24.7,27.5,28.8" && s.south.join() === "14.1,15.4,16.2", "relatório: mundo 18,8%, Norte global 28,8%, Sul global 16,2% (2.º trim. 2026)");
  assert(s.ae_q2 === 73.3 && s.sg_q2 === 64.3 && s.kr_h1 === 25.9 && s.kr_q2 === 40.6 && s.cn_q2 === 17.5 && s.in_q2 === 18.5, "Emirados 73,3; Singapura 64,3; Coreia do Sul 25,9 → 40,6; China 17,5; Índia 18,5");
  assert(s.el_q2 === 21.5 && s.ro_q2 === 18 && s.uk_q2 === 43.7 && s.jp_q2 === 24.7 && s.allAbove === 35, "Grécia 21,5; Roménia 18,0; Reino Unido 43,7; Japão 24,7; 35 das 147 economias acima de Portugal");
  console.log(JSON.stringify(s));
  write("ia-generativa-uso-paises-2025-2026", {
    rows,
    config: {
      aLabel: "1.º semestre de 2025", bLabel: "2.º trimestre de 2026", unit: "%", decimals: 1, domain: [0, 80], ref: s.world[2], refLabel: `Mundo: ${String(s.world[2]).replace(".", ",")}%`,
      itemLabel: "país", labelWidth: 170, labelWidthNarrow: 96,
      sorts: [["b", "Valor no 2.º trimestre de 2026"], ["delta", "Subida desde 2025"]],
      howToRead: "Cada linha é um país: percentagem da população entre os 15 e os 64 anos que usou pelo menos uma vez uma ferramenta de IA generativa no período, segundo estimativas da Microsoft. O ponto cinzento é o 1.º semestre de 2025, o ponto azul o 2.º trimestre de 2026. Portugal está a terracota; a linha tracejada é a média mundial no 2.º trimestre de 2026. Estão os 22 países da UE com estimativa e onze países de fora da UE, para comparação.",
    },
    summary: s,
  }, rawFiles("ia-difusao-microsoft"));
}

// 2. Retornos de nacionais de países terceiros na UE, por tipo, e ordens de saída, trimestral 2021–2026-T2
{
  const O = jsonstat(path.join(RAW, "retornos-ue", "eurostat_migr_eiord1_EU27.json"));
  const R = jsonstat(path.join(RAW, "retornos-ue", "eurostat_migr_eirtn1_EU27.json"));
  const qs = Object.keys(R.d.dimension.time.category.index).filter((t) => R.get({ time: t, return: "TOTAL", c_dest: "TOTAL" }) != null);
  assert(qs[0] === "2021-Q1" && qs.at(-1) === "2026-Q2" && qs.length === 22, "UE: 22 trimestres com dados, do 1.º de 2021 ao 2.º de 2026");
  const rt = (t, ret, cd = "TOTAL") => R.get({ time: t, return: ret, c_dest: cd });
  const ord = (t) => O.get({ time: t });
  const full = qs.filter((t) => rt(t, "ASSI_VOLU") != null && rt(t, "NASSI_VOLU") != null);
  assert(qs.length - full.length === 4 && ["2024-Q1", "2024-Q2", "2025-Q1", "2025-Q2"].every((t) => !full.includes(t)), "a decomposição dos voluntários (com e sem apoio) falta em quatro trimestres (1.º e 2.º de 2024 e de 2025)");
  assert(full.every((t) => Math.abs(rt(t, "TOTAL") - rt(t, "FORC") - rt(t, "ASSI_VOLU") - rt(t, "NASSI_VOLU")) <= 590), "onde há decomposição, forçados + voluntários com e sem apoio = total, com resíduo de 0 a 590 (tipo não especificado em 2021; arredondamentos)");
  assert(qs.every((t) => rt(t, "FORC") != null && rt(t, "FORC") < rt(t, "TOTAL")), "os retornos forçados existem em todos os trimestres");
  const lab = (t) => t.replace(/(\d{4})-Q(\d)/, "$2.º T $1");
  const rows = qs.map((t) => ({ cat: t.replace(/(\d{4})-Q(\d)/, "T$2 $1"), label: lab(t), forc: rt(t, "FORC"), vol: rt(t, "TOTAL") - rt(t, "FORC"), total: rt(t, "TOTAL"), orders: ord(t), rate: r1((rt(t, "TOTAL") / ord(t)) * 100) }));
  const yr = (y) => qs.filter((t) => t.startsWith(y));
  const sum = (ts, f) => ts.reduce((a, t) => a + f(t), 0);
  const H1 = (y) => [`${y}-Q1`, `${y}-Q2`];
  const s = {
    tot22: sum(yr("2022"), (t) => rt(t, "TOTAL")), tot25: sum(yr("2025"), (t) => rt(t, "TOTAL")), ord22: sum(yr("2022"), ord), ord25: sum(yr("2025"), ord),
    forc22: sum(yr("2022"), (t) => rt(t, "FORC")), forc25: sum(yr("2025"), (t) => rt(t, "FORC")),
    assi22: sum(yr("2022"), (t) => rt(t, "ASSI_VOLU")), nassi22: sum(yr("2022"), (t) => rt(t, "NASSI_VOLU")),
    totH1_26: sum(H1("2026"), (t) => rt(t, "TOTAL")), totH1_25: sum(H1("2025"), (t) => rt(t, "TOTAL")), ordH1_26: sum(H1("2026"), ord), ordH1_25: sum(H1("2025"), ord), forcH1_26: sum(H1("2026"), (t) => rt(t, "FORC")),
    q2_26: rt("2026-Q2", "TOTAL"), forc_q2_26: rt("2026-Q2", "FORC"), ord_q2_26: ord("2026-Q2"),
    thrd25: sum(yr("2025"), (t) => rt(t, "TOTAL", "THRD")), eu25: sum(yr("2025"), (t) => rt(t, "TOTAL", "EU27_2020_EFTA_FOR")),
    oFlags: Object.keys(O.d.status || {}).length, rFlags: Object.keys(R.d.status || {}).length, updatedO: O.updated, updatedR: R.updated,
  };
  s.rate22 = r1((s.tot22 / s.ord22) * 100); s.rate25 = r1((s.tot25 / s.ord25) * 100); s.rateH1_26 = r1((s.totH1_26 / s.ordH1_26) * 100);
  s.totRise = r1((s.tot25 / s.tot22 - 1) * 100); s.forcRise = r1((s.forc25 / s.forc22 - 1) * 100); s.ordRise = r1((s.ord25 / s.ord22 - 1) * 100);
  s.nonforc22 = s.tot22 - s.forc22; s.nonforc25 = s.tot25 - s.forc25; s.nonforcRise = r1((s.nonforc25 / s.nonforc22 - 1) * 100); s.nonforcShareOfRise = r1(((s.nonforc25 - s.nonforc22) / (s.tot25 - s.tot22)) * 100);
  s.forcShare22 = r1((s.forc22 / s.tot22) * 100); s.forcShare25 = r1((s.forc25 / s.tot25) * 100);
  assert(s.tot22 === 94675 && s.tot25 === 153635 && s.totRise === 62.3, "retornos na UE: 94 675 (2022) e 153 635 (2025), +62,3%");
  assert(s.forc22 === 53530 && s.forc25 === 62740 && s.forcRise === 17.2, "forçados: 53 530 → 62 740 (+17,2%)");
  assert(s.nonforc22 === 41145 && s.nonforc25 === 90895 && s.nonforcRise === 120.9 && s.nonforcShareOfRise === 84.4, "não forçados: 41 145 → 90 895 (+120,9%), 84,4% do aumento");
  assert(s.ord22 === 427480 && s.ord25 === 487330 && s.ordRise === 14 && s.rate22 === 22.1 && s.rate25 === 31.5, "ordens de saída: 427 480 → 487 330 (+14%); retornos por 100 ordens: 22,1 → 31,5");
  assert(s.totH1_26 === 77280 && s.ordH1_26 === 225155 && s.rateH1_26 === 34.3 && s.totH1_25 === 73150 && s.ordH1_25 === 249775, "1.º semestre de 2026: 77 280 retornos, 225 155 ordens (34,3 por 100); 1.º sem. 2025: 73 150 e 249 775");
  assert(s.forcShare22 === 56.5 && s.forcShare25 === 40.8, "peso dos forçados: 56,5% (2022) e 40,8% (2025)");
  assert(s.thrd25 === 136675 && s.oFlags === 0 && s.rFlags === 0, "2025: 136 675 retornos para países terceiros; sem marcas de estado nos dados");
  console.log(JSON.stringify(s));
  write("retornos-migrantes-ue-2021-2026", {
    rows,
    views: [
      { id: "tipo", label: "Retornos por tipo", yLabel: "Nacionais de países terceiros retornados na sequência de uma ordem de saída, na UE, por trimestre (pessoas)", unit: "", decimals: 0, marginLeft: [40, 50],
        series: [{ key: "forc", label: "Forçados", color: "--accent-2" }, { key: "vol", label: "Voluntários e outros não forçados", color: "--ink-3" }],
        labelEvery: 4, labelEveryNarrow: 4,
        tipExtra: [{ key: "label", label: "Trimestre", suffix: "" }, { key: "total", label: "Total", suffix: "" }, { key: "orders", label: "Ordens de saída", suffix: "" }, { key: "rate", label: "Retornos por 100 ordens", suffix: "" }],
        notes: [] },
      { id: "taxa", label: "Retornos por 100 ordens", yLabel: "Retornos por cada 100 ordens de saída emitidas no mesmo trimestre, na UE", unit: "", decimals: 1, marginLeft: [30, 40], yMax: 40,
        series: [{ key: "rate", label: "Retornos por 100 ordens de saída", color: "--accent-2" }], labelEvery: 4, labelEveryNarrow: 4,
        tipExtra: [{ key: "label", label: "Trimestre", suffix: "" }, { key: "total", label: "Retornos", suffix: "" }, { key: "orders", label: "Ordens de saída", suffix: "" }] },
    ],
    summary: s,
  }, rawFiles("retornos-ue"));
}

// 3. Utentes inscritos nos cuidados de saúde primários sem médico de família, mensal, jan. 2016 – jun. 2026
{
  const txt = fs.readFileSync(path.join(RAW, "medico-familia-sns", "utentes-inscritos-em-cuidados-de-saude-primarios.csv"), "utf8").replace(/^﻿/, "");
  const lines = txt.trim().split(/\r?\n/); const H = lines[0].split(";");
  const all = lines.slice(1).map((l) => { const c = l.split(";"); return Object.fromEntries(H.map((k, i) => [k, c[i]])); });
  const per = {};
  for (const r of all) { const p = (per[r.periodo] ||= { n: 0, ins: 0, com: 0, sem: 0, opc: 0 }); p.n++; p.ins += +r.utentes_inscritos_csp; p.com += +r.total_utentes_com_mdf_atribuido; p.sem += +r.total_utentes_sem_mdf_atribuido; p.opc += +r.total_utentes_sem_mdf_atribuido_por_opcao; }
  const months = Object.keys(per).sort();
  assert(months[0] === "2016-01" && months.at(-1) === "2026-06" && months.length === 126, "126 meses seguidos, jan. 2016 – jun. 2026");
  assert(months.every((m) => per[m].ins === per[m].com + per[m].sem + per[m].opc), "inscritos = com médico + sem médico + sem médico por opção, em todos os meses");
  assert(months.every((m) => per[m].n === (m < "2024-01" ? 55 : 39)), "55 unidades (ACES) até dez. 2023 e 39 (ULS) desde jan. 2024");
  const rows = months.map((m) => { const [y, mo] = m.split("-"); return { x: +y + (+mo - 1) / 12, label: `${MESES[+mo - 1]} ${y}`, sem: r1(per[m].sem / 1000), ins: r1(per[m].ins / 1000), com: r1(per[m].com / 1000), pct: r1((per[m].sem / per[m].ins) * 100) }; });
  const minM = months.reduce((a, m) => (per[m].sem < per[a].sem ? m : a)), maxM = months.reduce((a, m) => (per[m].sem > per[a].sem ? m : a));
  const P = (m) => per[m];
  const s = {
    first: P("2016-01"), last: P("2026-06"), minM, min: P(minM).sem, minPct: r1((P(minM).sem / P(minM).ins) * 100), maxM, max: P(maxM).sem, maxPct: r1((P(maxM).sem / P(maxM).ins) * 100),
    lastPct: r1((P("2026-06").sem / P("2026-06").ins) * 100), firstPct: r1((P("2016-01").sem / P("2016-01").ins) * 100),
    dIns: P("2026-06").ins - P("2016-01").ins, dCom: P("2026-06").com - P("2016-01").com, dSem: P("2026-06").sem - P("2016-01").sem,
    dIns19: P("2026-06").ins - P("2019-06").ins, dCom19: P("2026-06").com - P("2019-06").com, dSem19: P("2026-06").sem - P("2019-06").sem,
    com1906: P("2019-06").com, ins1906: P("2019-06").ins, sem1906: P("2019-06").sem, maxCom: Math.max(...months.map((m) => P(m).com)), maxComM: months.reduce((a, m) => (P(m).com > P(a).com ? m : a)),
    sem2312: P("2023-12").sem, sem2401: P("2024-01").sem, sem2403: P("2024-03").sem, ins2312: P("2023-12").ins, ins2403: P("2024-03").ins,
    sem2506: P("2025-06").sem, sem2507: P("2025-07").sem, sem2512: P("2025-12").sem,
    opcMin: Math.min(...months.map((m) => P(m).opc)), opcMax: Math.max(...months.map((m) => P(m).opc)),
    drops: months.slice(1).map((m, i) => [m, P(m).sem - P(months[i]).sem]).filter((x) => x[1] < -100000).map((x) => x[0]).join(","),
  };
  assert(s.first.ins === 10064165 && s.first.com === 8985339 && s.first.sem === 1053838, "jan. 2016: 10 064 165 inscritos, 8 985 339 com médico, 1 053 838 sem");
  assert(s.last.ins === 10811298 && s.last.com === 9126263 && s.last.sem === 1672130 && s.lastPct === 15.5, "jun. 2026: 10 811 298 inscritos, 9 126 263 com médico, 1 672 130 sem (15,5%)");
  assert(s.minM === "2019-09" && s.min === 641228 && s.minPct === 6.2 && s.maxM === "2023-05" && s.max === 1757747 && s.maxPct === 16.6, "mínimo: 641 228 (set. 2019, 6,2%); máximo: 1 757 747 (maio 2023, 16,6%)");
  assert(s.ins1906 === 10245738 && s.com1906 === 9421265 && s.sem1906 === 798861, "jun. 2019: 10 245 738 inscritos, 9 421 265 com médico, 798 861 sem");
  assert(s.dIns19 === 565560 && s.dCom19 === -295002 && s.dSem19 === 873269, "jun. 2019 → jun. 2026: +565 560 inscritos, −295 002 com médico, +873 269 sem");
  assert(s.dIns === 747133 && s.dCom === 140924, "jan. 2016 → jun. 2026: +747 133 inscritos, +140 924 com médico");
  assert(s.maxComM === "2019-09" && s.maxCom === 9609290, "máximo de utentes com médico: 9 609 290 (set. 2019)");
  assert(s.ins2312 === 10570863 && s.ins2403 === 10333074, "limpeza de inscrições na passagem às ULS: 10 570 863 (dez. 2023) → 10 333 074 (mar. 2024)");
  assert(s.opcMin === 11409 && s.opcMax === 35998 && s.ins2312 - s.ins2403 === 237789, "sem médico por opção: entre 11 409 e 35 998; redução de 237 789 inscritos entre dez. 2023 e mar. 2024");
  assert(s.drops === "2016-08,2016-12,2017-12,2018-09,2019-07,2020-10,2021-09,2022-08,2023-06,2024-02,2025-07", "quedas mensais de mais de 100 mil: uma ou duas por ano");
  console.log(JSON.stringify(s));
  write("utentes-sem-medico-familia-2016-2026", {
    rows,
    config: {
      x: { min: 2016, max: 2026 + 5 / 12, ticks: [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], tableLabel: "Mês" },
      y: { label: "Utentes inscritos sem médico de família atribuído (milhares)", suffix: "", decimals: 0, linMin: 0, linMax: 2000, logDefault: false, linTicks: [0, 500, 1000, 1500, 2000] },
      scaleToggle: false, dots: false, gaps: true,
      series: [{ key: "sem", label: "Sem médico de família", short: "Sem méd.", color: "--accent", width: 2.4 }],
      shade: [{ from: 2023 + 11 / 12, to: 2024 + 2 / 12, exact: true, label: "passagem às ULS", short: "ULS", top: true }],
      annotations: [
        { x: 2019 + 8 / 12, key: "sem", text: "set. 2019: 641 mil", short: "641 mil", dx: 0, dy: 20, anchor: "middle", strong: true },
        { x: 2023 + 4 / 12, key: "sem", text: "maio 2023: 1 758 mil", short: "1 758 mil", dx: -8, dy: -8, anchor: "end", strong: true },
        { x: 2026 + 5 / 12, key: "sem", text: "jun. 2026: 1 672 mil", short: "1 672 mil", dx: -6, dy: -12, anchor: "end", strong: true },
      ],
    },
    summary: s,
  }, rawFiles("medico-familia-sns"));
}

// 4. Dormidas nos estabelecimentos de alojamento turístico por tipo, janeiro a outubro: 2019, 2025 e 2026
{
  const d = JSON.parse(fs.readFileSync(path.join(RAW, "turismo-tipos-out26", "ine_0009808_2019_2025_2026_jan-out.json"), "utf8"))[0];
  const acc = {}, cnt = {};
  for (const [p, rs] of Object.entries(d.Dados)) { const y = p.match(/\d{4}/)[0]; for (const r of rs) { if (r.geocod !== "PT") continue; (acc[r.dim_3_t] ||= {})[y] = (acc[r.dim_3_t][y] || 0) + Number(r.valor); (cnt[r.dim_3_t] ||= {})[y] = (cnt[r.dim_3_t][y] || 0) + 1; } }
  const meta = JSON.parse(fs.readFileSync(path.join(RAW, "turismo-tipos-out26", "ine_0009808_metadados.json"), "utf8"))[0];
  assert(meta.Dimensoes.Descricao_Dim[2].nota_dsg === "Alojamento local com 10 ou mais camas" && /Outubro 2026 - dados preliminares/.test(meta.Dimensoes.Descricao_Dim[0].nota_dsg), "metadados: alojamento local com 10 ou mais camas; 2026 provisório (outubro preliminar)");
  assert(Object.keys(d.Dados).length === 30, "30 meses pedidos (jan.–out. de 2019, 2025 e 2026)");
  assert(Object.values(cnt).every((c) => c["2019"] === 10 && c["2025"] === 10 && c["2026"] === 10), "dez meses por ano em todos os tipos");
  const T = (k, y) => acc[k][y];
  const HOT = ["Hotéis", "Hotéis-apartamentos", "Pousadas/Quintas da Madeira", "Apartamentos turísticos", "Aldeamentos turísticos"];
  for (const y of ["2019", "2025", "2026"]) {
    assert(HOT.reduce((a, k) => a + T(k, y), 0) === T("Hotelaria", y), `hotelaria = soma dos cinco tipos (${y})`);
    assert(T("Hotelaria", y) + T("Alojamento local", y) + T("Turismo no espaço rural e de habitação", y) === T("Total", y), `total = hotelaria + alojamento local + turismo rural (${y})`);
  }
  const LBL = { "Turismo no espaço rural e de habitação": ["Turismo rural e habitação", "Rural e habit."], "Hotéis": ["Hotéis", "Hotéis"], "Alojamento local": ["Alojamento local", "Aloj. local"], "Pousadas/Quintas da Madeira": ["Pousadas e Quintas", "Pousadas"], "Hotéis-apartamentos": ["Hotéis-apartamentos", "Hotéis-ap."], "Apartamentos turísticos": ["Apartamentos turísticos", "Apart. tur."], "Aldeamentos turísticos": ["Aldeamentos turísticos", "Aldeam."], "Total": ["Total", "Total"] };
  const ORDER = ["Turismo no espaço rural e de habitação", "Hotéis", "Alojamento local", "Pousadas/Quintas da Madeira", "Hotéis-apartamentos", "Apartamentos turísticos", "Aldeamentos turísticos", "Total"];
  const ch = (k, a, b) => r1((T(k, b) / T(k, a) - 1) * 100);
  const rows = ORDER.map((k) => ({ cat: LBL[k][1], name: LBL[k][0], v19: ch(k, "2019", "2026"), v25: ch(k, "2025", "2026"), n2019: T(k, "2019"), n2025: T(k, "2025"), n2026: T(k, "2026"), share26: r1((T(k, "2026") / T("Total", "2026")) * 100), alt: k === "Total" || undefined }));
  const s = Object.fromEntries(ORDER.map((k, i) => [["ter", "hot", "al", "pous", "hap", "apt", "ald", "tot"][i], { n19: T(k, "2019"), n25: T(k, "2025"), n26: T(k, "2026"), v19: ch(k, "2019", "2026"), v25: ch(k, "2025", "2026"), sh19: r1((T(k, "2019") / T("Total", "2019")) * 100), sh26: r1((T(k, "2026") / T("Total", "2026")) * 100) }]));
  s.terAddShare = r1(((T(ORDER[0], "2026") - T(ORDER[0], "2019")) / (T("Total", "2026") - T("Total", "2019"))) * 100);
  s.hotAddShare = r1(((T("Hotéis", "2026") - T("Hotéis", "2019")) / (T("Total", "2026") - T("Total", "2019"))) * 100);
  s.ter_out19 = d.Dados["Outubro de 2019"]?.find((r) => r.dim_3_t === ORDER[0])?.valor; s.ter_out26 = d.Dados["Outubro de 2026"]?.find((r) => r.dim_3_t === ORDER[0])?.valor;
  assert(s.ter.n19 === 1797973 && s.ter.n26 === 3120155 && s.ter.v19 === 73.5 && s.ter.v25 === 5, "turismo no espaço rural e de habitação: 1 797 973 → 3 120 155 (+73,5%; +5,0% face a 2025)");
  assert(s.tot.n19 === 62571056 && s.tot.n26 === 73931974 && s.tot.v19 === 18.2 && s.tot.v25 === 1.7, "total: 62,6 → 73,9 milhões (+18,2%; +1,7% face a 2025)");
  assert(s.hot.v19 === 20.3 && s.al.v19 === 17.1 && s.al.v25 === -1 && s.ald.v19 === -2.3 && s.apt.v19 === 2.5 && s.pous.v25 === -3.5 && s.hap.v19 === 11.6 && s.pous.v19 === 13.9, "hotéis +20,3; alojamento local +17,1 (−1,0 face a 2025); aldeamentos −2,3; apartamentos +2,5; pousadas −3,5 face a 2025");
  assert(s.ter.sh19 === 2.9 && s.ter.sh26 === 4.2 && s.terAddShare === 11.6 && s.hotAddShare === 66, "peso do turismo rural: 2,9% → 4,2%; 11,6% do aumento total; hotéis 66%");
  assert(s.ter_out19 === "149127" && s.ter_out26 === "306413", "outubro: 149 127 (2019) e 306 413 (2026) dormidas no turismo rural");
  console.log(JSON.stringify(s));
  write("dormidas-tipo-alojamento-2019-2026", {
    rows: rows.map((q) => ({ label: q.name, short: q.cat, v19: q.v19, v25: q.v25, n2019: q.n2019, n2025: q.n2025, n2026: q.n2026, share26: q.share26 })),
    config: {
      views: [
        { id: "v19", label: "Face a 2019", key: "v19", axisLabel: "Variação das dormidas de janeiro a outubro de 2026 face ao mesmo período de 2019 (%)", axisShort: "Variação face a 2019 (%)" },
        { id: "v25", label: "Face a 2025", key: "v25", axisLabel: "Variação das dormidas de janeiro a outubro de 2026 face ao mesmo período de 2025 (%)", axisShort: "Variação face a 2025 (%)" },
      ],
      unit: "%", decimals: 1, posLabel: "Subiu", negLabel: "Desceu", pinned: ["Total"],
      howToRead: "Cada barra é um tipo de alojamento turístico: quanto mudou o número de dormidas entre janeiro e outubro de 2026 face aos mesmos dez meses de 2019 (ou de 2025, na segunda vista). O total está fixo no topo. «Turismo rural e habitação» é o turismo no espaço rural e de habitação; «Pousadas e Quintas» inclui as Quintas da Madeira. As barras para a direita são subidas; para a esquerda, descidas.",
    },
    summary: s,
  }, rawFiles("turismo-tipos-out26"));
}
