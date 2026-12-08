# Fontes da edição modelo do Barómetro ACIFF (referência: novembro de 2026)

Os restantes indicadores vêm de `../../2026-11/raw/` (ver o FONTES.md dessa pasta).

| Ficheiro | Fonte | URL | Consulta |
|---|---|---|---|
| `ine/tpa_total.json`, `ine/tpa_online.json` | INE/SIBS, compras através de terminais de pagamento automático (€), Figueira da Foz (1920605), forma de compra Total e Compras online (0012848) | https://www.ine.pt/ine/json_indicador/pindica.jsp?op=2&varcd=0012848&Dim1=T&Dim2=1920605&Dim3=T (ou 2) | 2026-11-23 |
| `ine/lev_estrangeiro.json` | INE/SIBS, levantamentos em caixas Multibanco (€), cartões estrangeiros (0012846, Dim3=2) | idem com varcd=0012846 | 2026-11-23 |
| `ine/exportacoes.json` | INE, exportações de bens (€), Figueira da Foz (NUTS 2013: 16E0605), total (0008564) | idem com varcd=0008564&Dim2=16E0605&Dim3=T&Dim4=T | 2026-11-23 |
| `ine/importacoes.json` | INE, importações de bens (€), Figueira da Foz (1920605), total (0012086) | idem com varcd=0012086 | 2026-11-23 |
| `ine/constituicoes.json`, `ine/dissolucoes.json` | INE, constituição e dissolução de pessoas coletivas e entidades equiparadas, total (0012244, 0012245) | idem, Dim3=TOT | 2026-11-23 |
| `ine/m_*.json` | Metadados dos indicadores acima | pindicaMeta.jsp?varcd=… | 2026-11-23 |
| `iefp/*.ods` e `iefp/csv/` | IEFP, desemprego registado por concelhos, outubro de 2025 e outubro de 2026; CSV convertido com LibreOffice, sem edição | https://www.iefp.pt/estatisticas | 2026-12-08 |

Licenças: INE, CC BY 4.0; IEFP, informação do setor público (Lei n.º 68/2021), com atribuição.

Notas:
- A 8 de dezembro de 2026, o site do INE recusou as ligações deste ambiente (ligação reposta e um erro 403). Usaram-se os ficheiros descarregados a 23 de novembro, que é a data em que esta edição sairia.
- Por essa razão ficou de fora a confiança da indústria transformadora (INE 0001188).
- Os metadados do INE não explicam como se atribui ao concelho uma «compra online». O boletim usa a expressão «classificadas como online».
- Os recursos visuais (tipos de letra, logótipo e fotografia da ACIFF) não estão no repositório. `build.mjs` recebe a pasta `assets` da skill boletim-turismo-aciff por argumento e escreve em `saida/`, que está fora do git.
