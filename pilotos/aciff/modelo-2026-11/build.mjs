// Gera a edição modelo do Barómetro ACIFF (HTML A4 paginado) com o sistema de design do Boletim Turístico.
// Uso: node pilotos/aciff/modelo-2026-11/build.mjs [pasta dos recursos da skill boletim-turismo-aciff]
// Os recursos (tipos de letra, logótipo, fotografia e ondas da capa) não estão no repositório:
// passam-se por argumento ou pela variável ACIFF_ASSETS. A saída fica em saida/ (fora do git).
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const A = path.resolve(process.argv[2] || process.env.ACIFF_ASSETS || "");
assert.ok(fs.existsSync(path.join(A, "aciff.svg")), "Indicar a pasta assets da skill boletim-turismo-aciff");
const D = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8"));
const { cartoes: K, estrangeiros: LE, externo: X, empresas: EM, desemprego: U, turismo: T, eletricidade: E, credito: C, setor: S, concursos: CO, fundos: F } = D;
const SI = S.ipc, SR = S.retalho, SC = S.confianca;

// ---------- formatação (norma do Boletim Turístico: espaço nos milhares, vírgula decimal) ----------
const MINUS = "−";
function num(x, dec = 0) {
  const neg = x < 0;
  const [i, d] = Math.abs(x).toFixed(dec).split(".");
  return (neg ? MINUS : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + (d ? "," + d : "");
}
const sgn = (x, dec = 1) => (x > 0 ? "+" : "") + num(x, dec);
const MES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const MESL = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesAno = (p) => `${MESL[+p.slice(5, 7) - 1]} de ${p.slice(0, 4)}`;
const dia = (iso) => `${+iso.slice(8, 10)} ${MES[+iso.slice(5, 7) - 1]}`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const eur = (v) => (v == null ? "sem preço base" : `${num(Math.round(v / 1000))} mil €`);
const f = (name) => "file://" + path.join(A, name);

// ---------- gráficos ----------
function spark(serie, w = 150, h = 34) {
  const v = serie.map((r) => r.valor), lo = Math.min(...v), hi = Math.max(...v), p = 4;
  const x = (i) => p + (i * (w - 2 * p)) / (v.length - 1), y = (val) => h - p - ((val - lo) / (hi - lo || 1)) * (h - 2 * p);
  const pts = v.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`);
  return `<svg viewBox="0 0 ${w} ${h}" class="spark"><path d="M${x(0)},${h - p} L${pts.join(" L")} L${x(v.length - 1)},${h - p} Z" fill="#e4f1f0"/><polyline points="${pts.join(" ")}" fill="none" stroke="#4b8697" stroke-width="1.4"/><circle cx="${x(v.length - 1).toFixed(1)}" cy="${y(v.at(-1)).toFixed(1)}" r="2.6" fill="#3f407d"/></svg>`;
}
function barsMAT() {
  const s = E.serie_mat, W = 500, H = 178, L = 30, R = 8, Tp = 14, B = 22, max = 100;
  const bw = (W - L - R) / s.length, y = (v) => Tp + (1 - v / max) * (H - Tp - B);
  let g = "";
  for (const t of [0, 25, 50, 75, 100]) g += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#d9d9d9" stroke-width=".6"/><text x="${L - 5}" y="${y(t) + 3}" class="ax" text-anchor="end">${t}</text>`;
  s.forEach((r, i) => {
    const last = i === s.length - 1;
    g += `<rect x="${(L + i * bw + bw * 0.16).toFixed(1)}" y="${y(r.valor).toFixed(1)}" width="${(bw * 0.68).toFixed(1)}" height="${(y(0) - y(r.valor)).toFixed(1)}" fill="${last ? "#ffc000" : "#4472c4"}"/>`;
    if (r.periodo.endsWith("-01")) g += `<text x="${(L + i * bw).toFixed(1)}" y="${H - 7}" class="ax">${r.periodo.slice(0, 4)}</text>`;
    if (last) g += `<text x="${(L + i * bw + bw / 2).toFixed(1)}" y="${y(r.valor) - 4}" class="ax" text-anchor="end" style="font-weight:700;fill:#404040">${num(r.valor, 1)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${g}</svg>`;
}
function barsDormidas() {
  const anos = ["2024", "2025", "2026"], cor = ["#4472c4", "#ed7d31", "#70ad47"];
  const W = 500, H = 175, L = 34, R = 6, Tp = 12, B = 20, max = 70000;
  assert.ok(Math.max(...T.serie.map((r) => r.valor)) < max);
  const y = (v) => Tp + (1 - v / max) * (H - Tp - B), gw = (W - L - R) / 12, bw = gw / 4.2;
  let g = "";
  for (const t of [0, 10000, 20000, 30000, 40000, 50000, 60000, 70000]) g += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#d9d9d9" stroke-width=".6"/><text x="${L - 4}" y="${y(t) + 3}" class="ax" text-anchor="end">${num(t / 1000)} mil</text>`;
  for (let m = 1; m <= 12; m++) {
    anos.forEach((a, k) => {
      const r = T.serie.find((s) => s.periodo === `${a}-${String(m).padStart(2, "0")}`);
      if (!r) return;
      const x = L + (m - 1) * gw + gw * 0.12 + k * bw;
      g += `<rect x="${x.toFixed(1)}" y="${y(r.valor).toFixed(1)}" width="${(bw * 0.9).toFixed(1)}" height="${(y(0) - y(r.valor)).toFixed(1)}" fill="${cor[k]}"/>`;
    });
    g += `<text x="${(L + (m - 0.5) * gw).toFixed(1)}" y="${H - 6}" class="ax" text-anchor="middle">${MES[m - 1].replace(".", "")}</text>`;
  }
  const leg = anos.map((a, k) => `<span class="lg"><span class="sw" style="background:${cor[k]}"></span>${a}</span>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${g}</svg><div class="legend">${leg}</div>`;
}
// barras agrupadas para o radar (dados ilustrativos)
function barsRadar(groups) {
  const W = 500, H = 200, L = 28, R = 6, Tp = 12, B = 22, lo = -10, hi = 30;
  const y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - B), gw = (W - L - R) / groups.length;
  let g = "";
  for (const t of [-10, 0, 10, 20, 30]) g += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="${t === 0 ? "#808080" : "#d9d9d9"}" stroke-width="${t === 0 ? 0.9 : 0.6}"/><text x="${L - 5}" y="${y(t) + 3}" class="ax" text-anchor="end">${sgn(t, 0)}</text>`;
  groups.forEach((gr, i) => {
    const cx = L + i * gw + gw / 2;
    [[gr.a, "#4472c4", -26], [gr.c, "#70ad47", 4]].forEach(([v, col, dx]) => {
      const top = Math.min(y(v), y(0)), hgt = Math.abs(y(v) - y(0));
      g += `<rect x="${cx + dx}" y="${top}" width="22" height="${hgt}" fill="${col}"/><text x="${cx + dx + 11}" y="${v >= 0 ? top - 3 : top + hgt + 8}" class="ax" text-anchor="middle" style="fill:#404040">${sgn(v, 0)}</text>`;
    });
    g += `<text x="${cx}" y="${H - 6}" class="ax" text-anchor="middle">${gr.nome}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block">${g}</svg>`;
}

// ---------- blocos ----------
const band = (l1, l2) => `<div class="band"><h1>${l1}<br>${l2}</h1></div>`;
let pageNo = 0;
const footer = () => `<div class="frule"></div><div class="fnote">Barómetro da ACIFF · edição modelo · novembro de 2026 · ${++pageNo}</div><img class="flogo" src="${f("aciff.svg")}">`;
const page = (l1, l2, inner) => `<div class="page">${band(l1, l2)}<div class="content">${inner}</div>${footer()}</div>`;
const tag = (t = "Texto ilustrativo") => `<span class="tag">${t}</span>`;
const card = (lbl, val) => `<div class="card"><div class="cardtxt"><div class="cardlbl">${lbl}</div><div class="cardval">${val}</div></div></div>`;
const sub = (cells) => `<div class="subrow">${cells.map(([l, v]) => `<div class="subc"><div class="sublbl">${l}</div><div class="subval">${v}</div></div>`).join("")}</div>`;
const tile = (lbl, val, cells, serie) => `<div class="tile">${card(lbl, val)}${sub(cells)}<div class="sparkbox">${spark(serie)}</div></div>`;
const destaque = (big, lbl, h, a, p, q) => `<div class="dq"><div class="dqnum"><div class="dqbig">${big}</div><div class="dqlbl">${lbl}</div></div><div class="dqtxt"><h3>${h}</h3><p><b>O que aconteceu.</b> ${a}</p><p><b>Porque importa.</b> ${p}</p><p class="act"><b>O que fazer.</b> ${q}</p></div></div>`;
const IDX = '<span class="idx">índice</span>';
const row = (cells, cls = "") => `<tr class="${cls}">${cells.map((c, i) => `<td class="${i ? "v" : "l"}">${c}</td>`).join("")}</tr>`;

// ---------- capa ----------
const TXT = "position:absolute;left:63.8pt;font-family:'Barlow Condensed',sans-serif;color:#fff;text-shadow:0 1pt 5pt rgba(10,25,45,.65);";
const CAPA = "file://" + path.join(DIR, "saida", "capa-figueira.jpg"); // fotografia do Pedro Silva (fora do git)
const capa = `<div class="page" style="background:#1f3a5a;">
<img src="${CAPA}" style="position:absolute;left:-470pt;top:0;width:1406pt;height:842.25pt;">
<div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(40,70,110,.30) 0%, rgba(30,60,95,.18) 35%, rgba(25,55,85,.45) 62%, rgba(200,222,230,.70) 100%);"></div>
<svg viewBox="0 0 595.5 842.25" style="position:absolute;left:0;top:0;width:595.5pt;height:842.25pt;">
<path d="M0,70 C120,10 300,20 420,90 C500,135 560,150 595.5,120 L595.5,0 L0,0 Z" fill="rgba(255,255,255,.22)"/>
<path d="M0,150 C150,60 330,90 430,170 C500,215 560,190 595.5,150 L595.5,0 L0,0 Z" fill="rgba(255,255,255,.14)"/>
<path d="M0,560 C130,640 300,650 420,590 C500,550 560,560 595.5,600 L595.5,842.25 L0,842.25 Z" fill="rgba(190,220,228,.30)"/>
<path d="M0,640 C120,720 290,730 420,670 C500,632 560,640 595.5,676 L595.5,842.25 L0,842.25 Z" fill="rgba(228,241,240,.62)"/>
<path d="M0,720 C140,770 300,770 430,730 C510,706 565,712 595.5,730 L595.5,842.25 L0,842.25 Z" fill="rgba(243,248,248,.88)"/>
</svg>
<p style="${TXT}top:369.3pt;font-weight:700;font-size:32pt;line-height:1.05;text-transform:uppercase;">Barómetro económico<br>da Figueira da Foz</p>
<p style="${TXT}top:446.2pt;font-weight:200;font-size:19pt;text-transform:uppercase;letter-spacing:.5pt;">Edição modelo</p>
<div style="position:absolute;left:0;top:482pt;width:340pt;height:2pt;background:#fff;"></div><div style="position:absolute;left:334pt;top:477.5pt;width:11pt;height:11pt;border-radius:6pt;border:2pt solid #fff;background:#4b8697;"></div>
<p style="${TXT}top:492pt;font-weight:400;font-size:15pt;">novembro 2026</p>
<p style="${TXT}left:59.5pt;top:548pt;font-weight:700;font-size:21pt;text-transform:uppercase;color:#d9f1f4;">Comércio · Indústria · Turismo</p>
<img style="position:absolute;left:239pt;top:772pt;width:116pt;height:auto;" src="${f("aciff.svg")}">
</div>`;

// ---------- página 1: abertura e destaques ----------
const fase = "21 de dezembro de 2026";
const p1 = page("Barómetro da Figueira da Foz", "novembro 2026", `
<div class="section">Nota de abertura ${tag()}</div>
<div class="nota"><p>Novembro traz sinais mistos para os nossos associados. As compras com cartão no concelho continuam a crescer acima da inflação e setembro foi um bom mês para o turismo, mas o crédito está mais caro e as exportações ainda não recuperaram o nível de 2025. Nesta edição chamamos a atenção para o apoio à contratação de quadros qualificados, com candidaturas até 21 de dezembro. A ACIFF está disponível para apoiar os associados que queiram candidatar-se.</p><p class="ass">A Direção da ACIFF</p></div>
<div class="section" style="margin-top:14pt">Três destaques do mês</div>
${destaque(`${sgn(K.var)}%`, "compras com cartão no concelho<br>outubro de 2026", "As compras com cartão na Figueira crescem acima da inflação",
    `Em outubro, as compras com cartão nos terminais do concelho somaram ${num(K.total_meur, 1)} milhões de euros, mais ${num(K.var, 1)}% do que um ano antes. De janeiro a outubro, a subida é de ${num(K.var_acum, 1)}%.`,
    `Descontada a inflação nacional (${num(SI.total, 1)}%), a subida ronda ${num(K.var_real, 1)}%. O indicador mede as compras com cartão nos terminais de pagamento do concelho, feitas por residentes e visitantes.`,
    `Comparar com a evolução das próprias vendas: quem cresce menos de ${num(K.var, 1)}% está a crescer abaixo das compras com cartão no concelho.`)}
${destaque(`${sgn(X.exp_var_acum)}%`, "exportações do concelho<br>janeiro a setembro de 2026", "As exportações sobem em setembro, mas o ano continua abaixo de 2025",
    `As empresas do concelho exportaram ${num(X.exp_meur, 1)} milhões de euros em setembro, mais ${num(X.exp_var, 1)}% do que um ano antes. De janeiro a setembro somam ${num(X.exp_acum_meur, 1)} milhões, menos ${num(-X.exp_var_acum, 1)}%.`,
    `Setembro de 2025 tinha sido o mês mais fraco desse ano (${num(X.exp_set_2025_meur, 1)} milhões), o que amplia a subida. Os valores mensais oscilam muito, por isso o acumulado é a medida mais fiável, e continua negativo. As importações também recuam (${sgn(X.imp_var_acum)}%).`,
    "Fornecedores da indústria exportadora: acompanhar os próximos meses antes de assumir que a subida de setembro se mantém.")}
${destaque("21 dez.", "fecho da fase de candidaturas<br>apoio à contratação qualificada", "Apoio europeu para PME que contratem licenciados, mestres ou doutorados",
    `O Centro 2030 apoia a contratação de recursos humanos altamente qualificados por micro, pequenas e médias empresas. A fase atual de candidaturas fecha a ${fase}, e o aviso fica aberto até 26 de fevereiro de 2027.`,
    "É um apoio dirigido a PME, com 10 milhões de euros nos dois avisos: um para territórios de baixa densidade e outro para os restantes.",
    "Empresas que planeiam contratar quadros qualificados: confirmar em qual dos dois avisos o concelho se enquadra e ler as condições no texto oficial (página de Oportunidades).")}
`);

// ---------- página 2: painel e gráfico do mês ----------
const p2 = page("Painel de indicadores", "comuns aos três setores", `
<div class="section">Seis sinais da economia local e nacional</div>
<div class="tiles">
${tile("Compras com cartão no concelho<br>outubro 2026", `${num(K.total_meur, 1)} M€`, [["Var. homóloga", `${sgn(K.var)}%`], ["Acumulado do ano", `${sgn(K.var_acum)}%`]], K.serie)}
${tile("Desemprego registado no concelho<br>outubro 2026", num(U.valor), [["Var. homóloga", `${sgn(U.var)}%`], ["IEFP Centro", `${sgn(U.var_centro)}%`]], U.serie)}
${tile("Empresas e outras entidades constituídas<br>concelho · janeiro a setembro 2026", num(EM.constituidas), [["Jan. a set. 2025", num(EM.constituidas_ant)], ["Dissolvidas jan. a set.", num(EM.dissolvidas)]], EM.serie)}
${tile("Juro dos novos empréstimos até 1 M€<br>setembro 2026 · Portugal", `${num(C.valor, 2)}%`, [["Setembro 2025", `${num(C.ano_anterior, 2)}%`], ["Subidas seguidas", `${C.subidas_consecutivas} meses`]], C.serie)}
${tile("Inflação<br>outubro 2026 · Portugal", `${num(SI.total, 1)}%`, [["Outubro 2025", `${num(SI.total_ano_anterior, 1)}%`], ["Restauração", `${num(SI.restauracao, 1)}%`]], SI.serie_total)}
${tile("Confiança dos consumidores<br>outubro 2026 · Portugal", num(SC.consumidores, 1), [["Setembro 2026", num(SC.consumidores_mes_anterior, 1)], ["Mínimo desde", "abr. 2026"]], SC.serie_cons)}
</div>
<div class="source">Fontes: INE/SIBS, IEFP, INE (dados da Direção-Geral da Política de Justiça), Banco de Portugal. Linhas: evolução mensal dos últimos dois a três anos até ao mês indicado, com a escala ajustada a cada série. Variações face ao mesmo mês do ano anterior.</div>
<div class="section" style="margin-top:18pt">Gráfico do mês</div>
<div class="chartfull"><div class="ctitle">Consumo de eletricidade em média e alta tensão na Figueira da Foz (GWh por mês)</div>${barsMAT()}</div>
<div class="source">Fonte: E-REDES, energia ativa faturada (muito alta, alta e média tensão), janeiro de 2024 a julho de 2026; um mês pode ainda ser corrigido.</div>
<div class="analysis"><p>Em julho de 2026, o consumo faturado em média e alta tensão no concelho foi de <b>${num(E.mat, 1)} GWh</b>, contra ${num(E.mat_ano_anterior, 1)} GWh um ano antes (<b>${sgn(E.var_mat)}%</b>). A quebra vem toda da freguesia de Lavos: ${num(E.lavos_ano_anterior, 1)} GWh em julho de 2025, ${num(E.lavos, 1)} GWh em julho de 2026. No país, o mesmo consumo variou ${sgn(E.var_pais_mat)}%.</p><p>A queda pode refletir uma paragem de produção, autoprodução de energia ou um acerto de faturação. Os dados públicos não distinguem estas hipóteses.</p></div>
`);

// ---------- página 3: comércio e indústria ----------
const th = `<tr class="hd"><td class="l">Indicador</td><td>Âmbito</td><td>Período</td><td>Valor</td><td>Var. homóloga</td></tr>`;
const p3 = page("Setores", "comércio e restauração · indústria", `
<div class="section">Comércio e restauração</div>
<table class="ind">${th}
${row(["Compras com cartão, total", "Concelho", "out. 2026", `${num(K.total_meur, 1)} M€`, `${sgn(K.var)}%`])}
${row(["Compras com cartão classificadas como online", "Concelho", "out. 2026", `${num(K.online_meur, 1)} M€`, `${sgn(K.var_online)}%`])}
${row(["Preços dos serviços de restauração", "Portugal", "out. 2026", IDX, `${sgn(SI.restauracao)}%`])}
${row(["Preços dos produtos alimentares e bebidas não alcoólicas", "Portugal", "out. 2026", IDX, `${sgn(SI.alimentares)}%`])}
${row(["Volume de vendas no comércio a retalho", "Portugal", "set. 2026", IDX, `${sgn(SR.total)}%`])}
</table>
<div class="source">Os preços e o volume de vendas são índices: lê-se a variação face ao mesmo mês do ano anterior, e não um valor em euros. Fontes: INE/SIBS (compras em terminais de pagamento automático), INE (índice de preços no consumidor e índice de volume de negócios no comércio).</div>
<div class="analysis"><p>As compras com cartão no concelho somaram <b>${num(K.total_meur, 1)} milhões de euros</b> em outubro, mais <b>${num(K.var, 1)}%</b> do que um ano antes. Descontada a inflação nacional, a subida ronda ${num(K.var_real, 1)}%. As compras classificadas como online pesam ${num(K.peso_online, 1)}% do total.</p><p>No país, o volume de vendas do comércio a retalho recuou ${num(-SR.total, 1)}% em setembro e a confiança dos consumidores caiu em outubro para ${num(SC.consumidores, 1)}, o valor mais baixo desde ${mesAno(SC.consumidores_minimo_desde)}. As compras com cartão no concelho crescem, enquanto a confiança dos consumidores no país recua.</p><p>Os preços dos serviços de restauração sobem ${num(SI.restauracao, 1)}%, acima da inflação total desde ${mesAno(SI.restauracao_acima_desde)}. Os produtos alimentares sobem ${num(SI.alimentares, 1)}%.</p></div>

<div class="section" style="margin-top:30pt">Indústria</div>
<table class="ind">${th}
${row(["Exportações de bens", "Concelho", "set. 2026", `${num(X.exp_meur, 1)} M€`, `${sgn(X.exp_var)}%`])}
${row(["Exportações de bens, acumulado", "Concelho", "jan. a set. 2026", `${num(X.exp_acum_meur, 1)} M€`, `${sgn(X.exp_var_acum)}%`])}
${row(["Importações de bens, acumulado", "Concelho", "jan. a set. 2026", `${num(X.imp_acum_meur, 1)} M€`, `${sgn(X.imp_var_acum)}%`])}
${row(["Eletricidade em média e alta tensão", "Concelho", "jul. 2026", `${num(E.mat, 1)} GWh`, `${sgn(E.var_mat)}%`])}
${row(["Juro dos novos empréstimos até 1 M€ às empresas", "Portugal", "set. 2026", `${num(C.valor, 2)}%`, `+${num(C.var_pp, 2)} p.p.`])}
</table>
<div class="source">Fontes: INE (comércio internacional de bens por município), E-REDES, Banco de Portugal. Os dados de comércio internacional de 2026 são preliminares. A confiança da indústria transformadora (INE) entra nas edições regulares.</div>
<div class="analysis"><p>As exportações do concelho somaram <b>${num(X.exp_meur, 1)} milhões de euros</b> em setembro, mais ${num(X.exp_var, 1)}% do que um ano antes. No acumulado de janeiro a setembro, porém, estão em <b>${num(X.exp_acum_meur, 1)} milhões</b>, ${num(-X.exp_var_acum, 1)}% abaixo de 2025. As importações acumuladas recuam ${num(-X.imp_var_acum, 1)}%.</p><p>O consumo de eletricidade em média e alta tensão caiu ${num(-E.var_mat, 1)}% em julho, concentrado na freguesia de Lavos (ver o gráfico do mês). O crédito novo às empresas encarece há ${C.subidas_consecutivas} meses seguidos: a taxa média dos empréstimos até 1 milhão de euros está em ${num(C.valor, 2)}%, contra ${num(C.ano_anterior, 2)}% um ano antes.</p></div>
`);

// ---------- página 4: turismo e radar ----------
// Dados fictícios, mas coerentes: cada saldo resulta de contagens de respostas (positivas, negativas, total).
const RG = [["Comércio", 21, [8, 6], [6, 7]], ["Indústria", 11, [5, 3], [4, 3]], ["Turismo", 15, [7, 3], [5, 3]]];
const saldo = (pos, neg, n) => ((pos - neg) / n) * 100;
const RAD = { grupos: RG.map(([nome, n, a, c]) => ({ nome, n, a: Math.round(saldo(a[0], a[1], n)), c: Math.round(saldo(c[0], c[1], n)) })) };
RAD.n = RG.reduce((s, g) => s + g[1], 0);
const tot = (k) => saldo(RG.reduce((s, g) => s + g[k][0], 0), RG.reduce((s, g) => s + g[k][1], 0), RAD.n);
RAD.atividade = Math.round(tot(2)); RAD.confianca = Math.round(tot(3)); RAD.indice = Math.round((tot(2) + tot(3)) / 2);
assert.equal(RAD.n, 47);
const p4 = page("Turismo", "setembro 2026", `
<div class="section">Turismo na Figueira da Foz</div>
<div class="tiles t3">
<div class="tile">${card("Dormidas no concelho<br>setembro 2026", num(T.dormidas))}${sub([["Var. homóloga", `${sgn(T.var_dormidas)}%`], ["Portugal", `${sgn(T.var_portugal)}%`]])}</div>
<div class="tile">${card("Estada média<br>setembro 2026", `${num(T.estada, 2)} <span class="unit">noites</span>`)}${sub([["Setembro 2025", num(T.estada_ano_anterior, 2)], ["Hóspedes", `${sgn(T.var_hospedes)}%`]])}</div>
<div class="tile">${card("Levantamentos com cartões estrangeiros<br>outubro 2026", `${num(LE.valor / 1e6, 1)} M€`)}${sub([["Var. homóloga", `${sgn(LE.var)}%`], ["Acumulado do ano", `${sgn(LE.var_acum)}%`]])}</div>
</div>
<div class="section" style="margin-top:16pt">Dormidas por mês, 2024 a 2026</div>
<div class="chartfull"><div class="ctitle">Dormidas nos estabelecimentos de alojamento turístico da Figueira da Foz</div>${barsDormidas()}</div>
<div class="section" style="margin-top:16pt">A Figueira e os concelhos comparáveis</div>
<div class="sublbl" style="margin-bottom:3pt;font-size:7.4pt">Variação das dormidas, setembro 2026 face a setembro 2025</div>
<div class="subrow cmp">${[...T.pares.map((p) => [p.nome, `${sgn(p.var_mes)}%`, p.nome === "Figueira da Foz"]), ["Portugal", `${sgn(T.var_portugal)}%`, false]].map(([n, v, ff]) => `<div class="subc${ff ? " ffc" : ""}"><div class="sublbl">${n}</div><div class="subval">${v}</div></div>`).join("")}</div>
<div class="source">Fontes: INE, Inquérito à permanência de hóspedes (setembro de 2026 preliminar; janeiro a agosto provisório); INE/SIBS, levantamentos em caixas Multibanco.</div>
<div class="analysis"><p>Em setembro, a Figueira da Foz registou <b>${num(T.dormidas)} dormidas</b>, mais <b>${num(T.var_dormidas, 1)}%</b> do que um ano antes: a maior subida entre os sete concelhos comparados. Cresceram os hóspedes (${sgn(T.var_hospedes)}%) e a estada média (${num(T.estada, 2)} noites, contra ${num(T.estada_ano_anterior, 2)}). Em Portugal, a subida foi de ${num(T.var_portugal, 1)}%. De janeiro a setembro, o concelho está ${sgn(T.var_ytd)}% face a 2025.</p><p>Os levantamentos com cartões estrangeiros recuaram ${num(-LE.var, 1)}% em outubro e ${num(-LE.var_acum, 1)}% no acumulado do ano. A análise completa do trimestre está no Boletim Turístico do 3.º trimestre de 2026.</p></div>
`);

const botoes = (op) => `<div class="btns">${op.map((o) => `<span class="btn">${o}</span>`).join("")}</div>`;
const p5r = page("Radar dos associados", "novembro 2026", `
<div class="section">Radar de atividade e confiança ${tag("Dados ilustrativos")}</div>
<div class="radarwrap"><div class="wm">DADOS ILUSTRATIVOS</div>
<div class="chartfull"><div class="ctitle">Saldo de respostas por setor (pontos)</div>${barsRadar(RAD.grupos)}<div class="legend"><span class="lg"><span class="sw" style="background:#4472c4"></span>Radar de atividade</span><span class="lg"><span class="sw" style="background:#70ad47"></span>Confiança</span></div></div>
</div>
<div class="tiles" style="margin-top:12pt">
<div class="tile">${card("Índice dos associados<br>novembro 2026", sgn(RAD.indice, 0))}${sub([["Atividade", sgn(RAD.atividade, 0)], ["Confiança", sgn(RAD.confianca, 0)]])}</div>
<div class="tile">${card("Respostas recebidas<br>novembro 2026", String(RAD.n))}${sub(RAD.grupos.map((g) => [g.nome, String(g.n)]))}</div>
<div class="tile">${card("Setor com maior confiança<br>novembro 2026", RAD.grupos.reduce((a, g) => (g.c > a.c ? g : a)).nome)}${sub([["Saldo", sgn(Math.max(...RAD.grupos.map((g) => g.c)), 0)], ["Respostas", String(RAD.grupos.reduce((a, g) => (g.c > a.c ? g : a)).n)]])}</div>
</div>
<div class="section" style="margin-top:16pt">Como responde o associado</div>
<div class="mail"><div class="mailhd">Barómetro ACIFF · duas perguntas, um clique cada</div>
<p class="mq">1. A sua atividade no último mês, face ao mesmo mês do ano passado, foi…</p>${botoes(["Maior", "Igual", "Menor", "Não sei"])}
<p class="mq">2. Para os próximos três meses, face aos mesmos meses do ano passado, espera uma atividade…</p>${botoes(["Melhor", "Igual", "Pior", "Não sei"])}
<p class="mft">As respostas são anónimas. Só se regista o setor da empresa.</p></div>
<div class="analysis"><p><b>Como se lê.</b> O saldo de cada pergunta é a percentagem de respostas positivas menos a de negativas. O índice é a média dos dois saldos. A metodologia inspira-se no programa europeu de inquéritos de conjuntura, que o INE aplica em Portugal.</p><p>O índice só se publica com pelo menos 30 respostas, e um setor só aparece em separado com pelo menos 10. Os valores desta página são fictícios e servem só para mostrar o formato.</p></div>
`);

// ---------- página 5: entrevista ----------
const QA = [
  ["Como correu o último trimestre no seu negócio?", "Melhor do que esperávamos. Julho foi fraco, mas setembro compensou: tivemos clientes até ao fim do mês, coisa que há uns anos não acontecia. Fechámos o trimestre cerca de 6% acima do ano passado. O que mudou foi o cliente de fim de semana, que vem de Coimbra e de Leiria e compra mais do que o veraneante de agosto."],
  ["Qual é hoje a sua maior dificuldade?", "Encontrar e manter pessoas. Preciso de alguém a tempo inteiro para a loja e de outra pessoa para tratar das encomendas online, e não consigo. Quem aparece quer horários que o comércio de rua não pode dar. Os custos também pesam: a renda e a eletricidade subiram mais do que consigo subir os preços."],
  ["Que decisão recente fez mais diferença?", "Passar a vender também pelas redes sociais, com entrega no próprio dia dentro do concelho. Começou como experiência no inverno passado e hoje vale cerca de um décimo das vendas. Não substitui a loja, mas traz clientes que depois passam cá."],
  ["O que espera dos próximos seis meses?", "Um Natal razoável e um início de ano difícil. As pessoas estão a gastar, mas pensam duas vezes antes de cada compra. Vou comprar menos coleção e repor mais vezes, para não ficar com mercadoria parada em fevereiro."],
  ["O que a Figueira da Foz precisava para o seu setor crescer?", "Estacionamento mais fácil no centro e animação fora do verão. Quando há um evento na baixa num sábado de novembro, a loja enche. Precisávamos de um calendário com eventos todos os meses, combinado com os comerciantes com antecedência."],
];
const p5 = page("Cinco perguntas", "a um associado", `
<div class="section">A voz de quem está no terreno ${tag("Entrevista fictícia")}</div>
<div class="perfil"><div class="foto">Fotografia<br>da entrevistada</div><div><div class="pnome">Ana Marques</div><div class="pinfo">Sócia-gerente · loja de moda e acessórios no centro da cidade</div><div class="pinfo">Comércio · associada da ACIFF desde 2014</div><p class="pintro">Abriu a loja há doze anos, numa rua da baixa da Figueira da Foz. Tem duas funcionárias e, desde o ano passado, vende também pelas redes sociais. Fala de um verão mais comprido, da falta de pessoas para trabalhar e do que mudaria no centro da cidade.</p></div></div>
${QA.map(([q, a], i) => `<div class="qa"><div class="qn">${i + 1}</div><div><div class="q">${q}</div><p class="a">${a}</p></div></div>`).join("")}
<div class="fim" style="margin-top:6pt"><p><b>Entrevista fictícia.</b> A pessoa, a empresa e as respostas foram inventadas para mostrar o formato. Nas edições regulares, um empresário associado responde por escrito às mesmas cinco perguntas, o setor roda entre comércio, indústria e turismo, e o entrevistado aprova o texto antes da publicação.</p></div>
`);

// ---------- página 6: oportunidades e agenda ----------
const AV = {
  "CENTRO2030-2026-14": ["Contratação de licenciados, mestres e doutorados", "PME em territórios não classificados como de baixa densidade. Fase atual até 21 dez."],
  "CENTRO2030-2026-13": ["Contratação de licenciados, mestres e doutorados", "PME em territórios de baixa densidade. Fase atual até 21 dez."],
  "MPr-2026-11": ["Projetos de investigação e desenvolvimento para criar ou melhorar produtos, processos ou serviços", "PME e empresas de pequena-média capitalização."],
  "MPr-2026-8": ["Investimento produtivo inovador", "Só PME do plano de investimentos da rede de fornecedores da The Navigator Company."],
  "COMPETE2030-2026-15": ["Projetos coletivos para acelerar a descarbonização das empresas", "Associações empresariais, como a ACIFF, e entidades de I&D."],
};
const avisos = Object.keys(AV).map((c) => { const x = F.empresas.find((e) => e.codigo === c); assert.ok(x, c); return x; }).sort((a, b) => a.fim.localeCompare(b.fim));
const p6 = page("Oportunidades", "e agenda", `
<div class="section">Concursos públicos da região com propostas abertas</div>
<table class="ind op"><tr class="hd"><td>Prazo</td><td class="l">Objeto e entidade</td><td>Preço base</td></tr>
${CO.abertos.map((a) => `<tr><td class="d">${dia(a.prazo)}</td><td class="l"><b>${esc(a.objeto)}</b><br><span class="mut">${esc(a.entidade)}</span></td><td class="v">${eur(a.preco_base)}</td></tr>`).join("")}
</table>
<div class="source">Fonte: IMPIC, Portal BASE; anúncios publicados até 13 de novembro de 2026. Em 2026, ${CO.pct_ate_10_dias}% dos ${num(CO.n_anuncios_2026)} concursos das entidades acompanhadas deram 10 dias ou menos para apresentar propostas: o alerta semanal por setor chega a tempo, o boletim mensal não.</div>

<div class="section" style="margin-top:9pt">Apoios europeus abertos · seleção</div>
<table class="ind op"><tr class="hd"><td>Fecha</td><td class="l">Aviso, o que financia e para quem</td><td>Dotação</td></tr>
${avisos.map((x) => `<tr><td class="d">${dia(x.fim)} ${x.fim.slice(0, 4)}</td><td class="l"><b>${esc(AV[x.codigo][0])}</b> <span class="mut">(${esc(x.codigo)})</span><br><span class="mut">Para quem: ${esc(AV[x.codigo][1])}</span></td><td class="v">${num(x.dotacao_meur, 1)} M€</td></tr>`).join("")}
</table>
<div class="source">Fonte: Portugal 2030 (Centro 2030 e COMPETE 2030), texto oficial de cada aviso. Dotação total de cada aviso, que nos avisos MPr abrange várias regiões. A versão web lista os ${F.empresas.length} avisos abertos a empresas e a ações coletivas, com ligação ao documento oficial.</div>

<div class="section" style="margin-top:9pt">Agenda e prazos ${tag("Exemplo ilustrativo")}</div>
<table class="ind op">
<tr><td class="d">3 dez.</td><td class="l"><b>Sessão de esclarecimento: apoio à contratação de quadros qualificados</b><br><span class="mut">Sede da ACIFF, 18h00. Inscrição gratuita para associados.</span></td></tr>
<tr><td class="d">10 dez.</td><td class="l"><b>Formação: vender online na época de Natal</b><br><span class="mut">Online, 14h30 às 17h30. Para comércio e restauração.</span></td></tr>
<tr><td class="d">12 a 23 dez.</td><td class="l"><b>Campanha de Natal do comércio local</b><br><span class="mut">Adesão das lojas até 5 de dezembro, junto da ACIFF.</span></td></tr>
<tr><td class="d">21 dez.</td><td class="l"><b>Fecho da fase de candidaturas ao apoio à contratação qualificada</b><br><span class="mut">Centro 2030, avisos CENTRO2030-2026-13 e CENTRO2030-2026-14.</span></td></tr>
</table>

<div class="fim"><p><b>Sobre esta edição modelo.</b> Os indicadores são reais, das fontes oficiais indicadas em cada página, consultadas entre 13 e 23 de novembro de 2026 (o desemprego de outubro foi consultado a 8 de dezembro). A edição simula a que sairia a 24 de novembro de 2026. A nota de abertura, o radar dos associados, a entrevista e a agenda são fictícios, escritos para mostrar o formato, e estão assinalados.</p><p><b>Uso de inteligência artificial.</b> Esta edição modelo foi produzida com inteligência artificial: os dados foram recolhidos, calculados e verificados de forma automática, e os textos foram gerados por IA. Indicação proposta para as edições regulares: dados tratados com inteligência artificial, edição revista pela ACIFF.</p></div>
`);

const css = `
@font-face { font-family:'Barlow Condensed'; font-weight:200; src:url('${f("fonts/barlow-200.woff")}'); }
@font-face { font-family:'Barlow Condensed'; font-weight:400; src:url('${f("fonts/barlow-400.woff")}'); }
@font-face { font-family:'Barlow Condensed'; font-weight:700; src:url('${f("fonts/barlow-700.woff")}'); }
@page { size: 595.5pt 842.25pt; margin: 0; }
* { box-sizing: border-box; margin:0; padding:0; }
body { font-family:'Barlow Condensed', sans-serif; color:#000; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.page { position:relative; width:595.5pt; height:842.25pt; overflow:hidden; page-break-after:always; }
.page:last-child { page-break-after:auto; }
.band { position:absolute; left:0; top:21pt; width:595.5pt; height:69pt; background:#4b8697; display:flex; flex-direction:column; align-items:center; justify-content:center; }
.band h1 { color:#fff; font-weight:700; font-size:24.7pt; line-height:1.02; text-align:center; text-transform:uppercase; letter-spacing:.3pt; }
.content { position:absolute; left:59.6pt; top:106pt; width:502pt; }
.section { color:#375da1; font-weight:700; font-size:14pt; text-transform:uppercase; margin-bottom:8pt; }
.tag { display:inline-block; vertical-align:2.5pt; margin-left:6pt; background:#ffc000; color:#3a2c00; font-size:7.6pt; font-weight:700; letter-spacing:.4pt; padding:1.5pt 5pt; border-radius:2pt; }
.source { font-size:8.8pt; color:#000; margin-top:6pt; line-height:1.28; }
.card { background:#4b8697; display:flex; align-items:center; padding:7pt 6pt; min-height:48pt; margin-bottom:3pt; }
.cardtxt { flex:1; text-align:center; }
.cardlbl { color:#fff; font-weight:400; font-size:7.8pt; line-height:1.12; text-transform:uppercase; }
.cardval { color:#fff; font-weight:700; font-size:19pt; line-height:1; margin-top:3pt; }
.unit { font-weight:400; font-size:7.5pt; }
.subrow { display:flex; gap:3pt; margin-bottom:4pt; }
.subc { flex:1; background:#e4f1f0; padding:4pt 1pt; text-align:center; }
.sublbl { color:#41728f; font-size:6.6pt; font-weight:400; text-transform:uppercase; line-height:1.05; }
.subval { color:#41728f; font-size:12pt; font-weight:700; line-height:1.15; }
.tiles { display:grid; grid-template-columns:repeat(3, 1fr); gap:10pt 10pt; }
.sparkbox { border:.75pt solid #c9d3d8; padding:2pt 4pt; }
.spark { width:100%; height:28pt; display:block; }
.analysis { width:502pt; border:1pt solid #3f407d; border-radius:6pt; padding:10pt 13pt; margin-top:12pt; }
.analysis p { font-size:10.6pt; line-height:1.36; margin-bottom:6pt; text-align:justify; }
.analysis p:last-child { margin-bottom:0; }
.nota { background:#e4f1f0; border-left:3pt solid #4b8697; padding:11pt 14pt; }
.nota p { font-size:11pt; line-height:1.38; font-style:italic; color:#22313a; }
.nota .ass { font-style:normal; font-weight:700; color:#41728f; margin-top:4pt; font-size:8.6pt; text-transform:uppercase; }
.dq { display:flex; gap:10pt; margin-bottom:12pt; }
.dqnum { flex:0 0 112pt; background:#4b8697; color:#fff; text-align:center; padding:10pt 6pt; display:flex; flex-direction:column; justify-content:center; }
.dqbig { font-weight:700; font-size:29pt; line-height:1; }
.dqlbl { font-size:8pt; text-transform:uppercase; line-height:1.18; margin-top:6pt; }
.dqtxt { flex:1; border:1pt solid #3f407d; border-radius:6pt; padding:10pt 12pt; }
.dqtxt h3 { font-size:13.5pt; font-weight:700; color:#375da1; line-height:1.12; margin-bottom:6pt; }
.dqtxt p { font-size:10.4pt; line-height:1.34; margin-bottom:4pt; text-align:justify; }
.dqtxt .act { background:#e4f1f0; padding:5pt 7pt; margin:6pt -3pt 0; }
.chartfull, .chart { border:.75pt solid #444; padding:6pt 8pt 5pt; }
.ctitle { text-align:center; color:#595959; font-size:11.5pt; margin-bottom:6pt; }
.ax { font-family:'Barlow Condensed',sans-serif; font-size:7.5px; fill:#595959; }
.midrow { display:flex; justify-content:space-between; align-items:flex-start; }
.chartcol { width:350pt; } .rail { width:140pt; }
.legend { margin-top:5pt; text-align:center; } .lg { font-size:8.5pt; color:#595959; margin:0 6pt; } .sw { display:inline-block; width:7pt; height:7pt; margin-right:3pt; vertical-align:middle; }
table.ind { border-collapse:collapse; width:502pt; font-size:10.4pt; }
table.ind td { padding:6pt 6pt; border-bottom:.5pt solid #c9d3d8; text-align:center; vertical-align:top; }
table.ind td.l { text-align:left; } table.ind td.v { text-align:right; font-weight:700; white-space:nowrap; }
table.ind tr.hd td { background:#4b8697; color:#fff; font-weight:700; font-size:8.4pt; text-transform:uppercase; border-bottom:0; }
table.ind td:first-child.l { font-weight:700; }
table.op td.d { white-space:nowrap; font-weight:700; color:#41728f; width:62pt; text-align:left; }
table.op td.l { font-weight:400; } .mut { color:#4a5a63; font-size:9.6pt; }
table.op td { padding:4pt 6pt; }
.idx { font-weight:400; font-style:italic; color:#4a5a63; }
.radarwrap { position:relative; }
.wm { position:absolute; left:10pt; top:74pt; width:330pt; text-align:center; transform:rotate(-14deg); font-weight:700; font-size:30pt; color:rgba(63,64,125,.13); letter-spacing:2pt; z-index:2; pointer-events:none; }
.perfil { display:flex; gap:14pt; margin-bottom:20pt; }
.foto { flex:0 0 118pt; height:118pt; background:#e4f1f0; border:.75pt dashed #4b8697; color:#41728f; font-size:8pt; text-transform:uppercase; display:flex; align-items:center; justify-content:center; text-align:center; }
.pnome { font-weight:700; font-size:21pt; color:#3f407d; line-height:1; } .pinfo { font-size:10.5pt; color:#41728f; text-transform:uppercase; margin-top:2pt; }
.pintro { font-size:10.6pt; line-height:1.36; margin-top:9pt; text-align:justify; }
.qa { display:flex; gap:11pt; margin-bottom:13pt; }
.qn { flex:0 0 28pt; height:28pt; background:#4b8697; color:#fff; font-weight:700; font-size:16pt; display:flex; align-items:center; justify-content:center; }
.q { font-weight:700; font-size:13.5pt; color:#375da1; line-height:1.15; } .a { font-size:10.8pt; line-height:1.4; margin-top:4pt; text-align:justify; color:#222; }
.subrow.cmp .subc { padding:6pt 1pt; } .subc.ffc { background:#4b8697; } .subc.ffc .sublbl, .subc.ffc .subval { color:#fff; }
.mail { border:1pt solid #c9d3d8; background:#fff; padding:10pt 14pt; }
.mailhd { font-weight:700; color:#fff; background:#4b8697; margin:-10pt -14pt 8pt; padding:6pt 14pt; font-size:10pt; text-transform:uppercase; letter-spacing:.3pt; }
.mq { font-size:10.6pt; font-weight:700; color:#375da1; margin:6pt 0 4pt; }
.btns { display:flex; gap:8pt; margin-bottom:4pt; } .btn { border:1pt solid #4b8697; color:#41728f; font-weight:700; font-size:10pt; padding:3pt 14pt; border-radius:3pt; }
.mft { font-size:8.8pt; color:#4a5a63; margin-top:6pt; }
.fim { margin-top:10pt; background:#e4f1f0; padding:9pt 12pt; } .fim p { font-size:9.4pt; line-height:1.3; margin-bottom:3pt; } .fim p:last-child { margin-bottom:0; }
.frule { position:absolute; left:59.6pt; top:815pt; width:502pt; border-top:1pt solid #3f407d; }
.fnote { position:absolute; left:60pt; top:819pt; font-size:8pt; color:#4c8797; }
.flogo { position:absolute; right:33.9pt; top:821pt; width:37.5pt; height:auto; }
`;
const html = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Barómetro ACIFF — edição modelo</title><style>${css}</style></head><body>${capa}${p1}${p2}${p3}${p4}${p5r}${p5}${p6}</body></html>`;
fs.mkdirSync(path.join(DIR, "saida"), { recursive: true });
fs.writeFileSync(path.join(DIR, "saida", "barometro-modelo.html"), html);
console.log("OK — saida/barometro-modelo.html", (html.length / 1024).toFixed(0), "KB");
