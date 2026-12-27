// hoteis/montar_hoteis.js — gera os workflows da pesquisa de hospedagem (pedido de 27/12/2026):
//   workflows/Voos_Italia_Hoteis_Coleta.json   1 busca por dia às 06:10 (a vaga que saiu dos voos), uma cidade por vez
//   workflows/Voos_Italia_Hoteis_Pagina.json   a página /webhook/voos-italia-hoteis (ver, filtrar e salvar a faixa)
//   workflows/ZZ_Voos_Hoteis_Tabelas.json      aplica a migracao_hoteis.sql, uma vez
// Uso: node workflows/src/hoteis/montar_hoteis.js
// Credenciais: só a referência às que o W1 e o W5 já usam. Nenhuma é criada, lida ou alterada.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SRC = path.join(__dirname, '..');
const RAIZ = path.join(SRC, '..');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const W1 = require(path.join(RAIZ, 'Voos_Italia_Coleta.json'));
const W3 = require(path.join(RAIZ, 'Voos_Italia_Painel_GET.json'));
const doW1 = (nome) => JSON.parse(JSON.stringify(W1.nodes.find((n) => n.name === nome)));
const CRED_PG = doW1('02_ler_fila').credentials;
const CAMINHO = 'voos-italia-hoteis';
const TOKENS = { leitura: 'voos_italia_painel', escrita: 'voos_italia_confirmacao' };

function fabrica(workflow) {
  const uuid = (nome) => {
    for (let sal = 0; ; sal++) {
      const h = sha256(workflow + '/' + nome + (sal ? '#' + sal : ''));
      const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
      if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
    }
  };
  const no = (nome, type, typeVersion, position, parameters, extra) => Object.assign({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.' + type, typeVersion, position, parameters }, extra || {});
  return {
    uuid, no,
    code: (nome, pos, mods, proprio) => no(nome, 'code', 2, pos, { mode: 'runOnceForAllItems', jsCode: mods.map(ler).join('') +
      '\n// ---- código do node ' + nome + '. Acima: ' + (mods.join(', ') || 'nenhum módulo') + ', sem mudança. ----\n' + proprio + '\n' }),
    pg: (nome, pos, query, param, extra) => no(nome, 'postgres', 2.6, pos, { resource: 'database', operation: 'executeQuery', query, options: param ? { queryReplacement: param } : {} },
      Object.assign({ credentials: CRED_PG, alwaysOutputData: true, executeOnce: true }, extra || {})),
    se: (nome, pos, expr) => no(nome, 'if', 2.2, pos, { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
      conditions: [{ id: uuid('se/' + nome), leftValue: expr, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }], combinator: 'and' }, options: {} }),
    nota: (texto, pos, w, h) => no('Titulo', 'stickyNote', 1, pos, { color: 4, width: w, height: h, content: texto }),
  };
}
const para = (n) => [{ node: n, type: 'main', index: 0 }];

const CONFIG = ['config.js', 'v14/config_extra.js', 'v14/config_dias.js', 'hoteis/config_hoteis.js'];
const JUNTA_CONFIG = 'Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA, CONFIG_DIAS, CONFIG_HOTEIS';

// O período salvo e as faixas. to_jsonb(r) aceita a tabela com ou sem a coluna dias_principal.
const SQL_PERIODO = `(select to_jsonb(r) from voos.config_range r where r.id = 1) as periodo`;

// ================================================================== coleta
const C = fabrica('Voos_Italia_Hoteis_Coleta');
const SQL_LER = `-- 02_ler_banco: período, faixas, vez de cada cidade e o que já foi gasto. Só leitura.
select ${SQL_PERIODO},
  coalesce((select jsonb_agg(to_jsonb(f) order by f.cidade) from voos.hotel_faixas f), '[]'::jsonb) as faixas,
  coalesce((select jsonb_object_agg(x.rota, x.ultima) from (
     select substr(b.rota, 7) as rota, max(b.buscado_em) as ultima from voos.buscas b where b.fonte = 'serpapi_hotels' group by 1) x), '{}'::jsonb) as ultimas,
  (select count(*)::int from voos.buscas b where b.fonte = 'serpapi_hotels'
     and (b.buscado_em at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date) as gastas_hoje,
  coalesce((select c.usadas from voos.v_cota_fontes_mes c where c.provedor = 'serpapi'), 0)::int as serpapi_usadas;`;

const SQL_GRAVAR = `-- 06_gravar: a busca (inclusive a que falhou) e os hotéis dela, juntos. Um parâmetro só (jsonb). Só insert.
with p as (select $1::jsonb as j),
b as (
  insert into voos.buscas (fonte, modo, rota, perna, data_ida, data_volta, noites, adultos, periodo, status, erro_detalhe, cota_consumida, datas_recebidas, requisicao)
  select 'serpapi_hotels', 'varredura', 'hotel ' || (j->>'cidade'), 'na', (j->>'check_in')::date, (j->>'check_out')::date, (j->>'noites')::smallint,
         (j->>'adultos')::smallint, 'madrugada', j->>'status', j->>'erro_detalhe', (j->>'cota_consumida')::smallint, jsonb_array_length(j->'hoteis')::smallint, j->'requisicao'
  from p returning id
),
h as (
  insert into voos.hotel_precos (busca_id, cidade, check_in, check_out, adultos, chave, hotel, tipo, classe, nota, avaliacoes, diaria, total, moeda,
    cancelamento_gratis, link, lat, lng, valido, motivo_invalido)
  select b.id, j->>'cidade', (j->>'check_in')::date, (j->>'check_out')::date, (j->>'adultos')::smallint, r.chave, r.hotel, r.tipo, r.classe, r.nota, r.avaliacoes,
         r.diaria, r.total, j->>'moeda', true, r.link, r.lat, r.lng, r.valido, r.motivo_invalido
  from p cross join b cross join lateral jsonb_to_recordset(j->'hoteis') as r(chave text, hotel text, tipo text, classe smallint, nota numeric, avaliacoes integer,
    diaria numeric, total numeric, link text, lat numeric, lng numeric, valido boolean, motivo_invalido text)
  returning id
)
select (select id from b) as busca_id, (select count(*)::int from h) as hoteis;`;

const nosC = [
  C.no('01_todo_dia_0610', 'scheduleTrigger', 1.2, [0, 0], { rule: { interval: [{ field: 'cronExpression', expression: '10 6 * * *' }] } }),
  C.code('00_config', [220, 0], CONFIG, `return [{ json: ${JUNTA_CONFIG}) }];`),
  C.pg('02_ler_banco', [440, 0], SQL_LER),
  Object.assign(doW1('02a_ler_conta_serpapi'), { id: C.uuid('02a_ler_conta_serpapi'), position: [660, 0] }),
  C.code('03_planejar', [880, 0], ['cota.js', 'v14/periodo.js', 'v14/roteiro_dias.js', 'hoteis/hoteis.js'], `// A trava é a mesma do W1: conta da SerpApi pelo W5 e, se ela falhar, a contagem própria.
const cfg = $('00_config').first().json;
const f = $('02_ler_banco').first().json;
const cota = Cota.estado(Cota.extrairConta($input.first().json), f.serpapi_usadas, cfg);
const p = Periodo.salvo(f.periodo, cfg);
const estadias = Hoteis.estadias(Hoteis.saidaRef(p), p.dias_principal, cfg);
return [{ json: Hoteis.planejar({ cota, gastas_hoje: f.gastas_hoje, estadias, ultimas: f.ultimas, faixas: f.faixas }, cfg) }];`),
  C.se('03b_tem_busca', [1100, 0], '={{ $json.pedido !== null }}'),
  Object.assign(doW1('05a_buscar_serpapi'), { id: C.uuid('04_buscar_hoteis'), name: '04_buscar_hoteis', position: [1320, -80] }),
  C.code('05_normalizar', [1540, -80], ['aviso_erro.js', 'v14/periodo.js', 'v14/roteiro_dias.js', 'hoteis/hoteis.js'], `const cfg = $('00_config').first().json;
const p = $('03_planejar').first().json.pedido;
const n = Hoteis.normalizar($input.first().json, p, cfg);
return [{ json: { cidade: p.cidade, check_in: p.check_in, check_out: p.check_out, noites: p.noites, adultos: cfg.hoteis.adultos, moeda: cfg.hoteis.moeda,
  status: n.status, erro_detalhe: n.erro_detalhe ? AvisoErro.limpar(n.erro_detalhe, 500) : null, cota_consumida: 1, requisicao: p.requisicao, hoteis: n.hoteis } }];`),
  C.pg('06_gravar', [1760, -80], SQL_GRAVAR, '={{ [ JSON.stringify($json) ] }}'),
  C.se('07_falhou', [1980, -80], "={{ $('05_normalizar').first().json.status === 'erro' }}"),
  C.no('08_parar_busca_falhou', 'stopAndError', 1, [2200, -160], { errorType: 'errorMessage',
    errorMessage: "={{ 'Hotéis: a busca de ' + $('05_normalizar').first().json.cidade + ' falhou (já gravada em voos.buscas): ' + $('05_normalizar').first().json.erro_detalhe }}" }),
  C.nota(`## Voos_Italia_Hoteis_Coleta · hospedagem da viagem Itália Out/2027
Uma busca por dia no Google Hotéis (SerpApi), às **06:10**, depois das 6 buscas de voo do W1. Uma cidade por vez: a que está há mais tempo sem busca.

- **Datas:** a saída do meio do período salvo (\`voos.config_range\`), a duração principal e as noites do roteiro (\`roteiro_dias.js\`).
- **Pedido:** 2 adultos, em euros, nota 4,0 ou mais, cancelamento grátis, do mais barato para o mais caro. A faixa de preço é aplicada na leitura.
- **Cota:** a mesma trava do W1 (25 restantes, lida pelo W5), no máximo 1 busca por dia, sem repetição.
- **Grava** a busca em \`voos.buscas\` (fonte \`serpapi_hotels\`) e cada hotel em \`voos.hotel_precos\`. Nada é apagado.
- Falhou? O n8n chama o **Voos_Italia_Erro** (W4).

**Nunca executar à mão:** gasta cota. Código em \`workflows/src/hoteis/\` (eurotrip).`, [-60, -460], 900, 340),
];
const coleta = {
  name: 'Voos_Italia_Hoteis_Coleta', nodes: nosC,
  connections: {
    '01_todo_dia_0610': { main: [para('00_config')] },
    '00_config': { main: [para('02_ler_banco')] },
    '02_ler_banco': { main: [para('02a_ler_conta_serpapi')] },
    '02a_ler_conta_serpapi': { main: [para('03_planejar')] },
    '03_planejar': { main: [para('03b_tem_busca')] },
    '03b_tem_busca': { main: [para('04_buscar_hoteis'), []] },
    '04_buscar_hoteis': { main: [para('05_normalizar')] },
    '05_normalizar': { main: [para('06_gravar')] },
    '06_gravar': { main: [para('07_falhou')] },
    '07_falhou': { main: [para('08_parar_busca_falhou'), []] },
  },
  settings: Object.assign({}, W1.settings), active: false, tags: ['VIAGEM'],
};
const buscar = nosC.find((n) => n.name === '04_buscar_hoteis');
buscar.parameters.jsonQuery = "={{ JSON.stringify($('03_planejar').first().json.pedido.requisicao) }}";

// ================================================================== página
const P = fabrica('Voos_Italia_Hoteis_Pagina');
const SQL_BASE = `-- 02_ler_base: os dois tokens vigentes, o período salvo. Só leitura. Nada desta saída vai para a página.
select (select to_jsonb(t) from (select segredo, valido_ate from voos.painel_tokens where servico = '${TOKENS.leitura}' and revogado_em is null order by id desc limit 1) t) as leitura,
  (select to_jsonb(t) from (select segredo, valido_ate from voos.painel_tokens where servico = '${TOKENS.escrita}' and revogado_em is null order by id desc limit 1) t) as escrita,
  ${SQL_PERIODO};`;

const SQL_ACESSO = W3.nodes.find((n) => n.name === '02e_registrar_acesso').parameters.query;

const SQL_SALVAR = `-- 05_salvar_faixa: muda a faixa de uma cidade, ou de todas quando a cidade vem vazia. Nota vazia mantém a que estava.
with p as (select $1::jsonb as j)
update voos.hotel_faixas f set preco_min = (j->>'preco_min')::numeric, preco_max = (j->>'preco_max')::numeric,
  nota_min = coalesce((j->>'nota_min')::numeric, f.nota_min), atualizado_em = now()
from p where j->>'cidade' is null or f.cidade = j->>'cidade'
returning f.cidade;`;

const SQL_PRECOS = `-- 06_ler_precos: para cada cidade, a última coleta das datas pedidas (ou das mais próximas já pesquisadas) e o histórico dela.
-- A faixa do filtro vale sobre a faixa salva e se aplica também às coletas antigas. Só leitura. Parâmetro único (jsonb).
with p as (select $1::jsonb as j),
e as (
  select r.cidade, r.check_in, r.check_out, coalesce((j->>'preco_de')::numeric, f.preco_min) as de,
         coalesce((j->>'preco_ate')::numeric, f.preco_max) as ate, coalesce((j->>'nota')::numeric, f.nota_min) as nota_min
  from p cross join lateral jsonb_to_recordset(j->'estadias') as r(cidade text, check_in date, check_out date)
  join voos.hotel_faixas f on f.cidade = r.cidade
),
base as (
  select x.*, (x.diaria between e.de and e.ate and coalesce(x.nota, 0) >= e.nota_min) as na_faixa,
         abs(x.check_in - e.check_in) + abs((x.check_out - x.check_in) - (e.check_out - e.check_in)) as distancia
  from voos.hotel_precos x join e on e.cidade = x.cidade, p
  where x.valido and x.coletado_em >= now() - make_interval(days => (j->>'dias_historico')::int)
),
alvo as (select distinct on (cidade) cidade, check_in, check_out from base order by cidade, distancia, coletado_em desc, id desc),
s as (select b.* from base b join alvo a on a.cidade = b.cidade and a.check_in = b.check_in and a.check_out = b.check_out),
ult as (select distinct on (cidade) cidade, busca_id, coletado_em, check_in, check_out from s order by cidade, coletado_em desc, busca_id desc),
hist as (
  select cidade, busca_id, min(coletado_em) as em, min(diaria) filter (where na_faixa) as menor, count(*) filter (where na_faixa) as na_faixa, count(*) as vistos
  from s group by cidade, busca_id
)
select coalesce(jsonb_object_agg(e.cidade, jsonb_build_object(
  'faixa', jsonb_build_object('de', e.de, 'ate', e.ate, 'nota', e.nota_min),
  'visto', (select jsonb_build_object('coletado_em', u.coletado_em, 'dia', (u.coletado_em at time zone 'America/Sao_Paulo')::date, 'check_in', u.check_in, 'check_out', u.check_out)
              from ult u where u.cidade = e.cidade),
  'hoteis', coalesce((select jsonb_agg(jsonb_build_object('hotel', x.hotel, 'cidade', x.cidade, 'classe', x.classe, 'nota', x.nota, 'avaliacoes', x.avaliacoes, 'diaria', x.diaria,
                'total', x.total, 'noites', x.noites, 'link', x.link, 'lat', x.lat, 'lng', x.lng, 'na_faixa', x.na_faixa,
                'anterior', (select a.diaria from s a where a.cidade = x.cidade and a.chave = x.chave and a.coletado_em < x.coletado_em order by a.coletado_em desc limit 1),
                'menor_visto', (select min(a.diaria) from s a where a.cidade = x.cidade and a.chave = x.chave)) order by x.diaria)
              from s x join ult u on u.busca_id = x.busca_id where x.cidade = e.cidade), '[]'::jsonb),
  'historico', coalesce((select jsonb_agg(jsonb_build_object('dia', (h.em at time zone 'America/Sao_Paulo')::date, 'menor', h.menor, 'na_faixa', h.na_faixa, 'vistos', h.vistos) order by h.em)
              from hist h where h.cidade = e.cidade), '[]'::jsonb),
  'tentativa', (select jsonb_build_object('status', b.status, 'dia', (b.buscado_em at time zone 'America/Sao_Paulo')::date)
              from voos.buscas b where b.fonte = 'serpapi_hotels' and b.rota = 'hotel ' || e.cidade order by b.buscado_em desc limit 1)
  )), '{}'::jsonb) as cidades,
  (select c.cotacao_venda from voos.cambio_diario c where c.moeda = 'EUR' order by c.dia desc limit 1) as eur_brl
from e;`;

const HTML = { entries: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }, { name: 'Referrer-Policy', value: 'no-referrer' }] };
const webhook = (nome, metodo, pos) => P.no(nome, 'webhook', 2, pos, { httpMethod: metodo, path: CAMINHO, responseMode: 'responseNode', options: {} }, { webhookId: P.uuid(nome + '/webhook') });
const regra = (v) => ({ conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
  conditions: [{ id: P.uuid('regra/' + v), leftValue: "={{ $('03_decidir').first().json.acao }}", rightValue: v, operator: { type: 'string', operation: 'equals' } }], combinator: 'and' }, renameOutput: true, outputKey: v });

const nosP = [
  webhook('01_webhook_get', 'GET', [0, 0]),
  webhook('01p_webhook_post', 'POST', [0, 200]),
  P.code('00_config', [220, 100], CONFIG, `const e = $input.first().json;
const corpo = e.body && typeof e.body === 'object' ? e.body : {};
return [{ json: ${JUNTA_CONFIG}, { _entrada: { query: e.query || {}, corpo, agente: String((e.headers || {})['user-agent'] || '').slice(0, 120) } }) }];`),
  P.pg('02_ler_base', [440, 100], SQL_BASE),
  P.code('03_decidir', [660, 100], ['painel_token.js', 'v14/periodo.js', 'v14/roteiro_dias.js', 'hoteis/hoteis.js', 'v14/pagina_base.js', 'hoteis/pagina_hoteis.js'], `// O token do painel vê; o de escrita também salva. Negado: sempre a mesma resposta. Nenhuma saída leva o token.
const cfg = $('00_config').first().json;
const ent = cfg._entrada, b = $input.first().json || {}, agora = new Date();
const leitura = PainelToken.validar(ent.query.token, b.leitura || null, agora);
const escrita = PainelToken.validar(ent.query.token, b.escrita || null, agora);
const ok = leitura.token_valido || escrita.token_valido;
const registro = { aba: 'hoteis', resultado: ok ? 'ok' : 'negado', motivo_interno: ok ? null : leitura.motivo, agente: ent.agente };
if (!ok) return [{ json: { acao: 'negar', registro } }];
const salvo = Periodo.salvo(b.periodo, cfg);
const salvar = ent.corpo.acao === 'salvar_faixa';
const r = PaginaHoteis.filtro(salvar ? ent.corpo : ent.query, salvo, cfg);
const x = { registro, escrita: escrita.token_valido, filtro: r.filtro, erros: r.erros, estadias: Hoteis.estadias(r.filtro.saida, r.filtro.dias, cfg), faixa: null, recusa: null };
if (salvar) {
  const s = PaginaHoteis.faixaParaSalvar(r);
  if (!escrita.token_valido) x.recusa = 'Este link só mostra os preços. Para salvar a faixa, abra a página pelo link do formulário.';
  else if (s.ok) x.faixa = s.faixa;
  else x.erros = s.erros;
}
x.acao = x.faixa ? 'salvar' : 'ver';
x.consulta = Object.assign({}, r.filtro, { estadias: x.estadias, dias_historico: cfg.hoteis.dias_historico });
return [{ json: x }];`),
  P.pg('03b_registrar_acesso', [880, 100], SQL_ACESSO, '={{ [ JSON.stringify($json.registro) ] }}', { onError: 'continueRegularOutput' }),
  P.no('04_qual_acao', 'switch', 3.2, [1100, 100], { mode: 'rules', rules: { values: [regra('negar'), regra('ver'), regra('salvar')] }, options: { fallbackOutput: 0 } }),
  P.no('04d_nega_acesso', 'respondToWebhook', 1.1, [1320, -80], { respondWith: 'text', responseBody: 'Acesso negado', options: { responseCode: 401, responseHeaders: { entries: [
    { name: 'Content-Type', value: 'text/plain; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }] } } }),
  P.pg('05_salvar_faixa', [1320, 260], SQL_SALVAR, "={{ [ JSON.stringify($('03_decidir').first().json.faixa) ] }}", { onError: 'continueRegularOutput' }),
  P.pg('06_ler_precos', [1540, 100], SQL_PRECOS, "={{ [ JSON.stringify($('03_decidir').first().json.consulta) ] }}", { onError: 'continueRegularOutput' }),
  P.code('07_montar', [1760, 100], ['v14/periodo.js', 'v14/roteiro_dias.js', 'hoteis/hoteis.js', 'v14/pagina_base.js', 'hoteis/pagina_hoteis.js'], `const cfg = $('00_config').first().json;
const x = $('03_decidir').first().json;
const d = $input.first().json || {};
let aviso = x.recusa ? { ok: false, texto: x.recusa } : null;
if (x.faixa) {
  const n = $('05_salvar_faixa').all().filter((i) => i.json && i.json.cidade).length;
  aviso = n ? { ok: true, texto: 'Faixa salva para ' + (x.faixa.cidade || 'todas as cidades') + '. Vale já para os preços abaixo e para as próximas coletas.' }
    : { ok: false, texto: 'Não consegui salvar a faixa. Tente de novo em alguns minutos.' };
}
const html = PaginaHoteis.pagina({ filtro: x.filtro, estadias: x.estadias, erros: x.erros, aviso, escrita: x.escrita, dados: d.cidades ? d : null, agora: new Date().toISOString() }, cfg);
return [{ json: { html } }];`),
  P.no('08_responde', 'respondToWebhook', 1.1, [1980, 100], { respondWith: 'text', responseBody: '={{ $json.html }}', options: { responseCode: 200, responseHeaders: HTML } }),
  P.nota(`## Voos_Italia_Hoteis_Pagina · hospedagem da viagem Itália Out/2027
\`/webhook/${CAMINHO}?token=…\`: hotéis por cidade, faixa de preço por noite, período e histórico guardado.

- **Token do painel:** ver e filtrar. **Token de escrita do formulário:** também salvar a faixa de cada cidade (\`voos.hotel_faixas\`). Negação sempre igual, e a página nunca escreve o token.
- **Não gasta cota:** só lê \`voos.hotel_precos\`. Quem busca é o **Voos_Italia_Hoteis_Coleta**, uma cidade por dia.
- Todo acesso fica em \`voos.painel_acessos\` (aba \`hoteis\`, sem token e sem IP).

Código em \`workflows/src/hoteis/\` (eurotrip).`, [-60, -360], 900, 260),
];
const pagina = {
  name: 'Voos_Italia_Hoteis_Pagina', nodes: nosP,
  connections: {
    '01_webhook_get': { main: [para('00_config')] },
    '01p_webhook_post': { main: [para('00_config')] },
    '00_config': { main: [para('02_ler_base')] },
    '02_ler_base': { main: [para('03_decidir')] },
    '03_decidir': { main: [para('03b_registrar_acesso')] },
    '03b_registrar_acesso': { main: [para('04_qual_acao')] },
    '04_qual_acao': { main: [para('04d_nega_acesso'), para('06_ler_precos'), para('05_salvar_faixa')] },
    '05_salvar_faixa': { main: [para('06_ler_precos')] },
    '06_ler_precos': { main: [para('07_montar')] },
    '07_montar': { main: [para('08_responde')] },
  },
  settings: Object.assign({}, W3.settings), active: false, tags: ['VIAGEM'],
};

// ================================================================== ZZ das tabelas (roda uma vez e é arquivado)
const Z = fabrica('ZZ_Voos_Hoteis_Tabelas');
const zz = {
  name: 'ZZ_Voos_Hoteis_Tabelas',
  nodes: [
    Z.no('Início manual', 'manualTrigger', 1, [0, 0], {}),
    Z.pg('01 Aplicar', [240, 0], fs.readFileSync(path.join(RAIZ, '..', 'projeto-italia', 'migracao_hoteis.sql'), 'utf8').trim()),
    Z.pg('02 Conferir', [480, 0], `select (select count(*)::int from voos.hotel_faixas) as cidades, (select count(*)::int from voos.hotel_precos) as precos,
  (select ativo from voos.fontes where id = 'serpapi_hotels') as fonte_ativa;`),
    Object.assign(Z.nota('## ZZ_Voos_Hoteis_Tabelas (temporário)\nAplica `projeto-italia/migracao_hoteis.sql`: duas tabelas novas e a fonte `serpapi_hotels`. Nada das passagens muda. Roda uma vez e é arquivado.', [-40, -300], 700, 200), { name: 'Nota' }),
  ],
  connections: { 'Início manual': { main: [para('01 Aplicar')] }, '01 Aplicar': { main: [para('02 Conferir')] } },
  settings: { executionOrder: 'v1', timezone: 'America/Sao_Paulo', saveDataSuccessExecution: 'none', saveManualExecutions: false, availableInMCP: true },
  active: false,
};

// ------------------------------------------------------------------ conferências antes de gravar
for (const w of [coleta, pagina, zz]) {
  if (/[0-9]{11,}/.test(JSON.stringify(w).replace(/"(id|webhookId)":"[^"]+"/g, ''))) throw new Error(w.name + ': sequência de 11+ dígitos: parece telefone');
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa, & ou crase');
  const nomes = new Set(w.nodes.map((n) => n.name));
  for (const [de, v] of Object.entries(w.connections)) for (const s of v.main) for (const c of s) if (!nomes.has(de) || !nomes.has(c.node)) throw new Error('conexão sem nó: ' + de + ' → ' + c.node);
}

if (require.main === module) {
  for (const w of [coleta, pagina, zz]) { fs.writeFileSync(path.join(RAIZ, w.name + '.json'), JSON.stringify(w, null, 2) + '\n'); console.log('gravado workflows/' + w.name + '.json com ' + w.nodes.length + ' nodes'); }
}
module.exports = { coleta, pagina, zz, CAMINHO, SQL_LER, SQL_GRAVAR, SQL_BASE, SQL_SALVAR, SQL_PRECOS };
