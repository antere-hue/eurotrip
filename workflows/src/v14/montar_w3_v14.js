// v14/montar_w3_v14.js — gera workflows/Voos_Italia_Painel_GET.json (W3, o painel) com as regras de 14/12/2026.
// Uso: node workflows/src/v14/montar_w3_v14.js
//
// Parte do W3 da v13 (montar_w3.js, congelado em workflows/v13/Voos_Italia_Painel_GET.json) e muda:
//   00_config            config.js + v14/config_extra.js
//   02b_compara_token    6 abas (entra "mapa"), aviso de vencimento do token, registro do acesso (sem token, sem IP)
//   02e_registrar_acesso NOVO: grava ok/negado em voos.painel_acessos (o único insert do painel; falha não derruba)
//   02c_valida_token     lê o resultado do 02b pelo nome (o 02e fica no meio)
//   03_qual_aba          lê a aba do 02b pelo nome; 6ª saída "mapa"
//   04a_ler_resumo       as consultas do resumo v14 (W2) + estatística por rota, custos, PTAX do euro, âncoras novas
//   04b_ler_grafico      + menor preço diário nas âncoras com a PTAX do dia
//   04e_ler_saude        + saúde das fontes (7 dias), falhas seguidas, cota por provedor, acessos ao painel
//   04j_ler_mapa         NOVO: mapa de calor (v_mapa_calor) e range (config_range)
//   05_montar_html       PainelPaginaV14 (moldura da v13, abas novas, faixa de aviso)
//   notas                texto novo
// Credenciais, webhook, settings, 02d, 04c, 04d, 04f..04i e 06 ficam como estão.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SRC = path.join(__dirname, '..');
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Painel_GET.json');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

const base = require(path.join(SRC, 'montar_w3.js'));
const W2V14 = require('./montar_w2_v14.js');
const wf = JSON.parse(JSON.stringify(base.wf));
const nos = wf.nodes;
const acha = (nome) => { const n = nos.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };
const CRED_PG = acha('02_ler_token').credentials;

function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Painel_GET/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}

const PROPRIO = {
  '00_config': `return [{ json: Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA) }];`,

  '02b_compara_token': `// 7.5 e item 9: compara o ?token= com o vigente e confere a validade. Nenhuma saída leva o token (só a máscara).
const cfg = $('00_config').first().json;
const ent = $('01_webhook_get').first().json;
const q = ent.query || {};
const linhas = $input.all().map((i) => i.json).filter((l) => l && l.segredo);
const vigente = linhas[0] || null;
const r = PainelToken.validar(q.token, vigente, new Date());
const pedida = String(q.aba || '').trim().toLowerCase();
const aba = PainelAcesso.ABAS.indexOf(pedida) >= 0 ? pedida : 'resumo';
const dias = vigente && vigente.valido_ate ? Math.floor((new Date(vigente.valido_ate).getTime() - Date.now()) / 86400000) : null;
const aviso = r.token_valido && dias !== null && dias <= cfg.token_aviso_vencimento_dias ? 'O link do painel vence em ' + dias + ' dia(s).' : null;
// O "agora" do resumo v14: o começo da próxima hora de São Paulo (as consultas contam até antes dele).
const agora = $now.setZone('America/Sao_Paulo');
const agente = String(((ent.headers || {})['user-agent']) || '').slice(0, 120);
return [{ json: { token_valido: r.token_valido, motivo: r.motivo, token: r.token, aba, aviso_vencimento: aviso,
  janela: { fim: { data: agora.toFormat('yyyy-MM-dd'), hora: agora.hour + 1 } },
  registro: { aba, resultado: r.token_valido ? 'ok' : 'negado', motivo_interno: r.motivo, agente } } }];`,

  '05_montar_html': `const cfg = $('00_config').first().json;
const t = $('02b_compara_token').first().json;
const d = $input.first().json;
const agora = new Date().toISOString();
if (d.desistir === true) return [{ json: PainelPaginaV14.paginaErro(t.aba, agora) }];
return [{ json: PainelPaginaV14.pagina(t.aba, d, cfg, agora, { aviso_vencimento: t.aviso_vencimento }) }];`,
};
const MODULOS = {
  '00_config': ['config.js', 'v14/config_extra.js'],
  '02b_compara_token': ['painel_token.js', 'v14/painel_acesso.js'],
  '05_montar_html': ['painel.js', 'v14/veredito.js', 'v14/alertas.js', 'v14/roteiros.js', 'v14/cambio.js', 'v14/painel_v14.js', 'v14/link_oferta.js', 'v14/resumo_v14.js', 'v14/painel_pagina_v14.js'],
};
function codigo(no) {
  const mods = MODULOS[no];
  return mods.map(ler).join('') + '\n// ---- código do node ' + no + ' (W3 v14). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n' + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL (só leitura, salvo o registro de acesso)
const semFim = (sql) => sql.trim().replace(/;\s*$/, '');
const ULTIMA = `(select coalesce(jsonb_object_agg(u.rota, to_char(u.m at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), '{}'::jsonb)
   from (select rota, max(coletado_em) as m from voos.ofertas where valido and perna = 'rt' group by 1) u) as ultima_por_rota`;
const SEGREDO = /\(select v\.segredo from voos\.painel_tokens[\s\S]*?\) as painel_segredo/;
if (!SEGREDO.test(W2V14.SQL_EXTRAS)) throw new Error('montar_w3_v14: não achei a leitura do token no 04 do W2 v14');

const SQL_RESUMO = `-- 04a_ler_resumo (W3 v14): o mesmo que o 03 e o 04 do W2 v14 leem (sem o token), mais a estatística por rota,
-- os custos dos roteiros, a última PTAX do euro e as âncoras promovidas. Só leitura. Parâmetro único ($1, jsonb):
-- o fim da contagem (começo da próxima hora de São Paulo), do 02b_compara_token.
select true as ok, a.*, b.*,
  coalesce((select jsonb_agg(to_jsonb(e) order by e.rota) from voos.v_estatisticas_rota e), '[]'::jsonb) as estatisticas,
  coalesce((select jsonb_agg(jsonb_build_object('roteiro', c.roteiro, 'item', c.item, 'aeroporto', c.aeroporto, 'valor_eur_2', c.valor_eur_2) order by c.id)
            from voos.custos_roteiro c), '[]'::jsonb) as custos,
  (select c.cotacao_venda from voos.cambio_diario c where c.moeda = 'EUR' order by c.dia desc limit 1) as eur_brl,
  coalesce((select jsonb_agg(jsonb_build_object('rota', x.rota, 'desde', to_char(x.desde, 'YYYY-MM-DD')) order by x.id)
            from voos.ancoras x where x.ativa and x.tipo = 'promovida'), '[]'::jsonb) as promovidas,
  ${ULTIMA}
from (
${semFim(W2V14.SQL_ROTAS)}
) a cross join (
${semFim(W2V14.SQL_EXTRAS).replace(SEGREDO, 'null::text as painel_segredo')}
) b;`;

const ANCORAS_CAMBIO = `,
  coalesce((select jsonb_agg(jsonb_build_object('rota', h.rota, 'dia', to_char(h.dia, 'YYYY-MM-DD'), 'preco', h.preco_min,
              'usd_brl', u.cotacao_venda, 'eur_brl', e.cotacao_venda,
              'cambio_status', case when u.cotacao_venda is null or e.cotacao_venda is null then 'sem câmbio'
                                    when u.boletim_de <> h.dia or e.boletim_de <> h.dia then 'boletim_anterior' else 'ok' end) order by h.dia, h.rota)
            from voos.v_hist_ancora_diario h
            left join voos.cambio_diario u on u.dia = h.dia and u.moeda = 'USD'
            left join voos.cambio_diario e on e.dia = h.dia and e.moeda = 'EUR'
            where h.dia >= (now() at time zone 'America/Sao_Paulo')::date - 60), '[]'::jsonb) as serie_ancoras`;

const SAUDE_EXTRA = `,
  coalesce((select jsonb_agg(to_jsonb(s) order by s.fonte) from voos.v_fontes_saude_7d s), '[]'::jsonb) as saude_fontes,
  coalesce((select jsonb_agg(to_jsonb(f) order by f.fonte) from voos.v_fontes_falhas_seguidas f), '[]'::jsonb) as falhas,
  coalesce((select jsonb_agg(to_jsonb(c) order by c.provedor) from voos.v_cota_fontes_mes c), '[]'::jsonb) as cota_fontes,
  coalesce((select jsonb_agg(jsonb_build_object('dia', to_char(a.dia, 'YYYY-MM-DD'), 'resultado', a.resultado, 'n', a.n) order by a.dia desc, a.resultado)
            from voos.v_painel_acessos_7d a), '[]'::jsonb) as acessos`;

const SQL_MAPA = `-- 04j_ler_mapa (W3 v14): o mapa de calor (menor preço por saída × noites nos últimos 7 dias) e o range. Só leitura.
select true as ok,
  coalesce((select jsonb_agg(jsonb_build_object('data_ida', to_char(m.data_ida, 'YYYY-MM-DD'), 'noites', m.noites, 'preco_total', m.preco_total,
              'rota', m.rota, 'aeroporto_volta_origem', m.aeroporto_volta_origem, 'cias', m.cias, 'escalas', m.escalas, 'bilhetes', m.bilhetes,
              'retorno_separado', m.retorno_separado, 'confirmacao', m.confirmacao, 'fonte', m.fonte,
              'coletado_em', to_char(m.coletado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'eh_ancora', m.eh_ancora,
              'data_volta', f.data_volta, 'link', f.link, 'link_volta', f.link_volta, 'via', f.via, 'duracao_min', f.duracao_min,
              'aeroporto_ida_origem', f.aeroporto_ida_origem, 'aeroporto_ida_destino', f.aeroporto_ida_destino, 'aeroporto_volta_destino', f.aeroporto_volta_destino))
            from voos.v_mapa_calor m
            left join lateral (select o.* from voos.ofertas o where o.valido and o.perna = 'rt' and o.rota = m.rota and o.data_ida = m.data_ida
                               and o.noites = m.noites and o.preco_total = m.preco_total and o.coletado_em = m.coletado_em
                               and o.fonte_coleta = m.fonte and o.bilhetes = m.bilhetes order by o.id limit 1) f on true), '[]'::jsonb) as mapa,
  (select jsonb_build_object('ida_de', to_char(r.ida_de, 'YYYY-MM-DD'), 'ida_ate', to_char(r.ida_ate, 'YYYY-MM-DD'), 'noites_min', r.noites_min, 'noites_max', r.noites_max)
     from voos.config_range r where r.id = 1) as range,
  ${ULTIMA};`;

const SQL_ACESSO = `insert into voos.painel_acessos (aba, resultado, motivo_interno, agente)
select x->>'aba', x->>'resultado', x->>'motivo_interno', left(x->>'agente', 120) from (select $1::jsonb as x) s
returning id;`;

// O SQL da v13 termina com "${'$'}{ULTIMA};" — a coluna nova entra antes do ultima_por_rota.
function acrescentar(sql, extra, marca) {
  const i = sql.lastIndexOf(marca);
  if (i < 0) throw new Error('ponto de inserção não encontrado');
  return sql.slice(0, i).replace(/,\s*$/, '') + extra + ',\n  ' + sql.slice(i);
}

// ------------------------------------------------------------------ nós
for (const n of Object.keys(PROPRIO)) acha(n).parameters.jsCode = codigo(n);
acha('04a_ler_resumo').parameters.query = SQL_RESUMO;
acha('04b_ler_grafico').parameters.query = acrescentar(acha('04b_ler_grafico').parameters.query, ANCORAS_CAMBIO, '(select coalesce(jsonb_object_agg(u.rota')
  .replace('-- 04b_ler_grafico (W3):', '-- 04b_ler_grafico (W3 v14):');
acha('04e_ler_saude').parameters.query = acrescentar(acha('04e_ler_saude').parameters.query, SAUDE_EXTRA, '(select coalesce(jsonb_object_agg(u.rota')
  .replace('-- 04e_ler_saude (W3):', '-- 04e_ler_saude (W3 v14):');

const [tx, ty] = acha('02b_compara_token').position;
const [cx, cy] = acha('02c_valida_token').position;
nos.push({ id: uuid('02e_registrar_acesso'), name: '02e_registrar_acesso', type: 'n8n-nodes-base.postgres', typeVersion: 2.6,
  position: [tx + 120, ty + 200], parameters: { resource: 'database', operation: 'executeQuery', query: SQL_ACESSO,
    options: { queryReplacement: '={{ [ JSON.stringify($json.registro) ] }}' } },
  credentials: CRED_PG, alwaysOutputData: true, onError: 'continueRegularOutput', executeOnce: true });
acha('02c_valida_token').parameters.conditions.conditions[0].leftValue = "={{ $('02b_compara_token').first().json.token_valido === true }}";

const sw = acha('03_qual_aba');
for (const r of sw.parameters.rules.values) r.conditions.conditions[0].leftValue = "={{ $('02b_compara_token').first().json.aba }}";
const regraMapa = JSON.parse(JSON.stringify(sw.parameters.rules.values[0]));
regraMapa.conditions.conditions[0].id = uuid('aba/mapa');
regraMapa.conditions.conditions[0].rightValue = 'mapa';
regraMapa.outputKey = 'mapa';
sw.parameters.rules.values.push(regraMapa);

const [ex, ey] = acha('04e_ler_saude').position;
nos.push({ id: uuid('04j_ler_mapa'), name: '04j_ler_mapa', type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [ex, ey + 120],
  parameters: { resource: 'database', operation: 'executeQuery', query: SQL_MAPA, options: {} },
  credentials: CRED_PG, alwaysOutputData: true, onError: 'continueErrorOutput' });

// ------------------------------------------------------------------ conexões
const lig = wf.connections;
lig['02b_compara_token'].main[0] = [{ node: '02e_registrar_acesso', type: 'main', index: 0 }];
lig['02e_registrar_acesso'] = { main: [[{ node: '02c_valida_token', type: 'main', index: 0 }]] };
lig['03_qual_aba'].main.push([{ node: '04j_ler_mapa', type: 'main', index: 0 }]);
lig['04j_ler_mapa'] = { main: [[{ node: '04f_leitura_falhou', type: 'main', index: 0 }], [{ node: '04g_nova_tentativa', type: 'main', index: 0 }]] };

// ------------------------------------------------------------------ notas
const nota = (nome, texto) => { acha(nome).parameters.content = texto; };
nota('Titulo', `## Voos_Italia_Painel_GET (W3) · v14, viagem Itália Out/2027
O painel da viagem, por GET em \`/webhook/${base.CAMINHO}?token=…&aba=…\`. Regras: \`projeto-italia/PLANO-V14.md\` (itens 1, 4, 5, 6, 9 e 10).

- **6 abas:** resumo (padrão), grafico, mapa, quando-comprar, fontes e saude. Em todas, a faixa "não encaminhe o link" e, perto do vencimento, o aviso do token.
- **Resumo:** melhor por rota nas âncoras com o veredito v14, mediana, P25, menor já visto e dias de histórico, e o custo total dos roteiros (editável só na tela).
- **Gráfico:** preço nas âncoras em R$, € e US$ (PTAX do dia). **Mapa:** saída × noites do range, com clique e filtro.
- **Abrir a passagem:** no Resumo e no detalhe do Mapa, cada preço tem o link da busca no Google Voos.
- **Saúde:** taxa de sucesso por fonte (7 dias), falhas seguidas, cota por provedor e acessos ao painel.
- **Token:** só em \`voos.painel_tokens\`, com validade. Negação sempre igual. Cada acesso (ok ou negado) vira uma linha em \`voos.painel_acessos\`, sem token e sem IP.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4).

Os Code nodes são cópias dos arquivos de \`workflows/src/\` e \`workflows/src/v14/\` (eurotrip).`);
nota('Etapa 1', `### 1 · Token e registro
**01** recebe o GET. **00** guarda as regras. **02** lê o token vigente. **02b** compara e confere a validade, sem nunca devolver o token. **02e** registra o acesso (falha no registro não derruba o painel). **02c** segue ou **02d** nega.`);
nota('Etapa 2', `### 2 · Aba, leitura e página
**03** escolhe a aba. **04a a 04e e 04j**: uma consulta agregada por aba, só leitura. Se a leitura falhar, **04g** conta a tentativa, **04i** espera 1 s e tenta de novo; na segunda falha, **04h** desiste e a página diz que o banco não respondeu. **05** monta a página e **06** responde.`);
wf.description = 'Painel da viagem Itália Out/2027 (regras v14): 6 abas (resumo com mediana e P25, gráfico em R$/€/US$, mapa de calor, quando comprar, fontes, saúde). Token com validade, só leitura, acessos registrados.';
wf.active = true;

// ------------------------------------------------------------------ conferências
const texto = JSON.stringify(wf);
if (/[0-9]{11,}/.test(texto.replace(/"id":"[^"]+"/g, ''))) throw new Error('sequência de 11+ dígitos no JSON: parece telefone');
const PainelAcesso = require('./painel_acesso.js');
for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
  if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa ou & (o n8n faz replace do JavaScript)');
  const sql = n.parameters.query.replace(/^\s*--.*$/gm, '').trim();
  if (!PainelAcesso.consultaPermitida(sql)) throw new Error(n.name + ': o painel só lê (e só grava o registro de acesso)');
}
const nomes = new Set(nos.map((n) => n.name));
for (const [de, v] of Object.entries(lig)) for (const s of v.main) for (const c of s) {
  if (!nomes.has(de) || !nomes.has(c.node)) throw new Error('conexão com nó que não existe: ' + de + ' → ' + c.node);
}

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes');
}
module.exports = { wf, MODULOS, codigo, PROPRIO, SQL_RESUMO, SQL_MAPA, SQL_ACESSO };
