// montar_w1.js — gera workflows/Voos_Italia_Coleta.json (W1) a partir dos módulos de workflows/src/.
// Uso: node workflows/src/montar_w1.js        (escreve o JSON e atualiza o manifesto de sha256)
//
// Cada Code node é o texto INTEIRO de um ou mais módulos, sem mudança, numa ordem fixa, seguido do código próprio do
// node. O runner (test.js) reconstrói esse começo a partir dos arquivos e compara com o JSON: se um módulo mudar e o
// JSON não for regerado, o teste falha. Este arquivo não vai para o n8n; é só a ferramenta que monta o JSON.
//
// Ids e nomes de credencial: tabela 8.2 da especificação v11. Nenhum telefone, chave ou token aqui.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SRC = __dirname;
const SAIDA = path.join(SRC, '..', 'v13', 'Voos_Italia_Coleta.json'); // v13 congelada (reversão); a v14 é montada por v14/montar_w1_v14.js
const MANIFESTO = path.join(SRC, 'manifesto_sha256.json');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');

// 8.2
const CRED = {
  serpapi: { httpQueryAuth: { id: 'aaoIxZBpn4dZnmNw', name: 'Google Voos (SerpApi)' } },
  travelpayouts: { httpHeaderAuth: { id: '6yUxxXTV6eWONdTA', name: 'Travelpayouts Token' } },
  evolution: { httpHeaderAuth: { id: 'HUdYU4DsaLiopzhL', name: 'Header Auth - Evolution Camburí' } },
  postgres: { postgres: { id: 'ESsOJiJVbTZ5O5Ux', name: 'postgres_cloudfy' } },
};
const W4_ID = 'FMJxBOdhzPi7e74h';
const W5_ID = 'JX6ApsdKEzU9vlim'; // Voos_Italia_Cota

// ------------------------------------------------------------------ código próprio dos Code nodes
// Trechos repetidos de propósito em cada node (um Code node não enxerga o outro).
const AJUDA = `const executado = (nome) => { try { const r = $(nome); if (r.isExecuted === false) return false; return r.all().length > 0; } catch (e) { return false; } };
const linhaFila = () => {
  for (const nome of ['02f_ler_fila_de_novo', '02_ler_fila']) {
    if (!executado(nome)) continue;
    const j = $(nome).first().json;
    if (j && j.hora !== undefined && j.hora !== null) return j;
  }
  throw new Error('02_ler_fila: a leitura do banco não chegou');
};
const cfg = $('00_config').first().json;`;

const PROPRIO = {
  '00_config': `return [{ json: CONFIG_PADRAO }];`,

  '02b_extrair_conta': `// A resposta crua da Account API traz a chave da API. Daqui sai SÓ o que Cota.extrairConta devolve: dois números e
// uma data. Se a chamada falhou ou veio fora do formato, conta = null e o 03 usa a contagem própria (plano B).
const conta = Cota.extrairConta($input.first().json);
return [{ json: { conta, conta_lida: conta !== null } }];`,

  '03_planejar_slot': `${AJUDA}
const f = linhaFila();
const conta = $('02b_extrair_conta').first().json.conta;
const cota = Cota.estado(conta, f.cota_propria, cfg);
// 5.6: a campeã do dia só vira confirmação de 2 bilhetes se for de 2 bilhetes e economizar o mínimo.
let campea_2b = null;
const c = f.campea_dia;
if (c && Number(c.bilhetes) === 2 && c.confirmada !== true) {
  const comp = DoisBilhetes.melhorUnicoDoPeriodo(c, f.unicos_hoje || []);
  const d = Veredito.devePerseguirDoisBilhetes(c, comp && comp.oferta, true, cfg);
  campea_2b = { oferta: c, perseguir: d.perseguir, economia: d.economia };
}
const plano = Planejamento.planejar({
  data: f.data, hora: Number(f.hora), cota,
  dias_historico_rt: Number(f.dias_historico_rt || 0), min_hist_anterior_rt: f.min_hist_anterior_rt,
  calendario_00h: f.calendario_00h || [], campea_2b, alvo_manha: f.alvo_manha || null,
  fila_detalhe: f.fila_detalhe || [], pernas_truncadas: f.pernas_truncadas || {},
  // Decisões 47 e 49: os detalhes dos últimos dias e a hora do banco decidem quem pode ser alvo.
  agora: f.agora, detalhes_recentes: f.detalhes_recentes || [],
}, cfg);
return [{ json: { data: f.data, hora: Number(f.hora), cota_inicio: cota, plano, tem_serpapi: !!plano.serpapi } }];`,

  '05c_conferir_serpapi': `const cfg = $('00_config').first().json;
const p = $('03_planejar_slot').first().json;
const r = $input.first().json || {};
// Erro de rede, de HTTP ou da própria SerpApi chega aqui como dado (o 05a não para o workflow).
// Decisão 44: "hasn't returned any results for this query" (calendário ou detalhe) é falta de tarifa, não falha.
const SEM_RESULTADOS = /hasn['’]t returned any results for this query/i;
const textoErro = (e) => (typeof e === 'string' ? e : (e && (e.message || e.description)) || JSON.stringify(e));
const semResultados = Boolean(r.error) && SEM_RESULTADOS.test(textoErro(r.error));
// Sem resultados não repete (a mesma pergunta dá a mesma resposta). Qualquer outro erro segue como antes.
const falhou = Boolean(r.error) && !semResultados;
const d = Cota.decidirRetry(1, falhou, Cota.depoisDoConsumo(p.cota_inicio, 1, cfg), cfg);
return [{ json: { primeira_falhou: falhou, sem_resultados: semResultados, tentar_de_novo: d.tentar_de_novo === true } }];`,

  '06a_normalizar_serpapi': `const cfg = $('00_config').first().json;
const executado = (nome) => { try { const r = $(nome); if (r.isExecuted === false) return false; return r.all().length > 0; } catch (e) { return false; } };
const p = $('03_planejar_slot').first().json;
const pedido = p.plano.serpapi;
const tentativas = [{ resposta: $('05a_buscar_serpapi').first().json, retry: false }];
if ($('05c_conferir_serpapi').first().json.tentar_de_novo === true && executado('05e_buscar_serpapi_retry')) {
  tentativas.push({ resposta: $('05e_buscar_serpapi_retry').first().json, retry: true });
}
const textoErro = (e) => (typeof e === 'string' ? e : (e && (e.message || e.description)) || JSON.stringify(e));
// Decisão 44: "hasn't returned any results for this query" (calendário ou detalhe) é falta de tarifa, não falha.
const SEM_RESULTADOS = /hasn['’]t returned any results for this query/i;
const buscas = [];
const ofertas = [];
let ultimo = null;
for (const t of tentativas) {
  const r = t.resposta || {};
  // A mensagem de erro de um nó HTTP pode trazer a URL com a chave: limpa antes de gravar em voos.buscas.
  const erro = r.error ? AvisoErro.limpar(textoErro(r.error), 500) : null;
  // Sem resultados: grava sem_tarifa com o texto em erro_detalhe; não conta como falha (o 11c não para o W1).
  const semResultados = erro !== null && SEM_RESULTADOS.test(erro);
  const res = semResultados ? { status: 'sem_tarifa', erro_detalhe: erro, datas_recebidas: null, ofertas: [] }
    : NormalizarSerpApi.normalizar(erro ? { error: erro } : r, pedido, cfg, Bagagem);
  const detalhe = res.status === 'erro' || semResultados ? AvisoErro.limpar(res.erro_detalhe || erro || 'erro', 500) : null;
  const linha = Buscas.linhaBusca(pedido, { status: res.status, erro_detalhe: detalhe, datas_recebidas: res.datas_recebidas, cache: false },
    { adultos: cfg.adultos, hora: p.hora, retry: t.retry });
  const k = buscas.length;
  buscas.push(Object.assign({ k }, linha));
  for (const o of res.ofertas) ofertas.push(Object.assign({ k }, o));
  ultimo = { status: res.status, erro: detalhe };
}
return [{ json: { buscas, ofertas, tentativas: tentativas.length, serpapi_falhou: ultimo.status === 'erro', serpapi_erro: ultimo.erro } }];`,

  '05f_pedidos_aviasales': `const cfg = $('00_config').first().json;
const p = $('03_planejar_slot').first().json;
// 5.5: as chamadas da hora, por código de aeroporto. Sem chamada nesta hora, sai um marcador (o fluxo segue para gravar).
// Decisão 48: a de ida e volta leva return_at (AviasalesQuery, colado acima).
const pedidos = (p.plano.aviasales || []).map((a) => ({ json: { pedido: a, query: AviasalesQuery.query(a, cfg) } }));
return pedidos.length ? pedidos : [{ json: { sem_aviasales: true } }];`,

  '06b_normalizar_aviasales': `const cfg = $('00_config').first().json;
const p = $('03_planejar_slot').first().json;
const pedidos = $('05f_pedidos_aviasales').all();
const textoErro = (e) => (typeof e === 'string' ? e : (e && (e.message || e.description)) || JSON.stringify(e));
const buscas = [];
const ofertas = [];
$input.all().forEach((it, i) => {
  const n = it.pairedItem && typeof it.pairedItem.item === 'number' ? it.pairedItem.item : i;
  const ped = pedidos[n].json;
  const a = ped.pedido;
  const r = it.json || {};
  const erro = r.error ? AvisoErro.limpar(textoErro(r.error), 500) : null;
  const res = NormalizarAviasales.normalizar(erro ? { success: false, error: erro } : r, a, cfg);
  const linha = Buscas.linhaBusca({
    fonte: 'aviasales_dates', modo: 'varredura',
    rota: a.ida_e_volta ? a.origem + '⇄' + a.destino : a.origem + '→' + a.destino,
    perna: a.ida_e_volta ? 'rt' : (a.origem === 'GRU' ? 'ida' : 'volta'),
    requisicao: ped.query,
  }, { status: res.status, erro_detalhe: res.status === 'erro' ? AvisoErro.limpar(res.erro_detalhe || erro || 'erro', 500) : null, cache: false },
  // 05b usa o retry nativo do n8n (2 tentativas, 2 s): a linha registra retry = false, e o Aviasales não gasta cota.
  { adultos: cfg.adultos, hora: p.hora, retry: false });
  const k = buscas.length;
  buscas.push(Object.assign({ k }, linha));
  for (const o of res.ofertas) ofertas.push(Object.assign({ k }, o));
});
return [{ json: { buscas, ofertas } }];`,

  '07_juntar': `${AJUDA}
const f = linhaFila();
// As duas fontes chegam sempre: sem busca nesta hora, entra um lote vazio com o motivo.
const serp = executado('06a_normalizar_serpapi') ? $('06a_normalizar_serpapi').first().json
  : { buscas: [], ofertas: [], serpapi_falhou: false, serpapi_erro: null, marcador: 'sem busca SerpApi nesta hora' };
const avia = executado('06b_normalizar_aviasales') ? $('06b_normalizar_aviasales').first().json
  : { buscas: [], ofertas: [], marcador: 'sem chamada Aviasales nesta hora' };
const minimos = f.min_valido || {};
const buscas = [];
const ofertas = [];
let descartadas_sem_preco = 0;
for (const lote of [serp, avia]) {
  const base = buscas.length;
  for (const b of lote.buscas) buscas.push(Object.assign({}, b, { k: base + b.k }));
  for (const o of lote.ofertas) {
    // O banco não aceita oferta sem preço ou sem data; o resto é gravado, com valido = false quando for o caso (4.1).
    if (o.preco_total === null || o.preco_total === undefined || !Number.isFinite(Number(o.preco_total)) || !o.data_ida) { descartadas_sem_preco++; continue; }
    const b = buscas[base + o.k];
    const m = minimos[o.rota + '|' + o.perna];
    const s = Veredito.sanidade(o, { adultos_busca: b.adultos, min_valido_rota_perna: m === undefined ? null : m }, cfg);
    ofertas.push(Object.assign({}, o, { k: base + o.k, fonte: b.fonte, valido: s.valido, motivo_invalido: s.motivo_invalido }));
  }
}
const cota_gasta = buscas.filter((b) => String(b.fonte).indexOf('serpapi') === 0).reduce((t, b) => t + Number(b.cota_consumida || 0), 0);
return [{ json: { buscas, ofertas, descartadas_sem_preco, cota_gasta, serpapi_falhou: serp.serpapi_falhou === true, serpapi_erro: serp.serpapi_erro || null,
  marcadores: [serp.marcador, avia.marcador].filter(Boolean) } }];`,

  '08b_ligar_ofertas': `// O 08 devolve (k, id) de cada busca gravada; cada oferta do 07 ganha o busca_id da sua busca.
const ids = {};
for (const it of $input.all()) if (it.json && it.json.k !== undefined && it.json.k !== null) ids[it.json.k] = Number(it.json.id);
const j = $('07_juntar').first().json;
const ofertas = j.ofertas.filter((o) => ids[o.k] !== undefined).map((o) => Object.assign({}, o, { busca_id: ids[o.k] }));
return [{ json: { ids, ofertas, sem_busca: j.ofertas.length - ofertas.length } }];`,

  '10_montar_2_bilhetes': `${AJUDA}
const f = linhaFila();
const ids = $('08b_ligar_ofertas').first().json.ids;
const j = $('07_juntar').first().json;
const agora = new Date().toISOString();
// Pernas de só ida da SerpApi: as do banco (02_ler_fila) mais as gravadas nesta hora.
const daHora = j.ofertas
  .filter((o) => o.perna !== 'rt' && o.valido !== false && String(o.fonte || '').indexOf('serpapi') === 0 && ids[o.k] !== undefined)
  .map((o) => Object.assign({}, o, { busca_id: Number(ids[o.k]), buscado_em: agora }));
const pernas = (f.pernas || []).concat(daHora);
const conf = (x) => x.confirmada === true;
const idas = pernas.filter((x) => x.perna === 'ida');
const voltas = pernas.filter((x) => x.perna === 'volta');
// 5.6: confirmada só com as duas pernas de busca detalhada. As confirmadas vão primeiro: numa colisão do
// ofertas_dedupe_idx, fica a confirmada.
const confirmadas = DoisBilhetes.montar(idas.filter(conf), voltas.filter(conf), cfg).filter(conf);
const todas = DoisBilhetes.montar(idas, voltas, cfg);
const minimos = f.min_valido || {};
const ofertas = confirmadas.concat(todas).map((o) => {
  const m = minimos[o.rota + '|rt'];
  return Object.assign({}, o, Veredito.sanidade(o, { adultos_busca: cfg.adultos, min_valido_rota_perna: m === undefined ? null : m }, cfg));
});
return [{ json: { ofertas, pernas_usadas: pernas.length } }];`,

  '12_ha_alerta_imediato': `${AJUDA}
const f = linhaFila();
const p = $('03_planejar_slot').first().json;
const j = $('07_juntar').first().json;
// Só as ofertas gravadas AGORA (o RETURNING do 09 e do 11): uma oferta repetida não alerta de novo.
const gravadas = (nome) => { try { return $(nome).all().map((i) => i.json && i.json.oferta).filter(Boolean); } catch (e) { return []; } };
const novas = gravadas('09_gravar_ofertas').concat(gravadas('11_gravar_2_bilhetes'));
const refs = {};
for (const r of f.referencias || []) refs[r.rota + '|' + r.noites + '|' + r.bilhetes] = r;
const unicos = (f.unicos_hoje || []).concat(novas.filter((o) => o.perna === 'rt' && Number(o.bilhetes) === 1 && o.valido === true));
const alertas = [];
for (const o of novas.filter((x) => x.perna === 'rt' && x.valido === true && x.confirmada === true)) {
  const r = refs[o.rota + '|' + o.noites + '|' + o.bilhetes] || {};
  let comparacao = null;
  if (Number(o.bilhetes) === 2) {
    const c = DoisBilhetes.melhorUnicoDoPeriodo(o, unicos);
    comparacao = c ? { preco_unico: Number(c.oferta.preco_total), rota_unico: c.rota } : {};
  }
  const ref = {
    min_hist_anterior: r.min_hist_anterior === undefined ? null : r.min_hist_anterior,
    media_7d: r.media_7d === undefined ? null : r.media_7d,
    dias_de_historico: Number((f.historico || {})[o.rota] || 0),
    tem_comparacao_bilhete_unico: !!(comparacao && comparacao.preco_unico !== undefined),
  };
  const av = Veredito.avaliar(o, ref, cfg);
  if (Alertas.deveAlertar(av)) {
    alertas.push({ rota: o.rota, oferta_id: o.id, preco_total: Number(o.preco_total), cor: av.cor, forte_candidato: av.forte_candidato,
      texto: Mensagem.alerta({ oferta: o, av, ref, comparacao }, cfg) });
  }
}
alertas.sort((a, b) => a.preco_total - b.preco_total);
// 5.1 e 7.4: aviso de cota na execução que cruza, sem estado guardado.
const depois = Cota.depoisDoConsumo(p.cota_inicio, j.cota_gasta, cfg);
const avisos = Cota.avisosDoCruzamento(p.cota_inicio, depois);
return [{ json: { dia: p.data, alertas, avisos_cota_tipos: avisos, avisos_cota: avisos.map((t) => Mensagem.avisoCota(t, depois, cfg)), cota_depois: depois } }];`,

  '13_limite_1_por_rota_dia': `const cfg = $('00_config').first().json;
const e = $input.first().json;
// 7.3: 1 alerta por rota por dia de São Paulo, no staticData global do W1 ({ dia, rotas }), sem dado pessoal.
// Com ENVIAR_ALERTAS: false a decisão é a mesma, mas nada é gravado aqui (o limite só conta alerta enviado).
// O staticData só persiste em execução de produção (gatilho), nunca em execução manual.
const sd = $getWorkflowStaticData('global');
const lim = Alertas.aplicarLimite(e.alertas || [], sd.limite_alerta || null, e.dia, cfg);
if (lim.gravar_estado) sd.limite_alerta = lim.estado;
const mensagens = lim.permitidos.map((a) => ({ tipo: 'alerta', rota: a.rota, texto: a.texto }))
  .concat((e.avisos_cota || []).map((t) => ({ tipo: 'operacional', rota: null, texto: t })));
if (!mensagens.length) return [];
return [{ json: { mensagens, bloqueados_pelo_limite: lim.bloqueados.map((b) => b.rota), enviar_ligado: lim.enviar_ligado } }];`,

  '14b_montar_envios': `const cfg = $('00_config').first().json;
const e = $('13_limite_1_por_rota_dia').first().json;
const linhas = $input.all().map((i) => i.json).filter((l) => l && l.numero);
const r = Alertas.montarEnvios(e.mensagens, linhas, cfg);
if (r.enviar_ligado) return r.envios.map((x) => ({ json: { enviar: true, numero: x.numero, texto: x.texto, tipo: x.tipo, rota: x.rota } }));
// Desligado: um item só, com o que seria enviado (nomes, nunca número). O 14c não deixa ele chegar ao 15.
return [{ json: { enviar: false, motivo: 'ENVIAR_ALERTAS: false no 00_config; nada enviado e o limite por rota não foi gasto', seria_enviado: r.seria_enviado } }];`,
};

// Módulos de cada Code node, na ordem em que são colados.
const MODULOS = {
  '00_config': ['config.js'],
  '02b_extrair_conta': ['cota.js'],
  '03_planejar_slot': ['veredito.js', 'dois_bilhetes.js', 'cota.js', 'alvo_detalhe.js', 'planejamento.js'],
  '05c_conferir_serpapi': ['cota.js'],
  '06a_normalizar_serpapi': ['bagagem.js', 'normalizar_serpapi.js', 'buscas.js', 'aviso_erro.js'],
  '05f_pedidos_aviasales': ['aviasales_query.js'],
  '06b_normalizar_aviasales': ['normalizar_aviasales.js', 'buscas.js', 'aviso_erro.js'],
  '07_juntar': ['veredito.js'],
  '08b_ligar_ofertas': [],
  '10_montar_2_bilhetes': ['veredito.js', 'dois_bilhetes.js'],
  '12_ha_alerta_imediato': ['veredito.js', 'dois_bilhetes.js', 'cota.js', 'alertas.js', 'mensagem.js'],
  '13_limite_1_por_rota_dia': ['alertas.js'],
  '14b_montar_envios': ['alertas.js'],
};

function codigo(no) {
  const mods = MODULOS[no];
  const prefixo = mods.map(ler).join('');
  const cabeca = mods.length
    ? '\n// ---- código do node ' + no + ' (W1). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n'
    : '// ---- código do node ' + no + ' (W1). Sem módulo colado. ----\n';
  return prefixo + cabeca + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL (só com parâmetro; nada de API no texto)
const SQL_LER_FILA = `-- 02_ler_fila (W1): tudo o que o planejamento e os nós seguintes precisam do banco, numa linha só.
-- Só leitura, sem parâmetro. Datas saem como texto AAAA-MM-DD e preços como número, dentro de jsonb.
with agora as (
  select now() at time zone 'America/Sao_Paulo' as sp,
         date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' as inicio_dia
),
hoje as (
  select o.*, b.fonte, b.periodo,
         extract(hour from b.buscado_em at time zone 'America/Sao_Paulo')::int as hora_busca
  from voos.ofertas o join voos.buscas b on b.id = o.busca_id, agora a
  where o.criado_em >= a.inicio_dia
),
pernas as (
  -- 5.6: pernas de só ida da SerpApi das últimas 48 h, a mais recente por rota e data; as confirmadas só de hoje.
  select distinct on (o.rota, o.data_ida, o.confirmada)
         o.busca_id, b.buscado_em, o.rota, o.perna, o.data_ida, o.preco_total, o.valido, o.confirmada, o.link,
         o.cias, o.escalas, o.via, o.duracao_min, o.espera_conexao_min, o.pernoite_conexao, o.bagagem_despachada
  from voos.ofertas o join voos.buscas b on b.id = o.busca_id, agora a
  where o.valido and o.perna in ('ida', 'volta') and b.fonte like 'serpapi%'
    and b.buscado_em >= now() - interval '48 hours'
    and (not o.confirmada or b.buscado_em >= a.inicio_dia)
  order by o.rota, o.data_ida, o.confirmada, b.buscado_em desc, o.preco_total
),
calendarios as (
  -- 5.4: a rota está truncada quando o calendário mais recente com o intervalo inteiro devolveu menos datas.
  select rota, buscado_em, datas_recebidas,
         upper(intervalo_pedido) - lower(intervalo_pedido) as n,
         max(upper(intervalo_pedido) - lower(intervalo_pedido)) over (partition by rota) as n_max
  from voos.buscas
  where fonte = 'serpapi_calendar' and perna in ('ida', 'volta') and intervalo_pedido is not null and datas_recebidas is not null
),
fila as (
  -- 5.7: candidatas de bilhete único das últimas 24 h, a que está há mais tempo sem detalhe primeiro.
  select c.rota, c.data_ida, c.data_volta, c.noites, c.preco_total,
         (select max(b.buscado_em) from voos.buscas b
           where b.modo = 'detalhe' and b.rota = c.rota and b.data_ida = c.data_ida
             and b.data_volta is not distinct from c.data_volta) as ultimo_detalhe
  from (select distinct on (rota, data_ida, data_volta) rota, data_ida, data_volta, noites, preco_total
        from voos.ofertas
        where perna = 'rt' and bilhetes = 1 and valido and not confirmada and criado_em >= now() - interval '24 hours'
        order by rota, data_ida, data_volta, preco_total) c
  order by c.preco_total
  limit 10
)
select
  to_char(a.sp, 'YYYY-MM-DD') as data,
  to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as agora,
  -- Decisões 47 e 49: detalhes de bilhete único dos últimos 15 dias (status e hora), para o AlvoDetalhe.
  coalesce((select jsonb_agg(jsonb_build_object('rota', b.rota, 'data_ida', b.data_ida, 'data_volta', b.data_volta,
              'status', b.status, 'buscado_em', to_char(b.buscado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by b.buscado_em)
            from voos.buscas b where b.modo = 'detalhe' and b.perna = 'rt' and b.buscado_em >= now() - interval '15 days'), '[]'::jsonb) as detalhes_recentes,
  extract(hour from a.sp)::int as hora,
  coalesce((select serpapi_usadas from voos.v_cota_mes where mes = date_trunc('month', a.sp)), 0)::int as cota_propria,
  coalesce((select dias_de_historico from voos.v_historico_rota where rota = 'GRU⇄FCO'), 0)::int as dias_historico_rt,
  (select min(min_hist_anterior) from voos.v_referencias where rota = 'GRU⇄FCO') as min_hist_anterior_rt,
  coalesce((select jsonb_object_agg(rota, dias_de_historico) from voos.v_historico_rota), '{}'::jsonb) as historico,
  coalesce((select jsonb_agg(to_jsonb(r)) from voos.v_referencias r), '[]'::jsonb) as referencias,
  coalesce((select jsonb_object_agg(rota || '|' || perna, m)
            from (select rota, perna, min(preco_total) as m from voos.ofertas where valido group by 1, 2) x), '{}'::jsonb) as min_valido,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'perna', perna, 'bilhetes', bilhetes, 'data_ida', data_ida,
              'data_volta', data_volta, 'noites', noites, 'preco_total', preco_total, 'valido', valido) order by preco_total)
            from hoje where fonte = 'serpapi_calendar' and rota = 'GRU⇄FCO' and perna = 'rt' and hora_busca = 0 and valido), '[]'::jsonb) as calendario_00h,
  coalesce((select jsonb_agg(to_jsonb(u))
            from (select distinct on (rota, data_ida, noites) rota, perna, bilhetes, data_ida, data_volta, noites, preco_total, valido
                  from hoje where perna = 'rt' and bilhetes = 1 and valido
                  order by rota, data_ida, noites, preco_total) u), '[]'::jsonb) as unicos_hoje,
  (select to_jsonb(c) from (select id, busca_id, rota, perna, bilhetes, data_ida, data_volta, noites, preco_total, confirmada, valido
                            from hoje where perna = 'rt' and valido
                            order by preco_total, confirmada desc limit 1) c) as campea_dia,
  (select to_jsonb(m) from (select rota, data_ida, data_volta, noites, preco_total
                            from hoje where perna = 'rt' and bilhetes = 1 and valido and not confirmada and periodo = 'madrugada'
                            order by preco_total limit 1) m) as alvo_manha,
  coalesce((select jsonb_agg(to_jsonb(f) order by f.ultimo_detalhe nulls first, f.preco_total) from fila f), '[]'::jsonb) as fila_detalhe,
  coalesce((select jsonb_agg(to_jsonb(p)) from pernas p), '[]'::jsonb) as pernas,
  coalesce((select jsonb_object_agg(rota, truncada)
            from (select distinct on (rota) rota, datas_recebidas < n as truncada
                  from calendarios where n = n_max order by rota, buscado_em desc) t), '{}'::jsonb) as pernas_truncadas
from agora a;`;

const SQL_GRAVAR_BUSCAS = `-- 08_gravar_buscas (W1): grava TODAS as buscas da hora (inclusive as que falharam) num lote só.
-- O lote entra como parâmetro único ($1, jsonb): nenhum dado de API é colado neste texto.
-- Os ids são reservados antes (nextval) para devolver, a cada linha do lote (k), o id gravado.
with dados as (
  select r.*, nextval('voos.buscas_id_seq') as novo_id
  from jsonb_to_recordset($1::jsonb) as r(
    k int, fonte text, modo text, rota text, perna text, data_ida date, data_volta date, noites smallint,
    adultos smallint, periodo text, status text, erro_detalhe text, cota_consumida smallint, retry boolean,
    latencia_ms integer, intervalo_pedido daterange, datas_recebidas smallint, requisicao jsonb)
),
gravadas as (
  insert into voos.buscas (id, fonte, modo, rota, perna, data_ida, data_volta, noites, adultos, periodo, status,
                           erro_detalhe, cota_consumida, retry, latencia_ms, intervalo_pedido, datas_recebidas, requisicao)
  select novo_id, fonte, modo, rota, perna, data_ida, data_volta, noites, coalesce(adultos, 2), periodo, status,
         erro_detalhe, coalesce(cota_consumida, 0), coalesce(retry, false), latencia_ms, intervalo_pedido, datas_recebidas, requisicao
  from dados
  returning id
)
select d.k, g.id
from gravadas g join dados d on d.novo_id = g.id
order by d.k;`;

const SQL_GRAVAR_OFERTAS = (no) => `-- ${no} (W1): grava as ofertas num lote só, parâmetro único ($1, jsonb). Repetida = ignorada (ofertas_dedupe_idx).
-- Devolve só as gravadas agora: é delas que o 12_ha_alerta_imediato decide o alerta.
insert into voos.ofertas as o (busca_id, busca_ida_id, busca_volta_id, rota, perna, data_ida, data_volta, noites, bilhetes,
  preco_total, preco_pp, moeda, cias, escalas, via, duracao_min, espera_conexao_min, pernoite_conexao, bagagem_despachada,
  link, link_volta, confirmada, valido, motivo_invalido, regra_normalizacao, nivel_google, tipico_min, tipico_max, low_price,
  encontrado_em, expira_em)
select busca_id, busca_ida_id, busca_volta_id, rota, coalesce(perna, 'rt'), data_ida, data_volta, noites, coalesce(bilhetes, 1),
  preco_total, coalesce(preco_pp, preco_total / 2), coalesce(moeda, 'BRL'), cias, escalas, via, duracao_min, espera_conexao_min,
  pernoite_conexao, coalesce(bagagem_despachada, 'nao_informada'), link, link_volta, coalesce(confirmada, false),
  coalesce(valido, true), motivo_invalido, regra_normalizacao, nivel_google, tipico_min, tipico_max, low_price,
  encontrado_em, expira_em
from jsonb_to_recordset($1::jsonb) as r(
  busca_id bigint, busca_ida_id bigint, busca_volta_id bigint, rota text, perna text, data_ida date, data_volta date,
  noites smallint, bilhetes smallint, preco_total numeric, preco_pp numeric, moeda text, cias text[], escalas smallint,
  via text[], duracao_min integer, espera_conexao_min integer, pernoite_conexao boolean, bagagem_despachada text,
  link text, link_volta text, confirmada boolean, valido boolean, motivo_invalido text, regra_normalizacao text,
  nivel_google text, tipico_min numeric, tipico_max numeric, low_price boolean, encontrado_em timestamptz, expira_em timestamptz)
where busca_id is not null
on conflict do nothing
returning to_jsonb(o) as oferta;`;

const SQL_DESTINATARIOS = `-- 14_ler_destinatarios (W1): quem recebe o quê. Os números ficam no banco, nunca neste texto.
select nome, numero, recebe_resumo, recebe_alerta, recebe_operacional, ativo
from voos.destinatarios
where ativo;`;

// ------------------------------------------------------------------ nodes
// Id fixo por nome. Se o hash cair com 10+ dígitos seguidos (parece telefone na varredura), tenta o próximo sal.
function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Coleta/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}
const nos = [];
function no(nome, tipo, versao, x, y, parametros, extra) {
  nos.push(Object.assign({ id: uuid(nome), name: nome, type: tipo, typeVersion: versao, position: [x, y], parameters: parametros }, extra || {}));
}
const code = (nome, x, y) => no(nome, 'n8n-nodes-base.code', 2, x, y, { mode: 'runOnceForAllItems', jsCode: codigo(nome) });
const se = (nome, x, y, expressao) => no(nome, 'n8n-nodes-base.if', 2.2, x, y, {
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id: uuid(nome + '/cond'), leftValue: expressao, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
    combinator: 'and',
  },
  options: {},
});
const pg = (nome, x, y, query, parametro, extra) => no(nome, 'n8n-nodes-base.postgres', 2.6, x, y, Object.assign({
  resource: 'database', operation: 'executeQuery', query,
  options: parametro ? { queryReplacement: parametro } : {},
}), Object.assign({ credentials: CRED.postgres }, extra || {}));
const serpapi = (nome, x, y) => no(nome, 'n8n-nodes-base.httpRequest', 4.4, x, y, {
  url: 'https://serpapi.com/search.json',
  authentication: 'genericCredentialType', genericAuthType: 'httpQueryAuth',
  sendQuery: true, specifyQuery: 'json',
  jsonQuery: "={{ JSON.stringify($('03_planejar_slot').first().json.plano.serpapi.requisicao) }}",
  options: { timeout: 60000 },
}, { credentials: CRED.serpapi, onError: 'continueRegularOutput' });

// Linhas de cada etapa. Com executionOrder v1, a posição decide a ordem dos ramos irmãos (de cima para baixo).
const DX = 220;
const L1 = 0, L2 = 760, L3 = 1360, L4 = 1960, L5 = 2560;

// Etapa 1 — gatilho, configuração, banco e cota
no('01_agendamento_slot', 'n8n-nodes-base.scheduleTrigger', 1.2, 0, L1, { rule: { interval: [{ field: 'cronExpression', expression: '0 * * * *' }] } });
code('00_config', DX, L1);
pg('02_ler_fila', 2 * DX, L1, SQL_LER_FILA, null, { onError: 'continueErrorOutput' });
// 6a.2 / decisão 43: a Account API devolve a chave em texto. Quem chama é o W5 (Voos_Italia_Cota), que não guarda
// execução e devolve só os quatro números; o W1 nunca vê a resposta crua.
no('02a_ler_conta_serpapi', 'n8n-nodes-base.executeWorkflow', 1.2, 3 * DX, L1, {
  source: 'database',
  workflowId: { __rl: true, mode: 'id', value: W5_ID },
  workflowInputs: { mappingMode: 'defineBelow', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: true },
  mode: 'once',
  options: { waitForSubWorkflow: true },
}, { onError: 'continueRegularOutput' });
code('02b_extrair_conta', 4 * DX, L1);
code('03_planejar_slot', 5 * DX, L1);
no('02e_esperar_banco', 'n8n-nodes-base.wait', 1.1, 3 * DX, L1 + 200, { resume: 'timeInterval', amount: 20, unit: 'seconds' }, { webhookId: uuid('02e/webhook') });
pg('02f_ler_fila_de_novo', 4 * DX, L1 + 200, SQL_LER_FILA, null, { onError: 'continueErrorOutput' });
no('02g_parar_banco_fora', 'n8n-nodes-base.stopAndError', 1, 5 * DX, L1 + 200, {
  errorType: 'errorMessage',
  errorMessage: 'W1: o banco não respondeu ao 02_ler_fila nem na segunda tentativa (20 s depois). Nada foi buscado nem gravado nesta hora.',
});

// Etapa 2 — SerpApi, com o retry explícito
se('04_tem_busca_serpapi', 0, L2, '={{ $json.tem_serpapi }}');
serpapi('05a_buscar_serpapi', DX, L2);
code('05c_conferir_serpapi', 2 * DX, L2);
se('05d_tentar_de_novo', 3 * DX, L2, '={{ $json.tentar_de_novo }}');
serpapi('05e_buscar_serpapi_retry', 4 * DX, L2 + 160);
code('06a_normalizar_serpapi', 5 * DX, L2);

// Etapa 3 — Aviasales e junção
code('05f_pedidos_aviasales', 0, L3);
se('05g_tem_aviasales', DX, L3, '={{ $json.sem_aviasales !== true }}');
no('05b_buscar_aviasales', 'n8n-nodes-base.httpRequest', 4.4, 2 * DX, L3, {
  url: 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates',
  authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
  sendQuery: true, specifyQuery: 'json', jsonQuery: '={{ JSON.stringify($json.query) }}',
  options: { timeout: 30000, batching: { batch: { batchSize: 1 } } },
}, { credentials: CRED.travelpayouts, onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 2000 });
code('06b_normalizar_aviasales', 3 * DX, L3);
code('07_juntar', 4 * DX, L3);

// Etapa 4 — gravação
pg('08_gravar_buscas', 0, L4, SQL_GRAVAR_BUSCAS, '={{ [ JSON.stringify($json.buscas) ] }}', { alwaysOutputData: true });
code('08b_ligar_ofertas', DX, L4);
pg('09_gravar_ofertas', 2 * DX, L4, SQL_GRAVAR_OFERTAS('09_gravar_ofertas'), '={{ [ JSON.stringify($json.ofertas) ] }}', { alwaysOutputData: true });
code('10_montar_2_bilhetes', 3 * DX, L4);
pg('11_gravar_2_bilhetes', 4 * DX, L4, SQL_GRAVAR_OFERTAS('11_gravar_2_bilhetes'), "={{ [ JSON.stringify($('10_montar_2_bilhetes').first().json.ofertas) ] }}", { alwaysOutputData: true, executeOnce: true });

// Etapa 5 — alerta imediato (em cima) e falha da SerpApi (embaixo, roda depois)
code('12_ha_alerta_imediato', 0, L5);
code('13_limite_1_por_rota_dia', DX, L5);
pg('14_ler_destinatarios', 2 * DX, L5, SQL_DESTINATARIOS, null, { alwaysOutputData: true, executeOnce: true });
code('14b_montar_envios', 3 * DX, L5);
se('14c_envio_ligado', 4 * DX, L5, '={{ $json.enviar === true }}');
no('15_enviar_alerta', 'n8n-nodes-base.httpRequest', 4.4, 5 * DX, L5, {
  method: 'POST',
  url: 'https://dominantgrouper-evolution.cloudfy.live/message/sendText/rodrigo-camburi',
  authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
  sendBody: true, specifyBody: 'json',
  jsonBody: '={{ { "number": $json.numero, "text": $json.texto } }}',
  options: { batching: { batch: { batchSize: 1, batchInterval: 2000 } } },
}, { credentials: CRED.evolution, retryOnFail: true, maxTries: 2, waitBetweenTries: 2000 });
se('11b_serpapi_falhou', 0, L5 + 300, "={{ $('07_juntar').first().json.serpapi_falhou === true }}");
no('11c_parar_serpapi_falhou', 'n8n-nodes-base.stopAndError', 1, DX, L5 + 300, {
  errorType: 'errorMessage',
  errorMessage: "={{ 'W1: a busca SerpApi desta hora falhou (' + $('06a_normalizar_serpapi').first().json.tentativas + ' tentativa(s), já gravadas em voos.buscas): ' + ($('07_juntar').first().json.serpapi_erro || 'sem detalhe') }}",
});

// ------------------------------------------------------------------ notas
const nota = (nome, x, y, w, h, cor, texto) => no(nome, 'n8n-nodes-base.stickyNote', 1, x, y, { color: cor, width: w, height: h, content: texto });
const LARG = 1500;
nota('Titulo', -80, L1 - 760, LARG, 400, 4, `## Voos_Italia_Coleta (W1) · Etapa 1, viagem Itália Out/2027
Coletor de preços. Roda **de hora em hora** (\`0 * * * *\`, hora de São Paulo). Especificação: seções 5, 7.3 e 8.4.

- **SerpApi** em 7 horas do dia (00, 01, 02, 03, 04, 09 e 15h); **Aviasales** em todas, 6 chamadas por hora.
- Grava **toda** busca em \`voos.buscas\` (inclusive as que falharam) e as ofertas em \`voos.ofertas\`.
- Decide o alerta imediato. **Nasce com os envios desligados** (\`ENVIAR_ALERTAS: false\` no 00_config): decide tudo, mas não manda nada. O passo 8 liga.
- Falhou de verdade (banco fora, SerpApi falhou nas tentativas)? O n8n chama o **Voos_Italia_Erro** (W4), que avisa quem opera.

**Nunca executar à mão:** cada execução gasta cota da SerpApi. Nenhum telefone, chave ou token neste workflow: telefones ficam em \`voos.destinatarios\`, chaves nas credenciais.
Os Code nodes são cópias dos arquivos de \`workflows/src/\` (eurotrip): mudar aqui sem mudar lá quebra o teste do repositório.`);
nota('Etapa 1', -80, L1 - 340, LARG, 300, 7, `### 1 · Hora, configuração, banco e cota
**01** dispara no minuto 0 de cada hora. **00** guarda todos os números de regra (é o \`config.js\`). **02** lê do banco, numa consulta só, o que o planejamento precisa: histórico, mínimos, fila de alvos, pernas de 2 bilhetes. **02a** pergunta à SerpApi quantas buscas restam (grátis, não gasta cota); **02b** guarda só esses números — a resposta traz a chave, que não segue adiante. **03** decide a busca SerpApi desta hora (ou nenhuma) e as chamadas do Aviasales.

**Se falhar:** banco fora → espera 20 s (**02e**) e tenta de novo (**02f**); fora de novo → **02g** para com erro e o W4 avisa. Conta da SerpApi fora do ar → vale a contagem própria do banco (200 e 225).`);
nota('Etapa 2', -80, L2 - 320, LARG, 290, 7, `### 2 · SerpApi (só nas 7 horas com busca)
**04** separa: hora sem busca SerpApi segue direto para o Aviasales. **05a** faz a busca; um erro não para o workflow, vira dado. **05c** decide se tenta de novo: no máximo 1 vez, e nunca se a cota estiver na trava. **05e** é essa segunda tentativa. **06a** transforma a resposta em ofertas e em linhas de \`voos.buscas\` (as duas tentativas, a segunda com \`retry = true\`; as duas contam na cota).

**Se falhar:** as tentativas são gravadas mesmo assim, e no fim da hora o **11c** para o workflow com erro, para o W4 avisar.`);
nota('Etapa 3', -80, L3 - 320, LARG, 290, 7, `### 3 · Aviasales e junção (todas as horas)
**05f** monta as 6 chamadas (por aeroporto: GRU, FCO, NAP, BRI, BDS). **05g** segue mesmo se a hora não tiver chamada. **05b** chama o Aviasales, com 2 tentativas nativas a 2 s (\`retry = false\` na gravação; o Aviasales não tem cota). **06b** dobra o preço (vem por 1 adulto) e descarta outros aeroportos. **07** junta as duas fontes — chega sempre, com ou sem busca SerpApi nesta hora — e marca o dado sujo (\`valido = false\`, com motivo).

**Se falhar:** uma chamada do Aviasales que falha vira linha de erro em \`voos.buscas\`; as outras seguem.`);
nota('Etapa 4', -80, L4 - 320, LARG, 290, 7, `### 4 · Gravação
**08** grava todas as buscas da hora e devolve os ids. **08b** liga cada oferta à sua busca. **09** grava as ofertas (repetidas são ignoradas). **10** soma pernas de só ida em ofertas de 2 bilhetes, sem gastar busca; só fica "confirmada" quando as duas pernas vieram de busca detalhada. **11** grava essas ofertas.

Tudo vai ao banco como **um parâmetro só** (um lote em JSON): nenhum dado de API é colado no texto do SQL.

**Se falhar:** erro de gravação para o workflow e o W4 avisa.`);
nota('Etapa 5', -80, L5 - 320, LARG, 290, 7, `### 5 · Alerta imediato e aviso de cota
**12** avalia só as ofertas gravadas agora (veredito, forte candidato, novo mínimo) e vê se a cota cruzou 80% ou a trava nesta hora. **13** aplica o limite de 1 alerta por rota por dia (com os envios desligados, não gasta o limite). **14** lê quem recebe em \`voos.destinatarios\`. **14b** monta os envios — desligado, registra só o que seria enviado. **14c** só deixa passar envio de verdade. **15** manda pela Evolution.

Embaixo, depois do alerta: **11b** confere se a SerpApi falhou nesta hora; se sim, **11c** para com erro e o W4 avisa.`);

// ------------------------------------------------------------------ conexões
const lig = {};
function liga(de, para, saida) {
  const s = saida || 0;
  lig[de] = lig[de] || { main: [] };
  while (lig[de].main.length <= s) lig[de].main.push([]);
  lig[de].main[s].push({ node: para, type: 'main', index: 0 });
}
liga('01_agendamento_slot', '00_config');
liga('00_config', '02_ler_fila');
liga('02_ler_fila', '02a_ler_conta_serpapi', 0);
liga('02_ler_fila', '02e_esperar_banco', 1);
liga('02e_esperar_banco', '02f_ler_fila_de_novo');
liga('02f_ler_fila_de_novo', '02a_ler_conta_serpapi', 0);
liga('02f_ler_fila_de_novo', '02g_parar_banco_fora', 1);
liga('02a_ler_conta_serpapi', '02b_extrair_conta');
liga('02b_extrair_conta', '03_planejar_slot');
liga('03_planejar_slot', '04_tem_busca_serpapi');
liga('04_tem_busca_serpapi', '05a_buscar_serpapi', 0);
liga('04_tem_busca_serpapi', '05f_pedidos_aviasales', 1);
liga('05a_buscar_serpapi', '05c_conferir_serpapi');
liga('05c_conferir_serpapi', '05d_tentar_de_novo');
liga('05d_tentar_de_novo', '05e_buscar_serpapi_retry', 0);
liga('05d_tentar_de_novo', '06a_normalizar_serpapi', 1);
liga('05e_buscar_serpapi_retry', '06a_normalizar_serpapi');
liga('06a_normalizar_serpapi', '05f_pedidos_aviasales');
liga('05f_pedidos_aviasales', '05g_tem_aviasales');
liga('05g_tem_aviasales', '05b_buscar_aviasales', 0);
liga('05g_tem_aviasales', '07_juntar', 1);
liga('05b_buscar_aviasales', '06b_normalizar_aviasales');
liga('06b_normalizar_aviasales', '07_juntar');
liga('07_juntar', '08_gravar_buscas');
liga('08_gravar_buscas', '08b_ligar_ofertas');
liga('08b_ligar_ofertas', '09_gravar_ofertas');
liga('09_gravar_ofertas', '10_montar_2_bilhetes');
liga('10_montar_2_bilhetes', '11_gravar_2_bilhetes');
liga('11_gravar_2_bilhetes', '12_ha_alerta_imediato');
liga('11_gravar_2_bilhetes', '11b_serpapi_falhou');
liga('12_ha_alerta_imediato', '13_limite_1_por_rota_dia');
liga('13_limite_1_por_rota_dia', '14_ler_destinatarios');
liga('14_ler_destinatarios', '14b_montar_envios');
liga('14b_montar_envios', '14c_envio_ligado');
liga('14c_envio_ligado', '15_enviar_alerta', 0);
liga('11b_serpapi_falhou', '11c_parar_serpapi_falhou', 0);

const DESCRICAO = 'Coletor da Etapa 1 (viagem Itália Out/2027): de hora em hora, busca preços na SerpApi (7 h/dia) e no Aviasales (todas), valida, grava em voos.* e decide o alerta imediato. Nasce com os envios desligados (ENVIAR_ALERTAS) para a coleta de 48h do passo 6.';

const wf = {
  id: '5yXBvFrm6PBBm77w',
  name: 'Voos_Italia_Coleta',
  description: DESCRICAO,
  active: false,
  tags: ['VIAGEM'],
  settings: {
    executionOrder: 'v1',
    timezone: 'America/Sao_Paulo',
    errorWorkflow: W4_ID,
    // Passo 7 (C.1): 'none'. O 'all' do passo 6 serviu para conferir as respostas reais; a saída do 14 tem telefones.
    saveDataSuccessExecution: 'none',
    saveDataErrorExecution: 'all',
    availableInMCP: false,
  },
  nodes: nos,
  connections: lig,
};

// ------------------------------------------------------------------ manifesto: módulos e sha256 de cada Code node
const manifesto = JSON.parse(fs.readFileSync(MANIFESTO, 'utf8'));
manifesto.w1_code_nodes = {
  workflow: 'Voos_Italia_Coleta',
  id: '5yXBvFrm6PBBm77w',
  arquivo_json: 'v13/Voos_Italia_Coleta.json',
  _nota: 'Cada Code node do W1 começa com o texto inteiro destes módulos, nesta ordem, sem separador entre eles; depois vem o código do node. O runner reconstrói o começo a partir dos arquivos e compara com o JSON.',
  nos: Object.keys(MODULOS).map((n) => ({ no: n, modulos: MODULOS[n].map((m) => ({ arquivo: m, sha256: sha256(ler(m)) })) })),
};
for (const m of new Set([].concat(...Object.values(MODULOS)))) manifesto.arquivos[m] = sha256(ler(m));
manifesto.copias_nos_nodes = manifesto.copias_nos_nodes.filter((c) => c.workflow !== 'Voos_Italia_Coleta');
for (const n of Object.keys(MODULOS).filter((n) => MODULOS[n][0] === 'veredito.js')) {
  manifesto.copias_nos_nodes.push({ workflow: 'Voos_Italia_Coleta', id: '5yXBvFrm6PBBm77w', arquivo_json: 'v13/Voos_Italia_Coleta.json', no: n, situacao: 'no JSON desde o passo 5' });
}
manifesto._nota = 'Manifesto do teste 22 (seções 8.5 e 10.1 da especificação v13). arquivos: o sha256 de cada módulo que vai colado em Code node. copias_nos_nodes: os nodes que começam com o veredito.js (W1 e W2). w1_code_nodes e w2_code_nodes: os módulos de cada Code node, na ordem.';

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  fs.writeFileSync(MANIFESTO, JSON.stringify(manifesto, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes; manifesto atualizado.');
}
module.exports = { wf, MODULOS, codigo };
