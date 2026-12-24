// v14/test.js — testes das regras de 14/12/2026. Uso: node workflows/src/v14/test.js (sem rede, sem banco).
const assert = require('assert');
const path = require('path');
const CFG = require(path.join(__dirname, 'config.js'));
const V = require(path.join(__dirname, 'veredito.js'));
const Fontes = require(path.join(__dirname, 'fontes.js'));
const Ad = require(path.join(__dirname, 'adaptadores.js'));
const Cambio = require(path.join(__dirname, 'cambio.js'));
const Anc = require(path.join(__dirname, 'ancoras.js'));
const Al = require(path.join(__dirname, 'alertas.js'));
const Rot = require(path.join(__dirname, 'roteiros.js'));
const PA = require(path.join(__dirname, 'painel_acesso.js'));
const PV = require(path.join(__dirname, 'painel_v14.js'));

const T = [];
const teste = (n, f) => T.push([n, f]);

// histórico: 20 dias, mínimos diários de 9.000 a 10.900 (mediana 9.950, P25 9.475)
const HOJE_COMPRA = '2027-04-10', AGORA_COMPRA = '2027-04-10T08:00:00-03:00';
const HOJE_OBS = '2026-12-20', AGORA_OBS = '2026-12-20T08:00:00-03:00';
function serie(hoje, n) { const s = []; for (let i = 1; i <= n; i++) s.push({ dia: new Date(Date.parse(hoje) - i * 86400000).toISOString().slice(0, 10), preco_min: 9000 + (i - 1) * 100 }); return s; }
const checkout = { tipo: 'checkout', passageiros: 2, inclui_taxas: true, bagagem_23kg_pp: true };
function of(x) {
  return Object.assign({ rota: 'GRU⇄FCO', perna: 'rt', valido: true, bilhetes: 1, preco_total: 9300, escalas: 1, duracao_min: 900,
    aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_origem: 'FCO', aeroporto_volta_destino: 'GRU',
    coletado_em: '2027-04-10T06:30:00-03:00', confirmacao: checkout, data_ida: '2027-10-11', data_volta: '2027-10-21' }, x);
}
const estC = V.estatisticas(serie(HOJE_COMPRA, 20), HOJE_COMPRA);
const ctxC = { agora: AGORA_COMPRA, hoje: HOJE_COMPRA };

teste('estatística: mediana e P25 como percentile_cont, hoje fora', () => {
  assert.strictEqual(estC.mediana, 9950); assert.strictEqual(estC.p25, 9475); assert.strictEqual(estC.minimo, 9000);
  assert.strictEqual(estC.dias_historico_valido, 20);
  const comHoje = V.estatisticas(serie(HOJE_COMPRA, 3).concat([{ dia: HOJE_COMPRA, preco_min: 1 }]), HOJE_COMPRA);
  assert.strictEqual(comHoje.minimo, 9000);
});
teste('item 1: 🟢 com todas as condições (fase compra)', () => {
  const r = V.avaliar(of(), estC, ctxC, CFG); assert.strictEqual(r.cor, '🟢', JSON.stringify(r));
});
teste('item 1: 🔴 acima da mediana, 🔴 acima do teto', () => {
  assert.strictEqual(V.avaliar(of({ preco_total: 9951 }), estC, ctxC, CFG).cor, '🔴');
  assert.strictEqual(V.avaliar(of({ preco_total: 10001 }), null, ctxC, CFG).cor, '🔴');
});
teste('item 1: entre P25 e mediana é 🟡 com o motivo', () => {
  const r = V.avaliar(of({ preco_total: 9600 }), estC, ctxC, CFG);
  assert.strictEqual(r.cor, '🟡'); assert.ok(r.motivos.some((m) => m.startsWith('acima do percentil 25')));
});
teste('item 1: 13 dias de histórico é 🟡', () => {
  const r = V.avaliar(of({ preco_total: 8000 }), V.estatisticas(serie(HOJE_COMPRA, 13), HOJE_COMPRA), ctxC, CFG);
  assert.strictEqual(r.cor, '🟡'); assert.ok(r.motivos.includes('histórico insuficiente (13 de 14 dias)'));
});
teste('item 2: vitrine e detalhe nunca dão 🟢; checkout sem bagagem ou com 1 passageiro também não', () => {
  for (const c of [{ tipo: 'vitrine' }, { tipo: 'detalhe' }, Object.assign({}, checkout, { bagagem_23kg_pp: false }), Object.assign({}, checkout, { passageiros: 1 }), Object.assign({}, checkout, { inclui_taxas: false })]) {
    const r = V.avaliar(of({ confirmacao: c }), estC, ctxC, CFG);
    assert.strictEqual(r.cor, '🟡'); assert.strictEqual(r.motivos[0], 'preço não confirmado (falta simular a compra)');
  }
});
teste('item 2: "São Paulo" genérico (SAO) fica fora; VCP e CGH valem', () => {
  assert.deepStrictEqual(V.avaliar(of({ aeroporto_ida_origem: 'SAO' }), estC, ctxC, CFG).fora, ['aeroporto_fora_de_sp']);
  assert.deepStrictEqual(V.avaliar(of({ aeroporto_ida_origem: null }), estC, ctxC, CFG).fora, ['aeroporto_generico']);
  assert.deepStrictEqual(V.avaliar(of({ aeroporto_ida_origem: 'São Paulo' }), estC, ctxC, CFG).fora, ['aeroporto_generico']);
  assert.strictEqual(V.avaliar(of({ aeroporto_ida_origem: 'VCP' }), estC, ctxC, CFG).cor, '🟢');
});
teste('item 2: preço com mais de 6h vira só histórico', () => {
  const r = V.avaliar(of({ coletado_em: '2027-04-10T01:59:00-03:00' }), estC, ctxC, CFG);
  assert.strictEqual(r.cor, null); assert.strictEqual(r.so_historico, true);
  assert.strictEqual(V.avaliar(of({ coletado_em: '2027-04-10T02:00:00-03:00' }), estC, ctxC, CFG).cor, '🟢');
});
teste('item 3: 2 bilhetes com economia < 15% fica 🟡 com aviso; >= 15% pode 🟢 com aviso', () => {
  const r = V.avaliar(of({ bilhetes: 2, economia_vs_unico_pct: 0.14 }), estC, ctxC, CFG);
  assert.strictEqual(r.cor, '🟡'); assert.ok(r.avisos[0].startsWith('⚠️ bilhetes separados'));
  const g = V.avaliar(of({ bilhetes: 2, economia_vs_unico_pct: 0.15 }), estC, ctxC, CFG);
  assert.strictEqual(g.cor, '🟢'); assert.strictEqual(g.avisos.length, 1);
  assert.strictEqual(V.avaliar(of({ bilhetes: 2, economia_vs_unico_pct: null }), estC, ctxC, CFG).cor, '🟡');
});
teste('item 3: autotransferência no retorno exige conexão >= 4h', () => {
  assert.strictEqual(V.avaliar(of({ retorno_separado: true, economia_vs_unico_pct: 0.2, conexao_separada_min: 239 }), estC, ctxC, CFG).cor, '🟡');
  assert.strictEqual(V.avaliar(of({ retorno_separado: true, economia_vs_unico_pct: 0.2, conexao_separada_min: 240 }), estC, ctxC, CFG).cor, '🟢');
});
teste('item 8: na observação o 🟢 vira 🟡; confirmado <= R$ 7.500 é 🟢 mesmo sem histórico', () => {
  const ctx = { agora: AGORA_OBS, hoje: HOJE_OBS };
  const est = V.estatisticas(serie(HOJE_OBS, 20), HOJE_OBS);
  const r = V.avaliar(of({ coletado_em: '2026-12-20T06:00:00-03:00' }), est, ctx, CFG);
  assert.strictEqual(r.cor, '🟡'); assert.ok(r.motivos[0].startsWith('fase de observação'));
  const e = V.avaliar(of({ preco_total: 7500, coletado_em: '2026-12-20T06:00:00-03:00' }), V.estatisticas([], HOJE_OBS), ctx, CFG);
  assert.strictEqual(e.cor, '🟢'); assert.strictEqual(e.excecao_observacao, true);
  assert.strictEqual(V.avaliar(of({ preco_total: 7500, confirmacao: { tipo: 'detalhe' }, coletado_em: '2026-12-20T06:00:00-03:00' }), est, ctx, CFG).cor, '🟡');
  assert.strictEqual(V.fase('2027-03-31', CFG), 'observacao'); assert.strictEqual(V.fase('2027-04-01', CFG), 'compra');
});
teste('qualidade da v13 continua: 2 escalas fica fora', () => {
  assert.deepStrictEqual(V.avaliar(of({ escalas: 2 }), estC, ctxC, CFG).fora, ['escalas']);
});

// ---------------------------------------------------------------- fontes, cota e saúde
const linhaSerp = { id: 'serpapi_flights', ativo: true, custo_zero: true, limite_mensal_gratis: 250, teto_interno_mes: 225, aviso_pct: 0.8, trava_pct: 0.9 };
teste('item 5: cota avisa ao cruzar 80% e para no teto; fonte paga nunca pode', () => {
  assert.strictEqual(Fontes.cota(linhaSerp, 199, 1).aviso, true);
  assert.strictEqual(Fontes.cota(linhaSerp, 200, 1).aviso, false);
  assert.strictEqual(Fontes.cota(linhaSerp, 224, 1).pode, true);
  assert.strictEqual(Fontes.cota(linhaSerp, 225, 1).pode, false);
  assert.strictEqual(Fontes.cota(Object.assign({}, linhaSerp, { custo_zero: false }), 0, 1).pode, false);
  const av = { ativo: true, custo_zero: true, limite_mensal_gratis: null, teto_interno_mes: 6000, aviso_pct: 0.8, trava_pct: 1 };
  assert.strictEqual(Fontes.cota(av, 5999, 1).pode, true); assert.strictEqual(Fontes.cota(av, 6000, 1).pode, false);
});
teste('item 5: registrar recusa fonte paga e adaptador incompleto', () => {
  assert.throws(() => Fontes.registrar({ id: 'duffel', provedor: 'duffel', custo_zero: false, montarRequisicoes() {}, normalizar() {} }), /custo zero/);
  assert.throws(() => Fontes.registrar({ id: 'x', custo_zero: true }), /incompleto/);
  const ids = Ad.registrarTodas(Fontes, { serpapi_flights: () => ({ ofertas: [] }), serpapi_calendar: () => ({ ofertas: [] }), aviasales_dates: () => ({ ofertas: [] }) });
  assert.deepStrictEqual(ids, ['serpapi_flights', 'serpapi_calendar', 'aviasales_dates', 'bcb_ptax']);
});
teste('item 5: taxa de sucesso 7d e 3 falhas seguidas (alerta só na 3ª)', () => {
  const ag = '2026-12-14T12:00:00Z';
  const ch = [
    { fonte: 'serpapi_calendar', buscado_em: '2026-12-14T03:00:00Z', status: 'ok' },
    { fonte: 'serpapi_calendar', buscado_em: '2026-12-14T04:00:00Z', status: 'erro' },
    { fonte: 'serpapi_calendar', buscado_em: '2026-12-14T05:00:00Z', status: 'erro' },
    { fonte: 'serpapi_calendar', buscado_em: '2026-12-14T06:00:00Z', status: 'erro' },
    { fonte: 'serpapi_calendar', buscado_em: '2026-12-01T06:00:00Z', status: 'erro' },
    { fonte: 'aviasales_dates', buscado_em: '2026-12-14T06:00:00Z', status: 'sem_tarifa' },
  ];
  const t = Fontes.taxaSucesso7d(ch, ag);
  assert.strictEqual(t.serpapi_calendar.taxa_pct, 25); assert.strictEqual(t.aviasales_dates.taxa_pct, 100);
  const e = Fontes.estadoFonte(ch, 'serpapi_calendar', CFG);
  assert.deepStrictEqual(e, { falhas_seguidas: 3, desatualizada: true, alertar_agora: true });
  assert.strictEqual(Fontes.estadoFonte(ch.concat([{ fonte: 'serpapi_calendar', buscado_em: '2026-12-14T07:00:00Z', status: 'erro' }]), 'serpapi_calendar', CFG).alertar_agora, false);
  assert.strictEqual(Fontes.rotuloPreco({ fonte: 'serpapi_calendar' }, { serpapi_calendar: e }), 'desatualizado');
});
teste('item 2/5: adaptador grava aeroportos exatos, fonte e carimbo', () => {
  const ad = Ad.envelope('aviasales_dates', 'travelpayouts', () => ({ status: 'ok', ofertas: [{ rota: 'GRU→FCO / NAP→GRU', perna: 'rt', preco_total: 12000 }] }));
  const r = ad.normalizar({}, { rota: 'GRU→FCO / NAP→GRU', perna: 'rt', modo: 'varredura' }, CFG, '2026-12-14T06:00:00Z');
  const o = r.ofertas[0];
  assert.deepStrictEqual([o.aeroporto_ida_origem, o.aeroporto_ida_destino, o.aeroporto_volta_origem, o.aeroporto_volta_destino], ['GRU', 'FCO', 'NAP', 'GRU']);
  assert.strictEqual(o.coletado_em, '2026-12-14T06:00:00Z'); assert.strictEqual(o.confirmacao.tipo, 'vitrine');
  assert.deepStrictEqual(Ad.aeroportosDaRota('NAP→GRU', 'volta'), { aeroporto_ida_origem: null, aeroporto_ida_destino: null, aeroporto_volta_origem: 'NAP', aeroporto_volta_destino: 'GRU' });
});

// ---------------------------------------------------------------- câmbio
teste('item 6: PTAX de fechamento, último boletim no fim de semana', () => {
  const req = Ad.bcbPtax.montarRequisicoes({ hoje: '2026-12-13' });
  assert.strictEqual(req.length, 2); assert.strictEqual(req[0].query['@dataFinalCotacao'], "'12-13-2026'");
  const r = Ad.bcbPtax.normalizar({ value: [
    { cotacaoVenda: 5.40, dataHoraCotacao: '2026-12-10 13:10:00.000', tipoBoletim: 'Fechamento' },
    { cotacaoVenda: 5.45, dataHoraCotacao: '2026-12-11 13:09:00.000', tipoBoletim: 'Fechamento' },
    { cotacaoVenda: 5.50, dataHoraCotacao: '2026-12-11 10:00:00.000', tipoBoletim: 'Abertura' }] }, req[0], CFG);
  assert.deepStrictEqual(r.cambio, { moeda: 'USD', cotacao_venda: 5.45, boletim_de: '2026-12-11', status: 'boletim_anterior' });
  assert.strictEqual(Ad.bcbPtax.normalizar({}, req[0], CFG).status, 'erro');
});
teste('item 6: série em BRL e EUR; migrado sem câmbio fica nulo e sinalizado', () => {
  const pts = [{ dia: '2026-12-05', preco_total: 10000, usd_brl: null, eur_brl: null, cambio_status: 'retroativo_nulo' },
    { dia: '2026-12-15', preco_total: 10000, usd_brl: 5.5, eur_brl: 6.25, cambio_status: 'ok' }];
  const s = Cambio.serie(pts, 'EUR');
  assert.deepStrictEqual(s[0], { dia: '2026-12-05', valor: null, sinal: 'câmbio retroativo nulo' });
  assert.strictEqual(s[1].valor, 1600);
  assert.deepStrictEqual(Cambio.doDia([{ dia: 'd', moeda: 'USD', cotacao_venda: 5.4, boletim_de: 'd' }, { dia: 'd', moeda: 'EUR', cotacao_venda: 6.3, boletim_de: 'c' }], 'd'),
    { usd_brl: 5.4, eur_brl: 6.3, cambio_status: 'boletim_anterior' });
});

// ---------------------------------------------------------------- âncoras e range
teste('item 10: range nunca sai dos limites duros', () => {
  assert.deepStrictEqual(Anc.limitarRange({ ida_de: '2027-09-20', ida_ate: '2027-10-30', noites_min: 7, noites_max: 14 }, CFG),
    { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 11 });
  assert.deepStrictEqual(Anc.limitarRange({ ida_de: '2027-10-05', ida_ate: '2027-10-12', noites_min: 10, noites_max: 10 }, CFG),
    { ida_de: '2027-10-05', ida_ate: '2027-10-12', noites_min: 10, noites_max: 10 });
});
teste('item 10: âncoras padrão são 01, 11 e 21/10 × 10 noites × 4 rotas', () => {
  const a = Anc.ancorasDoRange(Anc.limitarRange({}, CFG), CFG);
  assert.deepStrictEqual(a.datas, ['2027-10-01', '2027-10-11', '2027-10-21']); assert.strictEqual(a.ancoras.length, 12); assert.strictEqual(a.noites, 10);
  const b = Anc.ancorasDoRange({ ida_de: '2027-10-05', ida_ate: '2027-10-09', noites_min: 9, noites_max: 9 }, CFG);
  assert.deepStrictEqual(b.datas, ['2027-10-05', '2027-10-07', '2027-10-09']); assert.strictEqual(b.noites, 9);
});
teste('item 10: plano do dia tem 7 buscas, todas até 06:00, e cobre as 4 rotas da âncora do dia', () => {
  const r = Anc.limitarRange({}, CFG);
  const datas = new Set();
  for (let i = 0; i < 7; i++) {
    const hoje = new Date(Date.parse('2026-12-15') + i * 86400000).toISOString().slice(0, 10);
    const ds = new Date(hoje + 'T12:00:00Z').getUTCDay();
    const p = Anc.planoDoDia(hoje, ds, r, [], CFG);
    assert.ok(p.buscas.length <= 7); assert.ok(p.buscas.every((b) => b.hora <= 6));
    if (p.tipo === 'diario') {
      datas.add(p.data_ancora_do_dia);
      const det = p.buscas.filter((b) => b.modo === 'detalhe' && b.rota);
      assert.deepStrictEqual(det.map((b) => b.rota), CFG.rotas);
      assert.ok(det.filter((b) => b.rota !== 'GRU⇄FCO').every((b) => b.type === 3));
    } else {
      assert.ok(p.buscas.every((b) => b.modo === 'calendario'));
      assert.deepStrictEqual(p.buscas.filter((b) => b.type === 1).map((b) => b.round_trip_days).sort(), [10, 11, 9]);
    }
  }
  assert.strictEqual(datas.size, 3);
  assert.strictEqual(Anc.cabeNaCota(CFG, 31).cabe, true);
});
teste('viagem de 15 dias: 7 buscas por dia, dia sim, dia não às 06:00 e todo domingo; âncoras seguem em 10 noites', () => {
  const C = Object.assign({}, CFG, require('./config_dias.js'));
  const r = Anc.limitarRange({ noites_min: 9, noites_max: 15 }, C);
  assert.strictEqual(Anc.ancorasDoRange(r, C).noites, 10);
  const promo = [{ rota: 'GRU⇄FCO', data_ida: '2027-10-05', noites: 10 }, { rota: 'GRU⇄FCO', data_ida: '2027-10-07', noites: 10 }];
  let com15 = 0; const vistas = new Set();
  for (let i = 0; i < 28; i++) {
    const hoje = new Date(Date.parse('2026-12-28') + i * 86400000).toISOString().slice(0, 10);
    const ds = new Date(hoje + 'T12:00:00Z').getUTCDay();
    const p = Anc.planoDoDia(hoje, ds, r, promo, C);
    assert.strictEqual(p.buscas.length, 7); assert.strictEqual(new Set(p.buscas.map((b) => b.hora)).size, 7);
    const q = p.buscas.filter((b) => b.round_trip_days === 15);
    com15 += q.length;
    if (ds === 0) assert.deepStrictEqual(p.buscas.filter((b) => b.type === 1).map((b) => b.round_trip_days), [10, 9, 11, 15]);
    else p.buscas.filter((b) => b.motivo === 'âncora promovida').forEach((b) => vistas.add(b.data_ida));
    for (const b of p.buscas.filter((x) => x.perna === 'volta')) assert.deepStrictEqual([b.de, b.ate], [C.janelas.volta.de, C.janelas.volta.ate]);
  }
  assert.strictEqual(com15, 16);          // 4 domingos + 12 dos 24 dias comuns
  assert.strictEqual(vistas.size, 2);     // as duas promovidas continuam no rodízio
  // com o range antigo (9 a 11) nada muda
  assert.ok(Anc.planoDoDia('2026-12-29', 2, Anc.limitarRange({ noites_max: 11 }, C), [], C).buscas.every((b) => b.round_trip_days !== 15));
});
teste('item 10: estreitar o range concentra as buscas dentro dele', () => {
  const p = Anc.planoDoDia('2026-12-15', 2, { ida_de: '2027-10-05', ida_ate: '2027-10-09', noites_min: 9, noites_max: 10 }, [], CFG);
  for (const b of p.buscas) {
    if (b.data_ida) assert.ok(b.data_ida >= '2027-10-05' && b.data_ida <= '2027-10-09');
    if (b.modo === 'calendario' && b.type === 1) assert.ok(b.de >= '2027-10-05' && b.ate <= '2027-10-09');
    if (b.noites) assert.ok(b.noites >= 9 && b.noites <= 10);
  }
});
teste('item 10: promoção só com >= 10% abaixo da âncora, dentro do range, até 2', () => {
  const mapa = [{ data_ida: '2027-10-05', noites: 10, rota: 'GRU⇄FCO', preco_total: 8900, eh_ancora: false },
    { data_ida: '2027-10-07', noites: 10, rota: 'GRU⇄FCO', preco_total: 9100, eh_ancora: false },
    { data_ida: '2027-10-11', noites: 10, rota: 'GRU⇄FCO', preco_total: 8000, eh_ancora: true }];
  const s = Anc.sugerirPromocao(mapa, { 'GRU⇄FCO': 10000 }, 0, Anc.limitarRange({}, CFG), CFG);
  assert.strictEqual(s.length, 1); assert.strictEqual(s[0].data_ida, '2027-10-05'); assert.ok(s[0].motivo.includes('do zero'));
  assert.strictEqual(Anc.sugerirPromocao(mapa, { 'GRU⇄FCO': 10000 }, 2, Anc.limitarRange({}, CFG), CFG).length, 0);
});

// ---------------------------------------------------------------- alertas
teste('item 7: alerta só para 🟢 e para queda >= 10% na melhor rota, 1 por rota por dia', () => {
  const ver = { rota: 'GRU⇄FCO', preco_total: 9300, veredito: { cor: '🟢', motivos: [], avisos: [] } };
  const am = { rota: 'GRU→FCO / NAP→GRU', preco_total: 9000, veredito: { cor: '🟡', motivos: [], avisos: [] } };
  const var24 = { 'GRU⇄FCO': { melhor_24h: 9300, melhor_24h_antes: 9400 }, 'GRU→FCO / NAP→GRU': { melhor_24h: 9000, melhor_24h_antes: 10000 } };
  const a = Al.decidirImediato([ver, am], var24, [], CFG);
  assert.deepStrictEqual(a.map((x) => x.tipo + ':' + x.rota), ['verde:GRU⇄FCO', 'queda:GRU→FCO / NAP→GRU']);
  assert.strictEqual(Al.decidirImediato([ver], { 'GRU⇄FCO': { melhor_24h: 9300, melhor_24h_antes: 10000 } }, [], CFG).length, 1);
  assert.strictEqual(Al.decidirImediato([am], { x: { melhor_24h: 9100, melhor_24h_antes: 10000 } }, [], CFG).length, 0);
  assert.strictEqual(Al.decidirImediato([ver], var24, ['GRU⇄FCO', 'GRU→FCO / NAP→GRU'], CFG).length, 0);
});
teste('item 7: só um horário de resumo configurado (7h)', () => {
  assert.strictEqual(CFG.hora_resumo, 7);
  const t = Al.resumo07([{ rota: 'GRU⇄FCO', preco_total: 10500, cor: '🔴', motivos: ['acima do teto de R$ 10.000'], variacao_pct: -2.5, status_preco: 'atual' }]);
  assert.ok(t.includes('R$ 10.500') && t.includes('(R$ 5.250/pp)') && t.includes('▼ 2,5% em 24h'));
});

// ---------------------------------------------------------------- roteiros, painel e acesso
teste('item 4: custo total dos roteiros com a linha separada', () => {
  const custos = [{ roteiro: 'roma_veneza_florenca', item: 'Trem A', valor_eur_2: 80 }, { roteiro: 'roma_veneza_florenca', item: 'Trem B', valor_eur_2: 120 },
    { roteiro: 'roma_sul', item: 'Desloc.', aeroporto: 'FCO', valor_eur_2: 0 }, { roteiro: 'roma_sul', item: 'Desloc.', aeroporto: 'NAP', valor_eur_2: 60 }];
  const r = Rot.comparar({ 'GRU⇄FCO': 10000, 'GRU→FCO / NAP→GRU': 9500 }, custos, 6, CFG.rotas_retorno);
  assert.strictEqual(r[0].rota, 'GRU→FCO / NAP→GRU'); assert.strictEqual(r[0].total_brl, 9860);
  assert.strictEqual(r[1].total_brl, 11200); assert.strictEqual(r[1].passagem, 10000);
});
teste('item 9: negação igual, motivo só no registro, aviso de vencimento, painel só lê', () => {
  const vig = { segredo: 'abc', valido_ate: '2027-01-01T00:00:00Z' };
  const a = PA.decidir(vig, { token: 'x' }, '2026-12-14T00:00:00Z', CFG), b = PA.decidir(vig, {}, '2026-12-14T00:00:00Z', CFG);
  assert.strictEqual(a.ok, false); assert.strictEqual(a.registro.motivo_interno, 'errado'); assert.strictEqual(b.registro.motivo_interno, 'sem_token');
  assert.strictEqual(PA.decidir(vig, { token: 'abc' }, '2027-01-02T00:00:00Z', CFG).registro.motivo_interno, 'vencido');
  assert.ok(PA.decidir(vig, { token: 'abc', aba: 'mapa' }, '2026-12-28T00:00:00Z', CFG).aviso_vencimento.includes('vence em 4'));
  assert.ok(!JSON.stringify(a).includes('abc'));
  assert.strictEqual(PA.consultaPermitida('select 1'), true); assert.strictEqual(PA.consultaPermitida('insert into voos.painel_acessos (aba) values ($1)'), true);
  assert.strictEqual(PA.consultaPermitida('update voos.config_range set ida_de = now()'), false);
  assert.strictEqual(PA.consultaPermitida('insert into voos.ofertas values (1)'), false);
});
teste('item 10: mapa de calor tem 21 × 3 células e marca as âncoras', () => {
  const h = PV.mapaCalor([{ data_ida: '2027-10-11', noites: 10, preco_total: 9000, rota: 'GRU⇄FCO', cias: ['TAP'], escalas: 1, bilhetes: 1, coletado_em: 'x', eh_ancora: true }], CFG.limites_duros);
  assert.strictEqual((h.match(/class="cel"/g) || []).length, 63); assert.ok(h.includes('stroke="#1B1E27"'));
  assert.ok(!/<script src=/.test(h));
});

let falhas = 0;
for (const [n, f] of T) { try { f(); console.log('ok   ' + n); } catch (e) { falhas++; console.log('FALHA ' + n + '\n      ' + e.message); } }
console.log('\n' + (T.length - falhas) + ' de ' + T.length + ' testes passaram');
process.exit(falhas ? 1 : 0);
