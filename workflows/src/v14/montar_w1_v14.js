// v14/montar_w1_v14.js — gera workflows/Voos_Italia_Coleta.json (W1 v14) a partir do W1 v13 (montar_w1.js) mais as
// mudanças das regras de 14/12/2026. Uso: node workflows/src/v14/montar_w1_v14.js
//
// O que muda em relação à v13 (nó a nó):
//   00_config            config.js + v14/config_extra.js + v14/config_dias.js (duração flexível)
//   02_ler_fila, 02f     a mesma consulta, mais range, âncoras promovidas, cota por fonte, câmbio do dia, falhas
//                        seguidas, último calendário de cada duração e confirmações da última hora, cada uma com a
//                        estatística da própria duração (seção 13.4)
//   03_planejar_slot     PlanejamentoV14 (âncoras, 6 buscas de voo até 05:00, varredura de domingo) no lugar do Planejamento
//   05f_pedidos_aviasales  mais as chamadas do mês seguinte, quando o período tem volta nele (13.5)
//   10_montar_2_bilhetes   soma só as durações do período salvo; a sanidade usa o limite técnico (13.3)
//   07b..07f (novos)     câmbio PTAX do Banco Central, uma vez por dia, gravado como busca da fonte bcb_ptax
//   08_gravar_buscas     passa a receber o lote do 07f (buscas da hora + PTAX)
//   08c (novo)           grava o câmbio e completa as ofertas do dia que estavam sem câmbio
//   09_gravar_ofertas    lê as ofertas do 08b pelo nome (o 08c fica no meio)
//   11e, 11d (novos)     sincroniza as âncoras com o range e promove no domingo às 07:00; lê a variação em 24h
//   12_ha_alerta_imediato  veredito v14: 🟢 só de confirmação na tela de pagamento; queda >= 10% em 24h; avisos de
//                        cota por fonte e de fonte com 3 coletas seguidas falhando
//   notas e descrição

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SRC = path.join(__dirname, '..');
const V14 = __dirname;
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Coleta.json');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');

const base = require(path.join(SRC, 'montar_w1.js'));
const wf = JSON.parse(JSON.stringify(base.wf));
const nos = wf.nodes;
const acha = (nome) => nos.find((n) => n.name === nome);
const tira = (nome) => { const i = nos.findIndex((n) => n.name === nome); if (i >= 0) nos.splice(i, 1); };
const CRED_PG = acha('02_ler_fila').credentials;

function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Coleta/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}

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
  '00_config': `return [{ json: Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA, CONFIG_DIAS) }];`,

  '03_planejar_slot': `${AJUDA}
const f = linhaFila();
const conta = $('02b_extrair_conta').first().json.conta;
const cota = Cota.estado(conta, f.cota_propria, cfg);
// v14: o plano do dia vem das âncoras (PLANO-V14.md, seção 3). Seis buscas SerpApi de voo por dia.
const plano = PlanejamentoV14.planejar({
  data: f.data, hora: Number(f.hora), dow: Number(f.dow), agora: f.agora, cota,
  range: f.range || {}, ultimos_calendarios: f.ultimos_calendarios || {}, pernas_truncadas: f.pernas_truncadas || {}, promovidas: f.promovidas || [], calendario_00h: f.calendario_00h || [],
  detalhes_recentes: f.detalhes_recentes || [], cota_fontes: f.cota_fontes || {}, tem_cambio_hoje: f.tem_cambio_hoje === true,
}, cfg);
return [{ json: { data: f.data, hora: Number(f.hora), cota_inicio: cota, plano, tem_serpapi: !!plano.serpapi } }];`,

  // Mesmo corpo da v13, mais o return_at das chamadas do mês seguinte.
  '05f_pedidos_aviasales': `const cfg = $('00_config').first().json;
const p = $('03_planejar_slot').first().json;
const pedidos = (p.plano.aviasales || []).map((a) => {
  const query = AviasalesQuery.query(a, cfg);
  if (a.return_at) query.return_at = a.return_at;
  return { json: { pedido: a, query } };
});
return pedidos.length ? pedidos : [{ json: { sem_aviasales: true } }];`,

  '10_montar_2_bilhetes': acha('10_montar_2_bilhetes').parameters.jsCode.split(/inteiros, sem mudança\. ----\n/)[1].trimEnd(),

  '07b_pedidos_ptax': `const p = $('03_planejar_slot').first().json;
// Item 6: PTAX do Banco Central, uma vez por dia (enquanto o dia não tiver câmbio gravado). Sem chamada, sai um marcador.
if (!p.plano.ptax) return [{ json: { sem_ptax: true } }];
return Ptax.requisicoes(p.data).map((r) => ({ json: r }));`,

  '07e_normalizar_ptax': `const cfg = $('00_config').first().json;
const p = $('03_planejar_slot').first().json;
const pedidos = $('07b_pedidos_ptax').all();
const textoErro = (e) => (typeof e === 'string' ? e : (e && (e.message || e.description)) || JSON.stringify(e));
const buscas = [];
const cambio = [];
$input.all().forEach((it, i) => {
  const n = it.pairedItem && typeof it.pairedItem.item === 'number' ? it.pairedItem.item : i;
  const req = pedidos[n].json;
  const r = it.json || {};
  const res = r.error ? { status: 'erro', erro_detalhe: AvisoErro.limpar(textoErro(r.error), 500), cambio: null } : Ptax.normalizar(r, req);
  buscas.push(Buscas.linhaBusca({ fonte: 'bcb_ptax', modo: 'cambio', rota: req.rota, perna: 'na', requisicao: req.query },
    { status: res.status, erro_detalhe: res.erro_detalhe || null, cache: false }, { adultos: cfg.adultos, hora: p.hora, retry: false }));
  if (res.cambio) cambio.push(res.cambio);
});
return [{ json: { buscas, cambio } }];`,

  '07f_lote_final': `const executado = (nome) => { try { const r = $(nome); if (r.isExecuted === false) return false; return r.all().length > 0; } catch (e) { return false; } };
const j = $('07_juntar').first().json;
const px = executado('07e_normalizar_ptax') ? $('07e_normalizar_ptax').first().json : { buscas: [], cambio: [] };
// As buscas da PTAX entram no fim do lote: os k das ofertas do 07 não mudam.
const buscas = j.buscas.concat(px.buscas.map((b, i) => Object.assign({}, b, { k: j.buscas.length + i })));
return [{ json: { buscas, cambio: px.cambio } }];`,

  '12_ha_alerta_imediato': `${AJUDA}
const f = linhaFila();
const p = $('03_planejar_slot').first().json;
const j = $('07_juntar').first().json;
const lote = $('07f_lote_final').first().json;
const vari = ($('11d_ler_variacao').first().json || {}).variacao || {};
const ctx = { agora: f.agora, hoje: f.data };
const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const alertas = [];

// 1) 🟢: só confirmação feita na tela de pagamento (voos.confirmacoes, registrada na última hora), item 2, dentro do
// período salvo e comparada com o histórico da própria duração (13.4).
for (const c of f.confirmacoes_novas || []) {
  const o = Object.assign({}, c, { perna: 'rt', valido: true, noites: dias(c.data_ida, c.data_volta),
    confirmacao: { tipo: 'checkout', passageiros: c.passageiros, inclui_taxas: c.inclui_taxas, bagagem_23kg_pp: c.bagagem_23kg_pp } });
  if (Number(c.bilhetes) === 2 || c.retorno_separado === true) {
    const m = DoisBilhetes.melhorUnicoDoPeriodo(Object.assign({}, o, { bilhetes: 2 }), f.unicos_hoje || []);
    o.economia_vs_unico_pct = m ? 1 - Number(c.preco_total) / Number(m.oferta.preco_total) : null;
  }
  const v = VereditoV14.avaliar(o, c.estatistica || null, ctx, cfg);
  if (v.cor === '🟢') {
    alertas.push({ rota: c.rota, cor: '🟢', preco_total: Number(c.preco_total),
      texto: AlertasV14.textoAlerta({ tipo: 'verde', rota: c.rota, oferta: Object.assign(o, { veredito: v }) }) });
  }
}
// 2) queda >= 10% em 24h na melhor rota (item 7). O limite de 1 por rota por dia vale para os dois.
for (const q of AlertasV14.decidirImediato([], vari, alertas.map((a) => a.rota), cfg).filter((a) => a.tipo === 'queda')) {
  alertas.push({ rota: q.rota, cor: '📉', preco_total: q.para, texto: AlertasV14.textoAlerta(q) });
}

// 3) avisos operacionais, sem estado: cota da SerpApi (v13), cota das outras fontes e fonte com 3 coletas seguidas falhando.
const depois = Cota.depoisDoConsumo(p.cota_inicio, j.cota_gasta, cfg);
const tipos = Cota.avisosDoCruzamento(p.cota_inicio, depois);
const avisos = tipos.map((t) => Mensagem.avisoCota(t, depois, cfg));
const PROV = { aviasales_dates: 'travelpayouts', bcb_ptax: 'bcb' };
const NOME = { travelpayouts: 'Aviasales', bcb: 'Banco Central (PTAX)' };
const usadas = {};
for (const b of lote.buscas) if (PROV[b.fonte]) usadas[PROV[b.fonte]] = (usadas[PROV[b.fonte]] || 0) + 1;
for (const prov of Object.keys(usadas)) {
  const c = (f.cota_fontes || {})[prov];
  if (!c) continue;
  const teto = Number(c.teto), avisoEm = Math.ceil(Number(c.limite || c.teto) * cfg.aviso_cota_pct);
  const antes = Number(c.usadas || 0), dep = antes + usadas[prov];
  if (antes < avisoEm && dep >= avisoEm) avisos.push('⚠️ *Cota ' + NOME[prov] + '*: ' + dep + ' de ' + teto + ' chamadas no mês (80%).');
  if (antes < teto && dep >= teto) avisos.push('⛔ *Cota ' + NOME[prov] + '* no teto (' + teto + '): o monitor parou de chamar essa fonte até o mês virar.');
}
const respondeu = {};
for (const b of lote.buscas) respondeu[b.fonte] = respondeu[b.fonte] || b.status === 'ok' || b.status === 'sem_tarifa';
const desatualizadas = [];
for (const fonte of Object.keys(respondeu)) {
  const n = respondeu[fonte] ? 0 : Number((f.falhas_seguidas || {})[fonte] || 0) + 1;
  if (n >= cfg.falhas_seguidas_alerta) desatualizadas.push(fonte);
  if (n === cfg.falhas_seguidas_alerta) avisos.push('⚠️ *Fonte ' + fonte + '* falhou ' + n + ' coletas seguidas. Os preços dela aparecem como desatualizados no painel até voltar.');
}
alertas.sort((a, b) => a.preco_total - b.preco_total);
return [{ json: { dia: p.data, alertas, avisos_cota_tipos: tipos, avisos_cota: avisos, cota_depois: depois, fontes_desatualizadas: desatualizadas } }];`,
};

// 13.3: a soma dos 2 bilhetes percorre só as durações do período salvo; a sanidade continua com o cfg inteiro.
const TROCA_10 = ['const confirmadas = DoisBilhetes.montar(', `const cfgPeriodo = Object.assign({}, cfg, { janelas: Object.assign({}, cfg.janelas, { rt: Periodo.salvo(f.range, cfg) }) });
const confirmadas = DoisBilhetes.montar(`];
for (const [de, para] of [TROCA_10, ['voltas.filter(conf), cfg)', 'voltas.filter(conf), cfgPeriodo)'], ['montar(idas, voltas, cfg)', 'montar(idas, voltas, cfgPeriodo)']]) {
  if (PROPRIO['10_montar_2_bilhetes'].indexOf(de) < 0) throw new Error('10_montar_2_bilhetes mudou: ' + de);
  PROPRIO['10_montar_2_bilhetes'] = PROPRIO['10_montar_2_bilhetes'].replace(de, para);
}

const MODULOS = {
  '00_config': ['config.js', 'v14/config_extra.js', 'v14/config_dias.js'],
  '03_planejar_slot': ['cota.js', 'alvo_detalhe.js', 'v14/periodo.js', 'v14/ancoras.js', 'v14/planejamento_v14.js'],
  '05f_pedidos_aviasales': ['aviasales_query.js'],
  '10_montar_2_bilhetes': ['veredito.js', 'dois_bilhetes.js', 'v14/periodo.js'],
  '07b_pedidos_ptax': ['v14/ptax.js'],
  '07e_normalizar_ptax': ['buscas.js', 'aviso_erro.js', 'v14/ptax.js'],
  '07f_lote_final': [],
  '12_ha_alerta_imediato': ['cota.js', 'dois_bilhetes.js', 'mensagem.js', 'v14/veredito.js', 'v14/alertas.js'],
};
function codigo(no) {
  const mods = MODULOS[no];
  const cabeca = mods.length ? '\n// ---- código do node ' + no + ' (W1 v14). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n'
    : '// ---- código do node ' + no + ' (W1 v14). Sem módulo colado. ----\n';
  return mods.map(ler).join('') + cabeca + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL
const CAMPOS_V14 = `  -- v14: range, âncoras promovidas, cota por fonte, câmbio do dia, falhas seguidas e confirmações novas.
  extract(dow from a.sp)::int as dow,
  (select jsonb_build_object('ida_de', ida_de, 'ida_ate', ida_ate, 'noites_min', noites_min, 'noites_max', noites_max,
            'dias_principal', dias_principal) from voos.config_range where id = 1) as range,
  -- 13.5: a última tentativa de calendário de cada duração, sem contar hoje (a fila não muda no meio do domingo).
  coalesce((select jsonb_object_agg(x.d, to_char(x.m at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
            from (select b.requisicao->>'round_trip_days' as d, max(b.buscado_em) as m from voos.buscas b
                  where b.fonte = 'serpapi_calendar' and b.perna = 'rt' and b.requisicao->>'round_trip_days' is not null
                    and b.buscado_em < a.inicio_dia group by 1) x), '{}'::jsonb) as ultimos_calendarios,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'data_ida', data_ida, 'noites', noites) order by id)
            from voos.ancoras where ativa and tipo = 'promovida'), '[]'::jsonb) as promovidas,
  coalesce((select jsonb_object_agg(provedor, jsonb_build_object('usadas', usadas, 'travado', travado, 'aviso_80', aviso_80,
              'teto', teto_interno_mes, 'limite', limite_mensal_gratis)) from voos.v_cota_fontes_mes), '{}'::jsonb) as cota_fontes,
  (select count(distinct moeda) = 2 from voos.cambio_diario c where c.dia = a.sp::date) as tem_cambio_hoje,
  coalesce((select jsonb_object_agg(fonte, falhas_seguidas) from voos.v_fontes_falhas_seguidas), '{}'::jsonb) as falhas_seguidas,
  coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('estatistica',
              (select jsonb_build_object('mediana', e.mediana, 'p25', e.p25, 'minimo', e.minimo_ancoras, 'menor_ja_visto', e.menor_ja_visto,
                        'dias_historico_valido', e.dias_historico_valido)
               from voos.estatisticas_do_periodo(cr.ida_de, cr.ida_ate, c.data_volta - c.data_ida) e where e.rota = c.rota)) order by c.id)
            from voos.confirmacoes c join voos.config_range cr on cr.id = 1
             and c.data_ida between cr.ida_de and cr.ida_ate and c.data_volta - c.data_ida between cr.noites_min and cr.noites_max
            where c.registrado_em >= date_trunc('hour', now()) - interval '1 hour' and c.registrado_em < date_trunc('hour', now())), '[]'::jsonb) as confirmacoes_novas,
`;
function lerFilaV14(q) {
  const ancora = "  coalesce((select jsonb_object_agg(rota, truncada)";
  if (q.indexOf(ancora) < 0) throw new Error('02_ler_fila mudou: ponto de inserção não encontrado');
  // 5.4: truncada é a perna cujo último calendário com o intervalo inteiro do período salvo devolveu menos datas.
  const truncada = 'from calendarios where n = n_max';
  if (q.indexOf(truncada) < 0) throw new Error('02_ler_fila mudou: pernas_truncadas não encontrado');
  return q.replace('-- 02_ler_fila (W1):', '-- 02_ler_fila (W1 v14):').replace(ancora, () => CAMPOS_V14 + ancora)
    .replace(truncada, () => `from calendarios cross join voos.config_range cr where cr.id = 1
                    and n = cr.ida_ate - cr.ida_de + 1 + case when rota = 'GRU→FCO' then 0 else cr.noites_max - cr.noites_min end`);
}

const SQL_GRAVAR_CAMBIO = `-- 08c_gravar_cambio (W1 v14): grava a PTAX do dia (parâmetro único, jsonb) e completa as ofertas do dia sem câmbio.
with novos as (
  insert into voos.cambio_diario (dia, moeda, cotacao_venda, boletim_de)
  select dia, moeda, cotacao_venda, boletim_de
  from jsonb_to_recordset(coalesce($1::jsonb, '[]'::jsonb)) as r(dia date, moeda text, cotacao_venda numeric, boletim_de date)
  on conflict (dia, moeda) do nothing
  returning dia, moeda, cotacao_venda, boletim_de
),
-- o CTE não enxerga o que o próprio comando inseriu: junta o que já estava na tabela com o que acabou de entrar
todas as (
  select dia, moeda, cotacao_venda, boletim_de from voos.cambio_diario
  union all
  select dia, moeda, cotacao_venda, boletim_de from novos
),
hoje as (
  select c.dia, max(c.cotacao_venda) filter (where c.moeda = 'USD') as usd, max(c.cotacao_venda) filter (where c.moeda = 'EUR') as eur,
         bool_or(c.boletim_de <> c.dia) as anterior
  from todas c where c.dia = (now() at time zone 'America/Sao_Paulo')::date group by c.dia
),
completadas as (
  update voos.ofertas o set usd_brl = h.usd, eur_brl = h.eur, cambio_status = case when h.anterior then 'boletim_anterior' else 'ok' end
  from hoje h
  where o.cambio_status = 'pendente' and h.usd is not null and h.eur is not null
    and (o.coletado_em at time zone 'America/Sao_Paulo')::date = h.dia
  returning o.id
)
select (select count(*) from novos)::int as cambio_gravado, (select count(*) from completadas)::int as ofertas_completadas;`;

const SQL_ANCORAS = `-- 11e_sincronizar_ancoras (W1 v14): as âncoras fixas seguem o período de voos.config_range (início, meio e fim × duração
-- principal). O histórico das fixas conta desde a primeira coleta (voos.serie_do_periodo); o "desde" delas é só registro.
-- âncora fora do range sai, e no domingo às 07:00 uma data do mapa de calor pelo menos X% abaixo da âncora vira
-- âncora promovida, com histórico do zero. Parâmetros: [fração (0,10), máximo de promovidas (2)].
with r as (select * from voos.config_range where id = 1),
desejadas as (
  select a.rota, a.data_ida, a.noites
  from r cross join lateral voos.ancoras_do_periodo(r.ida_de, r.ida_ate, r.dias_principal) a where a.desde is null
),
desativadas as (
  update voos.ancoras a set ativa = false
  where a.ativa and (
    (a.tipo = 'fixa' and not exists (select 1 from desejadas x where x.rota = a.rota and x.data_ida = a.data_ida and x.noites = a.noites))
    or (a.tipo = 'promovida' and exists (select 1 from r where a.data_ida not between r.ida_de and r.ida_ate or a.noites not between r.noites_min and r.noites_max)))
  returning a.id
),
novas as (
  insert into voos.ancoras (rota, data_ida, noites, tipo, desde, motivo)
  select x.rota, x.data_ida, x.noites, 'fixa',
         coalesce((select min(h.desde) from voos.ancoras h where h.rota = x.rota and h.data_ida = x.data_ida and h.noites = x.noites),
                  (now() at time zone 'America/Sao_Paulo')::date),
         'âncora do range'
  from desejadas x
  where not exists (select 1 from voos.ancoras a where a.ativa and a.rota = x.rota and a.data_ida = x.data_ida and a.noites = x.noites)
  on conflict do nothing
  returning id
),
promovidas as (
  insert into voos.ancoras (rota, data_ida, noites, tipo, desde, motivo)
  select m.rota, m.data_ida, m.noites, 'promovida', (now() at time zone 'America/Sao_Paulo')::date,
         'mapa de calor ' || round(100 * (1 - m.preco_total / ref.p)) || '% abaixo da âncora; histórico começa do zero'
  from voos.v_mapa_calor m cross join r
  cross join lateral (
    select min(o.preco_total) as p from voos.ofertas o
    join voos.ancoras a on a.ativa and a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
    where o.valido and o.perna = 'rt' and o.rota = m.rota and o.coletado_em >= now() - interval '7 days') ref
  where extract(dow from now() at time zone 'America/Sao_Paulo') = 0
    and extract(hour from now() at time zone 'America/Sao_Paulo') = 7
    and not m.eh_ancora and m.data_ida between r.ida_de and r.ida_ate and m.noites between r.noites_min and r.noites_max
    and ref.p is not null and m.preco_total <= ref.p * (1 - $1::numeric)
  order by m.preco_total
  limit greatest(0, $2::int - (select count(*) from voos.ancoras where ativa and tipo = 'promovida'))
  on conflict do nothing
  returning id
)
select (select count(*) from desativadas)::int as desativadas, (select count(*) from novas)::int as novas,
       (select count(*) from promovidas)::int as promovidas;`;

const SQL_VARIACAO = `-- 11d_ler_variacao (W1 v14): melhor preço de cada rota nas âncoras, últimas 24 h contra as 24 h anteriores.
select coalesce((select jsonb_object_agg(rota, jsonb_build_object('melhor_24h', melhor_24h, 'melhor_24h_antes', melhor_24h_antes,
         'variacao_pct', variacao_pct)) from voos.v_variacao_24h), '{}'::jsonb) as variacao;`;

// ------------------------------------------------------------------ nós
for (const nome of Object.keys(MODULOS)) {
  const n = acha(nome);
  if (n) n.parameters.jsCode = codigo(nome);
}
acha('02_ler_fila').parameters.query = lerFilaV14(acha('02_ler_fila').parameters.query);
acha('02f_ler_fila_de_novo').parameters.query = lerFilaV14(acha('02f_ler_fila_de_novo').parameters.query);

const pos = (nome) => acha(nome).position;
const [jx, jy] = pos('07_juntar');
const novoCode = (nome, x, y) => nos.push({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.code', typeVersion: 2, position: [x, y], parameters: { mode: 'runOnceForAllItems', jsCode: codigo(nome) } });
const novoPg = (nome, x, y, query, repl, extra) => nos.push(Object.assign({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [x, y],
  parameters: { resource: 'database', operation: 'executeQuery', query, options: repl ? { queryReplacement: repl } : {} }, credentials: CRED_PG }, extra || {}));

novoCode('07b_pedidos_ptax', jx + 220, jy);
nos.push({ id: uuid('07c_tem_ptax'), name: '07c_tem_ptax', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: [jx + 440, jy], parameters: {
  conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id: uuid('07c_tem_ptax/cond'), leftValue: '={{ $json.sem_ptax !== true }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
    combinator: 'and' }, options: {} } });
nos.push({ id: uuid('07d_buscar_ptax'), name: '07d_buscar_ptax', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.4, position: [jx + 660, jy], parameters: {
  url: '={{ $json.url }}', sendQuery: true, specifyQuery: 'json', jsonQuery: '={{ JSON.stringify($json.query) }}',
  options: { timeout: 30000, batching: { batch: { batchSize: 1 } } } }, onError: 'continueRegularOutput', retryOnFail: true, maxTries: 2, waitBetweenTries: 3000 });
novoCode('07e_normalizar_ptax', jx + 880, jy);
novoCode('07f_lote_final', jx + 1100, jy);

const [bx, by] = pos('08b_ligar_ofertas');
novoPg('08c_gravar_cambio', bx + 110, by + 200, SQL_GRAVAR_CAMBIO, "={{ [ JSON.stringify($('07f_lote_final').first().json.cambio || []) ] }}", { alwaysOutputData: true, executeOnce: true });
acha('09_gravar_ofertas').parameters.options.queryReplacement = "={{ [ JSON.stringify($('08b_ligar_ofertas').first().json.ofertas) ] }}";
acha('09_gravar_ofertas').executeOnce = true;

const [ax, ay] = pos('12_ha_alerta_imediato');
novoPg('11e_sincronizar_ancoras', ax - 440, ay - 160, SQL_ANCORAS,
  "={{ [ $('00_config').first().json.promover_se_mais_barato_pct, $('00_config').first().json.max_ancoras_promovidas ] }}", { alwaysOutputData: true, executeOnce: true });
novoPg('11d_ler_variacao', ax - 220, ay - 160, SQL_VARIACAO, null, { alwaysOutputData: true, executeOnce: true });

// ------------------------------------------------------------------ conexões
const lig = wf.connections;
const desliga = (de, para) => { for (const s of (lig[de] || { main: [] }).main) { const i = s.findIndex((c) => c.node === para); if (i >= 0) s.splice(i, 1); } };
function liga(de, para, saida) {
  const s = saida || 0;
  lig[de] = lig[de] || { main: [] };
  while (lig[de].main.length <= s) lig[de].main.push([]);
  lig[de].main[s].push({ node: para, type: 'main', index: 0 });
}
desliga('07_juntar', '08_gravar_buscas');
liga('07_juntar', '07b_pedidos_ptax');
liga('07b_pedidos_ptax', '07c_tem_ptax');
liga('07c_tem_ptax', '07d_buscar_ptax', 0);
liga('07c_tem_ptax', '07f_lote_final', 1);
liga('07d_buscar_ptax', '07e_normalizar_ptax');
liga('07e_normalizar_ptax', '07f_lote_final');
liga('07f_lote_final', '08_gravar_buscas');
desliga('08b_ligar_ofertas', '09_gravar_ofertas');
liga('08b_ligar_ofertas', '08c_gravar_cambio');
liga('08c_gravar_cambio', '09_gravar_ofertas');
// troca no mesmo lugar (o 12 era o primeiro da lista, antes do 11b): o 11e entra onde estava o 12
for (const c of lig['11_gravar_2_bilhetes'].main[0]) if (c.node === '12_ha_alerta_imediato') c.node = '11e_sincronizar_ancoras';
liga('11e_sincronizar_ancoras', '11d_ler_variacao');
liga('11d_ler_variacao', '12_ha_alerta_imediato');
// O 11b (SerpApi falhou) continua saindo do 11; com executionOrder v1 o ramo mais alto no canvas (11e, y menor) roda antes.

// ------------------------------------------------------------------ notas e descrição
const nota = (nome, texto) => { acha(nome).parameters.content = texto; };
nota('Titulo', `## Voos_Italia_Coleta (W1) · v14, viagem Itália Out/2027
Coletor de preços. Roda **de hora em hora** (\`0 * * * *\`, hora de São Paulo). Regras: \`projeto-italia/PLANO-V14.md\` (14/12/2026).

- **SerpApi** 6 vezes por dia: calendário das âncoras à 00:00, outra duração do período à 01:00 (dia ímpar), o detalhe de 4 das 6 rotas (em rodízio) na âncora do dia das 02:00 às 05:00 (chegada e volta por cidades diferentes em \`type=3\`) e, em dia par, o mesmo calendário das 00:00 às 09:00, 15:00 ou 21:00, para medir a hora da compra. Domingo: a duração principal e até 3 outras, a mais antiga primeiro. **Aviasales** em todas as horas. **PTAX** do Banco Central uma vez por dia.
- Grava **toda** busca em \`voos.buscas\` (inclusive as que falharam) e as ofertas em \`voos.ofertas\`, com carimbo, aeroportos exatos e câmbio.
- Alerta imediato só em dois casos: 🟢 de uma confirmação feita na tela de pagamento, ou queda de 10% em 24h na melhor rota. Avisa quem opera quando uma fonte chega a 80% da cota ou falha 3 coletas seguidas.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4).

**Nunca executar à mão:** cada execução gasta cota da SerpApi. Nenhum telefone, chave ou token neste workflow.
Os Code nodes são cópias dos arquivos de \`workflows/src/\` e \`workflows/src/v14/\` (eurotrip).`);
nota('Etapa 1', `### 1 · Hora, configuração, banco e cota
**01** dispara no minuto 0. **00** guarda os números de regra (\`config.js\` + \`v14/config_extra.js\` + \`v14/config_dias.js\`). **02** lê do banco, numa consulta só, o que o planejamento precisa, inclusive o período salvo (\`voos.config_range\`), o último calendário de cada duração, as âncoras, a cota de cada fonte e as confirmações da última hora. **02a/02b** leem a cota da SerpApi (só os números). **03** decide a busca desta hora pelo plano das âncoras, as chamadas do Aviasales e se falta a PTAX do dia.

**Se falhar:** banco fora → espera 20 s (**02e**) e tenta de novo (**02f**); fora de novo → **02g** para com erro e o W4 avisa.`);
nota('Etapa 3', `### 3 · Aviasales, junção e câmbio (todas as horas)
**05f/05g/05b/06b** como antes (6 chamadas por aeroporto, preço dobrado) e, 2 vezes por dia, 5 chamadas do mês seguinte quando o período tem volta nele. **07** junta as fontes e marca o dado sujo. **07b..07e** buscam a PTAX do dia no Banco Central (USD e EUR, só quando o dia ainda não tem câmbio) e viram linhas da fonte \`bcb_ptax\`. **07f** fecha o lote da hora.`);
nota('Etapa 4', `### 4 · Gravação
**08** grava todas as buscas da hora. **08b** liga cada oferta à sua busca. **08c** grava o câmbio e completa as ofertas do dia que estavam sem. **09** grava as ofertas (um gatilho no banco completa fonte, aeroportos e câmbio). **10/11** montam e gravam as ofertas de 2 bilhetes nas durações do período salvo.`);
nota('Etapa 5', `### 5 · Âncoras, alerta imediato e avisos
**11e** mantém as âncoras de acordo com o período salvo e, no domingo às 07:00, promove uma data muito mais barata do mapa de calor. **11d** lê a variação de 24h nas âncoras. **12** decide: 🟢 só de confirmação na tela de pagamento (veredito v14, com fase de observação até 31/03/2027) e queda de 10% em 24h; mais os avisos de cota e de fonte falhando. **13** aplica 1 alerta por rota por dia. **14/14b/14c/15** enviam pela Evolution.

Embaixo: **11b** confere se a SerpApi falhou nesta hora; se sim, **11c** para com erro e o W4 avisa.`);
wf.description = 'Coletor da viagem Itália Out/2027 (regras v14): de hora em hora, SerpApi nas âncoras 6 vezes por dia, Aviasales em todas as horas e PTAX uma vez por dia; grava em voos.* com carimbo, aeroportos e câmbio; alerta 🟢 confirmado ou queda de 10% em 24h.';

// ------------------------------------------------------------------ conferências antes de gravar
const texto = JSON.stringify(wf);
if (/[0-9]{11,}/.test(texto.replace(/"id":"[^"]+"/g, ''))) throw new Error('sequência de 11+ dígitos no JSON: parece telefone');
for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
  if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa ou & (o n8n faz replace do JavaScript)');
}
const nomes = new Set(nos.map((n) => n.name));
for (const [de, v] of Object.entries(lig)) for (const s of v.main) for (const c of s) {
  if (!nomes.has(de) || !nomes.has(c.node)) throw new Error('conexão com nó que não existe: ' + de + ' → ' + c.node);
}

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes');
}
module.exports = { wf, MODULOS, codigo, PROPRIO };
