// v14/montar_w6.js — gera workflows/Voos_Italia_Confirmacao.json (W6, o formulário de confirmação de preço) e
// workflows/ZZ_Voos_Token_Confirmacao.json (o ZZ que grava o token de escrita). Decisão D1 de 14/12/2026: o Rodrigo
// simula a compra para 2 até a tela de pagamento e registra aqui; só uma linha de voos.confirmacoes vira 🟢.
// Uso: node workflows/src/v14/montar_w6.js
//
// W6, webhook /webhook/voos-italia-confirmar?token=…
//   01_webhook_get / 01p_webhook_post  GET mostra o formulário; POST (o próprio formulário) grava
//   00_config        regras (config.js + v14/config_extra.js + v14/config_dias.js) e a entrada do webhook
//   02_ler_token     o token vigente do serviço voos_italia_confirmacao (separado do token do painel) e o período salvo
//   03_decidir       compara o token (painel_token.js) e valida o formulário (v14/confirmacao.js); nada sai com o token
//   04_qual_acao     negar / formulario / gravar / pesquisar / periodo
//   05_gravar        o único insert: uma linha em voos.confirmacoes (falha não derruba: a página diz que não gravou)
//   05b_pagina       "registrado" ou "não consegui gravar"
//   05d_nega_acesso  401 "Acesso negado", igual em todos os casos (decisão 38)
//   06_responde      a página
//   Período da viagem (seção 13.2, pedido de 27/12/2026):
//   19_gravar_periodo / 19b_pagina_periodo   o único update: a linha de voos.config_range. O gatilho do banco guarda o anterior
//   Pesquisa (pedido de 26/12/2026; a página inicial do link):
//   10_ler_historico  só leitura: preços guardados para o filtro, buscas do formulário no mês, cota do Aviasales
//   11_pedidos_aviasales / 11b_tem_aviasales / 12_buscar_aviasales   1 ou 2 chamadas gratuitas
//   13_quer_google / 13b_ler_cota / 14_pode_google / 14b_vai_google / 15_buscar_google   só com o botão, no máximo
//                    cfg.pesquisa.google_max_mes por mês, com a cota lida no W5 e a mesma trava do W1
//   16_montar / 17_gravar_buscas / 18_responde_pesquisa   a página e o registro do consumo em voos.buscas
// Sem WhatsApp. O alerta 🟢 sai do W1, que lê as confirmações da última hora.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SRC = path.join(__dirname, '..');
const RAIZ = path.join(SRC, '..');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

const W3 = require(path.join(RAIZ, 'Voos_Italia_Painel_GET.json'));
const W1 = require(path.join(RAIZ, 'Voos_Italia_Coleta.json'));
const doW1 = (nome) => JSON.parse(JSON.stringify(W1.nodes.find((n) => n.name === nome)));
const CRED_PG = W3.nodes.find((n) => n.name === '02_ler_token').credentials;
const CAMINHO = 'voos-italia-confirmar';
const SERVICO = 'voos_italia_confirmacao';

function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Confirmacao/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}

const PROPRIO = {
  '00_config': `// A entrada vem do GET ou do POST (o mesmo caminho). Só o POST traz corpo.
const e = $input.first().json;
const corpo = e.body && typeof e.body === 'object' ? e.body : {};
const metodo = Object.keys(corpo).length ? 'POST' : 'GET';
return [{ json: Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA, CONFIG_DIAS, CONFIG_PESQUISA, { _entrada: { metodo, query: e.query || {}, corpo } }) }];`,

  '03_decidir': `// Token de escrita separado do painel. Negado: sempre a mesma resposta. Nenhuma saída leva o token.
const cfg = $('00_config').first().json;
const ent = cfg._entrada;
const linhas = $input.all().map((i) => i.json).filter((l) => l && l.segredo);
const t = PainelToken.validar(ent.query.token, linhas[0] || null, new Date());
if (!t.token_valido) return [{ json: { acao: 'negar', motivo: t.motivo } }];
const agora = new Date().toISOString();
const salvo = Periodo.salvo(linhas[0].periodo_salvo, cfg);
const acesso = PeriodoPagina.acesso(cfg, salvo, PaginaBase);
if (ent.metodo !== 'POST') return [{ json: { acao: 'formulario', status: 200, html: Pesquisa.form(cfg, null, [], PaginaBase, acesso) } }];
const pedida = String(ent.corpo.acao || 'registrar');
if (pedida === 'periodo' || pedida === 'salvar_periodo') {
  const v = Periodo.validar(ent.corpo, salvo, cfg);
  // Salvar exige os cinco campos: nada é completado em silêncio.
  const completo = Periodo.CAMPOS.every((k) => String(ent.corpo[k] === undefined || ent.corpo[k] === null ? '' : ent.corpo[k]).trim() !== '');
  if (pedida === 'periodo' || !v.ok || !completo) return [{ json: { acao: 'formulario', status: v.ok ? 200 : 422, html: PeriodoPagina.pagina(cfg, salvo, ent.corpo, v, PaginaBase) } }];
  return [{ json: { acao: 'periodo', periodo: v.periodo, html_ok: PeriodoPagina.salvo(cfg, v.periodo, salvo, PaginaBase), html_falhou: PeriodoPagina.falhou(PaginaBase) } }];
}
if (pedida === 'pesquisar' || pedida === 'google') {
  const p = Pesquisa.filtro(ent.corpo, cfg);
  if (!p.ok) return [{ json: { acao: 'formulario', status: 422, html: Pesquisa.form(cfg, p.filtro, p.erros, PaginaBase, acesso) } }];
  return [{ json: { acao: 'pesquisar', filtro: p.filtro, google: pedida === 'google',
    pedidos_aviasales: Pesquisa.pedidosAviasales(p.filtro), requisicao_google: Pesquisa.pedidoGoogle(p.filtro, cfg) } }];
}
if (pedida === 'abrir_registro') return [{ json: { acao: 'formulario', status: 200, html: ConfirmacaoForm.form(cfg, agora, Pesquisa.paraRegistro(ent.corpo, cfg), []) } }];
const v = ConfirmacaoForm.validar(ent.corpo, cfg, agora);
if (!v.ok) return [{ json: { acao: 'formulario', status: 422, html: ConfirmacaoForm.form(cfg, agora, ent.corpo, v.erros) } }];
// As duas páginas de resultado já saem prontas daqui (o nº do registro entra no 05b), para o 05b não repetir o módulo.
return [{ json: { acao: 'gravar', linha: v.linha, avisos: v.avisos,
  html_ok: ConfirmacaoForm.registrado('__ID__', v.linha, v.avisos), html_falhou: ConfirmacaoForm.falhou() } }];`,

  '11_pedidos_aviasales': `// 1 chamada (ida e volta) ou 2 (só ida, quando a volta sai de outra cidade). Teto do mês atingido: nenhuma.
const h = ($input.first().json || {}).dados || {};
if (h.aviasales_travado === true) return [{ json: { sem_aviasales: true } }];
return $('03_decidir').first().json.pedidos_aviasales.map((p) => ({ json: p }));`,

  '13_quer_google': `// Um item só daqui em diante. Só segue para a cota se o botão do Google foi tocado, há saldo no mês e a mesma
// pesquisa não foi feita há pouco (aí a resposta guardada é reaproveitada, sem gastar).
const cfg = $('00_config').first().json;
const h = ($('10_ler_historico').first().json || {}).dados || null;
const quer = $('03_decidir').first().json.google === true && h !== null && !h.google_recente && Number(h.google_mes) < cfg.pesquisa.google_max_mes;
return [{ json: { quer_google: quer } }];`,

  '14_pode_google': `// A mesma regra do W1: Account API pelo W5 (só quatro campos); se falhar, vale a contagem própria.
const cfg = $('00_config').first().json;
const h = $('10_ler_historico').first().json.dados;
const cota = Cota.estado(Cota.extrairConta($input.first().json), h.serpapi_usadas, cfg);
return [{ json: { pode: !cota.travado, cota, requisicao: $('03_decidir').first().json.requisicao_google } }];`,

  '16_montar': `// Junta o histórico, o Aviasales e o Google (se rodou) numa página, e prepara as linhas de voos.buscas.
const cfg = $('00_config').first().json;
const d = $('03_decidir').first().json;
const f = d.filtro;
const linhaHist = ($('10_ler_historico').first().json || {}).dados || null;
const h = linhaHist || {};
const buscas = [];
const texto = (e) => (typeof e === 'string' ? e : (e && (e.message || e.description)) || JSON.stringify(e));

let aviasales = [];
if ($('12_buscar_aviasales').isExecuted) {
  const pedidos = $('11_pedidos_aviasales').all().map((i) => i.json);
  aviasales = $('12_buscar_aviasales').all().map((i, k) => {
    const r = i.json || {};
    const n = NormalizarAviasales.normalizar(r.error ? { success: false, error: texto(r.error) } : (r.data ? r : null), pedidos[k], cfg);
    buscas.push(Pesquisa.linhaBusca(f, { fonte: 'aviasales_dates', perna: pedidos[k].perna, status: n.status, erro_detalhe: n.erro_detalhe, pedido: pedidos[k].query }));
    return n;
  });
}

let google = null;
let pode = linhaHist ? Pesquisa.podeGoogle(h, null, cfg) : { pode: false, resta: 0, motivo: 'A busca no Google fica desligada enquanto o histórico não responde.' };
if ($('14_pode_google').isExecuted) pode = Pesquisa.podeGoogle(h, $('14_pode_google').first().json.cota, cfg);
if ($('15_buscar_google').isExecuted) {
  let r = $('15_buscar_google').first().json || {};
  const semResultado = r.error && /hasn['’]t returned any results for this query/i.test(texto(r.error));
  const req = $('14_pode_google').first().json.requisicao;
  const pedido = { engine: 'google_flights', rota: f.rota, perna: 'rt', data_ida: f.ida, data_volta: f.volta, noites: f.dias };
  const n = semResultado ? { status: 'sem_tarifa', ofertas: [] } : NormalizarSerpApi.normalizar(r.error ? { error: texto(r.error) } : r, pedido, cfg, Bagagem);
  google = { status: n.status, ofertas: n.ofertas, visto: new Date().toISOString(), reuso: false };
  buscas.push(Pesquisa.linhaBusca(f, { fonte: 'serpapi_flights', perna: 'rt', status: n.status, erro_detalhe: n.erro_detalhe, pedido: req, ofertas: n.ofertas }));
  pode = Object.assign({}, pode, { resta: Math.max(0, pode.resta - 1) });
  if (!pode.resta) pode = Pesquisa.podeGoogle({ google_mes: cfg.pesquisa.google_max_mes }, null, cfg);
} else if (h.google_recente) google = { status: 'ok', ofertas: h.google_recente.ofertas, visto: h.google_recente.visto, reuso: true };

const html = Pesquisa.resultado(cfg, { filtro: f, hist: h, hist_falhou: linhaHist === null, aviasales, google, pode }, PaginaBase, LinkOferta);
return [{ json: { html, buscas } }];`,

  '05b_pagina': `// O 03_decidir já montou as duas páginas; aqui só entra o nº que o banco devolveu.
const d = $('03_decidir').first().json;
const r = $input.first().json;
const id = r && Number(r.id) > 0 ? String(Number(r.id)) : null;
if (id) return [{ json: { status: 200, html: d.html_ok.split('__ID__').join(id) } }];
return [{ json: { status: 503, html: d.html_falhou } }];`,

  '19b_pagina_periodo': `// Só diz "salvo" se o banco devolveu exatamente o período pedido.
const d = $('03_decidir').first().json;
const r = $input.first().json || {};
const ok = ['ida_de', 'ida_ate', 'noites_min', 'noites_max', 'dias_principal'].every((k) => String(r[k]) === String(d.periodo[k]));
return [{ json: ok ? { status: 200, html: d.html_ok } : { status: 503, html: d.html_falhou } }];`,
};
const MODULOS = {
  '00_config': ['config.js', 'v14/config_extra.js', 'v14/config_dias.js', 'v14/config_pesquisa.js'],
  '03_decidir': ['painel_token.js', 'v14/pagina_base.js', 'v14/confirmacao.js', 'v14/pesquisa.js', 'v14/periodo.js', 'v14/ancoras.js', 'v14/periodo_pagina.js'],
  '11_pedidos_aviasales': [],
  '13_quer_google': [],
  '14_pode_google': ['cota.js'],
  '16_montar': ['bagagem.js', 'normalizar_serpapi.js', 'normalizar_aviasales.js', 'v14/link_oferta.js', 'v14/pagina_base.js', 'v14/pesquisa.js'],
  '05b_pagina': [],
  '19b_pagina_periodo': [],
};
function codigo(no) {
  const mods = MODULOS[no];
  if (!mods.length) return PROPRIO[no] + '\n';
  return mods.map(ler).join('') + '\n// ---- código do node ' + no + ' (W6). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n' + PROPRIO[no] + '\n';
}

const SQL_TOKEN = `-- 02_ler_token (W6): o token de escrita do formulário (não vai para a página) e o período salvo. Só leitura.
select t.segredo, t.valido_ate,
  (select jsonb_build_object('ida_de', r.ida_de, 'ida_ate', r.ida_ate, 'noites_min', r.noites_min, 'noites_max', r.noites_max, 'dias_principal', r.dias_principal)
     from voos.config_range r where r.id = 1) as periodo_salvo
from voos.painel_tokens t where t.servico = '${SERVICO}' and t.revogado_em is null;`;

// $1: o período já conferido pelo 03. Uma linha só (id = 1); o gatilho do banco guarda o anterior e a hora.
const SQL_PERIODO = `update voos.config_range r set ida_de = p.ida_de, ida_ate = p.ida_ate, noites_min = p.noites_min, noites_max = p.noites_max,
  dias_principal = p.dias_principal, atualizado_em = now()
from jsonb_to_record($1::jsonb) as p(ida_de date, ida_ate date, noites_min smallint, noites_max smallint, dias_principal smallint)
where r.id = 1
returning to_char(r.ida_de, 'YYYY-MM-DD') as ida_de, to_char(r.ida_ate, 'YYYY-MM-DD') as ida_ate, r.noites_min, r.noites_max, r.dias_principal;`;

const SQL_GRAVAR = `insert into voos.confirmacoes (rota, data_ida, data_volta, aeroporto_ida_origem, aeroporto_ida_destino,
  aeroporto_volta_origem, aeroporto_volta_destino, bilhetes, retorno_separado, conexao_separada_min, passageiros,
  inclui_taxas, bagagem_23kg_pp, preco_total, onde, coletado_em, observacao)
select r.rota, r.data_ida, r.data_volta, r.aeroporto_ida_origem, r.aeroporto_ida_destino, r.aeroporto_volta_origem,
  r.aeroporto_volta_destino, r.bilhetes, r.retorno_separado, r.conexao_separada_min, r.passageiros, r.inclui_taxas,
  r.bagagem_23kg_pp, r.preco_total, r.onde, r.coletado_em, r.observacao
from jsonb_populate_record(null::voos.confirmacoes, $1::jsonb) r
returning id;`;

// Uma linha só, coluna dados (jsonb). $1: o filtro. Só leitura. Aeroportos exatos, sempre preço total para 2.
const SQL_HISTORICO = `with q as (
  select p->>'io' as io, p->>'id' as id, p->>'vo' as vo, p->>'vd' as vd, (p->>'ida')::date as ida, (p->>'volta')::date as volta,
         (p->>'reuso_horas')::int as reuso, (p->>'max')::int as maximo
  from (select $1::jsonb as p) x
),
o as (
  select f.data_ida, f.data_volta, f.data_volta - f.data_ida as noites, f.bilhetes, f.preco_total, f.cias, f.escalas, f.via, f.duracao_min,
         f.link, f.link_volta, f.retorno_separado, f.fonte_coleta as fonte, f.coletado_em as visto
  from voos.ofertas f, q
  where f.valido and f.perna = 'rt' and f.data_volta is not null and f.coletado_em >= now() - interval '30 days'
    and f.aeroporto_ida_origem = q.io and f.aeroporto_ida_destino = q.id and f.aeroporto_volta_origem = q.vo and f.aeroporto_volta_destino = q.vd
),
ex as (select o.* from o, q where o.data_ida = q.ida and o.data_volta = q.volta),
-- o preço mais recente de cada opção (fonte, companhias, escala), só do último dia com preço para as datas
ex_ult as (
  select distinct on (fonte, bilhetes, cias, via) ex.* from ex
  where visto >= (select max(visto) from ex) - interval '24 hours'
  order by fonte, bilhetes, cias, via, visto desc, preco_total
),
px as (
  select distinct on (o.data_ida, o.data_volta) o.* from o, q
  where o.visto >= now() - interval '7 days' and (o.data_ida, o.data_volta) <> (q.ida, q.volta)
    and abs(o.data_ida - q.ida) <= 5 and abs(o.noites - (q.volta - q.ida)) <= 3
  order by o.data_ida, o.data_volta, (o.visto at time zone 'America/Sao_Paulo')::date desc, o.preco_total
),
minhas as (
  select b.* from voos.buscas b
  where b.fonte = 'serpapi_flights' and b.rota like 'pesquisa %' and b.requisicao->>'origem' = 'formulario'
    and b.buscado_em >= date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' - interval '1 day'
)
select jsonb_build_object(
  'exatas', coalesce((select jsonb_agg(to_jsonb(e) order by e.preco_total) from (select * from ex_ult order by preco_total limit (select maximo from q)) e), '[]'::jsonb),
  'exata_min', (select to_jsonb(e) from (select preco_total, visto from ex order by preco_total, visto desc limit 1) e),
  'proximas', coalesce((select jsonb_agg(to_jsonb(e) order by e.preco_total) from (select * from px order by preco_total limit (select maximo from q)) e), '[]'::jsonb),
  'rota', (select jsonb_build_object('n', count(*), 'menor', min(preco_total),
             'data_ida', (array_agg(data_ida order by preco_total, visto desc))[1], 'data_volta', (array_agg(data_volta order by preco_total, visto desc))[1]) from o),
  'roma', (select to_jsonb(e) from (
     select f.data_ida, f.data_volta, f.bilhetes, f.preco_total, f.cias, f.escalas, f.via, f.duracao_min, f.retorno_separado, f.fonte_coleta as fonte, f.coletado_em as visto
     from voos.ofertas f, q
     where (q.io, q.id, q.vo, q.vd) <> ('GRU', 'FCO', 'FCO', 'GRU') and f.rota = 'GRU⇄FCO' and f.valido and f.data_ida = q.ida and f.data_volta = q.volta
       and f.coletado_em >= now() - interval '30 days'
     order by (f.coletado_em at time zone 'America/Sao_Paulo')::date desc, f.preco_total limit 1) e),
  'google_recente', (select jsonb_build_object('visto', m.buscado_em, 'ofertas', m.requisicao->'ofertas') from minhas m, q
     where m.status = 'ok' and m.buscado_em >= now() - make_interval(hours => q.reuso)
       and m.requisicao->'filtro' = jsonb_build_object('io', q.io, 'id', q.id, 'vo', q.vo, 'vd', q.vd, 'ida', q.ida, 'volta', q.volta)
     order by m.buscado_em desc limit 1),
  'google_mes', (select coalesce(sum(m.cota_consumida), 0) from minhas m
     where date_trunc('month', m.buscado_em at time zone 'America/Sao_Paulo') = date_trunc('month', now() at time zone 'America/Sao_Paulo')),
  'serpapi_usadas', coalesce((select c.usadas from voos.v_cota_fontes_mes c where c.provedor = 'serpapi'), 0),
  'aviasales_travado', coalesce((select c.travado from voos.v_cota_fontes_mes c where c.provedor = 'travelpayouts'), false)
) as dados;`;

const SQL_BUSCAS = `insert into voos.buscas (fonte, modo, rota, perna, data_ida, data_volta, noites, adultos, periodo, status, erro_detalhe, cota_consumida, requisicao)
select r.fonte, r.modo, r.rota, r.perna, r.data_ida, r.data_volta, r.noites, r.adultos,
  case when h.hora between 7 and 11 then 'manha' when h.hora between 12 and 18 then 'tarde' else 'madrugada' end,
  r.status, r.erro_detalhe, r.cota_consumida, r.requisicao
from jsonb_to_recordset($1::jsonb) as r(fonte text, modo text, rota text, perna text, data_ida date, data_volta date, noites smallint,
  adultos smallint, status text, erro_detalhe text, cota_consumida smallint, requisicao jsonb),
  (select extract(hour from now() at time zone 'America/Sao_Paulo')::int as hora) h
returning id;`;

const pg = (nome, pos, sql, param) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: pos,
  parameters: { resource: 'database', operation: 'executeQuery', query: sql, options: { queryReplacement: param } },
  credentials: CRED_PG, alwaysOutputData: true, onError: 'continueRegularOutput', executeOnce: true });
const se = (nome, pos, expr) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.if', typeVersion: 2.2, position: pos,
  parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id: uuid('se/' + nome), leftValue: expr, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, options: {} } });
// Os nós que falam com as fontes são cópias dos do W1 (mesmo endereço, mesma credencial já existente): só muda a query.
const copia = (deNome, nome, pos, muda) => { const n = doW1(deNome); n.id = uuid(nome); n.name = nome; n.position = pos; if (muda) muda(n); return n; };

const code = (nome, pos) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos,
  parameters: { mode: 'runOnceForAllItems', jsCode: codigo(nome) } });
const webhook = (nome, metodo, pos) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.webhook', typeVersion: 2, position: pos,
  parameters: { httpMethod: metodo, path: CAMINHO, responseMode: 'responseNode', options: {} }, webhookId: uuid(nome + '/webhook') });
const regra = (valor) => ({ conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
  conditions: [{ id: uuid('regra/' + valor), leftValue: "={{ $('03_decidir').first().json.acao }}", rightValue: valor, operator: { type: 'string', operation: 'equals' } }],
  combinator: 'and' }, renameOutput: true, outputKey: valor });
const nota = (nome, pos, w, h, cor, texto) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: pos,
  parameters: { color: cor, width: w, height: h, content: texto } });

const nos = [
  webhook('01_webhook_get', 'GET', [0, 0]),
  webhook('01p_webhook_post', 'POST', [0, 200]),
  code('00_config', [240, 100]),
  { id: uuid('02_ler_token'), name: '02_ler_token', type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [480, 100],
    parameters: { resource: 'database', operation: 'executeQuery', query: SQL_TOKEN, options: {} }, credentials: CRED_PG, alwaysOutputData: true },
  code('03_decidir', [720, 100]),
  { id: uuid('04_qual_acao'), name: '04_qual_acao', type: 'n8n-nodes-base.switch', typeVersion: 3.2, position: [960, 100],
    parameters: { mode: 'rules', rules: { values: [regra('negar'), regra('formulario'), regra('gravar'), regra('pesquisar'), regra('periodo')] }, options: { fallbackOutput: 0 } } },
  { id: uuid('05d_nega_acesso'), name: '05d_nega_acesso', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [1200, -80],
    parameters: { respondWith: 'text', responseBody: 'Acesso negado', options: { responseCode: 401, responseHeaders: { entries: [
      { name: 'Content-Type', value: 'text/plain; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }] } } } },
  { id: uuid('05_gravar'), name: '05_gravar', type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [1200, 280],
    parameters: { resource: 'database', operation: 'executeQuery', query: SQL_GRAVAR, options: { queryReplacement: '={{ [ JSON.stringify($json.linha) ] }}' } },
    credentials: CRED_PG, alwaysOutputData: true, onError: 'continueRegularOutput', executeOnce: true },
  code('05b_pagina', [1440, 280]),
  pg('19_gravar_periodo', [1200, 760], SQL_PERIODO, '={{ [ JSON.stringify($json.periodo) ] }}'),
  code('19b_pagina_periodo', [1440, 760]),
  { id: uuid('06_responde'), name: '06_responde', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [1680, 100],
    parameters: { respondWith: 'text', responseBody: '={{ $json.html }}', options: { responseCode: '={{ $json.status }}', responseHeaders: { entries: [
      { name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }, { name: 'Referrer-Policy', value: 'no-referrer' }] } } } },
  pg('10_ler_historico', [1200, 520], SQL_HISTORICO, "={{ [ JSON.stringify(Object.assign({ reuso_horas: $('00_config').first().json.pesquisa.google_reuso_horas, max: $('00_config').first().json.pesquisa.max_linhas }, $('03_decidir').first().json.filtro)) ] }}"),
  code('11_pedidos_aviasales', [1440, 520]),
  se('11b_tem_aviasales', [1680, 520], '={{ $json.sem_aviasales !== true }}'),
  copia('05b_buscar_aviasales', '12_buscar_aviasales', [1920, 440], (n) => { n.parameters.options.timeout = 15000; }),
  code('13_quer_google', [2160, 520]),
  se('13a_segue_google', [2400, 520], '={{ $json.quer_google === true }}'),
  copia('02a_ler_conta_serpapi', '13b_ler_cota', [2640, 440]),
  code('14_pode_google', [2880, 440]),
  se('14b_vai_google', [3120, 440], '={{ $json.pode === true }}'),
  copia('05a_buscar_serpapi', '15_buscar_google', [3360, 360], (n) => { n.parameters.jsonQuery = '={{ JSON.stringify($json.requisicao) }}'; }),
  code('16_montar', [3600, 520]),
  pg('17_gravar_buscas', [3840, 520], SQL_BUSCAS, '={{ [ JSON.stringify($json.buscas) ] }}'),
  { id: uuid('18_responde_pesquisa'), name: '18_responde_pesquisa', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [4080, 520],
    parameters: { respondWith: 'text', responseBody: "={{ $('16_montar').first().json.html }}", options: { responseCode: 200, responseHeaders: { entries: [
      { name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }, { name: 'Referrer-Policy', value: 'no-referrer' }] } } }, executeOnce: true },
  nota('Titulo', [-80, -480], 1100, 360, 4, `## Voos_Italia_Confirmacao (W6) · viagem Itália Out/2027
Pesquisa de voos (pedido de 26/12/2026) e registro de preço visto na tela de pagamento (decisão D1 de 14/12/2026, \`projeto-italia/PLANO-V14.md\`, item 2).

- **GET** \`/webhook/${CAMINHO}?token=…\` mostra a pesquisa. **Pesquisar** traz o histórico do monitor e o Aviasales (gratuito). O botão do **Google** gasta 1 busca da SerpApi, no máximo 8 por mês, com a trava do W1. O consumo fica em \`voos.buscas\`, com a rota começando por "pesquisa".
- **Registrar um preço** grava uma linha em \`voos.confirmacoes\`.
- **Período da viagem:** confere e salva o período em \`voos.config_range\` (saída, duração mínima, máxima e principal). A coleta, o resumo das 7h e o painel seguem o salvo; o banco guarda o anterior.
- **Token de escrita** só em \`voos.painel_tokens\` (serviço \`${SERVICO}\`), separado do token do painel. Negação sempre igual. A página nunca escreve o token.
- Validação: 2 passageiros, taxas, mala de 23 kg por pessoa, aeroportos exatos (ida de GRU/VCP/CGH, volta para GRU/VCP/CGH), datas (volta de 3 a 30 dias depois da ida), preço total para 2. No topo da página: como preencher e a legenda dos aeroportos.
- Não envia nada: o **W1** lê as confirmações da última hora e manda o alerta 🟢 se passar nas regras.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4).

Os Code nodes são cópias dos arquivos de \`workflows/src/\` e \`workflows/src/v14/\` (eurotrip).`),
];

const lig = {
  '01_webhook_get': { main: [[{ node: '00_config', type: 'main', index: 0 }]] },
  '01p_webhook_post': { main: [[{ node: '00_config', type: 'main', index: 0 }]] },
  '00_config': { main: [[{ node: '02_ler_token', type: 'main', index: 0 }]] },
  '02_ler_token': { main: [[{ node: '03_decidir', type: 'main', index: 0 }]] },
  '03_decidir': { main: [[{ node: '04_qual_acao', type: 'main', index: 0 }]] },
  '04_qual_acao': { main: [
    [{ node: '05d_nega_acesso', type: 'main', index: 0 }],
    [{ node: '06_responde', type: 'main', index: 0 }],
    [{ node: '05_gravar', type: 'main', index: 0 }],
    [{ node: '10_ler_historico', type: 'main', index: 0 }],
    [{ node: '19_gravar_periodo', type: 'main', index: 0 }]] },
  '19_gravar_periodo': { main: [[{ node: '19b_pagina_periodo', type: 'main', index: 0 }]] },
  '19b_pagina_periodo': { main: [[{ node: '06_responde', type: 'main', index: 0 }]] },
  '05_gravar': { main: [[{ node: '05b_pagina', type: 'main', index: 0 }]] },
  '05b_pagina': { main: [[{ node: '06_responde', type: 'main', index: 0 }]] },
};

const para = (n) => [{ node: n, type: 'main', index: 0 }];
Object.assign(lig, {
  '10_ler_historico': { main: [para('11_pedidos_aviasales')] },
  '11_pedidos_aviasales': { main: [para('11b_tem_aviasales')] },
  '11b_tem_aviasales': { main: [para('12_buscar_aviasales'), para('13_quer_google')] },
  '12_buscar_aviasales': { main: [para('13_quer_google')] },
  '13_quer_google': { main: [para('13a_segue_google')] },
  '13a_segue_google': { main: [para('13b_ler_cota'), para('16_montar')] },
  '13b_ler_cota': { main: [para('14_pode_google')] },
  '14_pode_google': { main: [para('14b_vai_google')] },
  '14b_vai_google': { main: [para('15_buscar_google'), para('16_montar')] },
  '15_buscar_google': { main: [para('16_montar')] },
  '16_montar': { main: [para('17_gravar_buscas')] },
  '17_gravar_buscas': { main: [para('18_responde_pesquisa')] },
});

const wf = {
  name: 'Voos_Italia_Confirmacao',
  nodes: nos,
  connections: lig,
  settings: Object.assign({}, W3.settings),
  active: true,
  tags: ['VIAGEM'],
  description: 'Pesquisa de voos da viagem Itália Out/2027 (histórico, Aviasales e Google com limite) e registro de preço (D1): simulação de compra para 2 até a tela de pagamento, gravada em voos.confirmacoes. Token de escrita separado do painel.',
};

// ------------------------------------------------------------------ ZZ do token (roda uma vez, com o clique do Rodrigo)
const ZZ_BASE = require(path.join(RAIZ, 'ZZ_Voos_Token.json'));
const zz = JSON.parse(JSON.stringify(ZZ_BASE));
zz.name = 'ZZ_Voos_Token_Confirmacao';
const zuuid = (n) => uuid('ZZ/' + n);
for (const n of zz.nodes) n.id = zuuid(n.name);
const zacha = (nome) => zz.nodes.find((n) => n.name === nome);
zacha('01 Inserir token').parameters.query = `-- ZZ_Voos_Token_Confirmacao (etapa 5 da v14): grava o token de escrita do formulário de confirmação (W6)
-- em voos.painel_tokens, separado do token do painel. O segredo é gerado dentro do banco (gen_random_uuid) e não volta
-- na saída: a resposta é só a contagem. Trava: só grava se não houver token vigente deste serviço.
with i as (
  insert into voos.painel_tokens (servico, segredo, valido_ate)
  select '${SERVICO}', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), now() + interval '90 days'
  where not exists (
    select 1 from voos.painel_tokens v
    where v.servico = '${SERVICO}' and v.revogado_em is null and (v.valido_ate is null or v.valido_ate > now())
  )
  returning id
)
select count(*)::int as inseridos from i;`;
zacha('02 Conferir').parameters.query = `-- Conferência só por contagem: o segredo nunca sai.
select servico,
       count(*) filter (where revogado_em is null and (valido_ate is null or valido_ate > now()))::int as vigentes,
       min(length(segredo))::int as tamanho_segredo,
       to_char(max(valido_ate) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as valido_ate
from voos.painel_tokens group by servico order by servico;`;
zacha('Nota').parameters.content = `## ZZ_Voos_Token_Confirmacao (temporário)
Grava o token de escrita do formulário de confirmação (W6) em \`voos.painel_tokens\` (serviço \`${SERVICO}\`), válido por 90 dias. O token do painel não muda.

**O segredo nasce dentro do banco** (\`gen_random_uuid\`) e não aparece neste texto nem na saída: **01** devolve só quantas linhas gravou, **02** só contagens. Trava: não grava se já houver token vigente.

Roda uma vez, com o clique do Rodrigo, e é arquivado em seguida. O link chega no resumo das 7h (W2).`;

// ------------------------------------------------------------------ conferências
const PainelAcesso = require('./painel_acesso.js');
for (const w of [wf, zz]) {
  const texto = JSON.stringify(w);
  if (/[0-9]{11,}/.test(texto.replace(/"id":"[^"]+"/g, ''))) throw new Error(w.name + ': sequência de 11+ dígitos no JSON: parece telefone');
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
    if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa ou & (o n8n faz replace do JavaScript)');
  }
}
for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
  const sql = n.parameters.query.replace(/^\s*--.*$/gm, '').trim();
  const permitido = PainelAcesso.consultaPermitida(sql) || /^insert into voos\.(confirmacoes|buscas)\b/.test(sql.toLowerCase()) ||
    (n.name === '19_gravar_periodo' && sql === SQL_PERIODO);
  if (!permitido) throw new Error(n.name + ': o W6 só lê o token e só grava em voos.confirmacoes, voos.buscas e o período de voos.config_range');
}
const nomes = new Set(nos.map((n) => n.name));
for (const [de, v] of Object.entries(lig)) for (const s of v.main) for (const c of s) {
  if (!nomes.has(de) || !nomes.has(c.node)) throw new Error('conexão com nó que não existe: ' + de + ' → ' + c.node);
}

if (require.main === module) {
  fs.writeFileSync(path.join(RAIZ, 'Voos_Italia_Confirmacao.json'), JSON.stringify(wf, null, 2) + '\n');
  fs.writeFileSync(path.join(RAIZ, 'ZZ_Voos_Token_Confirmacao.json'), JSON.stringify(zz, null, 2) + '\n');
  console.log('gravado workflows/Voos_Italia_Confirmacao.json com ' + nos.length + ' nodes e workflows/ZZ_Voos_Token_Confirmacao.json');
}
module.exports = { wf, zz, MODULOS, codigo, PROPRIO, SQL_TOKEN, SQL_GRAVAR, SQL_HISTORICO, SQL_BUSCAS, SQL_PERIODO, CAMINHO, SERVICO };
