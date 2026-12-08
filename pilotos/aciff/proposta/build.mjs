// Gera a proposta de modelo do Barómetro ACIFF em HTML paginado (A4), no design da proposta de comunicação de 2026.
// Uso: node pilotos/aciff/proposta/build.mjs && node pilotos/aciff/modelo-2026-11/pdf.cjs pilotos/aciff/proposta/saida/proposta.html pilotos/aciff/proposta/saida/Barometro_ACIFF_proposta_modelo.pdf
// As miniaturas (saida/img/pag-N.png) vêm do PDF da edição modelo (pdftoppm -r 110 -png). saida/ está fora do git.
import fs from "node:fs";
import path from "node:path";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const IMG = (n) => "file://" + path.join(DIR, "saida", "img", `pag-${n}.png`);
const PRECO = "290€/mês";

// ---------- componentes ----------
let pagina = 2;
const head = (titulo, n, alinhar = "right") => `<div class="head"><div class="htitle" style="text-align:${alinhar}">${titulo}</div><div class="hnum">${n}</div></div>`;
const page = (inner) => `<div class="page">${inner}<div class="pnum">${++pagina}</div></div>`;
const row = (label, body, cor = "") => `<div class="row"><div class="lbl ${cor}">${label}</div><div class="body">${body}</div></div>`;
const sub = (t) => `<div class="sub">${t}</div>`;
const table = (cab, linhas, cls = "") => `<table class="tb ${cls}"><tr>${cab.map((c) => `<th>${c}</th>`).join("")}</tr>${linhas.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
const ul = (itens) => `<ul>${itens.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const thumbs = (ns, legenda) => `<div class="thumbs">${ns.map((n) => `<img src="${IMG(n)}">`).join("")}</div><div class="cap">${legenda}</div>`;

// ---------- capa e índice ----------
const capa = `<div class="page">
<div class="cbox"><div class="ctitle">Barómetro ACIFF:<br>proposta de modelo</div><div class="csub">Boletim mensal para os associados</div></div>
<div class="cline"></div>
<div class="cauth">Pedro Silva</div>
<div class="cdate">Dezembro 2026</div>
</div>`;

const IDX = [["03", "Resumo"], ["04", "Estrutura da edição"], ["05", "Núcleo comum"], ["06", "Setores"], ["07", "Radar dos associados"], ["09", "Conteúdo editorial"], ["10", "Modelo de colaboração"], ["11", "Calendário"], ["12", "Riscos e questões em aberto"], ["13", "Proposta de investimento"]];
const indice = `<div class="page">
<div class="ibox"></div>
<div class="ilist"><div class="ihead">Índice</div>${IDX.map(([p, t]) => `<div class="iitem"><span class="ip">${p}</span><span>${t}</span></div>`).join("")}</div>
</div>`;

// ---------- 1. Resumo ----------
const p1 = page(`${head("Resumo", "1")}
${row("O que é", `<p>O Barómetro é um boletim mensal da ACIFF para os associados, enviado entre os dias 22 e 25 de cada mês. Junta numa só edição indicadores económicos da Figueira da Foz, a voz dos próprios associados e oportunidades com prazo.</p>`)}
${row("Três camadas", `<p><b>Núcleo comum:</b> uma nota da direção, três destaques do mês e um painel de seis indicadores que interessam a todos os setores.</p><p><b>Setores:</b> comércio e restauração, indústria e turismo, cada um com dois ou três indicadores e uma leitura curta.</p><p><b>Conteúdo editorial:</b> o radar de atividade e confiança dos associados, uma entrevista curta a um associado, oportunidades e agenda.</p>`)}
${row("Formato", `<p>Lê-se em cerca de cinco minutos. Sai por email, com versão web e PDF, no design do Observatório de Turismo da ACIFF.</p>`)}
${row("Ponto de partida", `<p>O modelo parte do boletim-piloto «Barómetro Figueira», de novembro de 2026, e da edição modelo que acompanha esta proposta.</p>`)}
${thumbs([1, 2, 3, 6], "Edição modelo do Barómetro, novembro de 2026: capa, abertura, painel de indicadores e entrevista. Indicadores reais; conteúdos editoriais ilustrativos.")}
`);

// ---------- 2. Estrutura ----------
const p2 = page(`${head("Estrutura<br>da edição", "2")}
<p class="lead">Cada edição tem dez secções fixas, pela ordem em que o associado as lê.</p>
${table(["N.º", "Secção", "Conteúdo", "Quem produz"], [
  ["1", "Nota de abertura", "60 a 80 palavras da direção", "ACIFF"],
  ["2", "Três destaques do mês", "O que aconteceu, porque importa, o que fazer", "Pipeline de IA, com edição"],
  ["3", "Painel transversal", "Seis indicadores comuns aos três setores", "Pipeline de IA"],
  ["4", "Comércio e restauração", "Dois ou três indicadores e uma leitura", "Pipeline de IA"],
  ["5", "Indústria", "Dois ou três indicadores e uma leitura", "Pipeline de IA"],
  ["6", "Turismo", "Versão curta, com remissão para o boletim trimestral", "Pipeline de IA"],
  ["7", "Radar de atividade e confiança", "Saldos das respostas dos associados, por setor", "ACIFF recolhe, pipeline calcula"],
  ["8", "Cinco perguntas a um associado", "Entrevista curta, por escrito", "Editor"],
  ["9", "Oportunidades", "Concursos públicos e apoios europeus abertos", "Pipeline de IA"],
  ["10", "Agenda e prazos", "Formações, eventos, candidaturas, calendário fiscal", "ACIFF"],
], "estr")}
${row("Peças ocasionais", `<p><b>Gráfico do mês:</b> um único gráfico, com título informativo e anotação, sobre o dado mais relevante da edição.</p><p><b>Caixa trimestral de habitação e construção:</b> avaliação bancária, fogos licenciados, preços de venda e rendas de novos contratos, nos meses em que o INE publica.</p>`)}
`);

// ---------- 3. Núcleo comum ----------
const p3 = page(`${head("Núcleo<br>comum", "3")}
${row("Nota de abertura", `<p>A direção da ACIFF escreve e assina 60 a 80 palavras. Dá voz institucional ao boletim e deixa claro que é da associação.</p>`)}
${row("Três destaques do mês", `<p>Se o associado só ler dez linhas, o que tem de saber? Cada destaque tem um número, o que aconteceu, porque importa e o que fazer.</p>
<div class="ex"><div class="exn">+11,9%</div><div><p class="ext">Dormidas na Figueira, setembro de 2026 face a setembro de 2025</p><p>${sub("O que aconteceu")}Houve 45 977 dormidas, mais 11,9% do que um ano antes. Em Portugal, +2,0%. É a maior subida entre os sete concelhos comparados.</p><p>${sub("Porque importa")}A subida vem em partes quase iguais de mais hóspedes e de estadias mais longas. Um mês não faz uma tendência.</p><p>${sub("O que fazer")}Hotelaria e restauração podem comparar com as suas reservas, para perceber se o efeito se repete em outubro.</p></div></div>
<p class="small"><b>Regras de escolha:</b> só entra o que mexeu; de preferência, os três destaques não são do mesmo setor; pelo menos um aponta uma ação, como um concurso ou um aviso com prazo.</p>`)}
${row("Painel transversal", `<p>Seis indicadores mensais, com o valor, a variação face ao mesmo mês do ano anterior e uma linha da evolução.</p>
${table(["Indicador", "Fonte", "Nível"], [
  ["Compras com cartão em terminais de pagamento", "INE / SIBS", "Concelho"],
  ["Desemprego registado", "IEFP", "Concelho"],
  ["Constituição e dissolução de empresas", "INE", "Concelho"],
  ["Juro dos novos empréstimos até 1 M€ às empresas", "Banco de Portugal", "Nacional"],
  ["Inflação (índice de preços no consumidor)", "INE", "Nacional"],
  ["Confiança dos consumidores", "INE", "Nacional"],
], "small")}`)}
`);

// ---------- 4. Setores ----------
const p4 = page(`${head("Setores", "4")}
<p class="lead">Os três setores aparecem em todas as edições, cada um com dois ou três indicadores e uma leitura de cerca de 50 palavras.</p>
${row("Comércio e restauração", ul(["Compras com cartão, presenciais e online <span class='mut'>· INE/SIBS · concelho</span>", "Preços da restauração e dos produtos alimentares <span class='mut'>· INE · nacional</span>", "Volume de vendas no comércio a retalho <span class='mut'>· INE · nacional</span>"]), "or")}
${row("Indústria", ul(["Exportações e importações de bens, em acumulado do ano <span class='mut'>· INE · concelho</span>", "Consumo de eletricidade em média e alta tensão <span class='mut'>· E-REDES · concelho e freguesia</span>", "Confiança da indústria transformadora <span class='mut'>· INE · nacional</span>"]), "or")}
${row("Turismo", ul(["Dormidas e estada média <span class='mut'>· INE · concelho</span>", "Levantamentos Multibanco com cartões estrangeiros <span class='mut'>· INE/SIBS · concelho</span>"]) + `<p class="small">Versão curta: o detalhe está no boletim trimestral de turismo, para o qual a secção remete.</p>`, "or")}
${row("Regras de leitura", ul(["<b>Comparação homóloga:</b> as variações comparam com o mesmo mês do ano anterior, porque a economia da Figueira é muito sazonal.", "<b>Valores nominais:</b> as compras com cartão estão em euros correntes, por isso a leitura desconta a inflação.", "<b>Exportações:</b> um mês isolado engana num concelho com poucos grandes exportadores. O destaque vai para o acumulado do ano.", "<b>Números pequenos:</b> a constituição de empresas lê-se em acumulado do ano, não mês a mês."]))}
`);

// ---------- 5. Radar (2 páginas) ----------
const p5a = page(`${head("Radar dos<br>associados", "5")}
<p class="lead">Esta secção é uma proposta aberta: o método está desenhado, mas várias decisões cabem à ACIFF. É o único conteúdo do Barómetro que mais ninguém consegue produzir, porque vem dos próprios associados.</p>
${row("Método", `<p>A metodologia inspira-se no programa europeu de inquéritos de conjuntura às empresas e consumidores, que a Comissão Europeia coordena e o INE aplica em Portugal.</p>${ul(["<b>Perguntas qualitativas:</b> ninguém pede valores de faturação. Cada pergunta tem três respostas e a opção «não sei».", "<b>Saldo de respostas:</b> a percentagem de respostas positivas menos a de negativas.", "<b>Índice:</b> a média dos saldos das perguntas."])}<p class="small">O Barómetro não replica o programa europeu: não corrige estatisticamente a sazonalidade, não pondera as respostas pela dimensão das empresas e não tem amostra representativa. A comparação com a confiança nacional do INE é de direção, não de valores.</p>`)}
${row("Perguntas", `<p>As duas perguntas comparam com o mesmo período do ano anterior, para a sazonalidade da Figueira não contaminar o resultado.</p>
${table(["Leitura", "Pergunta", "Respostas"], [
  ["Radar de atividade", "A sua atividade no último mês, face ao mesmo mês do ano passado, foi…", "Maior, igual, menor, não sei"],
  ["Confiança", "Para os próximos três meses, face aos mesmos meses do ano passado, espera uma atividade…", "Melhor, igual, pior, não sei"],
], "small")}
<p class="small">Uma terceira pergunta, sobre a intenção de contratar ou investir, pode entrar uma vez por trimestre. <b>Exemplo de cálculo, com dados ilustrativos:</b> se 40% respondem «maior» e 25% «menor», o saldo do radar de atividade é +15. Se o saldo da confiança for +5, o índice do mês é +10.</p>`)}
${row("Recolha", ul(["<b>Um clique, sem formulário:</b> a pergunta vai no corpo do email e cada resposta é uma ligação.", "<b>Respostas anónimas, classificadas por setor:</b> a ACIFF envia para listas separadas por setor, cada uma com as suas ligações. Sabe-se de que setor vem a resposta, mas não de quem.", "<b>Duplicados:</b> o anonimato impede o controlo de respostas repetidas. O ruído é pequeno e aceita-se em troca da confiança dos associados."]))}
`);
const p5b = page(`${head("Radar dos<br>associados", "5")}
${row("Quem responde", `<p>Há duas formas de garantir respostas, que podem ser combinadas.</p>
${table(["Modelo", "Como funciona", "Vantagem", "Risco"], [
  ["Clique aberto", "Todos os associados recebem as perguntas", "Sem seleção prévia", "Poucas respostas nos primeiros meses"],
  ["Painel sentinela", "20 a 30 empresas comprometem-se a responder todos os meses", "Série estável, porque respondem sempre as mesmas", "Enviesamento, se entrarem só as empresas mais fortes"],
], "small")}`)}
${row("Reduzir o enviesamento", `${ul(["<b>Quotas:</b> fixar à partida quantas empresas de cada setor e de cada dimensão entram, para o painel espelhar a base de associados.", "<b>Sorteio:</b> sortear as empresas dentro de cada quota. A direção faz o convite, não a escolha.", "<b>Transparência:</b> publicar a composição do painel, por setor e dimensão."])}<p class="small">Um painel enviesado distorce sobretudo o nível do índice. A variação de mês para mês continua informativa, e é essa que o boletim noticia.</p>`)}
${row("Regras de publicação", ul(["<b>Mínimo de respostas:</b> o índice só se publica com pelo menos 30 respostas, e um setor só aparece em separado com pelo menos 10.", "<b>Número de respostas sempre visível:</b> com 30 respostas, a margem de erro do saldo ronda os 18 pontos. O índice lê-se como tendência ao longo dos meses.", "<b>Arranque:</b> os primeiros meses servem para construir a série. A secção aparece quando houver respostas suficientes."]))}
${thumbs([5], "Página da edição modelo com o radar dos associados, preenchida com dados ilustrativos.")}
`);

// ---------- 6. Conteúdo editorial ----------
const p6 = page(`${head("Conteúdo<br>editorial", "6")}
<p class="lead">Três secções dão ao Barómetro conteúdo que não vem de extração de dados.</p>
${row("Cinco perguntas a um associado", `<p>Uma entrevista curta, por escrito, a um empresário associado, a rodar entre comércio, indústria e turismo. As cinco perguntas são fixas, para as respostas se poderem comparar ao longo dos meses:</p>
<ol><li>Como correu o último trimestre no seu negócio?</li><li>Qual é hoje a sua maior dificuldade?</li><li>Que decisão recente fez mais diferença?</li><li>O que espera dos próximos seis meses?</li><li>O que a Figueira da Foz precisava para o seu setor crescer?</li></ol>
<p class="small">A ACIFF indica o entrevistado e faz o primeiro contacto. As perguntas seguem por email e a resposta volta por escrito, sem agendamentos nem transcrições. O entrevistado aprova o texto final antes da publicação.</p>`, "or")}
${row("Oportunidades", `${ul(["<b>Concursos públicos:</b> os concursos das entidades da região com propostas ainda abertas, com prazo, objeto, preço base e ligação ao anúncio.", "<b>Apoios europeus:</b> os avisos abertos a empresas, com prazo, dotação, o que financiam, quem se pode candidatar e ligação ao aviso oficial."])}<p class="small">Em 2026, 48% dos concursos das entidades acompanhadas deram 10 dias ou menos para apresentar propostas. O boletim mensal chega tarde à maioria, por isso o alerta semanal de concursos, filtrado por setor, é proposto como serviço complementar.</p>`, "or")}
${row("Agenda e prazos", `<p>Formações, eventos, feiras, datas de candidaturas e ligação ao calendário fiscal. A ACIFF fornece o conteúdo.</p>`, "or")}
${row("Segunda fase", ul(["<b>Explicador do mês:</b> um tema prático, escrito com um parceiro, como um contabilista, um advogado ou um banco. Pode ser patrocinado, o que ajuda a financiar o boletim.", "<b>Negócios entre associados:</b> quem procura e quem oferece.", "<b>Caso prático:</b> um associado que usou um apoio, e como o fez."]))}
`);

// ---------- 7. Colaboração ----------
const p7 = page(`${head("Modelo de<br>colaboração", "7")}
<p class="lead">O Barómetro junta três contributos, e a ACIFF aprova cada edição antes do envio.</p>
${table(["Quem", "Responsabilidades"], [
  ["Pipeline de IA", "Recolhe os dados das fontes oficiais, calcula e verifica cada número, redige as leituras, calcula os saldos do radar"],
  ["Editor (Pedro Silva)", "Edita os textos, conduz a entrevista por escrito, monta a edição, faz o controlo final"],
  ["ACIFF", "Escreve a nota de abertura, indica o entrevistado, envia as perguntas do radar aos associados, fornece a agenda, aprova a edição, envia aos associados"],
], "colab")}
${row("Verificação dos dados", `<p>Cada número publicado passa por duas verificações antes de chegar ao editor: uma conferência automática contra os dados de origem e um verificador independente, que recalcula os valores e revê as afirmações.</p><p>No boletim-piloto, este processo detetou e corrigiu erros antes da publicação. As correções feitas depois de publicar ficam registadas no rodapé de cada edição.</p>`)}
${row("Indicação do uso de IA", `<p>Com edição humana e aprovação da ACIFF, a responsabilidade editorial passa a ser da associação. A indicação proposta é <b>«Dados tratados com IA, edição revista pela ACIFF»</b>. A formulação final deve ser confirmada face ao regulamento europeu da inteligência artificial.</p>`)}
`);

// ---------- 8. Calendário ----------
const p8 = page(`${head("Calendário", "8")}
<p class="lead">A edição sai entre os dias 22 e 25 de cada mês, depois de as fontes publicarem os dados.</p>
${table(["Dias", "Passo", "Quem"], [
  ["1 a 10", "Perguntas do radar abertas aos associados", "ACIFF"],
  ["Até 12", "Entrevista recebida por escrito", "Editor e entrevistado"],
  ["Até 15", "Nota de abertura e agenda entregues", "ACIFF"],
  ["18 a 21", "Recolha, cálculo e verificação dos dados", "Pipeline de IA"],
  ["20 a 22", "Rascunho enviado à ACIFF", "Editor"],
  ["22 a 25", "Aprovação e envio aos associados", "ACIFF"],
], "cal")}
${row("Quando sai cada indicador", `<p class="small">Datas das últimas publicações, observadas em outubro e novembro de 2026. São um padrão provável, a confirmar no calendário de divulgação de cada fonte.</p>
${table(["Indicador", "Publicado a", "Mês que entra"], [
  ["Confiança (consumidores, comércio, indústria)", "Fim do próprio mês", "Mês anterior"],
  ["Inflação", "Dia 11 do mês seguinte", "Mês anterior"],
  ["Compras com cartão e levantamentos", "Dia 16 do mês seguinte", "Mês anterior"],
  ["Desemprego registado", "Dia 20 a 23 do mês seguinte", "Mês anterior, se sair a tempo"],
  ["Constituição e dissolução de empresas", "Fim do mês seguinte", "Dois meses antes"],
  ["Vendas no retalho, juro dos empréstimos", "Início do 2.º mês seguinte", "Dois meses antes"],
  ["Exportações, importações, fogos licenciados", "Dia 9 do 2.º mês seguinte", "Dois meses antes"],
  ["Dormidas e hóspedes", "Dia 15 a 17 do 2.º mês seguinte", "Dois meses antes"],
  ["Eletricidade", "Cerca de três meses e meio depois", "Quatro meses antes"],
], "small")}
<p class="small">O desemprego registado é o indicador que mais aperta o calendário. Quando não sair a tempo, a edição usa o mês anterior. Em dezembro e agosto, o calendário pode ter de ser ajustado.</p>`)}
`);

// ---------- 9. Riscos e questões ----------
const p9 = page(`${head("Riscos e<br>questões", "9")}
${row("Riscos", table(["Risco", "Resposta"], [
  ["Um entrevistado atrasa-se e bloqueia a edição", "Manter sempre duas entrevistas em carteira"],
  ["Poucas respostas ao radar nos primeiros meses", "A secção só aparece com o mínimo de respostas, e o painel sentinela garante uma base"],
  ["Uma fonte atrasa ou revê os dados", "A edição usa o último mês disponível, indica-o, e regista as revisões no rodapé"],
  ["Demasiadas secções para o tempo disponível", "Arrancar com as dez secções fixas e deixar as restantes para a segunda fase"],
], "small"))}
${row("Condições", `<p>Duas condições dependem da ACIFF: entregar a nota de abertura e a agenda até ao dia 15, e aprovar o rascunho em dois dias úteis.</p>`)}
${row("Questões em aberto", `<ul class="check">${[
  "Nome do boletim: «Barómetro Figueira», «Barómetro ACIFF» ou outro?",
  "Quantos associados há em cada setor, e existem listas de email separadas por setor?",
  "Radar: clique aberto a todos, painel sentinela, ou ambos?",
  "Se houver painel, quem convida as empresas e com que quotas por setor e dimensão?",
  "Qual é o mínimo de respostas para publicar o radar?",
  "Quem escreve a nota de abertura e quem aprova a edição?",
  "A ACIFF já divulga um calendário fiscal a que o boletim possa ligar?",
  "As cinco perguntas da entrevista servem, ou a ACIFF prefere outras?",
  "O alerta semanal de concursos interessa como serviço complementar?",
  "O boletim é só para associados, ou tem uma versão pública?",
].map((q) => `<li>${q}</li>`).join("")}</ul>`, "or")}
`);

// ---------- 10. Investimento ----------
const p10 = page(`${head("Proposta de<br>investimento", "10")}
<p class="lead">O valor cobre a produção mensal completa do Barómetro: dados, edição e paginação.</p>
<div class="inv">
${ul([
  "<b>Dados:</b> recolha, cálculo e verificação dos indicadores das fontes oficiais (INE, SIBS, IEFP, Banco de Portugal, E-REDES, Portal BASE, Portugal 2030).",
  "<b>Leituras:</b> redação dos três destaques do mês, das leituras setoriais e do gráfico do mês.",
  "<b>Radar dos associados:</b> preparação das perguntas, cálculo dos saldos e do índice, apresentação por setor.",
  "<b>Entrevista:</b> envio das cinco perguntas, edição das respostas e aprovação com o entrevistado.",
  "<b>Oportunidades:</b> concursos públicos da região e apoios europeus abertos, com descrição de cada aviso.",
  "<b>Paginação:</b> versão email e web, e PDF no design do Observatório de Turismo da ACIFF.",
  "<b>Revisão:</b> rascunho enviado à ACIFF e correções antes do envio.",
  "<b>Correções:</b> registo público de qualquer correção feita depois de publicar.",
])}
<div class="price">${PRECO} <span>(+ IVA, se aplicável)</span></div>
<div class="extra"><div class="exh">Não incluído</div>${ul(["Envio aos associados, feito pela ACIFF a partir das suas listas.", "Alerta semanal de concursos por setor.", "Secções da segunda fase: explicador do mês, negócios entre associados e caso prático.", "Impressão em papel."])}<p class="small">Os serviços não incluídos podem ser orçamentados à parte, a pedido.</p></div>
</div>
`);

const css = `
@page { size: 595.5pt 842.25pt; margin: 0; }
* { box-sizing:border-box; margin:0; padding:0; }
body { font-family:'Outfit', 'Helvetica Neue', Arial, sans-serif; font-weight:300; color:#1c1c1c; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.page { position:relative; width:595.5pt; height:842.25pt; overflow:hidden; background:#f5f5f5; page-break-after:always; padding:30pt 26pt 40pt 22pt; }
.page:last-child { page-break-after:auto; }
.pnum { position:absolute; right:22pt; bottom:16pt; font-size:10pt; font-weight:400; }
.head { display:flex; align-items:flex-end; gap:16pt; margin-bottom:14pt; }
.htitle { min-width:168pt; white-space:nowrap; font-family:'Anton', Impact, sans-serif; font-size:35pt; line-height:1.02; color:#4b8697; text-transform:uppercase; }
.hnum { font-family:'Outfit', sans-serif; font-weight:500; font-size:92pt; line-height:.82; color:transparent; -webkit-text-stroke:1.8pt #1c1c1c; }
.lead { font-size:11pt; line-height:1.55; margin:0 0 14pt 4pt; max-width:540pt; }
.row { display:flex; gap:20pt; margin-bottom:13pt; }
.lbl { flex:0 0 168pt; text-align:right; font-family:'Poppins', sans-serif; font-weight:700; font-size:11pt; line-height:1.3; text-transform:uppercase; color:#1c1c1c; padding-top:1pt; }
.lbl.or { color:#d9532c; }
.body { flex:1; min-width:0; font-size:11pt; line-height:1.55; }
.body p { margin-bottom:5pt; }
.body p:last-child { margin-bottom:0; }
.sub { font-family:'Poppins', sans-serif; font-weight:700; font-size:9pt; text-transform:uppercase; margin-bottom:1pt; }
.small { font-size:9.6pt !important; line-height:1.48 !important; }
.mut { color:#5d6b70; font-size:9pt; }
b { font-family:'Poppins', sans-serif; font-weight:600; font-size:.94em; }
ul, ol { padding-left:15pt; margin:2pt 0 5pt; } li { margin-bottom:3pt; }
ul.check { list-style:none; padding-left:0; } ul.check li { padding-left:16pt; position:relative; } ul.check li::before { content:""; position:absolute; left:0; top:3pt; width:8pt; height:8pt; border:1pt solid #4b8697; }
table.tb { border-collapse:collapse; width:100%; margin:4pt 0 8pt; font-size:10.2pt; line-height:1.35; }
table.tb th { background:#4b8697; color:#fff; font-family:'Poppins', sans-serif; font-weight:600; font-size:8.4pt; text-transform:uppercase; text-align:left; padding:6pt 7pt; }
table.tb td { border-bottom:.6pt solid #c9d6da; padding:5.5pt 7pt; vertical-align:top; background:#fafafa; }
table.tb.small { font-size:9.4pt; } table.tb.small td { padding:4.5pt 6pt; } table.tb.small th { padding:5pt 6pt; font-size:7.8pt; }
table.estr { margin:0 0 16pt; font-size:9.8pt; } table.estr td:first-child { font-family:'Anton', sans-serif; font-size:13pt; color:#4b8697; width:30pt; text-align:center; } table.estr td:nth-child(2) { font-weight:600; font-family:'Poppins', sans-serif; font-size:9.2pt; }
table.colab { margin:0 0 16pt; font-size:10pt; } table.colab td:first-child { font-weight:600; font-family:'Poppins', sans-serif; font-size:9.4pt; width:130pt; }
table.cal { margin:0 0 16pt; font-size:10pt; } table.cal td:first-child { font-family:'Anton', sans-serif; font-size:12pt; color:#4b8697; width:70pt; }
.ex { display:flex; gap:10pt; background:#e4f1f0; padding:10pt 12pt; margin:6pt 0 8pt; }
.exn { flex:0 0 86pt; font-family:'Anton', sans-serif; font-size:26pt; color:#4b8697; line-height:1; }
.ext { font-family:'Poppins', sans-serif; font-weight:600; font-size:9pt; text-transform:uppercase; color:#41728f; margin-bottom:5pt !important; }
.ex p { font-size:9.4pt; line-height:1.45; margin-bottom:4pt; }
.thumbs { display:flex; gap:9pt; justify-content:center; margin-top:10pt; }
.thumbs img { height:165pt; box-shadow:0 1.5pt 5pt rgba(0,0,0,.22); }
.cap { text-align:center; font-style:italic; font-size:8.6pt; color:#4a4a4a; margin-top:7pt; }
.inv { background:#e4f1f0; padding:18pt 22pt; margin-top:4pt; }
.inv ul { font-size:11pt; line-height:1.55; } .inv li { margin-bottom:6pt; }
.price { font-family:'Poppins', sans-serif; font-weight:700; font-size:22pt; margin:14pt 0 14pt 110pt; } .price span { font-family:'Outfit', sans-serif; font-weight:300; font-size:9.5pt; margin-left:6pt; }
.extra { border-top:.8pt solid #9fbcc4; padding-top:10pt; } .exh { font-family:'Poppins', sans-serif; font-weight:700; font-size:9.6pt; text-transform:uppercase; margin-bottom:4pt; }
.extra ul { font-size:9.4pt; } .extra li { margin-bottom:3pt; }
/* capa */
.cbox { position:absolute; left:0; top:463pt; width:416pt; height:160pt; background:#4b8697; padding:16pt 20pt 0 36pt; }
.ctitle { font-family:'Anton', sans-serif; font-size:31pt; line-height:1.12; color:#fff; letter-spacing:2.2pt; text-transform:uppercase; }
.csub { position:absolute; left:36pt; top:126pt; color:#fff; font-size:12pt; letter-spacing:1.6pt; text-transform:uppercase; font-weight:300; }
.cline { position:absolute; left:36pt; top:584pt; width:543pt; border-top:.8pt solid #2b2b2b; }
.cauth { position:absolute; left:440pt; top:556pt; font-family:'Poppins', sans-serif; font-weight:700; font-size:11pt; letter-spacing:1.8pt; text-transform:uppercase; }
.cdate { position:absolute; left:236pt; top:633pt; width:180pt; white-space:nowrap; text-align:right; font-size:11pt; letter-spacing:1.6pt; text-transform:uppercase; font-weight:400; }
/* índice */
.ibox { position:absolute; left:0; top:428pt; width:172pt; height:277pt; background:#4b8697; }
.ilist { position:absolute; left:203pt; top:444pt; }
.ihead { font-family:'Anton', sans-serif; font-size:19pt; letter-spacing:1.6pt; text-transform:uppercase; margin:0 0 8pt 40pt; }
.iitem { display:flex; gap:20pt; font-size:12pt; letter-spacing:1.3pt; text-transform:uppercase; margin-bottom:8pt; font-weight:400; }
.ip { width:22pt; font-family:'Anton', sans-serif; letter-spacing:2.4pt; font-size:13pt; }
`;
const html = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Barómetro ACIFF — proposta de modelo</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&family=Outfit:wght@300;400;500;600&family=Poppins:wght@600;700&display=swap">
<style>${css}</style></head><body>${capa}${indice}${p1}${p2}${p3}${p4}${p5a}${p5b}${p6}${p7}${p8}${p9}${p10}</body></html>`;
fs.mkdirSync(path.join(DIR, "saida"), { recursive: true });
fs.writeFileSync(path.join(DIR, "saida", "proposta.html"), html);
console.log("OK — saida/proposta.html");
