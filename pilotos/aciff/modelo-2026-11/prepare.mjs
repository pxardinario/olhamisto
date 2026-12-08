// Barómetro ACIFF — edição modelo (referência: novembro de 2026, saída a 24 de novembro).
// Junta os dados já verificados do piloto (../2026-11/data.json) com os indicadores novos
// (raw/ine, descarregados a 23-11-2026, e raw/iefp, outubro de 2026) e escreve data.json.
// Cada número novo publicado tem um assert contra o valor lido da fonte.
// Uso: node pilotos/aciff/2026-11/prepare.mjs && node pilotos/aciff/modelo-2026-11/prepare.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const RAW = path.join(DIR, "raw");
const PIL = path.join(DIR, "..", "2026-11");
const piloto = JSON.parse(fs.readFileSync(path.join(PIL, "data.json"), "utf8"));
const r1 = (x) => Math.round(x * 10) / 10;
const pct = (a, b) => r1((a / b - 1) * 100);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const EDICAO = "2026-11-24";

function ine(f) {
  const j = JSON.parse(fs.readFileSync(path.join(RAW, "ine", f), "utf8"))[0];
  return Object.entries(j.Dados).map(([mes, arr]) => {
    const [nome, ano] = mes.split(" de ");
    const m = MESES.indexOf(nome.toLowerCase());
    assert.ok(m >= 0 && arr.length === 1, `${f} ${mes}`);
    assert.ok(arr[0].valor !== undefined && arr[0].valor !== "" && !arr[0].sinal_conv, `${f} ${mes}: valor em falta ou ocultado`);
    return { periodo: `${ano}-${String(m + 1).padStart(2, "0")}`, valor: Number(arr[0].valor) };
  }).sort((a, b) => a.periodo.localeCompare(b.periodo));
}
const get = (s, p) => { const x = s.find((r) => r.periodo === p); assert.ok(x, `período ${p} em falta`); return x.valor; };
const acum = (s, ano, ate) => s.filter((r) => r.periodo >= `${ano}-01` && r.periodo <= `${ano}-${ate}`).reduce((a, r) => a + r.valor, 0);
const desde = (s, p) => s.filter((r) => r.periodo >= p);

// ---------- Compras com cartão (INE/SIBS 0012848) e levantamentos estrangeiros (0012846) ----------
const tpaT = ine("tpa_total.json"), tpaO = ine("tpa_online.json"), lev = ine("lev_estrangeiro.json");
assert.equal(tpaT.at(-1).periodo, "2026-10");
const ipc = piloto.setor.ipc.total; // inflação homóloga de outubro de 2026
const cartoes = {
  periodo: "2026-10",
  total: get(tpaT, "2026-10"), total_ano_anterior: get(tpaT, "2025-10"),
  online: get(tpaO, "2026-10"), online_ano_anterior: get(tpaO, "2025-10"),
  acum: acum(tpaT, 2026, "10"), acum_ano_anterior: acum(tpaT, 2025, "10"),
  serie: desde(tpaT, "2024-01").map((r) => ({ ...r, valor: r1(r.valor / 1e6) })),
};
cartoes.var = pct(cartoes.total, cartoes.total_ano_anterior);
cartoes.var_online = pct(cartoes.online, cartoes.online_ano_anterior);
cartoes.var_acum = pct(cartoes.acum, cartoes.acum_ano_anterior);
cartoes.peso_online = r1((cartoes.online / cartoes.total) * 100);
cartoes.var_real = r1(((cartoes.total / cartoes.total_ano_anterior) / (1 + ipc / 100) - 1) * 100); // descontada a inflação homóloga nacional
cartoes.total_meur = r1(cartoes.total / 1e6);
cartoes.online_meur = r1(cartoes.online / 1e6);
assert.equal(cartoes.total, 42818400);
assert.equal(cartoes.var, 9.5);
assert.equal(cartoes.var_acum, 10.7);
assert.equal(cartoes.var_online, 9.9);
assert.equal(cartoes.peso_online, 10.6);
assert.equal(ipc, 3.8);
assert.equal(cartoes.var_real, 5.4);

const estrangeiros = {
  periodo: "2026-10", valor: get(lev, "2026-10"), ano_anterior: get(lev, "2025-10"),
  var_acum: pct(acum(lev, 2026, "10"), acum(lev, 2025, "10")),
};
estrangeiros.var = pct(estrangeiros.valor, estrangeiros.ano_anterior);
assert.equal(estrangeiros.var, -9);
assert.equal(estrangeiros.var_acum, -9.6);

// ---------- Comércio internacional (INE 0008564 e 0012086) ----------
const exp = ine("exportacoes.json"), imp = ine("importacoes.json");
assert.equal(exp.at(-1).periodo, "2026-09");
const externo = {
  periodo: "2026-09",
  exp: get(exp, "2026-09"), exp_var: pct(get(exp, "2026-09"), get(exp, "2025-09")),
  exp_acum: acum(exp, 2026, "09"), exp_acum_ant: acum(exp, 2025, "09"),
  imp: get(imp, "2026-09"), imp_var: pct(get(imp, "2026-09"), get(imp, "2025-09")),
  imp_acum: acum(imp, 2026, "09"), imp_acum_ant: acum(imp, 2025, "09"),
  serie_exp: desde(exp, "2024-01").map((r) => ({ ...r, valor: r1(r.valor / 1e6) })),
};
externo.exp_var_acum = pct(externo.exp_acum, externo.exp_acum_ant);
externo.imp_var_acum = pct(externo.imp_acum, externo.imp_acum_ant);
externo.exp_meur = r1(externo.exp / 1e6);
externo.exp_acum_meur = r1(externo.exp_acum / 1e6);
externo.imp_acum_meur = r1(externo.imp_acum / 1e6);
assert.equal(externo.exp_var, 30.7);
assert.equal(externo.exp_var_acum, -3.8);
assert.equal(externo.imp_var_acum, -3.5);
assert.equal(externo.exp_acum_meur, 402.4);
assert.equal(externo.imp_acum_meur, 261.1);
assert.equal(externo.exp_meur, 48.8);
// setembro de 2025 foi o mês mais fraco desse ano
const m2025 = exp.filter((r) => r.periodo.startsWith("2025-"));
assert.equal(m2025.length, 12);
assert.equal(m2025.reduce((a, r) => (r.valor < a.valor ? r : a)).periodo, "2025-09");
externo.exp_set_2025_meur = r1(get(exp, "2025-09") / 1e6);
assert.equal(externo.exp_set_2025_meur, 37.3);

// ---------- Empresas (INE 0012244 e 0012245) ----------
const con = ine("constituicoes.json"), dis = ine("dissolucoes.json");
assert.equal(con.at(-1).periodo, "2026-09");
const empresas = {
  periodo: "2026-09",
  constituidas: acum(con, 2026, "09"), constituidas_ant: acum(con, 2025, "09"),
  dissolvidas: acum(dis, 2026, "09"), dissolvidas_ant: acum(dis, 2025, "09"),
  serie: desde(con, "2024-01"),
};
empresas.saldo = empresas.constituidas - empresas.dissolvidas;
empresas.saldo_ant = empresas.constituidas_ant - empresas.dissolvidas_ant;
empresas.var = pct(empresas.constituidas, empresas.constituidas_ant);
assert.equal(empresas.constituidas, 172);
assert.equal(empresas.constituidas_ant, 138);
assert.equal(empresas.dissolvidas, 41);
assert.equal(empresas.dissolvidas_ant, 39);
assert.equal(empresas.saldo, 131);
assert.equal(empresas.saldo_ant, 99);

// ---------- Desemprego registado, outubro (IEFP) ----------
function parseCSV(txt) {
  return txt.split("\n").map((l) => l.replace(/\r$/, "").split(","));
}
function iefp(f) {
  const rows = parseCSV(fs.readFileSync(path.join(RAW, "iefp/csv", f), "utf8"));
  const ym = rows[1].find((c) => c.includes("Ano M")).split(":")[1].trim();
  const ff = rows.find((r) => (r[4] || "").trim() === "FIGUEIRA DA FOZ");
  const ce = rows.find((r) => (r[3] || "").trim() === "Total" && (r[4] || "").trim() === "Centro");
  assert.ok(ff && ce, f);
  return { ym, figueira: Number(ff[12]), centro: Number(ce[12]) };
}
const d26 = iefp("iefp_outubro+2026-Quadro_I.csv"), d25 = iefp("iefp_outubro+2025-Quadro_I.csv");
assert.equal(d26.ym, "202610"); assert.equal(d25.ym, "202510");
const desemprego = {
  periodo: "2026-10", valor: d26.figueira, ano_anterior: d25.figueira,
  var: pct(d26.figueira, d25.figueira), var_centro: pct(d26.centro, d25.centro),
  serie: [...piloto.desemprego.serie, { periodo: "2026-10", valor: d26.figueira }],
};
assert.equal(desemprego.valor, 2108);
assert.equal(desemprego.ano_anterior, 2251);
assert.equal(desemprego.var, -6.4);
assert.equal(desemprego.var_centro, -4.7);
assert.equal(get(desemprego.serie, "2025-10"), 2251); // coerência com a série do piloto

// ---------- Concursos com propostas abertas à data desta edição ----------
const NIF_REGIAO = new Set(["501305580", "506361527", "508805910", "504450875", "508354617", "515620491", "501272976", "506087000", "507103742"]);
const an = JSON.parse(fs.readFileSync(path.join(PIL, "raw/base/anuncios2026_regiao.json"), "utf8"))
  .filter((x) => NIF_REGIAO.has(x.nifEntidade) || /pai[aã]o/i.test(x.designacaoEntidade));
const ultimo = new Map();
for (const x of an) {
  const raiz = x.anuncioAnterior?.[0]?.antNAnuncio || x.nAnuncio;
  const cur = ultimo.get(raiz);
  if (!cur || x.dataPublicacao > cur.dataPublicacao) ultimo.set(raiz, x);
}
const abertos = [...ultimo.values()].filter((x) => (x.DataLimitePropostas || "") >= EDICAO)
  .sort((a, b) => a.DataLimitePropostas.localeCompare(b.DataLimitePropostas))
  .map((x) => ({ prazo: x.DataLimitePropostas, entidade: x.designacaoEntidade.replace(", E. P. E.", ""), objeto: x.descricaoAnuncio.trim(), preco_base: x.PrecoBase === "Inexistente" ? null : Number(x.PrecoBase), url: x.url }));
assert.equal(abertos.length, 2);

const data = {
  edicao: EDICAO, gerado: new Date().toISOString(),
  cartoes, estrangeiros, externo, empresas, desemprego,
  turismo: piloto.turismo, eletricidade: piloto.eletricidade, credito: piloto.credito, setor: piloto.setor,
  concursos: { ...piloto.concursos, abertos }, fundos: piloto.fundos,
};
fs.writeFileSync(path.join(DIR, "data.json"), JSON.stringify(data, null, 1));
console.log("OK — data.json da edição modelo escrito.");
