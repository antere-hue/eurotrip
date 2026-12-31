// v14/test_w6.js — roda os Code nodes do W6 (workflows/Voos_Italia_Confirmacao.json) e confere a estrutura do W6, do
// ZZ do token e da mudança do W2 (link de confirmação). Sem rede, sem banco. Saída 0 se tudo passar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const ler = (n) => JSON.parse(fs.readFileSync(path.join(RAIZ, n), 'utf8'));
const W6 = ler('Voos_Italia_Confirmacao.json');
const ZZ = ler('ZZ_Voos_Token_Confirmacao.json');
const W1 = ler('Voos_Italia_Coleta.json');
const W2 = ler('Voos_Italia_Resumo.json');
const W3 = ler('Voos_Italia_Painel_GET.json');
const no = (wf, nome) => { const n = wf.nodes.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };
const Form = require('./confirmacao.js');

const T = [];
const teste = (n, f) => T.push([n, f]);
const SALVO = { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15, dias_principal: 10 };
const SEGREDO = 'segredo-de-escrita-xyz789';

function rodar(wf, nome, s, entrada) {
  const ref = (n) => ({ isExecuted: n in s, all: () => s[n], first: () => s[n][0] });
  const inp = entrada || [];
  s[nome] = new Function('$', '$input', '$now', no(wf, nome).parameters.jsCode)(ref, { all: () => inp, first: () => inp[0] }, null);
  return s[nome];
}
const daqui = (dias) => new Date(Date.now() + dias * 86400000).toISOString();
const horaLocal = (min) => new Date(Date.now() - 3 * 3600000 - min * 60000).toISOString().slice(0, 16);
function decidir(query, body, validoAte) {
  const s = {};
  rodar(W6, '00_config', s, [{ json: { query, body: body || {}, headers: {} } }]);
  const linha = validoAte === null ? [] : [{ json: { segredo: SEGREDO, valido_ate: validoAte, periodo_salvo: SALVO } }];
  return rodar(W6, '03_decidir', s, linha)[0].json;
}
const BOM = () => ({
  rota: 'GRU→FCO / NAP→GRU', data_ida: '2027-10-05', data_volta: '2027-10-15',
  aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'fco', aeroporto_volta_origem: 'NAP', aeroporto_volta_destino: 'GRU',
  bilhetes: '1', preco_total: '7.380,00', onde: 'ITA Airways', coletado_em: horaLocal(20),
  passageiros_2: 'on', inclui_taxas: 'on', bagagem_23kg_pp: 'on', observacao: 'tarifa Classic',
});

teste('GET com token certo mostra a pesquisa; a página nunca escreve o token', () => {
  const d = decidir({ token: SEGREDO }, null, daqui(60));
  assert.strictEqual(d.acao, 'formulario');
  assert.strictEqual(d.status, 200);
  assert.ok(d.html.includes('<form method="post">'));
  assert.ok(!/action=/.test(d.html), 'o POST vai para a própria URL');
  assert.ok(!JSON.stringify(d).includes(SEGREDO));
});

teste('token errado, vencido, ausente ou não cadastrado: negar (a mesma resposta), sem gravar', () => {
  for (const [q, v, b] of [[{ token: 'outro' }, daqui(60), BOM()], [{ token: SEGREDO }, daqui(-1), BOM()], [{}, daqui(60), null], [{ token: SEGREDO }, null, BOM()]]) {
    const d = decidir(q, b, v);
    assert.strictEqual(d.acao, 'negar');
    assert.ok(!JSON.stringify(d).includes(SEGREDO));
  }
  const n = no(W6, '05d_nega_acesso').parameters;
  assert.strictEqual(n.responseBody, 'Acesso negado');
  assert.strictEqual(n.options.responseCode, 401);
});

teste('POST válido vira uma linha pronta para voos.confirmacoes (aeroporto em maiúscula, preço em número, hora em UTC)', () => {
  const d = decidir({ token: SEGREDO }, BOM(), daqui(60));
  assert.strictEqual(d.acao, 'gravar');
  const l = d.linha;
  assert.strictEqual(l.aeroporto_ida_destino, 'FCO');
  assert.strictEqual(l.preco_total, 7380);
  assert.strictEqual(l.passageiros, 2);
  assert.strictEqual(l.inclui_taxas, true);
  assert.strictEqual(l.bagagem_23kg_pp, true);
  assert.ok(/Z$/.test(l.coletado_em));
  assert.ok(Math.abs(Date.now() - 20 * 60000 - Date.parse(l.coletado_em)) < 120000);
  assert.deepStrictEqual(d.avisos, []);
});

teste('volta de 3, 15 e 30 dias depois da ida é aceita; 2 e 31 não', () => {
  for (const [volta, ok] of [['2027-10-07', false], ['2027-10-08', true], ['2027-10-20', true], ['2027-11-04', true], ['2027-11-05', false]]) {
    assert.strictEqual(decidir({ token: SEGREDO }, Object.assign(BOM(), { data_volta: volta }), daqui(60)).acao, ok ? 'gravar' : 'formulario', volta);
  }
});

teste('a explicação e a legenda vêm antes do formulário e dos erros, na página nova e na que volta com erro', () => {
  const nova = decidir({ token: SEGREDO }, { acao: 'abrir_registro' }, daqui(60)).html;
  const erro = decidir({ token: SEGREDO }, Object.assign(BOM(), { preco_total: '' }), daqui(60)).html;
  for (const h of [nova, erro]) {
    const como = h.indexOf('Como preencher');
    assert.ok(como > 0 && como < h.indexOf('Legenda dos aeroportos') && h.indexOf('Legenda dos aeroportos') < h.indexOf('<form'));
    for (const s of ['GRU', 'VCP', 'CGH', 'FCO', 'NAP', 'BRI', 'BDS', 'CIA', 'QSR', 'FLR', 'PSA', 'VCE']) assert.ok(h.includes('<td>' + s + '</td>'), s);
    assert.ok(h.includes('de 3 a 30 dias depois da ida'));
  }
  assert.ok(erro.indexOf('Legenda dos aeroportos') < erro.indexOf('id="erros"') && erro.indexOf('id="erros"') < erro.indexOf('<form'));
  assert.ok(!nova.includes('O registro não foi feito') && erro.includes('O registro não foi feito'));
  // depois do erro, as escolhas continuam marcadas
  assert.ok(erro.includes('<option value="NAP" selected>') && erro.includes('value="GRU→FCO / NAP→GRU" selected'));
});

teste('POST inválido volta o formulário com os erros e o que foi digitado; nada é gravado', () => {
  const casos = [
    [{ passageiros_2: '' }, '2 passageiros'], [{ inclui_taxas: '' }, 'taxas'], [{ bagagem_23kg_pp: '' }, '23 kg'],
    [{ aeroporto_ida_origem: 'SAO' }, 'GRU, VCP ou CGH'], [{ aeroporto_ida_destino: 'Roma' }, '3 letras'],
    [{ aeroporto_volta_origem: 'BRI' }, 'volta por NAP'], [{ data_ida: '2027-10-25' }, 'A ida tem de ser'],
    [{ data_volta: '2027-11-06' }, 'de 3 a 30 dias'], [{ data_volta: '2027-10-06' }, 'de 3 a 30 dias'], [{ preco_total: 'abc' }, 'Preço total'], 
    [{ coletado_em: horaLocal(-120) }, 'futuro'], [{ retorno_separado: 'on' }, 'conexão entre os bilhetes'], [{ rota: 'GRU→MXP' }, '6 rotas'],
  ];
  for (const [mud, trecho] of casos) {
    const d = decidir({ token: SEGREDO }, Object.assign(BOM(), mud), daqui(60));
    assert.strictEqual(d.acao, 'formulario', trecho);
    assert.strictEqual(d.status, 422);
    assert.ok(d.html.includes(trecho), 'falta o erro: ' + trecho);
    assert.ok(d.html.includes('ITA Airways'), 'mantém o digitado');
  }
});

teste('avisos: tela de pagamento com mais de 6h, bilhete separado e acima do teto', () => {
  const v = Form.validar(Object.assign(BOM(), { coletado_em: horaLocal(7 * 60), bilhetes: '2', preco_total: '12500' }),
    Object.assign({}, require('../config.js'), require('./config_extra.js'), require('./config_dias.js')), new Date().toISOString());
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.avisos.length, 3);
});

teste('o HTML escapa o que foi digitado (sem injeção de script)', () => {
  const d = decidir({ token: SEGREDO }, Object.assign(BOM(), { onde: '<script>x</script>', preco_total: '' }), daqui(60));
  assert.ok(!d.html.includes('<script>x'));
  assert.ok(d.html.includes('&lt;script&gt;x'));
});

teste('05b: com id mostra "registrado" com total e por pessoa; sem id diz que não gravou', () => {
  const s = { '03_decidir': [{ json: decidir({ token: SEGREDO }, BOM(), daqui(60)) }] };
  const ok = rodar(W6, '05b_pagina', s, [{ json: { id: 42 } }])[0].json;
  assert.strictEqual(ok.status, 200);
  assert.ok(ok.html.includes('nº 42') && ok.html.includes('R$ 7.380') && ok.html.includes('R$ 3.690/pp'));
  const ruim = rodar(W6, '05b_pagina', s, [{ json: {} }])[0].json;
  assert.strictEqual(ruim.status, 503);
});

teste('estrutura do W6: 2 webhooks no mesmo caminho, só leitura do token e um insert em confirmacoes, settings e credencial do W3', () => {
  const g = no(W6, '01_webhook_get').parameters, p = no(W6, '01p_webhook_post').parameters;
  assert.strictEqual(g.path, 'voos-italia-confirmar');
  assert.strictEqual(p.path, g.path);
  assert.deepStrictEqual([g.httpMethod, p.httpMethod], ['GET', 'POST']);
  assert.ok(/servico = 'voos_italia_confirmacao'/.test(no(W6, '02_ler_token').parameters.query));
  assert.ok(/^insert into voos\.confirmacoes/.test(no(W6, '05_gravar').parameters.query));
  assert.ok(/^insert into voos\.buscas/.test(no(W6, '17_gravar_buscas').parameters.query));
  assert.deepStrictEqual(W6.settings, W3.settings);
  const cred = JSON.stringify(no(W3, '02_ler_token').credentials);
  for (const n of W6.nodes.filter((x) => x.credentials && /postgres/.test(x.type))) assert.strictEqual(JSON.stringify(n.credentials), cred);
  assert.strictEqual(W6.settings.errorWorkflow, 'FMJxBOdhzPi7e74h');
  assert.ok(!/evolution|sendText/i.test(JSON.stringify(W6.nodes.filter((n) => !/stickyNote/.test(n.type)).map((n) => n.parameters.url || ''))));
  // as fontes usam as mesmas credenciais do W1, e a cota vem do W5
  for (const [aqui, la] of [['12_buscar_aviasales', '05b_buscar_aviasales'], ['15_buscar_google', '05a_buscar_serpapi']]) {
    assert.deepStrictEqual(no(W6, aqui).credentials, no(W1, la).credentials);
    assert.strictEqual(no(W6, aqui).parameters.url, no(W1, la).parameters.url);
    assert.strictEqual(no(W6, aqui).onError, 'continueRegularOutput');
  }
  assert.strictEqual(no(W6, '15_buscar_google').retryOnFail, undefined);
  assert.strictEqual(no(W6, '13b_ler_cota').parameters.workflowId.value, 'JX6ApsdKEzU9vlim');
  // o único caminho até a SerpApi passa pelas duas perguntas
  const quemLeva = (d) => Object.keys(W6.connections).filter((k) => W6.connections[k].main.some((s) => s.some((c) => c.node === d)));
  assert.deepStrictEqual(quemLeva('15_buscar_google'), ['14b_vai_google']);
  assert.deepStrictEqual(quemLeva('13b_ler_cota'), ['13a_segue_google']);
});

// ------------------------------------------------------------------ a pesquisa (26/12/2026)
const FILTRO = (m) => Object.assign({ acao: 'pesquisar', io: 'GRU', id: 'FCO', vo: 'FCO', vd: 'GRU', ida: '2027-10-08', volta: '2027-10-17' }, m);
const HIST = (m) => Object.assign({ exatas: [{ data_ida: '2027-10-08', data_volta: '2027-10-17', noites: 9, bilhetes: 1, preco_total: 11327, cias: ['British Airways'], escalas: 1, via: ['LHR'], duracao_min: 860, link: null, fonte: 'serpapi_flights', visto: '2026-12-25T08:00:00Z' }],
  exata_min: { preco_total: 10518, visto: '2026-12-10T08:00:00Z' }, proximas: [{ data_ida: '2027-10-14', data_volta: '2027-10-26', noites: 12, bilhetes: 1, preco_total: 9708, cias: ['BA'], escalas: 1, link: null, fonte: 'aviasales_dates', visto: '2026-12-27T01:00:07Z' }],
  rota: { n: 2191, menor: 9708, data_ida: '2027-10-14', data_volta: '2027-10-26' }, roma: null, google_recente: null, google_mes: 0, serpapi_usadas: 166, aviasales_travado: false }, m);
const REAL_AVIA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'fixtures', 'aviasales_prices_for_dates.json'), 'utf8'));
const REAL_GOOGLE = JSON.parse(fs.readFileSync(path.join(RAIZ, 'fixtures', 'google_flights_type1.json'), 'utf8'));
const CONTA = (left) => ({ total_searches_left: left, this_month_usage: 250 - left, plan_renewal_date: '2027-01-03' });

// Percorre o workflow pelas conexões de verdade, com respostas simuladas nos nós de fora. Devolve os nós que rodaram.
function percorrer(corpo, sim) {
  const s = {};
  rodar(W6, '00_config', s, [{ json: { query: { token: SEGREDO }, body: corpo } }]);
  s['02_ler_token'] = [{ json: { segredo: SEGREDO, valido_ate: daqui(60) } }];
  rodar(W6, '03_decidir', s, s['02_ler_token']);
  const acao = s['03_decidir'][0].json.acao;
  let atual = { negar: '05d_nega_acesso', formulario: '06_responde', gravar: '05_gravar', pesquisar: '10_ler_historico' }[acao];
  let itens = s['03_decidir'];
  while (atual) {
    const n = no(W6, atual);
    let saida = 0;
    if (atual in sim) itens = sim[atual](itens).map((json) => ({ json }));
    else if (/\.code$/.test(n.type)) itens = rodar(W6, atual, s, itens);
    else if (/\.if$/.test(n.type)) {
      const expr = n.parameters.conditions.conditions[0].leftValue.replace(/^=\{\{|\}\}$/g, '');
      saida = new Function('$json', 'return ' + expr)(itens[0].json) === true ? 0 : 1;
    } else if (atual === '17_gravar_buscas') itens = [{ json: {} }];
    else if (!/respondToWebhook/.test(n.type)) throw new Error('nó sem simulação: ' + atual);
    s[atual] = itens;
    const prox = (W6.connections[atual] || { main: [] }).main[saida];
    atual = prox && prox.length ? prox[0].node : null;
  }
  return s;
}
const simular = (m) => Object.assign({ '10_ler_historico': () => [{ dados: HIST() }], '12_buscar_aviasales': (is) => is.map(() => REAL_AVIA),
  '13b_ler_cota': () => [CONTA(100)], '15_buscar_google': () => [REAL_GOOGLE] }, m);

teste('página inicial: explicação e legenda no topo, Milão e Veneza na chegada e na volta, sem pedir onde viu nem preço', () => {
  const h = decidir({ token: SEGREDO }, null, daqui(60)).html;
  assert.ok(h.indexOf('Como preencher') > 0 && h.indexOf('Legenda dos aeroportos') < h.indexOf('<form'));
  for (const s of ['MXP', 'LIN', 'VCE']) assert.strictEqual(h.split('<option value="' + s + '"').length, 3, s);
  assert.ok(!/name="(onde|preco_total)"/.test(h));
  assert.ok(h.includes('Registrar um preço que eu vi'));
});

teste('pesquisar: histórico + Aviasales, nunca a SerpApi; o consumo vai para voos.buscas com a rota marcada', () => {
  const s = percorrer(FILTRO(), simular());
  assert.ok(!('13b_ler_cota' in s) && !('15_buscar_google' in s));
  const m = s['16_montar'][0].json;
  assert.ok(m.html.includes('R$ 11.327') && m.html.includes('R$ 10.518') && m.html.includes('R$ 9.708') && m.html.includes('por pessoa'));
  assert.ok(m.html.includes('name="acao" value="google"') && m.html.includes('Restam 8 de 8'));
  assert.ok(!m.html.includes(SEGREDO));
  assert.deepStrictEqual(m.buscas.map((b) => [b.fonte, b.rota, b.cota_consumida]), [['aviasales_dates', 'pesquisa GRU⇄FCO', 0]]);
});

teste('o filtro da captura (chega em Veneza, volta de Roma, 03 a 16/10) funciona: 2 consultas, sem histórico, comparação com Roma', () => {
  const s = percorrer(FILTRO({ id: 'VCE', ida: '2027-10-03', volta: '2027-10-16' }), simular({
    '10_ler_historico': () => [{ dados: HIST({ exatas: [], exata_min: null, proximas: [], rota: { n: 0 }, roma: { preco_total: 11422, bilhetes: 1, visto: '2026-12-26T03:00:12Z', fonte: 'serpapi_calendar' } }) }],
    '12_buscar_aviasales': (is) => is.map((i, k) => ({ success: true, currency: 'brl', data: [{ origin_airport: k ? 'FCO' : 'GRU', destination_airport: k ? 'GRU' : 'VCE', price: k ? 3000 : 2500, departure_at: k ? '2027-10-16T10:00:00+02:00' : '2027-10-03T18:00:00-03:00', airline: 'AZ', transfers: 1, duration: 800 }] })) }));
  assert.deepStrictEqual(s['11_pedidos_aviasales'].map((i) => [i.json.query.origin, i.json.query.destination, i.json.query.departure_at]), [['GRU', 'VCE', '2027-10'], ['FCO', 'GRU', '2027-10']]);
  const h = s['16_montar'][0].json.html;
  assert.ok(h.includes('ainda não tem histórico') && h.includes('2 bilhetes separados') && h.includes('R$ 11.000') && h.includes('R$ 11.422'));
});

teste('botão do Google: lê a cota antes, faz 1 busca com o filtro, mostra e grava 1 de consumo', () => {
  const s = percorrer(FILTRO({ acao: 'google', id: 'MXP', vo: 'MXP' }), simular());
  const req = s['14_pode_google'][0].json.requisicao;
  assert.deepStrictEqual([req.type, req.departure_id, req.arrival_id, req.outbound_date, req.return_date, req.adults], ['1', 'GRU', 'MXP', '2027-10-08', '2027-10-17', 2]);
  const m = s['16_montar'][0].json;
  assert.ok(m.html.includes('British Airways') && m.html.includes('R$ 10.361'));
  const g = m.buscas.find((b) => b.fonte === 'serpapi_flights');
  assert.strictEqual(g.cota_consumida, 1);
  assert.ok(g.requisicao.ofertas.length > 0 && g.requisicao.ofertas.length <= 10);
  assert.ok(!/api_key|token/i.test(JSON.stringify(m.buscas)));
  const oj = percorrer(FILTRO({ acao: 'google', id: 'MXP' }), simular())['14_pode_google'][0].json.requisicao;
  assert.strictEqual(oj.type, '3');
  assert.deepStrictEqual(JSON.parse(oj.multi_city_json).map((t) => t.departure_id + t.arrival_id), ['GRUMXP', 'FCOGRU']);
});

teste('botão do Google não gasta: cota na trava, 8 do mês usadas, mesma pesquisa há pouco, histórico fora do ar', () => {
  const trava = percorrer(FILTRO({ acao: 'google' }), simular({ '13b_ler_cota': () => [CONTA(25)] }));
  assert.ok(!('15_buscar_google' in trava) && trava['16_montar'][0].json.html.includes('Ela volta em 03/01/2027'));
  const planoB = percorrer(FILTRO({ acao: 'google' }), simular({ '10_ler_historico': () => [{ dados: HIST({ serpapi_usadas: 225 }) }], '13b_ler_cota': () => [{ error: 'x' }] }));
  assert.ok(!('15_buscar_google' in planoB));
  const mes = percorrer(FILTRO({ acao: 'google' }), simular({ '10_ler_historico': () => [{ dados: HIST({ google_mes: 8 }) }] }));
  assert.ok(!('13b_ler_cota' in mes) && mes['16_montar'][0].json.html.includes('já foram usadas'));
  const rec = percorrer(FILTRO({ acao: 'google' }), simular({ '10_ler_historico': () => [{ dados: HIST({ google_recente: { visto: '2026-12-27T01:00:00Z', ofertas: [{ preco_total: 12345, cias: ['LATAM'], escalas: 0, bilhetes: 1 }] } }) }] }));
  assert.ok(!('13b_ler_cota' in rec) && rec['16_montar'][0].json.html.includes('R$ 12.345') && rec['16_montar'][0].json.html.includes('reaproveitada'));
  const fora = percorrer(FILTRO({ acao: 'google' }), simular({ '10_ler_historico': () => [{ error: 'banco' }] }));
  assert.ok(!('13b_ler_cota' in fora) && fora['16_montar'][0].json.html.includes('Não consegui ler o histórico'));
});

teste('fontes com problema não derrubam a página: Aviasales fora, Aviasales no teto, Google com erro ou sem voo', () => {
  const f1 = percorrer(FILTRO(), simular({ '12_buscar_aviasales': () => [{ error: { message: 'timeout' } }] }))['16_montar'][0].json;
  assert.ok(f1.html.includes('Aviasales não respondeu') && f1.buscas[0].status === 'erro');
  const f2 = percorrer(FILTRO(), simular({ '10_ler_historico': () => [{ dados: HIST({ aviasales_travado: true }) }] }));
  assert.ok(!('12_buscar_aviasales' in f2) && f2['16_montar'][0].json.buscas.length === 0);
  const f3 = percorrer(FILTRO({ acao: 'google' }), simular({ '15_buscar_google': () => [{ error: { message: '500' } }] }))['16_montar'][0].json;
  assert.ok(f3.html.includes('busca no Google falhou') && f3.buscas[1].status === 'erro' && f3.buscas[1].cota_consumida === 1);
  const f4 = percorrer(FILTRO({ acao: 'google' }), simular({ '15_buscar_google': () => [{ error: "Google Flights hasn't returned any results for this query." }] }))['16_montar'][0].json;
  assert.ok(f4.html.includes('não mostrou nenhum voo') && f4.buscas[1].status === 'sem_tarifa');
});

teste('filtro inválido volta com o erro e sem pesquisar; aeroporto fora da lista não passa nem injeta HTML', () => {
  for (const [m, t] of [[{ ida: '2027-10-25', volta: '2027-11-05' }, 'A ida tem de ser'], [{ volta: '2027-10-10' }, 'de 3 a 30 dias'], [{ volta: '' }, 'de 3 a 30 dias'], [{ ida: '2027-13-45' }, 'A ida tem de ser'], [{ id: '<script>' }, 'aeroporto da Itália'], [{ io: 'JFK' }, 'São Paulo']]) {
    const d = decidir({ token: SEGREDO }, FILTRO(m), daqui(60));
    assert.strictEqual(d.acao, 'formulario', t);
    assert.ok(d.html.includes(t), t);
    assert.ok(!d.html.includes('<SCRIPT>') && !d.html.includes('<script>'));
  }
  assert.strictEqual(decidir({ token: 'outro' }, FILTRO({ acao: 'google' }), daqui(60)).acao, 'negar');
});

teste('registrar a partir da pesquisa: já vem preenchido; "onde viu" é opcional; o POST antigo (sem acao) segue valendo', () => {
  const h = decidir({ token: SEGREDO }, FILTRO({ acao: 'abrir_registro', vo: 'NAP' }), daqui(60)).html;
  assert.ok(h.includes('value="GRU→FCO / NAP→GRU" selected') && h.includes('value="2027-10-08"'));
  const d = decidir({ token: SEGREDO }, Object.assign(BOM(), { onde: '' }), daqui(60));
  assert.strictEqual(d.acao, 'gravar');
  assert.strictEqual(d.linha.onde, 'site não informado');
});

teste('ZZ do token: serviço separado, segredo gerado no banco, saída só com contagens, trava de vigente', () => {
  const q = no(ZZ, '01 Inserir token').parameters.query;
  assert.ok(q.includes("'voos_italia_confirmacao'") && q.includes('gen_random_uuid') && q.includes('where not exists'));
  assert.ok(/select count\(\*\)::int as inseridos/.test(q));
  assert.ok(!/select[^;]*\bsegredo\b\s*(,|from)/i.test(no(ZZ, '02 Conferir').parameters.query.replace(/length\(segredo\)/g, '')));
  assert.strictEqual(ZZ.settings.availableInMCP, true);
  assert.strictEqual(ZZ.settings.saveManualExecutions, false);
});

teste('W2: o 04 lê o token de confirmação; o 05 põe o link no rodapé; o W3 continua sem ver token nenhum', () => {
  assert.ok(no(W2, '04_ler_referencias').parameters.query.includes('as confirmacao_segredo'));
  assert.ok(!no(W3, '04a_ler_resumo').parameters.query.includes('confirmacao_segredo'));
  assert.ok(!/select v\.segredo/.test(no(W3, '04a_ler_resumo').parameters.query));
  const s = {};
  rodar(W2, '00_config', s);
  const o = JSON.parse(fs.readFileSync(path.join(RAIZ, 'fixtures', 'sinteticas', 'w2v14_03_ler_ofertas.json'), 'utf8'));
  const r = JSON.parse(fs.readFileSync(path.join(RAIZ, 'fixtures', 'sinteticas', 'w2v14_04_ler_referencias.json'), 'utf8'));
  s['03_ler_ofertas_janela'] = [{ json: o }];
  s['04_ler_referencias'] = [{ json: Object.assign({}, r, { confirmacao_segredo: SEGREDO, confirmacao_vence_em_dias: 5 }) }];
  const t = new Function('$', '$input', '$now', no(W2, '05_ranking_veredito').parameters.jsCode)((n) => ({ first: () => s[n][0], all: () => s[n] }), { first: () => s['04_ler_referencias'][0], all: () => s['04_ler_referencias'] }, null)[0].json.texto;
  assert.ok(t.includes('webhook/voos-italia-confirmar?token=' + SEGREDO));
  assert.ok(t.includes('O link de confirmação vence em 5 dia(s).'));
  s['04_ler_referencias'] = [{ json: Object.assign({}, r, { confirmacao_segredo: null }) }];
  const t2 = new Function('$', '$input', '$now', no(W2, '05_ranking_veredito').parameters.jsCode)((n) => ({ first: () => s[n][0], all: () => s[n] }), { first: () => s['04_ler_referencias'][0], all: () => s['04_ler_referencias'] }, null)[0].json.texto;
  assert.ok(!t2.includes('voos-italia-confirmar'));
});

// --------------------------------------------------------------- período da viagem (seção 13.2)
const PER = (m) => Object.assign({ ida_de: '2027-10-05', ida_ate: '2027-10-15', dias_min: '12', dias_max: '14', dias: '13' }, m);

teste('período: a página inicial mostra o salvo e o botão; conferir mostra o ritmo da coleta antes de salvar e não grava', () => {
  const ini = decidir({ token: SEGREDO }, null, daqui(60)).html;
  assert.ok(ini.includes('Mudar o período da viagem') && ini.includes('9 a 15 dias') && ini.includes('/webhook/voos-italia-hoteis'));
  const abre = decidir({ token: SEGREDO }, { acao: 'periodo' }, daqui(60));
  assert.ok(abre.acao === 'formulario' && abre.html.includes('Escolher outro período') && !abre.html.includes('Salvar este período'));
  const conf = decidir({ token: SEGREDO }, PER({ acao: 'periodo' }), daqui(60));
  assert.strictEqual(conf.acao, 'formulario');
  for (const t of ['Salvar este período', 'Voltas possíveis: de 17/10/2027 a 29/10/2027', '6 buscas de voo por dia', '13 dias (12 noites de hotel)', 'As outras 2 durações']) assert.ok(conf.html.includes(t), t);
  assert.ok(decidir({ token: SEGREDO }, PER({ acao: 'periodo', dias_min: '13', dias_max: '13' }), daqui(60)).html.includes('Só esta duração, todo dia.'));
});

teste('período: salvar grava só o que passou na validação, com os cinco campos; a página diz salvo só se o banco confirmou', () => {
  const s = {};
  const d = decidir({ token: SEGREDO }, PER({ acao: 'salvar_periodo' }), daqui(60));
  assert.strictEqual(d.acao, 'periodo');
  assert.deepStrictEqual(d.periodo, { ida_de: '2027-10-05', ida_ate: '2027-10-15', noites_min: 12, noites_max: 14, dias_principal: 13 });
  s['03_decidir'] = [{ json: d }];
  const ok = rodar(W6, '19b_pagina_periodo', s, [{ json: d.periodo }])[0].json;
  assert.ok(ok.status === 200 && ok.html.includes('Período salvo') && ok.html.includes('Voltar ao período anterior'));
  assert.strictEqual(rodar(W6, '19b_pagina_periodo', s, [{ json: { error: 'x' } }])[0].json.status, 503);
  assert.strictEqual(rodar(W6, '19b_pagina_periodo', s, [{ json: Object.assign({}, d.periodo, { noites_max: 15 }) }])[0].json.status, 503);
  for (const m of [{ dias_min: '2' }, { dias_max: '31' }, { ida_ate: '2027-10-22' }, { dias_min: '15' }, { ida_de: '<script>x' }]) {
    const e = decidir({ token: SEGREDO }, PER(Object.assign({ acao: 'salvar_periodo' }, m)), daqui(60));
    assert.ok(e.acao === 'formulario' && e.status === 422 && e.html.includes('Nada foi salvo') && !e.html.includes('<script>x'), JSON.stringify(m));
  }
  assert.strictEqual(decidir({ token: SEGREDO }, PER({ acao: 'salvar_periodo', dias: '' }), daqui(60)).acao, 'formulario');
});

teste('38: o token do painel não salva o período; o único update do W6 é o de config_range', () => {
  assert.strictEqual(decidir({ token: 'token-do-painel' }, PER({ acao: 'salvar_periodo' }), daqui(60)).acao, 'negar');
  const ups = W6.nodes.filter((n) => /\bupdate\b/i.test((n.parameters.query || '').replace(/^\s*--.*$/gm, '')));
  assert.deepStrictEqual(ups.map((n) => n.name), ['19_gravar_periodo']);
  assert.ok(/^update voos\.config_range r set/.test(ups[0].parameters.query) && /where r\.id = 1/.test(ups[0].parameters.query));
  assert.ok(!W3.nodes.some((n) => /\b(update|delete)\b/i.test((n.parameters.query || '').replace(/^\s*--.*$/gm, ''))));
});

let falhas = 0;
for (const [n, f] of T) {
  try { f(); console.log('  ok: ' + n); } catch (e) { falhas++; console.log('FALHOU: ' + n + '\n   ' + (e && e.message)); }
}
console.log((T.length - falhas) + ' passaram, ' + falhas + ' falharam, ' + T.length + ' no total.');
process.exit(falhas ? 1 : 0);
