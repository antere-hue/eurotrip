// v14/test_w1.js — roda os Code nodes do W1 v14 (workflows/Voos_Italia_Coleta.json) com banco e APIs simulados.
// Uso: node workflows/src/v14/test_w1.js (sem rede, sem banco). Termina com saída 0 se tudo passar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const W1 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'Voos_Italia_Coleta.json'), 'utf8'));
const FIX = path.join(RAIZ, 'fixtures', 'sinteticas');
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const no = (nome) => { const n = W1.nodes.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };

const T = [];
const teste = (n, f) => T.push([n, f]);

function rodar(nome, s, entrada, sd) {
  const ref = (n) => {
    if (!(n in s)) return { isExecuted: false, all() { throw new Error('nó não executado: ' + n); }, first() { throw new Error('nó não executado: ' + n); } };
    return { isExecuted: true, all: () => s[n], first: () => s[n][0] };
  };
  const inp = entrada || [];
  const fn = new Function('$', '$input', '$getWorkflowStaticData', no(nome).parameters.jsCode);
  s[nome] = fn(ref, { all: () => inp, first: () => inp[0] }, () => sd || {});
  return s[nome];
}
const j0 = (its) => its[0].json;

const RANGE = { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15, dias_principal: 10 };
const EST = { 'GRU⇄FCO': { mediana: 10812, p25: 10376, minimo: 10273, menor_ja_visto: 10273, dias_historico_valido: 20 } };
const COTA_FONTES = {
  serpapi: { usadas: 100, travado: false, aviso_80: false, teto: 225, limite: 250 },
  travelpayouts: { usadas: 120, travado: false, aviso_80: false, teto: 6000, limite: 6000 },
  bcb: { usadas: 10, travado: false, aviso_80: false, teto: 200, limite: 200 },
};
// O banco entrega cada confirmação com a estatística da própria duração (13.4); aqui ela vem do campo estatisticas.
function fila(data, hora, dow, extra) {
  const f = filaCrua(data, hora, dow, extra);
  f.confirmacoes_novas = f.confirmacoes_novas.map((c) => Object.assign({ estatistica: f.estatisticas[c.rota] || null }, c));
  delete f.estatisticas;
  return f;
}
function filaCrua(data, hora, dow, extra) {
  return Object.assign({ data, hora, dow, agora: data + 'T' + String(hora).padStart(2, '0') + ':00:30-03:00', cota_propria: 40,
    dias_historico_rt: 20, min_hist_anterior_rt: null, historico: { 'GRU⇄FCO': 20 }, referencias: [], min_valido: {},
    calendario_00h: [], unicos_hoje: [], campea_dia: null, alvo_manha: null, fila_detalhe: [], pernas: [], pernas_truncadas: {},
    range: RANGE, promovidas: [], ultimos_calendarios: {}, cota_fontes: COTA_FONTES, tem_cambio_hoje: false, falhas_seguidas: {}, estatisticas: EST,
    confirmacoes_novas: [], detalhes_recentes: [] }, extra || {});
}
const CONTA = { total_searches_left: 150, this_month_usage: 100, plan_renewal_date: '2027-01-05' };
const PTAX = (moeda, dia, valor) => ({ value: [
  { cotacaoCompra: valor - 0.01, cotacaoVenda: valor - 0.05, dataHoraCotacao: dia + ' 10:08:00.000', tipoBoletim: 'Abertura' },
  { cotacaoCompra: valor - 0.01, cotacaoVenda: valor, dataHoraCotacao: dia + ' 13:09:00.000', tipoBoletim: 'Fechamento' }] });
const avPorPedido = (ped) => (ped.ida_e_volta ? fixture('aviasales_prices_for_dates.json') : { success: true, currency: 'brl', data: [] });

// Uma hora do W1 v14, do 00 ao 12. r: { serpapi, aviasales(pedido), ptax(pedido), variacao }
function hora(f, r, o) {
  o = o || {};
  const s = {};
  rodar('00_config', s, []);
  if (o.cfg) s['00_config'] = [{ json: Object.assign({}, j0(s['00_config']), o.cfg) }];
  s['02_ler_fila'] = [{ json: f }];
  s['02a_ler_conta_serpapi'] = [{ json: CONTA }];
  rodar('02b_extrair_conta', s, s['02a_ler_conta_serpapi']);
  rodar('03_planejar_slot', s, s['02b_extrair_conta']);
  const p = j0(s['03_planejar_slot']);
  if (p.tem_serpapi) {
    s['05a_buscar_serpapi'] = [{ json: r.serpapi }];
    rodar('05c_conferir_serpapi', s, s['05a_buscar_serpapi']);
    if (j0(s['05c_conferir_serpapi']).tentar_de_novo) s['05e_buscar_serpapi_retry'] = [{ json: r.serpapi }];
    rodar('06a_normalizar_serpapi', s, []);
  }
  rodar('05f_pedidos_aviasales', s, []);
  if (!s['05f_pedidos_aviasales'][0].json.sem_aviasales) {
    s['05b_buscar_aviasales'] = s['05f_pedidos_aviasales'].map((it, i) => ({ json: (r.aviasales || avPorPedido)(it.json.pedido), pairedItem: { item: i } }));
    rodar('06b_normalizar_aviasales', s, s['05b_buscar_aviasales']);
  }
  rodar('07_juntar', s, []);
  rodar('07b_pedidos_ptax', s, []);
  if (!s['07b_pedidos_ptax'][0].json.sem_ptax) {
    s['07d_buscar_ptax'] = s['07b_pedidos_ptax'].map((it, i) => ({ json: r.ptax(it.json), pairedItem: { item: i } }));
    rodar('07e_normalizar_ptax', s, s['07d_buscar_ptax']);
  }
  rodar('07f_lote_final', s, []);
  const lote = j0(s['07f_lote_final']).buscas;
  s['08_gravar_buscas'] = lote.map((b) => ({ json: { k: b.k, id: String(1000 + b.k) } }));
  rodar('08b_ligar_ofertas', s, s['08_gravar_buscas']);
  s['09_gravar_ofertas'] = [{ json: {} }];
  rodar('10_montar_2_bilhetes', s, s['09_gravar_ofertas']);
  s['11_gravar_2_bilhetes'] = [{ json: {} }];
  s['11e_sincronizar_ancoras'] = [{ json: { saiu_range: 0, novas: 0, promovidas: 0 } }];
  s['11d_ler_variacao'] = [{ json: { variacao: r.variacao || {} } }];
  rodar('12_ha_alerta_imediato', s, s['11d_ler_variacao']);
  const sd = o.staticData || {};
  const m13 = rodar('13_limite_1_por_rota_dia', s, s['12_ha_alerta_imediato'], sd);
  if (m13.length) {
    s['14_ler_destinatarios'] = [{ json: { nome: 'Pessoa A', numero: 'NUMERO-FALSO-A', recebe_resumo: true, recebe_alerta: true, recebe_operacional: true, ativo: true } }];
    rodar('14b_montar_envios', s, s['14_ler_destinatarios']);
  }
  return { s, p, a12: j0(s['12_ha_alerta_imediato']), lote: j0(s['07f_lote_final']) };
}
const CONF = (x) => Object.assign({ id: 1, oferta_id: null, rota: 'GRU⇄FCO', data_ida: '2027-10-11', data_volta: '2027-10-21',
  aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_origem: 'FCO', aeroporto_volta_destino: 'GRU',
  bilhetes: 1, retorno_separado: false, conexao_separada_min: null, passageiros: 2, inclui_taxas: true, bagagem_23kg_pp: true,
  preco_total: 9900, onde: 'Companhia Ficticia A', coletado_em: '2027-04-10T06:40:00-03:00', registrado_em: '2027-04-10T06:45:00-03:00' }, x);

// ------------------------------------------------------------------ plano, câmbio e lote

teste('00h de segunda: calendário SerpApi + Aviasales + PTAX; as buscas da PTAX entram no fim do lote, com k depois das outras', () => {
  const h = hora(fila('2026-12-14', 0, 1), { serpapi: fixture('google_flights_calendar_type1.json'), ptax: (q) => PTAX(q.moeda, '2026-12-11', q.moeda === 'USD' ? 5.41 : 6.32) });
  assert.strictEqual(h.p.tem_serpapi, true);
  const nOutras = j0(h.s['07_juntar']).buscas.length;
  const ptax = h.lote.buscas.filter((b) => b.fonte === 'bcb_ptax');
  assert.strictEqual(ptax.length, 2);
  assert.deepStrictEqual(ptax.map((b) => [b.modo, b.perna, b.status, b.k]), [['cambio', 'na', 'ok', nOutras], ['cambio', 'na', 'ok', nOutras + 1]]);
  assert.deepStrictEqual(h.lote.cambio.map((c) => [c.moeda, c.cotacao_venda, c.boletim_de, c.status]),
    [['USD', 5.41, '2026-12-11', 'boletim_anterior'], ['EUR', 6.32, '2026-12-11', 'boletim_anterior']]);
  // as ofertas do 07 continuam ligadas às buscas certas (o k delas não mudou)
  const ofs = j0(h.s['08b_ligar_ofertas']).ofertas;
  assert.ok(ofs.length > 0 && ofs.every((x) => Number(x.busca_id) >= 1000 && Number(x.busca_id) < 1000 + nOutras));
  assert.ok(no('08c_gravar_cambio').parameters.options.queryReplacement.includes("$('07f_lote_final')"));
});

teste('câmbio do dia já gravado: nenhuma chamada à PTAX e o lote final é o do 07', () => {
  const h = hora(fila('2026-12-14', 5, 1, { tem_cambio_hoje: true }), {});
  assert.strictEqual(j0(h.s['07b_pedidos_ptax']).sem_ptax, true);
  assert.strictEqual(h.s['07e_normalizar_ptax'], undefined);
  assert.deepStrictEqual(h.lote.buscas, j0(h.s['07_juntar']).buscas);
  assert.deepStrictEqual(h.lote.cambio, []);
});

teste('PTAX fora do ar: a busca fica gravada como erro, sem câmbio, e o resto da hora segue', () => {
  const h = hora(fila('2026-12-14', 5, 1), { ptax: () => ({ error: { message: 'timeout' } }) });
  assert.deepStrictEqual(h.lote.buscas.filter((b) => b.fonte === 'bcb_ptax').map((b) => b.status), ['erro', 'erro']);
  assert.deepStrictEqual(h.lote.cambio, []);
  assert.ok(Array.isArray(h.a12.alertas));
});

teste('seis buscas SerpApi de voo no dia, todas até 05h, nenhuma fora do período salvo (01–21/10, 9–15 dias)', () => {
  let n = 0;
  for (let hr = 0; hr < 24; hr++) {
    const f = fila('2026-12-14', hr, 1, { tem_cambio_hoje: true,
      calendario_00h: [{ rota: 'GRU⇄FCO', data_ida: '2027-10-11', noites: 10, preco_total: 10500, valido: true }] });
    const h = hora(f, { serpapi: fixture('google_flights_type1.json') });
    if (!h.p.tem_serpapi) continue;
    n++;
    assert.ok(hr <= 5, 'busca SerpApi às ' + hr + 'h');
    const sp = h.p.plano.serpapi;
    const datas = JSON.stringify(sp);
    for (const d of datas.match(/2027-\d\d-\d\d/g) || []) assert.ok(d >= '2027-10-01' && d <= '2027-11-05', 'data fora do range: ' + d);
  }
  assert.strictEqual(n, 6, n + ' buscas SerpApi no dia');
});

// ------------------------------------------------------------------ duração flexível (seção 13)

teste('39: período com volta em novembro pede novembro ao Aviasales 2 vezes por dia; sem volta em novembro, nenhuma', () => {
  const pedidos = (range) => {
    let total = 0, nov = 0;
    for (let hr = 0; hr < 24; hr++) {
      const h = hora(fila('2026-12-14', hr, 1, { tem_cambio_hoje: true, range }), { serpapi: fixture('google_flights_calendar_type1.json') });
      const qs = h.s['05f_pedidos_aviasales'].map((x) => x.json.query);
      total += qs.length;
      nov += qs.filter((q) => q.departure_at === '2027-11' || q.return_at === '2027-11').length;
      if (qs.length > 6) assert.deepStrictEqual(qs.slice(6).map((q) => [q.origin, q.destination, q.departure_at, q.return_at || null]),
        [['GRU', 'FCO', '2027-10', '2027-11'], ['FCO', 'GRU', '2027-11', null], ['NAP', 'GRU', '2027-11', null], ['BRI', 'GRU', '2027-11', null], ['BDS', 'GRU', '2027-11', null]]);
    }
    return [total, nov];
  };
  assert.deepStrictEqual(pedidos(RANGE), [154, 10]);
  assert.ok(154 * 31 < 0.8 * 6000, 'passa do aviso interno do Aviasales');
  assert.deepStrictEqual(pedidos(Object.assign({}, RANGE, { noites_max: 10 })), [144, 0]);
});

teste('33: oferta de 18 dias com 9 a 15 salvo é gravada como válida; de 31 dias, não', () => {
  const av = (ped) => (ped.ida_e_volta && !ped.return_at ? { success: true, currency: 'brl', data: [18, 31].map((n) => ({ origin_airport: 'GRU', destination_airport: 'FCO',
    departure_at: '2027-10-05T20:00:00-03:00', return_at: new Date(Date.parse('2027-10-05') + n * 86400000).toISOString(), price: 5600, airline: 'XX', transfers: 1, return_transfers: 1 })) }
    : { success: true, currency: 'brl', data: [] });
  const h = hora(fila('2026-12-14', 9, 1, { tem_cambio_hoje: true }), { aviasales: av });
  assert.deepStrictEqual(j0(h.s['07_juntar']).ofertas.map((o) => [o.noites, o.valido, o.motivo_invalido]), [[18, true, null], [31, false, 'noites_fora_janela']]);
});

teste('13.3: a soma de 2 bilhetes cobre todas as durações do período salvo, e só elas', () => {
  const perna = (rota, pe, d) => ({ busca_id: 1, buscado_em: '2026-12-14T04:00:00Z', rota, perna: pe, data_ida: d, preco_total: 5000, valido: true, confirmada: false, escalas: 1 });
  const dia = (n) => new Date(Date.parse('2027-10-05') + n * 86400000).toISOString().slice(0, 10);
  const pernas = [perna('GRU→FCO', 'ida', '2027-10-05')];
  for (let n = 3; n <= 30; n++) pernas.push(perna('NAP→GRU', 'volta', dia(n)));
  const noites = (range) => j0(hora(fila('2026-12-14', 9, 1, { tem_cambio_hoje: true, pernas, range }), {}).s['10_montar_2_bilhetes']).ofertas;
  const a = noites({ ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 12, noites_max: 14, dias_principal: 13 });
  assert.deepStrictEqual(a.map((o) => o.noites), [12, 13, 14]);
  const b = noites({ ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 5, noites_max: 20, dias_principal: 10 });
  assert.strictEqual(b.length, 16); assert.ok(b.every((o) => o.valido));
});

teste('01h de dia ímpar: a duração com o calendário mais antigo, e a perna truncada (domingo) volta em metades', () => {
  const u = { 9: '2026-12-10T09:00:00Z', 11: '2026-12-08T09:00:00Z', 12: '2026-12-09T09:00:00Z', 13: '2026-12-09T10:00:00Z', 14: '2026-12-09T11:00:00Z', 15: '2026-12-09T12:00:00Z' };
  const plano = (d, hr, dow, extra) => hora(fila(d, hr, dow, Object.assign({ tem_cambio_hoje: true, ultimos_calendarios: u }, extra)), { serpapi: fixture('google_flights_calendar_type1.json') }).p.plano.serpapi;
  const seis = ['2026-12-15', '2026-12-16'].map((d, i) => plano(d, 1, 2 + i)).find((x) => x && x.round_trip_days);
  assert.strictEqual(seis.round_trip_days, 11);
  const metades = [];
  for (let i = 0; i < 90; i++) {
    const d = new Date(Date.parse('2026-12-14') + i * 86400000).toISOString().slice(0, 10), dow = new Date(d + 'T12:00:00Z').getUTCDay();
    const x = dow ? null : plano(d, 5, dow, { pernas_truncadas: { 'FCO→GRU': true } });
    if (x && x.rota === 'FCO→GRU') metades.push(x.requisicao.date_range_start + ' ' + x.requisicao.date_range_end);
  }
  assert.deepStrictEqual(Array.from(new Set(metades)).sort(), ['2027-10-10 2027-10-22', '2027-10-23 2027-11-05']);
});

teste('seção 15: Milão num bilhete só, com chegada por MXP; termômetro numa hora do dia e nada à 01:00', () => {
  const plano = (d, hr) => hora(fila(d, hr, new Date(d).getUTCDay(), { tem_cambio_hoje: true }), { serpapi: fixture('google_flights_type3.json') }).p.plano;
  const semana = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].flatMap((d) => [2, 3, 4, 5].map((hr) => plano(d, hr).serpapi));
  for (const volta of ['NAP', 'FCO']) {
    const s = semana.find((x) => x && x.rota === 'GRU→MXP / ' + volta + '→GRU'), t = JSON.parse(s.requisicao.multi_city_json);
    assert.strictEqual(s.requisicao.type, '3'); assert.strictEqual(s.rota, 'GRU→MXP / ' + volta + '→GRU');
    assert.deepStrictEqual(t.map((x) => [x.departure_id, x.arrival_id]), [['GRU', 'MXP'], [volta, 'GRU']]);
  }
  const par = ['2026-12-15', '2026-12-16'].find((d) => Date.parse(d) / 86400000 % 2 === 0), dow = new Date(par).getUTCDay();
  const dia = Array.from({ length: 24 }, (_, hr) => [hr, hora(fila(par, hr, dow, { tem_cambio_hoje: true }), { serpapi: fixture('google_flights_calendar_type1.json') }).p.plano.serpapi]).filter((x) => x[1]);
  assert.strictEqual(dia.length, 6); assert.ok(!dia.some((x) => x[0] === 1 || x[0] === 6));
  assert.deepStrictEqual(dia[5][1].requisicao, dia[0][1].requisicao); assert.ok([9, 15, 21].includes(dia[5][0]));
});

// ------------------------------------------------------------------ alertas imediatos (item 7) e veredito (itens 1, 2, 3, 8)

teste('🟢 confirmado na fase de compra: alerta imediato com o texto do veredito', () => {
  const h = hora(fila('2027-04-10', 7, 6, { tem_cambio_hoje: true, confirmacoes_novas: [CONF({ preco_total: 9900 })],
    estatisticas: { 'GRU⇄FCO': { mediana: 10812, p25: 10376, minimo: 10273, menor_ja_visto: 10273, dias_historico_valido: 20 } } }), {});
  assert.deepStrictEqual(h.a12.alertas.map((a) => [a.rota, a.cor, a.preco_total]), [['GRU⇄FCO', '🟢', 9900]]);
  assert.ok(/R\$ ?9\.900/.test(h.a12.alertas[0].texto), h.a12.alertas[0].texto);
  assert.strictEqual(h.s['13_limite_1_por_rota_dia'].length, 1);
});

teste('fase de observação: o mesmo preço confirmado não dá 🟢 (teto 🟡); R$ 7.400 confirmado dá', () => {
  const base = { tem_cambio_hoje: true, estatisticas: EST };
  const obs = hora(fila('2026-12-20', 7, 0, Object.assign({}, base, { confirmacoes_novas: [CONF({ preco_total: 9900, coletado_em: '2026-12-20T06:40:00-03:00' })] })), {});
  assert.deepStrictEqual(obs.a12.alertas, []);
  const barato = hora(fila('2026-12-20', 7, 0, Object.assign({}, base, { confirmacoes_novas: [CONF({ preco_total: 7400, coletado_em: '2026-12-20T06:40:00-03:00' })] })), {});
  assert.deepStrictEqual(barato.a12.alertas.map((a) => a.cor), ['🟢']);
});

teste('confirmação com mais de 6h ou histórico curto: sem 🟢 (aeroporto genérico o banco já recusa)', () => {
  const ctx = { tem_cambio_hoje: true, estatisticas: EST };
  const velha = hora(fila('2027-04-10', 7, 6, Object.assign({}, ctx, { confirmacoes_novas: [CONF({ coletado_em: '2027-04-09T22:00:00-03:00' })] })), {});
  assert.deepStrictEqual(velha.a12.alertas, []);
  const curto = hora(fila('2027-04-10', 7, 6, { tem_cambio_hoje: true, confirmacoes_novas: [CONF()],
    estatisticas: { 'GRU⇄FCO': Object.assign({}, EST['GRU⇄FCO'], { dias_historico_valido: 10 }) } }), {});
  assert.deepStrictEqual(curto.a12.alertas, []);
});

teste('bilhete separado na volta: 🟢 só com economia ≥ 15% sobre o melhor único e conexão ≥ 4h', () => {
  const unicos = [{ rota: 'GRU⇄FCO', perna: 'rt', data_ida: '2027-10-11', data_volta: '2027-10-21', noites: 10, bilhetes: 1, preco_total: 12000, valido: true }];
  const ctx = (c) => fila('2027-04-10', 7, 6, { tem_cambio_hoje: true, estatisticas: EST, unicos_hoje: unicos, confirmacoes_novas: [c] });
  const pouca = hora(ctx(CONF({ bilhetes: 2, retorno_separado: true, conexao_separada_min: 300, preco_total: 10300 })), {}); // 14%
  assert.deepStrictEqual(pouca.a12.alertas, []);
  const curta = hora(ctx(CONF({ bilhetes: 2, retorno_separado: true, conexao_separada_min: 180, preco_total: 9900 })), {});
  assert.deepStrictEqual(curta.a12.alertas, []);
  const ok = hora(ctx(CONF({ bilhetes: 2, retorno_separado: true, conexao_separada_min: 300, preco_total: 9900 })), {}); // 17,5%
  assert.deepStrictEqual(ok.a12.alertas.map((a) => a.cor), ['🟢']);
  assert.ok(/separad/i.test(ok.a12.alertas[0].texto), 'o alerta não avisa do bilhete separado');
});

teste('queda ≥ 10% em 24h na melhor rota: alerta 📉; 9% não alerta', () => {
  const f = fila('2026-12-20', 9, 0, { tem_cambio_hoje: true });
  const cai = hora(f, { variacao: { 'GRU⇄FCO': { melhor_24h: 9700, melhor_24h_antes: 10800, variacao_pct: -0.1019 }, 'GRU⇄NAP': { melhor_24h: 12300, melhor_24h_antes: 12400, variacao_pct: -0.008 } } });
  assert.deepStrictEqual(cai.a12.alertas.map((a) => [a.rota, a.cor, a.preco_total]), [['GRU⇄FCO', '📉', 9700]]);
  const pouco = hora(f, { variacao: { 'GRU⇄FCO': { melhor_24h: 9830, melhor_24h_antes: 10800, variacao_pct: -0.0898 } } });
  assert.deepStrictEqual(pouco.a12.alertas, []);
});

// ------------------------------------------------------------------ fontes (item 5)

teste('Aviasales cruza 80% da cota nesta hora: aviso operacional', () => {
  const quase = Object.assign({}, COTA_FONTES, { travelpayouts: { usadas: 4799, travado: false, aviso_80: false, teto: 6000, limite: 6000 } });
  const h = hora(fila('2026-12-14', 5, 1, { tem_cambio_hoje: true, cota_fontes: quase }), {});
  assert.ok(h.a12.avisos_cota.some((t) => /Cota Aviasales/.test(t) && /80%/.test(t)), JSON.stringify(h.a12.avisos_cota));
});

teste('terceira coleta seguida com erro numa fonte: aviso e a fonte sai como desatualizada; a segunda não avisa', () => {
  const erro = () => ({ error: { message: 'timeout' } });
  const f2 = fila('2026-12-14', 5, 1, { tem_cambio_hoje: true, falhas_seguidas: { aviasales_dates: 2 } });
  const tres = hora(f2, { aviasales: erro });
  assert.deepStrictEqual(tres.a12.fontes_desatualizadas, ['aviasales_dates']);
  assert.ok(tres.a12.avisos_cota.some((t) => /aviasales_dates\* falhou 3 coletas seguidas/.test(t)));
  const duas = hora(fila('2026-12-14', 5, 1, { tem_cambio_hoje: true, falhas_seguidas: { aviasales_dates: 1 } }), { aviasales: erro });
  assert.deepStrictEqual(duas.a12.fontes_desatualizadas, []);
  const voltou = hora(f2, {});
  assert.deepStrictEqual(voltou.a12.fontes_desatualizadas, []);
});

// ------------------------------------------------------------------ estrutura

teste('estrutura: 47 nós, conexões válidas, nenhum número de telefone, nenhum $\' nas consultas, settings da v13', () => {
  assert.strictEqual(W1.nodes.length, 47);
  const nomes = new Set(W1.nodes.map((n) => n.name));
  for (const [de, c] of Object.entries(W1.connections)) {
    assert.ok(nomes.has(de), 'conexão de nó inexistente: ' + de);
    for (const saida of c.main) for (const l of saida || []) assert.ok(nomes.has(l.node), 'conexão para nó inexistente: ' + l.node);
  }
  const txt = JSON.stringify(W1);
  assert.ok(!/\d{11,}/.test(txt.replace(/"id":"[^"]*"/g, '')), 'sequência de 11+ dígitos no JSON');
  for (const n of W1.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) assert.ok(!/\$['&`]/.test(n.parameters.query), n.name + ' tem $\' ou $& ou $`');
  assert.strictEqual(W1.settings.errorWorkflow, 'FMJxBOdhzPi7e74h');
  assert.strictEqual(W1.settings.availableInMCP, false);
  const ligados = (de) => (W1.connections[de].main[0] || []).map((l) => l.node);
  assert.deepStrictEqual(ligados('08b_ligar_ofertas'), ['08c_gravar_cambio']);
  assert.deepStrictEqual(ligados('08c_gravar_cambio'), ['09_gravar_ofertas']);
});

let falhas = 0;
for (const [n, f] of T) {
  try { f(); console.log('ok   ' + n); } catch (e) { falhas++; console.log('FALHA ' + n + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); }
}
console.log('\n' + (T.length - falhas) + '/' + T.length + ' testes do W1 v14 passaram');
process.exit(falhas ? 1 : 0);
