// test.js — runner dos testes de aceitação da Etapa 1 (seção 10.1 da especificação v9) e dos casos de borda.
// Uso: node workflows/src/test.js   (Node puro, sem dependência externa, sem rede, sem banco)
// Saída 0 quando tudo passa; 1 em qualquer falha. Cada teste da 10.1 tem o número do item no nome.
// Os testes conferem que o rótulo esperado está ENTRE os emitidos, não que seja o único (10.1, v9).

const assert = require('assert');
const path = require('path');
const fs = require('fs');

const SRC = __dirname;
const CFG = require(path.join(SRC, 'config.js'));
const Veredito = require(path.join(SRC, 'veredito.js'));
const Bagagem = require(path.join(SRC, 'bagagem.js'));

const testes = [];
const INFORMES = [];
function teste(nome, fn) { testes.push({ nome, fn }); }

// Oferta padrão: confirmada, válida, bilhete único, dentro do teto, bagagem incluída.
function oferta(extra) {
  return Object.assign({
    rota: 'GRU⇄FCO', perna: 'rt', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10, bilhetes: 1,
    preco_total: 9400, moeda: 'BRL', valido: true, confirmada: true, bagagem_despachada: 'incluida',
    escalas: 1, duracao_min: 900, espera_conexao_min: 120, pernoite_conexao: false, nivel_google: null,
  }, extra || {});
}
function ref(extra) {
  return Object.assign({ min_hist_anterior: null, media_7d: null, dias_de_historico: 1, tem_comparacao_bilhete_unico: false }, extra || {});
}
const temRotulo = (r, txt) => r.rotulos.some((x) => x === txt);
const temRotuloQueComeca = (r, txt) => r.rotulos.some((x) => x.startsWith(txt));

// ================================================================== veredito, validade e qualidade

teste('10.1 #1 — dia 1, histórico vazio: nenhum 🟢 e "histórico insuficiente (1 de 14 dias)"', () => {
  const r = Veredito.avaliar(oferta({ nivel_google: 'typical' }), ref({ dias_de_historico: 1 }), CFG);
  assert.notStrictEqual(r.cor, Veredito.COR.VERDE);
  assert.ok(temRotulo(r, 'histórico insuficiente (1 de 14 dias)'), JSON.stringify(r.rotulos));
});

teste('10.1 #2 — oferta barata só do calendário: 🟡 "a confirmar", nunca 🟢 nem forte candidato', () => {
  const cal = oferta({ confirmada: false, preco_total: 7000, nivel_google: 'low', bagagem_despachada: 'nao_informada' });
  for (const dias of [1, 5, 20]) {
    const r = Veredito.avaliar(cal, ref({ dias_de_historico: dias, min_hist_anterior: 9000, media_7d: 9500 }), CFG);
    assert.strictEqual(r.cor, Veredito.COR.AMARELO, 'dias ' + dias);
    assert.ok(temRotulo(r, 'a confirmar'), JSON.stringify(r.rotulos));
    assert.strictEqual(r.forte_candidato, false);
  }
});

teste('10.1 #3 — confirmada a R$ 10.400, novo mínimo: 🔴, o teto vence o mínimo', () => {
  const r = Veredito.avaliar(oferta({ preco_total: 10400, nivel_google: 'low' }),
    ref({ dias_de_historico: 20, min_hist_anterior: 11000, media_7d: 11500 }), CFG);
  assert.strictEqual(r.novo_minimo, true);
  assert.strictEqual(r.cor, Veredito.COR.VERMELHO);
});

const ctxOk = { adultos_busca: 2, min_valido_rota_perna: null };

teste('10.1 #5 — preço zero ou em EUR: valido = false com motivo_invalido', () => {
  assert.deepStrictEqual(Veredito.sanidade(oferta({ preco_total: 0 }), ctxOk, CFG), { valido: false, motivo_invalido: 'preco_zero' });
  assert.deepStrictEqual(Veredito.sanidade(oferta({ preco_total: null }), ctxOk, CFG), { valido: false, motivo_invalido: 'preco_zero' });
  assert.deepStrictEqual(Veredito.sanidade(oferta({ moeda: 'EUR' }), ctxOk, CFG), { valido: false, motivo_invalido: 'moeda_errada' });
  // e fica fora do ranking: o veredito não a avalia
  const r = Veredito.avaliar(oferta({ valido: false, motivo_invalido: 'moeda_errada' }), ref(), CFG);
  assert.strictEqual(r.elegivel, false);
});

teste('10.1 #5a — preço a 50% do mínimo da rota e perna: preco_suspeito_pp', () => {
  const s = Veredito.sanidade(oferta({ preco_total: 4500 }), { adultos_busca: 2, min_valido_rota_perna: 9000 }, CFG);
  assert.deepStrictEqual(s, { valido: false, motivo_invalido: 'preco_suspeito_pp' });
});

teste('10.1 #5b — preço a 60% do mínimo (queda real de 40%): válido e pode virar novo mínimo', () => {
  const s = Veredito.sanidade(oferta({ preco_total: 5400 }), { adultos_busca: 2, min_valido_rota_perna: 9000 }, CFG);
  assert.deepStrictEqual(s, { valido: true, motivo_invalido: null });
  const r = Veredito.avaliar(oferta({ preco_total: 5400 }), ref({ dias_de_historico: 20, min_hist_anterior: 9000 }), CFG);
  assert.strictEqual(r.elegivel, true);
  assert.strictEqual(r.novo_minimo, true);
});

teste('10.1 #5c — preço a 30% do mínimo: preco_implausivel', () => {
  const s = Veredito.sanidade(oferta({ preco_total: 2700 }), { adultos_busca: 2, min_valido_rota_perna: 9000 }, CFG);
  assert.deepStrictEqual(s, { valido: false, motivo_invalido: 'preco_implausivel' });
});

teste('borda — faixa de 4.1: as duas pontas (45% e 55%) são suspeitas; 44,9% é implausível; 55,1% é válido', () => {
  const ctx = { adultos_busca: 2, min_valido_rota_perna: 10000 };
  assert.strictEqual(Veredito.sanidade(oferta({ preco_total: 4500 }), ctx, CFG).motivo_invalido, 'preco_suspeito_pp');
  assert.strictEqual(Veredito.sanidade(oferta({ preco_total: 5500 }), ctx, CFG).motivo_invalido, 'preco_suspeito_pp');
  assert.strictEqual(Veredito.sanidade(oferta({ preco_total: 4490 }), ctx, CFG).motivo_invalido, 'preco_implausivel');
  assert.strictEqual(Veredito.sanidade(oferta({ preco_total: 5510 }), ctx, CFG).valido, true);
});

teste('borda — as duas regras de faixa não disparam sem mínimo válido; as outras cinco de 4.1 valem sempre', () => {
  const semMin = { adultos_busca: 2, min_valido_rota_perna: null };
  assert.strictEqual(Veredito.sanidade(oferta({ preco_total: 100 }), semMin, CFG).valido, true, 'faixa sem mínimo');
  assert.strictEqual(Veredito.sanidade(oferta({ preco_total: -1 }), semMin, CFG).motivo_invalido, 'preco_zero');
  assert.strictEqual(Veredito.sanidade(oferta({ moeda: 'USD' }), semMin, CFG).motivo_invalido, 'moeda_errada');
  assert.strictEqual(Veredito.sanidade(oferta(), { adultos_busca: 1, min_valido_rota_perna: null }, CFG).motivo_invalido, 'passageiros_errados');
  assert.strictEqual(Veredito.sanidade(oferta({ data_ida: '2027-10-22' }), semMin, CFG).motivo_invalido, 'data_fora_janela');
  assert.strictEqual(Veredito.sanidade(oferta({ noites: 12 }), semMin, CFG).motivo_invalido, 'noites_fora_janela');
  assert.strictEqual(Veredito.sanidade(oferta({ noites: null }), semMin, CFG).motivo_invalido, 'noites_fora_janela');
});

teste('borda — perna de só ida: janela da própria perna, noites nulo e fora do ranking', () => {
  const semMin = { adultos_busca: 2, min_valido_rota_perna: null };
  const volta = oferta({ rota: 'NAP→GRU', perna: 'volta', data_ida: '2027-11-01', noites: null, preco_total: 4200 });
  assert.strictEqual(Veredito.sanidade(volta, semMin, CFG).valido, true);
  assert.strictEqual(Veredito.sanidade(Object.assign({}, volta, { data_ida: '2027-10-09' }), semMin, CFG).motivo_invalido, 'data_fora_janela');
  const ida = oferta({ rota: 'GRU→FCO', perna: 'ida', data_ida: '2027-10-21', noites: null, preco_total: 4200 });
  assert.strictEqual(Veredito.sanidade(ida, semMin, CFG).valido, true);
  assert.strictEqual(Veredito.avaliar(ida, ref({ dias_de_historico: 20 }), CFG).elegivel, false);
});

teste('borda — 🔴 vence 🟢 quando as duas condições batem ao mesmo tempo', () => {
  // novo mínimo e nivel_google low (condições de 🟢), mas >= média 7d x 1,10 (condição de 🔴)
  const r = Veredito.avaliar(oferta({ preco_total: 9000, nivel_google: 'low' }),
    ref({ dias_de_historico: 20, min_hist_anterior: 9500, media_7d: 8000 }), CFG);
  assert.strictEqual(r.novo_minimo, true);
  assert.strictEqual(r.cor, Veredito.COR.VERMELHO);
});

const OFERTA_14 = oferta({ preco_total: 9400, nivel_google: 'low', bagagem_despachada: 'nao_informada' });

teste('10.1 #14 (veredito) — dia 5, confirmada, R$ 9.400, low: 🟡 forte candidato, nunca 🟢', () => {
  const r = Veredito.avaliar(OFERTA_14, ref({ dias_de_historico: 5 }), CFG);
  assert.strictEqual(r.cor, Veredito.COR.AMARELO);
  assert.strictEqual(r.forte_candidato, true);
  assert.ok(temRotulo(r, 'forte candidato (histórico insuficiente: 5 de 14 dias)'), JSON.stringify(r.rotulos));
  // substitui os rótulos 1 a 3; o de bagagem pode continuar
  assert.ok(!temRotuloQueComeca(r, 'histórico insuficiente') && !temRotulo(r, 'a confirmar') && !temRotulo(r, 'sem referência'));
  assert.ok(temRotulo(r, 'bagagem não confirmada'));
});

teste('10.1 #16 — dia 5, confirmada, R$ 9.400, sem nivel_google: "histórico insuficiente (5 de 14 dias)", nunca "a confirmar", não é forte', () => {
  const r = Veredito.avaliar(oferta({ preco_total: 9400, nivel_google: null, bagagem_despachada: 'nao_informada' }),
    ref({ dias_de_historico: 5 }), CFG);
  assert.strictEqual(r.cor, Veredito.COR.AMARELO);
  assert.ok(temRotulo(r, 'histórico insuficiente (5 de 14 dias)'), JSON.stringify(r.rotulos));
  assert.ok(temRotulo(r, 'bagagem não confirmada'));
  assert.ok(!temRotulo(r, 'a confirmar'));
  assert.strictEqual(r.forte_candidato, false);
});

teste('10.1 #17 — dia 15, a oferta do teste 14: 🟢, forte candidato não é mais emitido', () => {
  const r = Veredito.avaliar(OFERTA_14, ref({ dias_de_historico: 15 }), CFG);
  assert.strictEqual(r.cor, Veredito.COR.VERDE);
  assert.strictEqual(r.forte_candidato, false);
  assert.ok(!temRotuloQueComeca(r, 'forte candidato'));
});

teste('borda — rótulos 2 e 3 são exclusivos; "sem referência" só com 14+ dias e combinação nova', () => {
  const novo = Veredito.avaliar(oferta({ nivel_google: null }), ref({ dias_de_historico: 20 }), CFG);
  assert.deepStrictEqual(novo.rotulos, ['sem referência']);
  const cedo = Veredito.avaliar(oferta({ nivel_google: null }), ref({ dias_de_historico: 3 }), CFG);
  assert.deepStrictEqual(cedo.rotulos, ['histórico insuficiente (3 de 14 dias)']);
});

teste('borda — ordem fixa dos rótulos acumulados: a confirmar, histórico, bagagem', () => {
  const r = Veredito.avaliar(oferta({ confirmada: false, bagagem_despachada: 'nao_informada' }), ref({ dias_de_historico: 2 }), CFG);
  assert.deepStrictEqual(r.rotulos, ['a confirmar', 'histórico insuficiente (2 de 14 dias)', 'bagagem não confirmada']);
});

teste('10.1 #18 — extensions dizendo bagagem paga: nao_incluida e fora do ranking', () => {
  const b = Bagagem.ler(['Average legroom (31 in)', 'Checked baggage for a fee']);
  assert.strictEqual(b, 'nao_incluida');
  const r = Veredito.avaliar(oferta({ bagagem_despachada: b }), ref({ dias_de_historico: 20 }), CFG);
  assert.strictEqual(r.elegivel, false);
  assert.ok(r.motivos_fora.includes('bagagem_paga'));
});

teste('10.1 #19 — sem texto de bagagem: nao_informada, entra no ranking com "bagagem não confirmada"', () => {
  const b = Bagagem.ler(['Average legroom (31 in)', 'Bag and fare conditions depend on the return flight']);
  assert.strictEqual(b, 'nao_informada');
  const r = Veredito.avaliar(oferta({ bagagem_despachada: b }), ref({ dias_de_historico: 20, media_7d: 9300 }), CFG);
  assert.strictEqual(r.elegivel, true);
  assert.ok(temRotulo(r, 'bagagem não confirmada'), JSON.stringify(r.rotulos));
  assert.strictEqual(Bagagem.ler(['1 free checked bag']), 'incluida');
});

teste('borda — qualidade: escalas, duração e espera acima do configurado tiram do ranking', () => {
  const r1 = Veredito.avaliar(oferta({ escalas: CFG.max_escalas_por_perna + 1 }), ref(), CFG);
  const r2 = Veredito.avaliar(oferta({ duracao_min: CFG.duracao_max_perna_min + 1 }), ref(), CFG);
  const r3 = Veredito.avaliar(oferta({ pernoite_conexao: true }), ref(), CFG);
  assert.deepStrictEqual([r1.elegivel, r2.elegivel, r3.elegivel], [false, false, false]);
});

teste('borda — veredito.js não embute limite: mudar o teto no cfg muda o resultado', () => {
  const cfgAlto = Object.assign({}, CFG, { teto_total: 11000 });
  const r = Veredito.avaliar(oferta({ preco_total: 10400, nivel_google: 'low' }), ref({ dias_de_historico: 20 }), cfgAlto);
  assert.strictEqual(r.cor, Veredito.COR.VERDE);
  const texto = fs.readFileSync(path.join(SRC, 'veredito.js'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  for (const n of ['10000', '10.000', '0.9', '1.1', '0.45', '0.55', '300', '1320', '480', ' 14']) {
    assert.ok(!texto.includes(n), 'número embutido no código: ' + n);
  }
  assert.ok(!/\brequire\s*\(|^\s*import\s/m.test(texto), 'require ou import no veredito.js');
});

// ================================================================== normalizadores e fixtures

const Buscas = require(path.join(SRC, 'buscas.js'));
const Cota = require(path.join(SRC, 'cota.js'));
const NormSerp = require(path.join(SRC, 'normalizar_serpapi.js'));
const NormAvia = require(path.join(SRC, 'normalizar_aviasales.js'));
const DoisBilhetes = require(path.join(SRC, 'dois_bilhetes.js'));
global.AlvoDetalhe = require(path.join(SRC, 'alvo_detalhe.js')); // no n8n ele vem colado antes, no mesmo Code node
const Planejamento = require(path.join(SRC, 'planejamento.js'));
const Alertas = require(path.join(SRC, 'alertas.js'));
const Resumo = require(path.join(SRC, 'resumo.js'));
const Mensagem = require(path.join(SRC, 'mensagem.js'));
const PainelToken = require(path.join(SRC, 'painel_token.js'));

// Conta da SerpApi inventada, bem longe da trava: o estado de cota que o 03_planejar_slot recebe nos testes de slot.
const CONTA_LIVRE = { total_searches_left: 200, this_month_usage: 50, plan_renewal_date: '2027-01-05' };
const LIVRE = Cota.estado(CONTA_LIVRE, null, CFG);

// Passo 6b: as fixtures de workflows/fixtures/ são respostas reais (_real: true), colhidas do banco do n8n e sanitizadas.
// As sintéticas ficam em fixtures/sinteticas/ e servem só aos cenários que a coleta real ainda não produziu
// (truncamento, resultado de VCP, tarifa abaixo do teto, type=3, valores exatos dos testes de veredito).
const FIX = path.join(SRC, '..', 'fixtures', 'sinteticas');
const FIX_REAL = path.join(SRC, '..', 'fixtures');
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const real = (n) => JSON.parse(fs.readFileSync(path.join(FIX_REAL, n), 'utf8'));

// Passa a resposta de cada fixture pelo seu normalizador, como o W1 fará.
function todasAsOfertasDasFixtures() {
  const out = [];
  out.push(...NormSerp.normalizar(fixture('google_flights_type1.json'),
    { engine: 'google_flights', type: 1, rota: 'GRU⇄FCO', perna: 'rt', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10 }, CFG, Bagagem).ofertas);
  out.push(...NormSerp.normalizar(fixture('google_flights_type3.json'),
    { engine: 'google_flights', type: 3, rota: 'GRU→FCO / NAP→GRU', perna: 'rt', data_ida: '2027-10-07', data_volta: '2027-10-17', noites: 10 }, CFG, Bagagem).ofertas);
  out.push(...NormSerp.normalizar(fixture('google_flights_calendar_type1.json'),
    { engine: 'google_flights_calendar', type: 1, rota: 'GRU⇄FCO', perna: 'rt', round_trip_days: 10, intervalo: { de: '2027-10-01', ate: '2027-10-21' } }, CFG, Bagagem).ofertas);
  out.push(...NormSerp.normalizar(fixture('google_flights_calendar_type2.json'),
    { engine: 'google_flights_calendar', type: 2, rota: 'NAP→GRU', perna: 'volta', intervalo: { de: '2027-10-10', ate: '2027-11-01' } }, CFG, Bagagem).ofertas);
  out.push(...NormAvia.normalizar(fixture('aviasales_prices_for_dates.json'), { origem: 'GRU', destino: 'FCO', ida_e_volta: true }, CFG).ofertas);
  return out;
}

teste('invariantes — fixtures: sintéticas marcadas como tal; as de fixtures/ são reais, com data da busca', () => {
  for (const n of fs.readdirSync(FIX).filter((x) => x.endsWith('.json'))) assert.strictEqual(fixture(n)._sintetico, true, n);
  const reais = fs.readdirSync(FIX_REAL).filter((x) => x.endsWith('.json'));
  assert.deepStrictEqual(reais.sort(), ['aviasales_prices_for_dates.json', 'google_flights_calendar_type1.json', 'google_flights_calendar_type2.json',
    'google_flights_calendar_type2_sem_resultados.json', 'google_flights_type1.json', 'w2_janelas_2026-12-08.json', 'w2_janelas_2026-12-11.json', 'w3_abas_2026-12-12.json']);
  for (const n of reais) {
    const f = real(n);
    assert.strictEqual(f._real, true, n);
    assert.ok(/^2026-12-\d\dT/.test(f._buscado_em), n + ': sem data da busca');
    const txt = JSON.stringify(f);
    assert.ok(!/api_?key|serpapi\.com\/searches|[?&]t=|marker=/i.test(txt), n + ': chave ou link de conta');
    assert.ok(!/"[a-z_]*token":"(?!<removido>)/i.test(txt), n + ': token');
    const semPreco = txt.replace(/"(price|lowest_price|this_flight|typical_for_this_route)":\d+/g, '');
    assert.ok(!/\d{10,}/.test(semPreco), n + ': sequência de 10+ dígitos fora de preço');
  }
});

teste('invariantes — toda oferta: total para 2, regra_normalizacao preenchida, calendário nunca confirmado, perna certa', () => {
  const ofertas = todasAsOfertasDasFixtures();
  assert.ok(ofertas.length > 10);
  for (const o of ofertas) {
    assert.ok(o.regra_normalizacao, 'sem regra_normalizacao');
    assert.ok(Math.abs(o.preco_pp * CFG.adultos - o.preco_total) < 0.01, 'total não é para ' + CFG.adultos + ' adultos');
    assert.ok(['rt', 'ida', 'volta'].includes(o.perna));
    if (o.perna !== 'rt') assert.strictEqual(o.noites, null, 'perna de só ida com noites');
    if (o.link === null && o.cias === null) assert.strictEqual(o.confirmada, false, 'calendário confirmado');
  }
});

teste('invariantes — nenhuma saída nem requisição contém api_key, token ou telefone', () => {
  const pedido = { fonte: 'serpapi_flights', modo: 'detalhe', rota: 'GRU⇄FCO', perna: 'rt',
    requisicao: { engine: 'google_flights', api_key: 'CHAVE-FALSA-NAO-USAR', token: 'TOKEN-FALSO', nested: { apiKey: 'x' }, adults: 2 } };
  const linha = Buscas.linhaBusca(pedido, { status: 'ok' }, { adultos: 2, hora: 9 });
  const txt = JSON.stringify([linha, todasAsOfertasDasFixtures()]);
  assert.ok(!/api_?key|apikey|token|CHAVE-FALSA/i.test(txt), 'credencial na saída');
  assert.ok(!/(?<![0-9])55[0-9]{10,11}(?![0-9])/.test(txt), 'telefone na saída');
  assert.strictEqual(linha.requisicao.adults, 2);
});

teste('10.1 #4 — Aviasales devolve preço de 1 adulto: gravado ×2 com regra aviasales_x2_adultos', () => {
  const r = NormAvia.normalizar(fixture('aviasales_prices_for_dates.json'), { origem: 'GRU', destino: 'FCO', ida_e_volta: true }, CFG);
  assert.strictEqual(r.descartadas_aeroporto, 1, 'o resultado de VCP tinha de ser descartado');
  assert.strictEqual(r.ofertas.length, 2);
  for (const o of r.ofertas) {
    assert.strictEqual(o.regra_normalizacao, 'aviasales_x2_adultos');
    assert.strictEqual(o.preco_total, o.preco_pp * 2);
    assert.strictEqual(o.confirmada, false);
  }
  assert.strictEqual(r.ofertas[0].preco_total, 9200);
  // a mesma regra do veredito.js, para o node 06b e o veredito nunca divergirem
  assert.deepStrictEqual(Veredito.normalizar(4600, 'aviasales_dates', CFG), { preco_total: 9200, preco_pp: 4600, regra_normalizacao: 'aviasales_x2_adultos' });
});

// ================================================================== cota, retry e coleta

teste('10.1 #6 — conta chega a 50 restantes, depois a 25: aviso em 80%; na trava a SerpApi para e o Aviasales continua; sem Account API valem 200 e 225', () => {
  const conta = (left) => Cota.estado({ total_searches_left: left, this_month_usage: 250 - left, plan_renewal_date: '2027-01-05' }, null, CFG);
  // fonte: Account API, decisão pelas buscas restantes, aviso e trava só na execução que cruza
  assert.strictEqual(conta(51).fonte, 'account_api');
  assert.deepStrictEqual(Cota.avisosDoCruzamento(conta(51), Cota.depoisDoConsumo(conta(51), 1, CFG)), ['aviso_80']);
  assert.deepStrictEqual(Cota.avisosDoCruzamento(conta(50), Cota.depoisDoConsumo(conta(50), 1, CFG)), [], 'aviso repetido');
  assert.deepStrictEqual(Cota.avisosDoCruzamento(conta(26), Cota.depoisDoConsumo(conta(26), 1, CFG)), ['trava']);
  assert.deepStrictEqual(Cota.avisosDoCruzamento(conta(52), Cota.depoisDoConsumo(conta(52), 2, CFG)), ['aviso_80'], 'busca e retry na mesma execução');
  assert.deepStrictEqual([conta(50).aviso, conta(51).aviso, conta(25).travado, conta(26).travado], [true, false, true, false]);
  const fila = [{ rota: 'GRU⇄FCO', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10 }];
  const p = Planejamento.planejar({ data: '2026-12-10', hora: 9, cota: conta(25), fila_detalhe: fila }, CFG);
  assert.strictEqual(p.serpapi, null);
  assert.strictEqual(p.motivo, 'trava');
  assert.strictEqual(p.aviasales.length, 6);
  assert.ok(Planejamento.planejar({ data: '2026-12-10', hora: 0, cota: conta(26) }, CFG).serpapi, 'acima da trava a SerpApi roda');
  // a contagem própria não manda quando a Account API respondeu: 240 usadas por nós, mas a conta diz 100 restantes
  assert.strictEqual(Cota.estado({ total_searches_left: 100, this_month_usage: 150, plan_renewal_date: '2027-01-05' }, 240, CFG).travado, false);
  // plano B: Account API fora do ar ou fora do formato → contagem própria, com 200 e 225, e a saída diz a fonte
  for (const ruim of [null, { error: 'Invalid API key.' }, { total_searches_left: '30' }, { total_searches_left: 30, this_month_usage: 220 }, 'texto']) {
    const c = Cota.extrairConta(ruim);
    assert.strictEqual(c, null, JSON.stringify(ruim));
    const e199 = Cota.estado(c, 199, CFG);
    const e200 = Cota.estado(c, 200, CFG);
    assert.strictEqual(e200.fonte, 'contagem_propria');
    assert.deepStrictEqual(Cota.avisosDoCruzamento(e199, Cota.depoisDoConsumo(e199, 1, CFG)), ['aviso_80']);
    assert.deepStrictEqual(Cota.avisosDoCruzamento(e200, Cota.depoisDoConsumo(e200, 1, CFG)), []);
    const e224 = Cota.estado(c, 224, CFG);
    assert.deepStrictEqual(Cota.avisosDoCruzamento(e224, Cota.depoisDoConsumo(e224, 1, CFG)), ['trava']);
    assert.strictEqual(Planejamento.planejar({ data: '2026-12-10', hora: 9, cota: Cota.estado(c, 225, CFG), fila_detalhe: fila }, CFG).motivo, 'trava');
    assert.ok(Planejamento.planejar({ data: '2026-12-10', hora: 0, cota: e224 }, CFG).serpapi);
  }
  // sem estado de cota nenhum, não gasta busca
  assert.strictEqual(Planejamento.planejar({ data: '2026-12-10', hora: 0 }, CFG).motivo, 'cota_desconhecida');
});

teste('A1 — Account API: a função de extração devolve só os três campos, e a chave nunca sai dela', () => {
  const crua = { account_id: 'conta-ficticia', api_key: 'CHAVE_FALSA_123', account_email: 'ninguem@exemplo.invalid',
    plan_id: 'free', plan_name: 'Free Plan', searches_per_month: 250, plan_searches_left: 120, extra_credits: 0,
    total_searches_left: 120, this_month_usage: 130, this_hour_searches: 1, last_hour_searches: 2, account_rate_limit_per_hour: 250,
    plan_renewal_date: '2027-01-05', nested: { api_key: 'CHAVE_FALSA_123' } };
  const c = Cota.extrairConta(crua);
  assert.deepStrictEqual(Object.keys(c).sort(), ['plan_renewal_date', 'this_month_usage', 'total_searches_left']);
  assert.deepStrictEqual(c, { total_searches_left: 120, this_month_usage: 130, plan_renewal_date: '2027-01-05' });
  const tudo = JSON.stringify([c, Cota.estado(c, 0, CFG), Cota.depoisDoConsumo(Cota.estado(c, 0, CFG), 1, CFG)]);
  assert.ok(!tudo.includes('api_key'), 'campo api_key na saída');
  assert.ok(!tudo.includes('CHAVE_FALSA_123'), 'valor da chave na saída');
  assert.ok(!tudo.includes('exemplo.invalid'), 'e-mail da conta na saída');
  // a saída é um objeto novo: mexer nela não mexe na resposta crua, e vice-versa
  crua.total_searches_left = 1;
  assert.strictEqual(c.total_searches_left, 120);
});

teste('10.1 #7 — busca falha: 1 retry marcado retry = true, consumo registrado, nunca 2', () => {
  const pedido = { fonte: 'serpapi_calendar', modo: 'calendario', rota: 'GRU⇄FCO', perna: 'rt', requisicao: { engine: 'google_flights_calendar' } };
  const inicio = Cota.estado(CONTA_LIVRE, null, CFG);
  const l1 = Buscas.linhaBusca(pedido, { status: 'erro', erro_detalhe: 'timeout' }, { adultos: 2, hora: 0, retry: false });
  const d1 = Cota.decidirRetry(1, true, Cota.depoisDoConsumo(inicio, 1, CFG), CFG);
  assert.deepStrictEqual(d1, { tentar_de_novo: true, retry: true });
  const l2 = Buscas.linhaBusca(pedido, { status: 'erro', erro_detalhe: 'timeout' }, { adultos: 2, hora: 0, retry: d1.retry });
  const d2 = Cota.decidirRetry(2, true, Cota.depoisDoConsumo(inicio, 2, CFG), CFG);
  assert.deepStrictEqual(d2, { tentar_de_novo: false });
  assert.deepStrictEqual([l1.cota_consumida, l1.retry, l2.cota_consumida, l2.retry], [1, false, 1, true]);
  // o retry que cairia na trava não acontece: 26 restantes, a primeira tentativa leva a 25
  const beira = Cota.estado({ total_searches_left: 26, this_month_usage: 224, plan_renewal_date: '2027-01-05' }, null, CFG);
  assert.strictEqual(Cota.decidirRetry(1, true, Cota.depoisDoConsumo(beira, 1, CFG), CFG).tentar_de_novo, false, 'retry na trava');
  assert.strictEqual(Cota.decidirRetry(1, true, Cota.depoisDoConsumo(Cota.estado(null, 223, CFG), 1, CFG), CFG).tentar_de_novo, true, 'plano B abaixo da trava');
  assert.strictEqual(Cota.decidirRetry(1, false, inicio, CFG).tentar_de_novo, false, 'retry sem falha');
});

teste('10.1 #8 — 8 de 24 horas com busca: aviso na conferência das 7h', () => {
  assert.strictEqual(Resumo.coletorParado({ horas_com_busca: 8, horas_esperadas: 24 }, 7, CFG), true);
  assert.strictEqual(Resumo.coletorParado({ horas_com_busca: 8, horas_esperadas: 24 }, 12, CFG), false, 'só às 7h');
  assert.strictEqual(Resumo.coletorParado({ horas_com_busca: 12, horas_esperadas: 24 }, 7, CFG), false, 'metade não é menos da metade');
});

teste('10.1 #9 — painel sem token, com token errado e vencido: nega nos três, e o token não aparece na saída', () => {
  const SEGREDO = 'segredo-de-teste-inventado';
  const linha = { segredo: SEGREDO, valido_ate: '2027-06-01T00:00:00Z' };
  const agora = new Date('2026-12-10T12:00:00Z');
  const casos = [
    PainelToken.validar('', linha, agora),
    PainelToken.validar('outro-valor-qualquer', linha, agora),
    PainelToken.validar(SEGREDO, { segredo: SEGREDO, valido_ate: '2026-12-01T00:00:00Z' }, agora),
  ];
  assert.deepStrictEqual(casos.map((c) => [c.token_valido, c.motivo]), [[false, 'sem_token'], [false, 'token_errado'], [false, 'token_vencido']]);
  const ok = PainelToken.validar(SEGREDO, linha, agora);
  assert.strictEqual(ok.token_valido, true);
  const tudo = JSON.stringify(casos.concat([ok])) + PainelToken.mascarar('erro na consulta com ' + SEGREDO, SEGREDO);
  assert.ok(!tudo.includes(SEGREDO) && !tudo.includes('outro-valor-qualquer'), 'token vazou');
});

// ================================================================== 2 bilhetes

const IDA = { rota: 'GRU→FCO', perna: 'ida', data_ida: '2027-10-05', preco_total: 4400, busca_id: 11, buscado_em: '2026-12-10T05:00:00Z', valido: true, link: 'https://exemplo.invalid/ida' };
const VOLTA = { rota: 'NAP→GRU', perna: 'volta', data_ida: '2027-10-15', preco_total: 4000, busca_id: 12, buscado_em: '2026-12-10T06:00:00Z', valido: true, link: 'https://exemplo.invalid/volta' };

teste('borda — 2 bilhetes: soma as pernas, rota, noites, ids das duas buscas e busca_id da mais recente', () => {
  const ofs = DoisBilhetes.montar([IDA], [VOLTA], CFG);
  assert.strictEqual(ofs.length, 1);
  const o = ofs[0];
  assert.deepStrictEqual([o.rota, o.noites, o.bilhetes, o.preco_total, o.busca_id, o.busca_ida_id, o.busca_volta_id, o.confirmada],
    ['GRU→FCO / NAP→GRU', 10, 2, 8400, 12, 11, 12, false]);
});

function campea(economia) {
  const dois = DoisBilhetes.montar([IDA], [VOLTA], CFG)[0];
  const unico = { rota: dois.rota, perna: 'rt', bilhetes: 1, data_ida: dois.data_ida, noites: dois.noites, preco_total: dois.preco_total + economia };
  const comp = DoisBilhetes.melhorUnicoDoPeriodo(dois, [unico]);
  return { dois, unico, decisao: Veredito.devePerseguirDoisBilhetes(dois, comp && comp.oferta, true, CFG) };
}

teste('10.1 #10 — 2 bilhetes campeão com economia de R$ 150: não vai à confirmação e segue "a confirmar"', () => {
  const { dois, decisao } = campea(150);
  assert.deepStrictEqual(decisao, { perseguir: false, economia: 150 });
  for (const hora of [9, 15]) {
    const p = Planejamento.planejar({ data: '2026-12-10', hora, cota: LIVRE, campea_2b: { oferta: dois, perseguir: decisao.perseguir },
      fila_detalhe: [{ rota: 'GRU⇄FCO', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10 }] }, CFG);
    assert.notStrictEqual(p.motivo, 'confirma_2_bilhetes');
    assert.ok(!p.serpapi || p.serpapi.perna === 'rt', 'gastou busca numa perna');
  }
  const r = Veredito.avaliar(dois, ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: true }), CFG);
  assert.ok(temRotulo(r, 'a confirmar'));
});

teste('10.1 #11 — 2 bilhetes campeão com economia de R$ 600: duas buscas confirmam as pernas; só então pode 🟢, com a comparação', () => {
  const { dois, unico, decisao } = campea(600);
  assert.strictEqual(decisao.perseguir, true);
  const manha = Planejamento.planejar({ data: '2026-12-10', hora: 9, cota: LIVRE, campea_2b: { oferta: dois, perseguir: true } }, CFG);
  const tarde = Planejamento.planejar({ data: '2026-12-10', hora: 15, cota: LIVRE, campea_2b: { oferta: dois, perseguir: true } }, CFG);
  assert.deepStrictEqual([manha.serpapi.perna, manha.serpapi.type, manha.serpapi.data_ida], ['ida', 2, '2027-10-05']);
  assert.deepStrictEqual([tarde.serpapi.perna, tarde.serpapi.type, tarde.serpapi.data_ida, tarde.serpapi.rota], ['volta', 2, '2027-10-15', 'NAP→GRU']);
  // antes de confirmar: nunca 🟢
  const antes = Veredito.avaliar(Object.assign({}, dois, { nivel_google: 'low' }), ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: true }), CFG);
  assert.notStrictEqual(antes.cor, Veredito.COR.VERDE);
  // confirmada, mas sem a comparação: ainda não
  const conf = Object.assign({}, dois, { confirmada: true, nivel_google: 'low', bagagem_despachada: 'nao_informada', link: 'https://exemplo.invalid/ida', link_volta: 'https://exemplo.invalid/volta' });
  assert.notStrictEqual(Veredito.avaliar(conf, ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: false }), CFG).cor, Veredito.COR.VERDE);
  // com a comparação: 🟢, e a mensagem mostra a comparação
  const av = Veredito.avaliar(conf, ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: true }), CFG);
  assert.strictEqual(av.cor, Veredito.COR.VERDE);
  const msg = Mensagem.montar({ quando: '10/12 12:00', periodo: 'manhã', janela: '7h → 12h', itens: [{ oferta: conf, av, ref: { dias_de_historico: 20 }, idade: 'há 3 h', comparacao: { preco_unico: unico.preco_total, rota_unico: unico.rota } }],
    status: { janela: 'ok', horas_com_busca: 24, horas_esperadas: 24, cota: LIVRE, cota_pct: 20.8, avisos: [] } }, CFG);
  assert.ok(msg.includes('bilhetes separados · vs 1 bilhete R$ 9.000 (economia R$ 600)'), msg);
});

teste('10.1 #12 — calendário truncado: datas_recebidas menor que o intervalo; planejamento passa a duas metades', () => {
  const r = NormSerp.normalizar(fixture('google_flights_calendar_type2.json'),
    { engine: 'google_flights_calendar', type: 2, rota: 'NAP→GRU', perna: 'volta', intervalo: { de: '2027-10-10', ate: '2027-11-01' } }, CFG, Bagagem);
  assert.deepStrictEqual([r.datas_recebidas, r.datas_esperadas, r.truncado], [15, 23, true]);
  // 2026-12-11 é dia ímpar: volta A = NAP; truncada, pede a segunda metade. Dia par pede a primeira (e a volta A é FCO).
  const impar = Planejamento.planejar({ data: '2026-12-11', hora: 3, cota: LIVRE, pernas_truncadas: { 'NAP→GRU': true } }, CFG);
  assert.deepStrictEqual([impar.serpapi.rota, impar.serpapi.intervalo], ['NAP→GRU', { de: '2027-10-21', ate: '2027-11-01' }]);
  assert.deepStrictEqual(Planejamento.intervaloDoDia('2027-10-10', '2027-11-01', true, '2026-12-10'), { de: '2027-10-10', ate: '2027-10-20' });
  const semTrunc = Planejamento.planejar({ data: '2026-12-11', hora: 3, cota: LIVRE }, CFG);
  assert.deepStrictEqual(semTrunc.serpapi.intervalo, { de: '2027-10-10', ate: '2027-11-01' });
});

teste('borda — slots da 5.2: par/ímpar pelo dia do mês, 7 slots SerpApi e Aviasales de hora em hora', () => {
  const slots = [];
  for (let h = 0; h < 24; h++) {
    const p = Planejamento.planejar({ data: '2026-12-10', hora: h, cota: LIVRE, fila_detalhe: [{ rota: 'GRU⇄FCO', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10 }] }, CFG);
    assert.strictEqual(p.aviasales.length, 6);
    assert.ok(p.aviasales.every((a) => a.origem !== 'SAO' && a.destino !== 'ROM'));
    if (p.serpapi) {
      slots.push(h);
      assert.ok(!('no_cache' in p.serpapi.requisicao), 'no_cache');
      assert.deepStrictEqual([p.serpapi.requisicao.adults, p.serpapi.requisicao.currency, p.serpapi.requisicao.hl, p.serpapi.requisicao.gl], [2, 'BRL', 'pt', 'br']);
    }
  }
  assert.deepStrictEqual(slots, [0, 1, 2, 3, 4, 9, 15]);
  const par = Planejamento.planejar({ data: '2026-12-10', hora: 1, cota: LIVRE, dias_historico_rt: 20 }, CFG);
  const impar = Planejamento.planejar({ data: '2026-12-11', hora: 1, cota: LIVRE, dias_historico_rt: 20 }, CFG);
  assert.deepStrictEqual([par.serpapi.round_trip_days, impar.serpapi.round_trip_days], [9, 11]);
  assert.strictEqual(Planejamento.planejar({ data: '2026-12-10', hora: 4, cota: LIVRE }, CFG).serpapi.rota, 'BRI→GRU');
  assert.strictEqual(Planejamento.planejar({ data: '2026-12-11', hora: 4, cota: LIVRE }, CFG).serpapi.rota, 'BDS→GRU');
});

teste('10.1 #24 — slot das 01:00 com campeã de 2 bilhetes da noite anterior: não confirma; só bilhete único', () => {
  const { dois } = campea(600);
  const cal00 = NormSerp.normalizar(fixture('google_flights_calendar_type1.json'),
    { engine: 'google_flights_calendar', type: 1, rota: 'GRU⇄FCO', perna: 'rt', round_trip_days: 10, intervalo: { de: '2027-10-01', ate: '2027-10-21' } }, CFG, Bagagem).ofertas;
  const p = Planejamento.planejar({ data: '2026-12-10', hora: 1, cota: LIVRE, dias_historico_rt: 3, calendario_00h: cal00.concat([dois]),
    campea_2b: { oferta: dois, perseguir: true } }, CFG);
  assert.strictEqual(p.motivo, 'adaptativo_detalhe_unico');
  assert.deepStrictEqual([p.serpapi.perna, p.serpapi.bilhetes, p.serpapi.rota, p.serpapi.data_ida], ['rt', 1, 'GRU⇄FCO', '2027-10-05']);
  // sem candidata de bilhete único que qualifique, fica no calendário; nunca vai atrás das pernas
  const nada = Planejamento.planejar({ data: '2026-12-10', hora: 1, cota: LIVRE, dias_historico_rt: 20, min_hist_anterior_rt: 5000,
    calendario_00h: cal00.concat([dois]), campea_2b: { oferta: dois, perseguir: true } }, CFG);
  assert.strictEqual(nada.serpapi.modo, 'calendario');
});

// ================================================================== alertas, resumo e mensagem

const DESTINATARIOS = [
  { nome: 'Pessoa A', numero: 'NUMERO-FALSO-A', recebe_resumo: true, recebe_alerta: true, recebe_operacional: true, ativo: true },
  { nome: 'Pessoa B', numero: 'NUMERO-FALSO-B', recebe_resumo: true, recebe_alerta: true, recebe_operacional: false, ativo: true },
  { nome: 'Pessoa C', numero: 'NUMERO-FALSO-C', recebe_resumo: true, recebe_alerta: true, recebe_operacional: true, ativo: false },
];

teste('10.1 #25 — aviso de cota em 80%: só para quem tem recebe_operacional', () => {
  const antes = Cota.estado({ total_searches_left: 51, this_month_usage: 199, plan_renewal_date: '2027-01-05' }, null, CFG);
  assert.deepStrictEqual(Cota.avisosDoCruzamento(antes, Cota.depoisDoConsumo(antes, 1, CFG)), ['aviso_80']);
  const ligado = Object.assign({}, CFG, { ENVIAR_ALERTAS: true });
  const m = [{ tipo: 'operacional', rota: null, texto: Mensagem.avisoCota('aviso_80', Cota.depoisDoConsumo(antes, 1, CFG), CFG) }];
  assert.deepStrictEqual(Alertas.montarEnvios(m, DESTINATARIOS, ligado).envios.map((e) => e.nome), ['Pessoa A']);
  assert.deepStrictEqual(Alertas.destinatarios(DESTINATARIOS, 'operacional').map((d) => d.nome), ['Pessoa A']);
  assert.deepStrictEqual(Alertas.destinatarios(DESTINATARIOS, 'resumo').map((d) => d.nome), ['Pessoa A', 'Pessoa B']);
});

function item(o, dias, extra) {
  const r = ref(Object.assign({ dias_de_historico: dias }, extra || {}));
  return { oferta: o, av: Veredito.avaliar(o, r, CFG), ref: r, idade: 'há 2 h' };
}
const STATUS = { janela: 'ok', horas_com_busca: 22, horas_esperadas: 24, cota: LIVRE, cota_pct: 16, avisos: [] };
const FORTE = oferta({ preco_total: 9400, preco_pp: 4700, nivel_google: 'low', bagagem_despachada: 'nao_informada', cias: ['Companhia Ficticia A'],
  escalas: 1, via: ['LIS'], duracao_min: 860, tipico_min: 9800, tipico_max: 12500, link: 'https://exemplo.invalid/forte' });

teste('10.1 #14 (mensagem e alerta) — forte candidato no topo com cia, escalas, duração e link; 1 alerta; e na posição dele no Top', () => {
  const it = item(FORTE, 5);
  const outro = item(oferta({ preco_total: 9900, preco_pp: 4950, confirmada: false, link: 'https://exemplo.invalid/nao-confirmada' }), 5);
  const msg = Mensagem.montar({ quando: '10/12 07:00', periodo: 'madrugada', janela: '19h → 7h', itens: [outro, it], status: STATUS }, CFG);
  const linhas = msg.split('\n');
  const iBloco = linhas.indexOf('⭐ *FORTE CANDIDATO* (histórico insuficiente: 5 de 14 dias)');
  const iTop = linhas.findIndex((l) => l.startsWith('*Top '));
  assert.ok(iBloco > 0 && iBloco < iTop, 'bloco do forte candidato não está no topo');
  const bloco = linhas.slice(iBloco, iTop).join('\n');
  for (const t of ['Companhia Ficticia A', '1 escala (LIS)', '14h20', 'https://exemplo.invalid/forte', 'abaixo da faixa típica (R$ 9.800–R$ 12.500)']) assert.ok(bloco.includes(t), t);
  assert.ok(linhas[iTop + 1].startsWith('1. 🟡 ⭐ *R$ 9.400*'), 'não está na posição 1 do Top');
  assert.strictEqual(linhas[iTop].trim(), '*Top 2* (total para 2 · ida e volta)', 'contou duas vezes');
  assert.ok(!msg.includes('https://exemplo.invalid/nao-confirmada'), 'link de oferta não confirmada');
  assert.strictEqual(Alertas.deveAlertar(it.av), true);
  assert.notStrictEqual(it.av.cor, Veredito.COR.VERDE);
});

teste('10.1 #15 — dois fortes candidatos na mesma rota em horas diferentes: os dois na mensagem, 1 alerta só', () => {
  const a = item(FORTE, 5);
  const b = item(Object.assign({}, FORTE, { preco_total: 9300, preco_pp: 4650, data_ida: '2027-10-07', data_volta: '2027-10-17' }), 5);
  let estado = null;
  const envios = [];
  for (const x of [a, b]) {
    if (!Alertas.deveAlertar(x.av)) continue;
    const l = Alertas.limitarPorRotaDia(estado, x.oferta.rota, '2026-12-10');
    estado = l.estado;
    envios.push(l.enviar);
  }
  assert.deepStrictEqual(envios, [true, false]);
  assert.strictEqual(Alertas.limitarPorRotaDia(estado, 'GRU⇄FCO', '2026-12-11').enviar, true, 'o limite é por dia');
  const msg = Mensagem.montar({ quando: '10/12 12:00', periodo: 'manhã', janela: '7h → 12h', itens: [a, b], status: STATUS }, CFG);
  assert.ok(msg.includes('*R$ 9.400*') && msg.includes('*R$ 9.300*'));
  assert.strictEqual((msg.match(/⭐ \*FORTE CANDIDATO\*/g) || []).length, 2);
});

teste('10.1 #13 — dois resumos seguidos sem mudança: o segundo é uma linha curta; forte candidato novo conta como mudança', () => {
  const top = [item(oferta({ preco_total: 9600 }), 5).oferta];
  assert.strictEqual(Resumo.nadaMudou(top, top.slice()), true);
  const d = Resumo.decidirEnvio({ buscas_ok_na_janela: true, total_ofertas: 1, nada_mudou: true });
  assert.deepStrictEqual(d, { acao: 'linha_curta', para: 'resumo' });
  const curta = Mensagem.linhaCurta('10/12 12:00');
  assert.strictEqual(curta.split('\n').length, 1);
  const comForte = [Object.assign({}, top[0], { forte_candidato: true })];
  assert.strictEqual(Resumo.nadaMudou(top, comForte), false);
});

teste('borda — silêncio da 7.4: sem busca bem-sucedida não manda nada; sem oferta, 1 aviso por dia só para operação', () => {
  assert.deepStrictEqual(Resumo.decidirEnvio({ buscas_ok_na_janela: false, total_ofertas: 5 }), { acao: 'nada', para: null });
  assert.deepStrictEqual(Resumo.decidirEnvio({ buscas_ok_na_janela: true, total_ofertas: 0 }), { acao: 'aviso_vazio', para: 'operacional' });
  assert.deepStrictEqual(Resumo.decidirEnvio({ buscas_ok_na_janela: true, total_ofertas: 0, aviso_vazio_ja_enviado_hoje: true }), { acao: 'nada', para: null });
});

teste('borda — mensagem: faixa típica some sem o campo, idade em toda linha do Top, link do painel só com token', () => {
  const semFaixa = item(Object.assign({}, FORTE, { tipico_min: null, tipico_max: null }), 5);
  const msg = Mensagem.montar({ quando: '10/12 07:00', periodo: 'madrugada', janela: '19h → 7h', itens: [semFaixa], status: STATUS,
    melhor_por_rota: [{ rota: 'GRU⇄FCO', preco_total: 9400, data_ida: '2027-10-05', novo_minimo: true, idade: 'há 2 h' }] }, CFG);
  assert.ok(msg.includes('abaixo da faixa típica\n') || /abaixo da faixa típica$/m.test(msg), 'faixa vazia apareceu');
  assert.ok(!msg.includes('típico Google'));
  assert.ok(msg.includes('🔥 novo mínimo'));
  assert.ok(msg.includes('média 7d — · há 2 h'));
  assert.ok(!msg.includes('📊'), 'linha do painel sem token');
  const comPainel = Mensagem.montar({ quando: 'x', periodo: 'x', janela: 'x', itens: [semFaixa], status: STATUS, link_painel: 'https://exemplo.invalid/painel' }, CFG);
  assert.ok(comPainel.includes('📊 https://exemplo.invalid/painel  ⚠️ não compartilhe'));
});

// ================================================================== A2: envios desligados (v11, 7.3)

const LIGADO = Object.assign({}, CFG, { ENVIAR_ALERTAS: true });
const DESLIGADO = Object.assign({}, CFG, { ENVIAR_ALERTAS: false });

// Uma execução do W1 do ponto de vista dos nodes 13 e 14b: limite por rota e dia, depois os envios.
function rodadaDeAlertas(cfg, estado, alertas, avisosCota) {
  const lim = Alertas.aplicarLimite(alertas, estado, '2026-12-10', cfg);
  const mensagens = lim.permitidos.map((a) => ({ tipo: 'alerta', rota: a.rota, texto: a.texto }))
    .concat((avisosCota || []).map((t) => ({ tipo: 'operacional', rota: null, texto: t })));
  return { lim, env: Alertas.montarEnvios(mensagens, DESTINATARIOS, cfg) };
}
const DOIS_ALERTAS = [{ rota: 'GRU⇄FCO', texto: 'alerta 1' }, { rota: 'GRU⇄FCO', texto: 'alerta 2' }, { rota: 'GRU→FCO / NAP→GRU', texto: 'alerta 3' }];

teste('A2 — passo 8: ENVIAR_ALERTAS ligado no config.js (e portanto no 00_config do W1)', () => {
  assert.strictEqual(CFG.ENVIAR_ALERTAS, true);
  const c = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'v13', 'Voos_Italia_Coleta.json'), 'utf8')).nodes.find((n) => n.name === '00_config').parameters.jsCode;
  assert.ok(/\n  ENVIAR_ALERTAS: true,\n/.test(c), 'o 00_config do W1 não ligou');
});

teste('A2 — desligado: a decisão é a mesma de ligado (veredito, limite, destinatários, aviso de cota) e a saída diz o que seria enviado', () => {
  const av = item(FORTE, 5).av;
  assert.strictEqual(Alertas.deveAlertar(av), true, 'o veredito decide igual');
  const a = rodadaDeAlertas(DESLIGADO, null, DOIS_ALERTAS, ['cota 80%']);
  const b = rodadaDeAlertas(LIGADO, null, DOIS_ALERTAS, ['cota 80%']);
  assert.deepStrictEqual(a.lim.permitidos, b.lim.permitidos);
  assert.deepStrictEqual(a.lim.bloqueados, b.lim.bloqueados);
  assert.deepStrictEqual(a.lim.permitidos.map((x) => x.texto), ['alerta 1', 'alerta 3'], '1 por rota, também desligado');
  assert.deepStrictEqual(a.env.seria_enviado, b.env.seria_enviado);
  assert.deepStrictEqual(a.env.seria_enviado.map((x) => [x.tipo, x.para.join('+')]),
    [['alerta', 'Pessoa A+Pessoa B'], ['alerta', 'Pessoa A+Pessoa B'], ['operacional', 'Pessoa A']]);
  assert.ok(!JSON.stringify(a.env.seria_enviado).includes('NUMERO-FALSO'), 'o registro do que seria enviado não leva número');
});

teste('A2 — desligado: nada é enviado', () => {
  const a = rodadaDeAlertas(DESLIGADO, null, DOIS_ALERTAS, ['cota 80%']);
  assert.strictEqual(a.env.enviar_ligado, false);
  assert.deepStrictEqual(a.env.envios, []);
});

teste('A2 — desligado: o limite de 1 por rota por dia não é gasto (o passo 8 começa com ele inteiro)', () => {
  const antes = { dia: '2026-12-10', rotas: ['GRU→FCO / BDS→GRU'] };
  const copia = JSON.parse(JSON.stringify(antes));
  const a = rodadaDeAlertas(DESLIGADO, antes, DOIS_ALERTAS, []);
  assert.strictEqual(a.lim.gravar_estado, false);
  assert.deepStrictEqual(a.lim.estado, copia, 'estado mudou com os envios desligados');
  assert.deepStrictEqual(antes, copia, 'o estado de entrada foi alterado');
  // nada gasto: ligando depois, no mesmo dia, as duas rotas ainda alertam
  const depois = rodadaDeAlertas(LIGADO, a.lim.estado, DOIS_ALERTAS, []);
  assert.deepStrictEqual(depois.lim.permitidos.map((x) => x.texto), ['alerta 1', 'alerta 3']);
});

teste('A2 — ligado: envia como antes e gasta o limite; a segunda rodada do dia na mesma rota não envia', () => {
  const r1 = rodadaDeAlertas(LIGADO, null, DOIS_ALERTAS, ['cota 80%']);
  assert.strictEqual(r1.env.enviar_ligado, true);
  assert.deepStrictEqual(r1.env.envios.map((e) => e.texto + '→' + e.numero),
    ['alerta 1→NUMERO-FALSO-A', 'alerta 1→NUMERO-FALSO-B', 'alerta 3→NUMERO-FALSO-A', 'alerta 3→NUMERO-FALSO-B', 'cota 80%→NUMERO-FALSO-A']);
  assert.strictEqual(r1.lim.gravar_estado, true);
  assert.deepStrictEqual(r1.lim.estado, { dia: '2026-12-10', rotas: ['GRU⇄FCO', 'GRU→FCO / NAP→GRU'] });
  const r2 = rodadaDeAlertas(LIGADO, r1.lim.estado, [{ rota: 'GRU⇄FCO', texto: 'alerta 4' }], []);
  assert.deepStrictEqual(r2.env.envios, []);
  assert.strictEqual(r2.lim.gravar_estado, false);
  // e o mesmo que limitarPorRotaDia sempre fez (10.1 #15)
  assert.strictEqual(Alertas.limitarPorRotaDia(r1.lim.estado, 'GRU⇄FCO', '2026-12-10').enviar, false);
});

teste('A2 — textos: alerta de forte candidato e de 🟢 novo mínimo, aviso de cota com a fonte; nenhum número de telefone', () => {
  const forte = item(FORTE, 5);
  const tf = Mensagem.alerta(forte, CFG);
  assert.ok(tf.includes('⭐ *FORTE CANDIDATO* (histórico insuficiente: 5 de 14 dias)') && tf.includes('https://exemplo.invalid/forte'), tf);
  const verde = item(oferta({ preco_total: 8800, preco_pp: 4400, nivel_google: 'low', link: 'https://exemplo.invalid/verde' }), 20,
    { min_hist_anterior: 9100, media_7d: 9500 });
  assert.strictEqual(verde.av.cor, Veredito.COR.VERDE);
  assert.strictEqual(Alertas.deveAlertar(verde.av), true);
  const tv = Mensagem.alerta(verde, CFG);
  assert.ok(tv.includes('🟢 🔥 *novo mínimo* · *R$ 8.800*') && tv.includes('mín. anterior R$ 9.100'), tv);
  const c = Mensagem.avisoCota('trava', Cota.estado(null, 225, CFG), CFG);
  assert.ok(c.includes('contagem própria'), c);
});

// ================================================================== A3: um dia inteiro simulado (0 * * * *)

// Roda o planejamento nas 24 horas de um dia, como o W1 de hora em hora: a cota é relida a cada hora e cada busca
// SerpApi gasta 1; o calendário das 00:00 vem da fixture e alimenta o slot adaptativo das 01:00.
function diaSimulado(data, restantesIniciais, entradaExtra) {
  let restantes = restantesIniciais;
  let cal00 = [];
  const serp = [];
  let aviasales = 0;
  const travadas = [];
  const fila = [{ rota: 'GRU→FCO / NAP→GRU', data_ida: '2027-10-07', data_volta: '2027-10-17', noites: 10 }];
  for (let hora = 0; hora < 24; hora++) {
    const cota = Cota.estado({ total_searches_left: restantes, this_month_usage: 250 - restantes, plan_renewal_date: '2027-01-05' }, null, CFG);
    const p = Planejamento.planejar(Object.assign({ data, hora, cota, calendario_00h: cal00, fila_detalhe: fila }, entradaExtra || {}), CFG);
    aviasales += p.aviasales.length;
    if (cota.travado && p.serpapi) travadas.push(hora);
    if (p.serpapi) {
      serp.push({ hora, modo: p.serpapi.modo, motivo: p.motivo });
      restantes -= 1;
      if (hora === CFG.horas_slots.cal_rt_10) {
        cal00 = NormSerp.normalizar(fixture('google_flights_calendar_type1.json'), p.serpapi, CFG, Bagagem).ofertas;
      }
    }
  }
  return { serp, aviasales, travadas, restantes };
}

teste('A3 — dia simulado: 24 horas dão 7 buscas SerpApi e 144 chamadas Aviasales; o slot adaptativo vira detalhe', () => {
  const d = diaSimulado('2026-12-10', 200, { dias_historico_rt: 3 });
  assert.deepStrictEqual(d.serp.map((x) => x.hora), [0, 1, 2, 3, 4, 9, 15]);
  assert.strictEqual(d.aviasales, 144);
  assert.strictEqual(d.serp.find((x) => x.hora === 1).motivo, 'adaptativo_detalhe_unico');
  assert.deepStrictEqual(d.travadas, []);
});

teste('A3 — dia simulado: o slot adaptativo continua calendário quando nada qualifica; ainda 7 e 144', () => {
  const d = diaSimulado('2026-12-11', 200, { dias_historico_rt: 20, min_hist_anterior_rt: 5000 });
  assert.deepStrictEqual(d.serp.map((x) => x.hora), [0, 1, 2, 3, 4, 9, 15]);
  assert.strictEqual(d.aviasales, 144);
  assert.deepStrictEqual([d.serp.find((x) => x.hora === 1).modo, d.serp.find((x) => x.hora === 1).motivo], ['calendario', 'calendario_rt_11']);
});

teste('A3 — dia simulado com a trava no meio: nenhuma busca SerpApi depois dela; o Aviasales segue com 144', () => {
  const d = diaSimulado('2026-12-10', 28, { dias_historico_rt: 3 });
  assert.deepStrictEqual(d.serp.map((x) => x.hora), [0, 1, 2], 'parou ao chegar em 25 restantes');
  assert.strictEqual(d.restantes, 25);
  assert.deepStrictEqual(d.travadas, []);
  assert.strictEqual(d.aviasales, 144);
});

teste('5.6 — 2 bilhetes: confirmada só com as duas pernas detalhadas; escalas e duração pelo maior; bagagem paga em uma reprova', () => {
  const idaC = Object.assign({}, IDA, { confirmada: true, escalas: 0, duracao_min: 700, cias: ['XA'], bagagem_despachada: 'incluida' });
  const voltaC = Object.assign({}, VOLTA, { confirmada: true, escalas: 1, duracao_min: 900, cias: ['XB'], bagagem_despachada: 'incluida' });
  const so1 = DoisBilhetes.montar([idaC], [VOLTA], CFG)[0];
  assert.strictEqual(so1.confirmada, false, 'uma perna só não confirma');
  const duas = DoisBilhetes.montar([idaC], [voltaC], CFG)[0];
  assert.deepStrictEqual([duas.confirmada, duas.escalas, duas.duracao_min, duas.cias, duas.bagagem_despachada], [true, 1, 900, ['XA', 'XB'], 'incluida']);
  const paga = DoisBilhetes.montar([idaC], [Object.assign({}, voltaC, { bagagem_despachada: 'nao_incluida' })], CFG)[0];
  assert.strictEqual(paga.bagagem_despachada, 'nao_incluida');
  assert.strictEqual(DoisBilhetes.montar([IDA], [VOLTA], CFG)[0].escalas, null, 'calendário não inventa escalas');
});

// ================================================================== W1: os Code nodes do JSON, rodados com banco e APIs simulados

const W1_ARQ = path.join(SRC, '..', 'v13', 'Voos_Italia_Coleta.json'); // v13 congelada para reversão; a v14 tem os testes em v14/
const W1 = fs.existsSync(W1_ARQ) ? JSON.parse(fs.readFileSync(W1_ARQ, 'utf8')) : null;
const noW1 = (nome) => W1.nodes.find((n) => n.name === nome);

// Roda o jsCode de um Code node do JSON como o n8n roda: $('nome'), $input e $getWorkflowStaticData.
function rodarCode(nome, saidas, entrada, staticData) {
  const ref = (n) => {
    if (!(n in saidas)) return { isExecuted: false, all() { throw new Error('nó não executado: ' + n); }, first() { throw new Error('nó não executado: ' + n); } };
    const its = saidas[n];
    return { isExecuted: true, all: () => its, first: () => its[0] };
  };
  const inp = entrada || [];
  const fn = new Function('$', '$input', '$getWorkflowStaticData', noW1(nome).parameters.jsCode);
  const out = fn(ref, { all: () => inp, first: () => inp[0] }, () => staticData || {});
  saidas[nome] = out;
  return out;
}
const j0 = (its) => its[0].json;

function filaFalsa(hora, extra) {
  return Object.assign({ data: '2026-12-10', hora, cota_propria: 40, dias_historico_rt: 3, min_hist_anterior_rt: null,
    historico: { 'GRU⇄FCO': 5 }, referencias: [], min_valido: {}, calendario_00h: [], unicos_hoje: [], campea_dia: null,
    alvo_manha: null, fila_detalhe: [{ rota: 'GRU⇄FCO', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10, preco_total: 9400 }],
    pernas: [], pernas_truncadas: {} }, extra || {});
}
const CONTA_CRUA = { api_key: 'CHAVE_FALSA_123', account_email: 'ninguem@exemplo.invalid', total_searches_left: 150, this_month_usage: 100, plan_renewal_date: '2027-01-05' };

// Uma hora inteira do W1, do 00 ao 14b. respostas: { serpapi: [resp1, resp2?], aviasales: (pedido) => resp, inseridas: [ofertas] }
function horaW1(hora, respostas, opcoes) {
  const o = opcoes || {};
  const s = {};
  rodarCode('00_config', s, []);
  if (o.cfg) s['00_config'] = [{ json: Object.assign({}, j0(s['00_config']), o.cfg) }];
  s['02_ler_fila'] = [{ json: filaFalsa(hora, o.fila) }];
  s['02a_ler_conta_serpapi'] = [{ json: o.conta === undefined ? CONTA_CRUA : o.conta }];
  rodarCode('02b_extrair_conta', s, s['02a_ler_conta_serpapi']);
  rodarCode('03_planejar_slot', s, s['02b_extrair_conta']);
  const p = j0(s['03_planejar_slot']);
  if (p.tem_serpapi) {
    s['05a_buscar_serpapi'] = [{ json: respostas.serpapi[0] }];
    rodarCode('05c_conferir_serpapi', s, s['05a_buscar_serpapi']);
    if (j0(s['05c_conferir_serpapi']).tentar_de_novo) s['05e_buscar_serpapi_retry'] = [{ json: respostas.serpapi[1] }];
    rodarCode('06a_normalizar_serpapi', s, []);
  }
  rodarCode('05f_pedidos_aviasales', s, []);
  const pedidos = s['05f_pedidos_aviasales'];
  if (!pedidos[0].json.sem_aviasales) {
    s['05b_buscar_aviasales'] = pedidos.map((it, i) => ({ json: respostas.aviasales(it.json.pedido), pairedItem: { item: i } }));
    rodarCode('06b_normalizar_aviasales', s, s['05b_buscar_aviasales']);
  }
  rodarCode('07_juntar', s, []);
  const lote = j0(s['07_juntar']).buscas;
  s['08_gravar_buscas'] = lote.map((b) => ({ json: { k: b.k, id: String(1000 + b.k) } }));
  rodarCode('08b_ligar_ofertas', s, s['08_gravar_buscas']);
  const ins = (respostas.inseridas || []).map((x, i) => ({ json: { oferta: Object.assign({ id: 5000 + i }, x) } }));
  s['09_gravar_ofertas'] = ins.length ? ins : [{ json: {} }];
  rodarCode('10_montar_2_bilhetes', s, s['09_gravar_ofertas']);
  s['11_gravar_2_bilhetes'] = [{ json: {} }];
  rodarCode('12_ha_alerta_imediato', s, s['11_gravar_2_bilhetes']);
  const sd = o.staticData || {};
  const m13 = rodarCode('13_limite_1_por_rota_dia', s, s['12_ha_alerta_imediato'], sd);
  if (m13.length) {
    s['14_ler_destinatarios'] = DESTINATARIOS.filter((d) => d.ativo).map((d) => ({ json: d }));
    rodarCode('14b_montar_envios', s, s['14_ler_destinatarios']);
  }
  return { s, p, sd };
}
const AVIA_FIX = () => fixture('aviasales_prices_for_dates.json');
const avPorPedido = (ped) => (ped.ida_e_volta ? AVIA_FIX() : { success: true, currency: 'brl', data: [] });

teste('W1 simulado — hora sem SerpApi (05h): o fluxo chega ao 08 com as 6 buscas do Aviasales e o marcador', () => {
  const h = horaW1(5, { aviasales: avPorPedido });
  assert.strictEqual(h.p.tem_serpapi, false);
  assert.strictEqual(h.p.plano.motivo, 'sem_slot_serpapi');
  const j = j0(h.s['07_juntar']);
  assert.strictEqual(j.buscas.length, 6);
  assert.ok(j.marcadores.includes('sem busca SerpApi nesta hora'));
  assert.ok(j.buscas.every((b) => b.fonte === 'aviasales_dates' && b.cota_consumida === 0 && b.retry === false));
  assert.strictEqual(h.s['08_gravar_buscas'].length, 6, 'o 08 recebe as buscas da hora');
  assert.ok(j0(h.s['08b_ligar_ofertas']).ofertas.length > 0 && j0(h.s['08b_ligar_ofertas']).ofertas.every((o) => o.busca_id >= 1000));
  assert.strictEqual(j.cota_gasta, 0);
});

teste('W1 simulado — hora 00: calendário da SerpApi + Aviasales, 7 buscas gravadas, ofertas com sanidade', () => {
  const h = horaW1(0, { serpapi: [fixture('google_flights_calendar_type1.json')], aviasales: avPorPedido });
  const j = j0(h.s['07_juntar']);
  assert.strictEqual(j.buscas.length, 7);
  assert.deepStrictEqual([j.buscas[0].fonte, j.buscas[0].cota_consumida, j.buscas[0].retry, j.buscas[0].status], ['serpapi_calendar', 1, false, 'ok']);
  assert.strictEqual(j.cota_gasta, 1);
  assert.ok(j.ofertas.length > 5 && j.ofertas.every((o) => typeof o.valido === 'boolean' && o.k >= 0));
  assert.strictEqual(j.serpapi_falhou, false);
});

teste('W1 simulado — SerpApi falha duas vezes: 2 linhas (retry false e true), erro limpo da chave, e o 11b vai parar o workflow', () => {
  const erro = { error: { message: 'Request failed: https://serpapi.com/search.json?engine=google_flights&api_key=CHAVE_FALSA_123 timeout' } };
  const h = horaW1(9, { serpapi: [erro, erro], aviasales: avPorPedido });
  assert.strictEqual(j0(h.s['05c_conferir_serpapi']).tentar_de_novo, true);
  const a = j0(h.s['06a_normalizar_serpapi']);
  assert.deepStrictEqual(a.buscas.map((b) => [b.status, b.retry, b.cota_consumida]), [['erro', false, 1], ['erro', true, 1]]);
  const j = j0(h.s['07_juntar']);
  assert.strictEqual(j.serpapi_falhou, true);
  assert.strictEqual(j.cota_gasta, 2);
  assert.ok(!JSON.stringify(h.s['07_juntar']).includes('CHAVE_FALSA_123'), 'a chave foi para voos.buscas');
  assert.ok(noW1('11b_serpapi_falhou').parameters.conditions.conditions[0].leftValue.includes("$('07_juntar').first().json.serpapi_falhou === true"));
});

teste('W1 simulado — a resposta da Account API (com a chave) não passa do 02b; Account API fora do ar → contagem própria', () => {
  const h = horaW1(0, { serpapi: [fixture('google_flights_calendar_type1.json')], aviasales: avPorPedido });
  assert.deepStrictEqual(Object.keys(j0(h.s['02b_extrair_conta'])).sort(), ['conta', 'conta_lida']);
  for (const [nome, its] of Object.entries(h.s)) {
    if (nome === '02a_ler_conta_serpapi') continue;
    const t = JSON.stringify(its);
    assert.ok(!t.includes('CHAVE_FALSA_123') && !t.includes('ninguem@exemplo.invalid'), 'dado da conta na saída de ' + nome);
  }
  assert.strictEqual(j0(h.s['03_planejar_slot']).cota_inicio.fonte, 'account_api');
  const fora = horaW1(0, { serpapi: [fixture('google_flights_calendar_type1.json')], aviasales: avPorPedido }, { conta: { error: { message: 'timeout' } } });
  assert.deepStrictEqual([j0(fora.s['03_planejar_slot']).cota_inicio.fonte, j0(fora.s['03_planejar_slot']).cota_inicio.usadas], ['contagem_propria', 40]);
});

teste('W1 simulado — forte candidato gravado: desligado registra o que seria enviado, sem número e sem gastar o limite; ligado envia e grava o limite', () => {
  const forte = Object.assign({}, FORTE, { busca_id: 1000 });
  const off = horaW1(9, { serpapi: [fixture('google_flights_type1.json')], aviasales: avPorPedido, inseridas: [forte] }, { cfg: { ENVIAR_ALERTAS: false } });
  const a12 = j0(off.s['12_ha_alerta_imediato']);
  assert.strictEqual(a12.alertas.length, 1);
  assert.strictEqual(a12.alertas[0].forte_candidato, true);
  const b = off.s['14b_montar_envios'];
  assert.strictEqual(b.length, 1);
  assert.strictEqual(b[0].json.enviar, false);
  assert.deepStrictEqual(b[0].json.seria_enviado.map((x) => x.para.join('+')), ['Pessoa A+Pessoa B']);
  assert.ok(!JSON.stringify(b).includes('NUMERO-FALSO'), 'número no registro do que seria enviado');
  assert.deepStrictEqual(off.sd, {}, 'staticData mudou com os envios desligados');
  const on = horaW1(9, { serpapi: [fixture('google_flights_type1.json')], aviasales: avPorPedido, inseridas: [forte] }, { cfg: { ENVIAR_ALERTAS: true } });
  assert.deepStrictEqual(on.s['14b_montar_envios'].map((x) => [x.json.enviar, x.json.numero]), [[true, 'NUMERO-FALSO-A'], [true, 'NUMERO-FALSO-B']]);
  assert.deepStrictEqual(on.sd.limite_alerta, { dia: '2026-12-10', rotas: ['GRU⇄FCO'] });
  const de_novo = horaW1(15, { serpapi: [fixture('google_flights_type1.json')], aviasales: avPorPedido, inseridas: [forte] }, { cfg: { ENVIAR_ALERTAS: true }, staticData: on.sd });
  assert.strictEqual(de_novo.s['14b_montar_envios'], undefined, 'segundo alerta da rota no dia');
});

teste('W1 simulado — cota cruza os 50 restantes nesta hora: aviso operacional só para quem opera', () => {
  const conta51 = Object.assign({}, CONTA_CRUA, { total_searches_left: 51 });
  const h = horaW1(0, { serpapi: [fixture('google_flights_calendar_type1.json')], aviasales: avPorPedido }, { conta: conta51, cfg: { ENVIAR_ALERTAS: true } });
  assert.deepStrictEqual(j0(h.s['12_ha_alerta_imediato']).avisos_cota_tipos, ['aviso_80']);
  assert.deepStrictEqual(h.s['14b_montar_envios'].map((x) => [x.json.tipo, x.json.numero]), [['operacional', 'NUMERO-FALSO-A']]);
});

teste('W1 simulado — 2 bilhetes: pernas do banco + pernas da hora viram ofertas com busca_id das pernas', () => {
  const h = horaW1(3, { serpapi: [fixture('google_flights_calendar_type2.json')], aviasales: avPorPedido },
    { fila: { pernas: [Object.assign({}, IDA, { busca_id: 900 })], pernas_truncadas: {} } });
  const ofs = j0(h.s['10_montar_2_bilhetes']).ofertas;
  assert.ok(ofs.length > 0, 'nenhuma combinação');
  assert.ok(ofs.every((o) => o.bilhetes === 2 && o.busca_ida_id === 900 && o.busca_volta_id >= 1000 && o.confirmada === false && typeof o.valido === 'boolean'));
});

// ================================================================== W1: estrutura do JSON (8.4, 8.6, 9.1 e os quatro cuidados)

teste('W1 — 22 completo: cada Code node começa com os módulos do manifesto, na ordem, idênticos aos arquivos', () => {
  const manifesto = JSON.parse(fs.readFileSync(path.join(SRC, 'manifesto_sha256.json'), 'utf8'));
  const m = manifesto.w1_code_nodes;
  const codeNodes = W1.nodes.filter((n) => n.type === 'n8n-nodes-base.code').map((n) => n.name).sort();
  assert.deepStrictEqual(m.nos.map((x) => x.no).sort(), codeNodes, 'Code node sem registro no manifesto (ou registro sem node)');
  for (const x of m.nos) {
    const prefixo = x.modulos.map((md) => {
      const t = fs.readFileSync(path.join(SRC, md.arquivo), 'utf8');
      assert.strictEqual(sha256(t), md.sha256, md.arquivo + ' mudou e o manifesto não (rode montar_w1.js)');
      return t;
    }).join('');
    const js = noW1(x.no).parameters.jsCode;
    assert.ok(typeof js === 'string' && js.slice(0, prefixo.length) === prefixo, x.no + ': o começo do jsCode diverge dos módulos (rode montar_w1.js)');
    assert.ok(js.length > prefixo.length, x.no + ': sem código próprio');
  }
  assert.ok(m.nos.find((x) => x.no === '06a_normalizar_serpapi').modulos.map((y) => y.arquivo).join(',').startsWith('bagagem.js,normalizar_serpapi.js'));
  assert.strictEqual(m.nos.find((x) => x.no === '12_ha_alerta_imediato').modulos[0].arquivo, 'veredito.js');
  assert.strictEqual(m.nos.find((x) => x.no === '00_config').modulos[0].arquivo, 'config.js');
});

teste('W1 — configuração de 8.6, credencial de cada nó pela tabela 8.2 e nós de 8.4', () => {
  // Passo 7 (C.1): saveDataSuccessExecution volta a 'none' (o 'all' do passo 6 era temporário).
  assert.deepStrictEqual(W1.settings, { executionOrder: 'v1', timezone: 'America/Sao_Paulo', errorWorkflow: 'FMJxBOdhzPi7e74h',
    saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all', availableInMCP: false });
  assert.strictEqual(W1.active, false);
  assert.deepStrictEqual(W1.tags, ['VIAGEM']);
  const t = noW1('01_agendamento_slot').parameters.rule.interval[0];
  assert.deepStrictEqual([t.field, t.expression], ['cronExpression', '0 * * * *']);
  const SERP = ['httpQueryAuth', 'aaoIxZBpn4dZnmNw', 'Google Voos (SerpApi)'];
  const esperado = {
    '05a_buscar_serpapi': SERP, '05e_buscar_serpapi_retry': SERP,
    '05b_buscar_aviasales': ['httpHeaderAuth', '6yUxxXTV6eWONdTA', 'Travelpayouts Token'],
    '15_enviar_alerta': ['httpHeaderAuth', 'HUdYU4DsaLiopzhL', 'Header Auth - Evolution Camburí'],
  };
  for (const n of W1.nodes) {
    const c = n.credentials;
    if (n.type === 'n8n-nodes-base.postgres') { assert.deepStrictEqual(c, { postgres: { id: 'ESsOJiJVbTZ5O5Ux', name: 'postgres_cloudfy' } }, n.name); continue; }
    if (esperado[n.name]) { const [tipo, id, nome] = esperado[n.name]; assert.deepStrictEqual(c, { [tipo]: { id, name: nome } }, n.name); continue; }
    assert.strictEqual(c, undefined, n.name + ' tem credencial que não devia');
  }
  for (const nome of ['00_config', '01_agendamento_slot', '02_ler_fila', '02a_ler_conta_serpapi', '02b_extrair_conta', '03_planejar_slot',
    '04_tem_busca_serpapi', '05a_buscar_serpapi', '05b_buscar_aviasales', '06a_normalizar_serpapi', '06b_normalizar_aviasales', '07_juntar',
    '08_gravar_buscas', '09_gravar_ofertas', '10_montar_2_bilhetes', '11_gravar_2_bilhetes', '12_ha_alerta_imediato',
    '13_limite_1_por_rota_dia', '14_ler_destinatarios', '15_enviar_alerta']) assert.ok(noW1(nome), 'falta ' + nome);
  assert.ok(W1.nodes.every((n) => n.type === 'n8n-nodes-base.stickyNote' || /^\d\d[a-z]?_[a-z0-9_]+$/.test(n.name)), 'nome fora da convenção');
});

teste('W1 — cuidado 2: retry da SerpApi explícito (sem retryOnFail no 05a/05e, erro vira dado); Aviasales com retry nativo', () => {
  for (const n of ['05a_buscar_serpapi', '05e_buscar_serpapi_retry', '02a_ler_conta_serpapi']) {
    assert.ok(!noW1(n).retryOnFail, n + ' com retry nativo');
    assert.strictEqual(noW1(n).onError, 'continueRegularOutput', n + ' para o workflow no erro');
  }
  assert.deepStrictEqual([noW1('05b_buscar_aviasales').retryOnFail, noW1('05b_buscar_aviasales').maxTries, noW1('05b_buscar_aviasales').waitBetweenTries], [true, 2, 2000]);
});

// Os nós alcançáveis a partir de um nó, seguindo as conexões; para provar que toda hora chega à gravação sem Merge.
function alcancaveis(de, ignorar) {
  const vistos = new Set([de]);
  const fila = [de];
  while (fila.length) {
    const n = fila.shift();
    for (const saida of ((W1.connections[n] || {}).main || [])) for (const c of saida || []) {
      if (ignorar && ignorar(n, c.node)) continue;
      if (!vistos.has(c.node)) { vistos.add(c.node); fila.push(c.node); }
    }
  }
  return vistos;
}

teste('W1 — cuidado 1: toda hora chega ao 08_gravar_buscas, com ou sem SerpApi, sem nó Merge', () => {
  assert.ok(!W1.nodes.some((n) => n.type === 'n8n-nodes-base.merge'), 'há Merge');
  const semSerp = alcancaveis('01_agendamento_slot', (de, para) => de === '04_tem_busca_serpapi' && para === '05a_buscar_serpapi');
  assert.ok(semSerp.has('08_gravar_buscas'), 'hora sem SerpApi não chega ao 08');
  const semNada = alcancaveis('01_agendamento_slot', (de, para) => (de === '04_tem_busca_serpapi' && para === '05a_buscar_serpapi') || (de === '05g_tem_aviasales' && para === '05b_buscar_aviasales'));
  assert.ok(semNada.has('08_gravar_buscas'), 'hora sem nenhuma chamada não chega ao 08');
  assert.deepStrictEqual(W1.connections['04_tem_busca_serpapi'].main.map((s) => s.map((c) => c.node)), [['05a_buscar_serpapi'], ['05f_pedidos_aviasales']]);
  assert.deepStrictEqual(W1.connections['05g_tem_aviasales'].main.map((s) => s.map((c) => c.node)), [['05b_buscar_aviasales'], ['07_juntar']]);
  const s = {};
  s['00_config'] = [{ json: CFG }];
  s['03_planejar_slot'] = [{ json: { plano: { aviasales: [] } } }];
  assert.deepStrictEqual(rodarCode('05f_pedidos_aviasales', s, []).map((x) => x.json), [{ sem_aviasales: true }]);
});

teste('W1 — cuidado 3: falha da SerpApi e do banco terminam em erro (W4), depois de gravar', () => {
  assert.strictEqual(noW1('11c_parar_serpapi_falhou').type, 'n8n-nodes-base.stopAndError');
  assert.strictEqual(noW1('02g_parar_banco_fora').type, 'n8n-nodes-base.stopAndError');
  assert.deepStrictEqual(W1.connections['11_gravar_2_bilhetes'].main[0].map((c) => c.node).sort(), ['11b_serpapi_falhou', '12_ha_alerta_imediato']);
  assert.ok(noW1('11b_serpapi_falhou').position[1] > noW1('12_ha_alerta_imediato').position[1]);
  for (const n of ['08_gravar_buscas', '09_gravar_ofertas', '11_gravar_2_bilhetes']) assert.ok(!noW1(n).onError, n + ' engole erro de gravação');
  assert.deepStrictEqual(W1.connections['02_ler_fila'].main[1].map((c) => c.node), ['02e_esperar_banco']);
  assert.deepStrictEqual(W1.connections['02f_ler_fila_de_novo'].main[1].map((c) => c.node), ['02g_parar_banco_fora']);
});

teste('W1 — cuidado 4: SQL só com parâmetro (lote jsonb em $1), ofertas com on conflict do nothing, 08 devolve ids', () => {
  for (const n of ['08_gravar_buscas', '09_gravar_ofertas', '11_gravar_2_bilhetes']) {
    const p = noW1(n).parameters;
    assert.ok(/jsonb_to_recordset\(\$1::jsonb\)/.test(p.query), n);
    assert.ok(!p.query.includes('{{'), n + ': expressão dentro do SQL');
    assert.ok(/^=\{\{ \[ JSON\.stringify\(.+\) \] \}\}$/.test(p.options.queryReplacement), n + ': parâmetro não é um array de um item');
  }
  assert.ok(/returning id/.test(noW1('08_gravar_buscas').parameters.query));
  for (const n of ['09_gravar_ofertas', '11_gravar_2_bilhetes']) assert.ok(/on conflict do nothing/.test(noW1(n).parameters.query));
  for (const n of ['02_ler_fila', '02f_ler_fila_de_novo', '14_ler_destinatarios']) {
    assert.ok(!noW1(n).parameters.query.includes('{{') && !noW1(n).parameters.options.queryReplacement, n);
    assert.ok(!/\b(insert|update|delete)\b/i.test(noW1(n).parameters.query.replace(/--.*$/gm, '')), n + ' escreve');
  }
  assert.strictEqual(noW1('02_ler_fila').parameters.query, noW1('02f_ler_fila_de_novo').parameters.query);
});

teste('W1 — layout: 180 px na horizontal ou 110 na vertical entre nós; irmãos na ordem pretendida; título no topo', () => {
  const nos = W1.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote');
  for (let i = 0; i < nos.length; i++) for (let k = i + 1; k < nos.length; k++) {
    const [a, b] = [nos[i].position, nos[k].position];
    assert.ok(Math.abs(a[0] - b[0]) >= 180 || Math.abs(a[1] - b[1]) >= 110, nos[i].name + ' e ' + nos[k].name + ' colados');
  }
  const multi = Object.entries(W1.connections).filter(([, v]) => v.main.some((s) => s && s.length > 1)).map(([k]) => k);
  assert.deepStrictEqual(multi, ['11_gravar_2_bilhetes']);
  const titulo = W1.nodes.find((n) => n.name === 'Titulo');
  assert.ok(W1.nodes.every((n) => n === titulo || (n.position[1] > titulo.position[1] && n.position[0] >= titulo.position[0])), 'título não está no canto superior esquerdo');
});

teste('W1 — nenhum texto de nó com telefone, @s.whatsapp.net, api_key= com valor ou cabeçalho de autenticação com valor', () => {
  const texto = JSON.stringify(W1).replace(/[0-9a-f]{64}/g, '');
  assert.ok(!/[0-9]{10,}/.test(texto), 'sequência de 10+ dígitos');
  assert.ok(!texto.includes('s.whatsapp.net'));
  assert.ok(!/api_key=[A-Za-z0-9]/.test(texto), 'api_key= com valor');
  assert.ok(!/(authorization|x-access-token|apikey)\\?"?\s*:\s*\\?"(bearer\s+)?[A-Za-z0-9]{8,}/i.test(texto), 'cabeçalho com valor');
  assert.deepStrictEqual(varrer(JSON.stringify(W1)), { tel: 0, segredos: 0 });
});

// ================================================================== repositório

const PROJETO = /^(Voos_Italia_|ZZ_Voos_)/;
function varrer(texto) {
  const tel = (texto.match(/(?<![0-9])55[0-9]{10,11}(?![0-9])/g) || []).length + (texto.match(/s\.whatsapp\.net/g) || []).length;
  let segredos = 0;
  const re = new RegExp('"(token|api_?key|apikey|secret|segredo|' + 'pass' + 'word|senha)"\\s*:\\s*"([^"]{8,})"', 'gi');
  for (const m of texto.matchAll(re)) if (!m[2].startsWith('=') && !m[2].includes('{{')) segredos++;
  return { tel, segredos };
}

teste('10.1 #23 — nenhum JSON de workflow deste projeto tem telefone ou token (varredura real de workflows/*.json)', () => {
  const dir = path.join(SRC, '..');
  const arquivos = fs.readdirSync(dir).filter((n) => n.endsWith('.json'));
  const nossos = arquivos.filter((n) => PROJETO.test(n));
  assert.ok(nossos.length >= 2, 'esperava ao menos os dois ZZ');
  for (const n of nossos) {
    const v = varrer(fs.readFileSync(path.join(dir, n), 'utf8'));
    assert.deepStrictEqual(v, { tel: 0, segredos: 0 }, n);
  }
  // A varredura acha falso positivo? Um telefone e um segredo plantados têm de ser pegos.
  assert.deepStrictEqual(varrer('{"x":"' + '55' + '11' + '00000000' + '0","token":"abcdefghij1234"}'), { tel: 1, segredos: 1 });
  // Fora do escopo deste projeto (workflows da Antere): só informa, não falha. Decisão do Rodrigo.
  const outros = arquivos.filter((n) => !PROJETO.test(n)).map((n) => [n, varrer(fs.readFileSync(path.join(dir, n), 'utf8'))])
    .filter(([, v]) => v.tel || v.segredos).map(([n, v]) => n + ' (telefone: ' + v.tel + ', segredo: ' + v.segredos + ')');
  if (outros.length) INFORMES.push('#23, fora do escopo do projeto: ' + outros.join('; '));
});

// ================================================================== correções da v10

teste('v10 #1 — calendário no formato de 5.8: prices, outbound_date, return_date só em type=1', () => {
  for (const n of ['google_flights_calendar_type1.json', 'google_flights_calendar_type2.json']) {
    const f = fixture(n);
    assert.ok(Array.isArray(f.prices) && !('calendar' in f), n + ': fixture fora do formato de 5.8');
    assert.ok(f.prices.every((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.outbound_date) && Number.isInteger(p.price) && typeof p.low_price === 'boolean'), n);
  }
  assert.ok(fixture('google_flights_calendar_type1.json').prices.every((p) => p.return_date), 'type=1 sem return_date');
  assert.ok(fixture('google_flights_calendar_type2.json').prices.every((p) => !('return_date' in p)), 'type=2 com return_date');
  const r1 = NormSerp.normalizar(fixture('google_flights_calendar_type1.json'),
    { engine: 'google_flights_calendar', type: 1, rota: 'GRU⇄FCO', perna: 'rt', round_trip_days: 10, intervalo: { de: '2027-10-01', ate: '2027-10-21' } }, CFG, Bagagem);
  assert.deepStrictEqual([r1.status, r1.ofertas.length, r1.ofertas[2].data_ida, r1.ofertas[2].data_volta, r1.ofertas[2].noites, r1.ofertas[2].preco_total, r1.ofertas[2].low_price],
    ['ok', 11, '2027-10-05', '2027-10-15', 10, 9300, true]);
  const r2 = NormSerp.normalizar(fixture('google_flights_calendar_type2.json'),
    { engine: 'google_flights_calendar', type: 2, rota: 'NAP→GRU', perna: 'volta', intervalo: { de: '2027-10-10', ate: '2027-11-01' } }, CFG, Bagagem);
  assert.ok(r2.ofertas.length === 15 && r2.ofertas.every((o) => o.data_volta === null && o.noites === null && o.data_ida));
});

teste('v10 #1 — resposta com "calendar" no lugar de "prices" é ERRO registrado, não zero tarifas', () => {
  const pedido = { engine: 'google_flights_calendar', type: 1, rota: 'GRU⇄FCO', perna: 'rt', round_trip_days: 10, intervalo: { de: '2027-10-01', ate: '2027-10-21' } };
  const formatoAntigo = { calendar: [{ departure: '2027-10-05', return: '2027-10-15', price: 9300, low_price: true }] };
  const r = NormSerp.normalizar(formatoAntigo, pedido, CFG, Bagagem);
  assert.strictEqual(r.status, 'erro', 'formato inesperado passou como ' + r.status);
  assert.ok(/sem "prices"/.test(r.erro_detalhe) && /calendar/.test(r.erro_detalhe), r.erro_detalhe);
  const linha = Buscas.linhaBusca({ fonte: 'serpapi_calendar', modo: 'calendario', rota: 'GRU⇄FCO', perna: 'rt' }, r, { adultos: 2, hora: 0 });
  assert.deepStrictEqual([linha.status, linha.cota_consumida], ['erro', 1]);
  assert.ok(linha.erro_detalhe.includes('formato inesperado'));
  // zero tarifas de verdade (prices vazio) é outra coisa: sem_tarifa, não erro
  assert.strictEqual(NormSerp.normalizar({ prices: [] }, pedido, CFG, Bagagem).status, 'sem_tarifa');
});

teste('v10 #2 — toda requisição SerpApi montada leva stops: 2, e a linha de voos.buscas guarda isso', () => {
  const { dois } = campea(600);
  const pedidos = [];
  for (const [data, hora, extra] of [['2026-12-10', 0], ['2026-12-11', 1, { dias_historico_rt: 20 }], ['2026-12-10', 2], ['2026-12-10', 3], ['2026-12-11', 4],
    ['2026-12-10', 9, { alvo_manha: { rota: 'GRU→FCO / BRI→GRU', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10 } }],
    ['2026-12-10', 15, { fila_detalhe: [{ rota: 'GRU⇄FCO', data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10 }] }],
    ['2026-12-10', 9, { campea_2b: { oferta: dois, perseguir: true } }], ['2026-12-10', 15, { campea_2b: { oferta: dois, perseguir: true } }]]) {
    const p = Planejamento.planejar(Object.assign({ data, hora, cota: LIVRE }, extra || {}), CFG);
    pedidos.push(p.serpapi);
  }
  assert.ok(pedidos.every(Boolean), 'algum slot sem busca');
  for (const p of pedidos) {
    assert.strictEqual(p.requisicao.stops, 2, p.engine + ' type ' + p.type + ' sem stops 2');
    assert.ok(!('no_cache' in p.requisicao));
    if (p.engine === 'google_flights_calendar') {
      assert.ok(p.requisicao.date_range_start && p.requisicao.date_range_end && !('outbound_date' in p.requisicao), 'parâmetros do calendário fora de 5.8');
      assert.strictEqual('round_trip_days' in p.requisicao, String(p.type) === '1', 'round_trip_days só em type=1');
    }
    assert.strictEqual(Buscas.linhaBusca(p, { status: 'ok' }, { adultos: 2, hora: 0 }).requisicao.stops, 2);
  }
});

const UNICO_GF = (preco, extra) => Object.assign({ rota: 'GRU⇄FCO', perna: 'rt', bilhetes: 1, data_ida: '2027-10-05', noites: 10, preco_total: preco }, extra || {});

teste('v10 #3 — comparação de 2 bilhetes: 1) mesma rota; 2) fallback GRU⇄FCO; 3) nenhuma', () => {
  const dois = DoisBilhetes.montar([IDA], [VOLTA], CFG)[0];   // rota GRU→FCO / NAP→GRU
  const mesma = { rota: dois.rota, perna: 'rt', bilhetes: 1, data_ida: dois.data_ida, noites: dois.noites, preco_total: 9100 };
  const c1 = DoisBilhetes.melhorUnicoDoPeriodo(dois, [mesma, UNICO_GF(8000)]);
  assert.deepStrictEqual([c1.origem, c1.rota, c1.oferta.preco_total], ['mesma_rota', 'GRU→FCO / NAP→GRU', 9100], 'a mesma rota tem prioridade, mesmo mais cara');
  const c2 = DoisBilhetes.melhorUnicoDoPeriodo(dois, [UNICO_GF(9200), UNICO_GF(9050), UNICO_GF(7000, { noites: 9 }), UNICO_GF(7000, { data_ida: '2027-10-07' })]);
  assert.deepStrictEqual([c2.origem, c2.rota, c2.oferta.preco_total], ['fallback_gru_fco', 'GRU⇄FCO', 9050], 'fallback só com a mesma data e noites');
  const c3 = DoisBilhetes.melhorUnicoDoPeriodo(dois, [UNICO_GF(7000, { noites: 11 })]);
  assert.strictEqual(c3, null);
  assert.deepStrictEqual(Veredito.devePerseguirDoisBilhetes(dois, null, true, CFG), { perseguir: false, economia: null }, 'sem comparação não confirma');
  const r = Veredito.avaliar(dois, ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: false }), CFG);
  assert.ok(temRotulo(r, 'sem bilhete único para comparar'), JSON.stringify(r.rotulos));
  assert.ok(!temRotulo(Veredito.avaliar(dois, ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: true }), CFG), 'sem bilhete único para comparar'));
});

teste('v10 #3 — 10.1 #10 e #11 numa rota open-jaw (NAP) comparando pelo fallback GRU⇄FCO', () => {
  const dois = DoisBilhetes.montar([IDA], [VOLTA], CFG)[0];   // R$ 8.400, sem bilhete único NAP
  // #10: economia de R$ 150 pelo fallback → não persegue
  const c150 = DoisBilhetes.melhorUnicoDoPeriodo(dois, [UNICO_GF(dois.preco_total + 150)]);
  assert.strictEqual(c150.origem, 'fallback_gru_fco');
  assert.strictEqual(Veredito.devePerseguirDoisBilhetes(dois, c150.oferta, true, CFG).perseguir, false);
  // #11: economia de R$ 600 pelo fallback → persegue: ida às 09:00, volta NAP→GRU às 15:00
  const c600 = DoisBilhetes.melhorUnicoDoPeriodo(dois, [UNICO_GF(dois.preco_total + 600)]);
  const d600 = Veredito.devePerseguirDoisBilhetes(dois, c600.oferta, true, CFG);
  assert.deepStrictEqual(d600, { perseguir: true, economia: 600 });
  const tarde = Planejamento.planejar({ data: '2026-12-10', hora: 15, cota: LIVRE, campea_2b: { oferta: dois, perseguir: true } }, CFG);
  assert.deepStrictEqual([tarde.serpapi.perna, tarde.serpapi.rota], ['volta', 'NAP→GRU']);
  const conf = Object.assign({}, dois, { confirmada: true, nivel_google: 'low', link: 'https://exemplo.invalid/ida', link_volta: 'https://exemplo.invalid/volta' });
  const av = Veredito.avaliar(conf, ref({ dias_de_historico: 20, tem_comparacao_bilhete_unico: true }), CFG);
  assert.strictEqual(av.cor, Veredito.COR.VERDE);
  const msg = Mensagem.montar({ quando: 'x', periodo: 'x', janela: 'x', status: STATUS,
    itens: [{ oferta: conf, av, ref: { dias_de_historico: 20 }, idade: 'há 1 h', comparacao: { preco_unico: c600.oferta.preco_total, rota_unico: c600.rota } }] }, CFG);
  assert.ok(msg.includes('bilhetes separados · vs 1 bilhete GRU⇄FCO R$ 9.000 (economia R$ 600)'), msg);
  // na mesma rota, a mensagem não repete a rota
  const msgMesma = Mensagem.montar({ quando: 'x', periodo: 'x', janela: 'x', status: STATUS,
    itens: [{ oferta: conf, av, ref: {}, idade: 'há 1 h', comparacao: { preco_unico: 9000, rota_unico: conf.rota } }] }, CFG);
  assert.ok(msgMesma.includes('· vs 1 bilhete R$ 9.000 (economia R$ 600)'));
});

teste('v10 #4 — painel: a resposta ao visitante é idêntica byte a byte nos quatro casos de negação', () => {
  const SEGREDO = 'segredo-de-teste-inventado';
  const agora = new Date('2026-12-10T12:00:00Z');
  const linha = { segredo: SEGREDO, valido_ate: '2027-06-01T00:00:00Z' };
  const casos = [
    PainelToken.validar('', linha, agora),
    PainelToken.validar('outro-valor-qualquer', linha, agora),
    PainelToken.validar(SEGREDO, { segredo: SEGREDO, valido_ate: '2026-12-01T00:00:00Z' }, agora),
    PainelToken.validar('qualquer', null, agora),
  ];
  // por dentro os quatro motivos são diferentes...
  assert.deepStrictEqual(casos.map((c) => c.motivo), ['sem_token', 'token_errado', 'token_vencido', 'sem_token_cadastrado']);
  // ...por fora a resposta é a mesma, byte a byte, e não diz o motivo
  const respostas = casos.map((c) => Buffer.from(JSON.stringify(PainelToken.respostaPublica(c)), 'utf8'));
  for (const r of respostas) assert.ok(r.equals(respostas[0]), 'respostas diferentes: ' + respostas.map(String).join(' | '));
  const txt = respostas[0].toString();
  for (const m of ['sem_token', 'errado', 'vencido', 'cadastrado', SEGREDO]) assert.ok(!txt.includes(m), 'a resposta revela: ' + m);
  assert.strictEqual(PainelToken.respostaPublica(PainelToken.validar(SEGREDO, linha, agora)), null, 'token válido não é negado');
});

// ================================================================== W4: aviso de erro (passo 4)

const AvisoErro = require(path.join(SRC, 'aviso_erro.js'));
const CHAVE = 'CHAVE_FALSA_123';

teste('W4 aviso — URL com api_key: a chave some e a URL é cortada na "?"', () => {
  const msg = 'request to https://serpapi.com/search.json?engine=google_flights&api_key=' + CHAVE + '&adults=2 failed, reason: timeout';
  const t = AvisoErro.limpar(msg);
  assert.ok(!t.includes(CHAVE), t);
  assert.ok(t.includes('https://serpapi.com/search.json') && !t.includes('?'), t);
  assert.ok(t.includes('failed, reason: timeout'));
});

teste('W4 aviso — parâmetros sensíveis soltos no texto (api_key, key, token, apikey, access_token, secret) viram ***', () => {
  for (const p of ['api_key', 'key', 'token', 'apikey', 'access_token', 'secret', 'API_KEY']) {
    const t = AvisoErro.limpar('erro: ' + p + '=' + CHAVE + ' depois');
    assert.ok(!t.includes(CHAVE) && t.includes(p + '=***'), p + ' → ' + t);
  }
  // parâmetro inofensivo que só termina em "key" não é mexido
  assert.strictEqual(AvisoErro.limpar('monkey=banana'), 'monkey=banana');
});

teste('W4 aviso — cabeçalho Authorization e X-Access-Token: fica o nome, o valor vira ***', () => {
  const ESQUEMA = 'Bearer'; // separado para a varredura pré-commit não ler a palavra como valor de cabeçalho
  const casos = [
    'Authorization: ' + ESQUEMA + ' ' + CHAVE,
    'headers: {"authorization":"' + ESQUEMA + ' ' + CHAVE + '"}',
    'X-Access-Token: ' + CHAVE,
    '{"X-Access-Token":"' + CHAVE + '","Accept":"json"}',
  ];
  for (const c of casos) {
    const t = AvisoErro.limpar(c);
    assert.ok(!t.includes(CHAVE), c + ' → ' + t);
    assert.ok(/authorization|x-access-token/i.test(t) && t.includes('***'), t);
  }
  assert.ok(AvisoErro.limpar('{"X-Access-Token":"' + CHAVE + '","Accept":"json"}').includes('"Accept":"json"'), 'comeu o resto do JSON');
});

teste('W4 aviso — mensagem sem nada sensível passa igual; mensagem longa é truncada em 300', () => {
  const simples = 'Connection refused: dominantgrouper-evolution.cloudfy.live:443';
  assert.strictEqual(AvisoErro.limpar(simples), simples);
  const longa = 'x'.repeat(1000);
  const t = AvisoErro.limpar(longa);
  assert.strictEqual(t.length, 300);
  assert.ok(t.endsWith('…'));
  assert.strictEqual(AvisoErro.limpar('y'.repeat(300)).length, 300, '300 exatos não truncam');
});

teste('W4 aviso — o aviso montado tem workflow, nó, hora em São Paulo e o erro limpo, sem chave', () => {
  const entrada = { execution: { id: '158999', lastNodeExecuted: '05a_buscar_serpapi',
    error: { message: 'The service was not able to process your request: https://serpapi.com/search.json?api_key=' + CHAVE + '&q=x' } },
    workflow: { id: '5yXBvFrm6PBBm77w', name: 'Voos_Italia_Coleta' } };
  const t = AvisoErro.montar(entrada, new Date('2026-12-10T12:30:00Z'));
  for (const s of ['Voos_Italia_Coleta', '05a_buscar_serpapi', '10/12/2026 09:30 (São Paulo)', 'https://serpapi.com/search.json', '158999']) assert.ok(t.includes(s), s + '\n' + t);
  assert.ok(!t.includes(CHAVE) && !t.includes('?api_key'), t);
  assert.ok(!/(?<![0-9])55[0-9]{10,11}(?![0-9])/.test(t));
});

teste('W4 aviso — aviso_erro.js sem require nem import (vai inteiro para o Code node)', () => {
  const texto = fs.readFileSync(path.join(SRC, 'aviso_erro.js'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/\brequire\s*\(|^\s*import\s/m.test(texto));
});

// ================================================================== 22: a cópia do veredito nos nodes

const crypto = require('crypto');
const sha256 = (txt) => crypto.createHash('sha256').update(txt).digest('hex');

// Confere uma cópia: o jsCode do node tem de começar exatamente com o texto do veredito.js.
function copiaConfere(jsCode, textoVeredito) {
  return typeof jsCode === 'string' && sha256(jsCode.slice(0, textoVeredito.length)) === sha256(textoVeredito);
}

teste('10.1 #22 (parcial até o passo 7) — veredito.js confere com o manifesto; as cópias dos nodes que já existirem também', () => {
  const texto = fs.readFileSync(path.join(SRC, 'veredito.js'), 'utf8');
  const manifesto = JSON.parse(fs.readFileSync(path.join(SRC, 'manifesto_sha256.json'), 'utf8'));
  assert.strictEqual(sha256(texto), manifesto.arquivos['veredito.js'],
    'veredito.js mudou e o manifesto não: atualize o manifesto E recopie o texto nos dois nodes');
  // a conferência pega uma vírgula a mais
  assert.notStrictEqual(sha256(texto + ' '), manifesto.arquivos['veredito.js']);
  assert.strictEqual(copiaConfere(texto + '\n// código do node', texto), true);
  assert.strictEqual(copiaConfere(texto.replace('Veredito', 'Veredit0') + '\n', texto), false);
  const pendentes = [];
  for (const c of manifesto.copias_nos_nodes) {
    const arq = path.join(SRC, '..', c.arquivo_json);
    if (!fs.existsSync(arq)) { pendentes.push(c.no + ' (' + c.situacao + ')'); continue; }
    const wf = JSON.parse(fs.readFileSync(arq, 'utf8'));
    const no = (wf.nodes || []).find((n) => n.name === c.no);
    assert.ok(no, c.workflow + ': node ' + c.no + ' não existe no JSON');
    assert.ok(copiaConfere(no.parameters && no.parameters.jsCode, texto), c.workflow + ': a cópia no node ' + c.no + ' diverge do veredito.js');
  }
  if (pendentes.length) INFORMES.push('#22 parcial, cópias ainda sem node: ' + pendentes.join('; '));
});

teste('W4 — aviso_erro.js confere com o manifesto, e o 02_montar_aviso do JSON começa exatamente com ele', () => {
  const texto = fs.readFileSync(path.join(SRC, 'aviso_erro.js'), 'utf8');
  const manifesto = JSON.parse(fs.readFileSync(path.join(SRC, 'manifesto_sha256.json'), 'utf8'));
  assert.strictEqual(sha256(texto), manifesto.arquivos['aviso_erro.js'],
    'aviso_erro.js mudou e o manifesto não: atualize o manifesto E recopie o texto no 02_montar_aviso');
  assert.ok(Array.isArray(manifesto.copias_aviso_erro) && manifesto.copias_aviso_erro.length === 1);
  for (const c of manifesto.copias_aviso_erro) {
    const wf = JSON.parse(fs.readFileSync(path.join(SRC, '..', c.arquivo_json), 'utf8'));
    const no = (wf.nodes || []).find((n) => n.name === c.no);
    assert.ok(no, c.workflow + ': node ' + c.no + ' não existe no JSON');
    assert.ok(copiaConfere(no.parameters && no.parameters.jsCode, texto), c.workflow + ': a cópia no node ' + c.no + ' diverge do aviso_erro.js');
    assert.strictEqual(wf.settings && wf.settings.errorWorkflow, undefined, 'o W4 não pode ter workflow de erro');
    // Passo 6a.3: inativo, o n8n 2.20 não chamava o W4 como workflow de erro. Publicado (ativo) é o estado certo; fica assim.
    assert.strictEqual(wf.active, true, 'o W4 fica publicado (6a.3)');
  }
});

// ================================================================== execução

// ================================================================== passo 6b: respostas reais, decisão 44 e W5

// Roda o jsCode de um Code node do JSON gerado, como o n8n roda: $('nó') devolve a saída daquele nó, $input a entrada.
function rodaCode(wf, nome, ctx, input) {
  const code = wf.nodes.find((x) => x.name === nome).parameters.jsCode;
  const $ = (n) => { if (!(n in ctx)) throw new Error('nó não executado ' + n); const v = ctx[n]; return { isExecuted: true, first: () => ({ json: v }), all: () => [{ json: v }] }; };
  const $input = { first: () => (input === undefined ? undefined : { json: input }), all: () => (input === undefined ? [] : [{ json: input }]) };
  return new Function('$', '$input', 'module', code)($, $input, undefined)[0].json;
}
const ctxSanidade = { adultos_busca: 2, min_valido_rota_perna: null };

teste('6b real — calendário type=1 (08/12): 21 datas, prices, low_price só quando verdadeiro, total para 2', () => {
  const f = real('google_flights_calendar_type1.json');
  assert.ok(Array.isArray(f.prices) && !('calendar' in f));
  assert.ok(f.prices.every((p) => p.return_date && Number.isInteger(p.price) && (!('low_price' in p) || p.low_price === true)));
  const r = NormSerp.normalizar(f, { engine: 'google_flights_calendar', type: 1, rota: 'GRU⇄FCO', perna: 'rt', round_trip_days: 10,
    intervalo: { de: '2027-10-01', ate: '2027-10-21' } }, CFG, Bagagem);
  assert.deepStrictEqual([r.status, r.ofertas.length, r.datas_recebidas, r.truncado], ['ok', 21, 21, false]);
  assert.deepStrictEqual([r.ofertas[0].data_ida, r.ofertas[0].data_volta, r.ofertas[0].noites, r.ofertas[0].preco_total, r.ofertas[0].low_price],
    ['2027-10-01', '2027-10-11', 10, 10376, true]);
  assert.strictEqual(r.ofertas[20].data_volta, '2027-10-31');
  for (const o of r.ofertas) {
    assert.deepStrictEqual([o.regra_normalizacao, o.confirmada, o.preco_pp * 2], ['nenhuma', false, o.preco_total]);
    assert.strictEqual(Veredito.sanidade(o, ctxSanidade, CFG).valido, true);
  }
});

teste('6b real — calendário type=2 com preços (08/12, GRU→FCO): sem return_date, 21 datas, perna de só ida', () => {
  const f = real('google_flights_calendar_type2.json');
  assert.ok(f.prices.every((p) => !('return_date' in p)));
  const r = NormSerp.normalizar(f, { engine: 'google_flights_calendar', type: 2, rota: 'GRU→FCO', perna: 'ida',
    intervalo: { de: '2027-10-01', ate: '2027-10-21' } }, CFG, Bagagem);
  assert.deepStrictEqual([r.status, r.ofertas.length, r.truncado], ['ok', 21, false]);
  assert.ok(r.ofertas.every((o) => o.data_volta === null && o.noites === null && o.perna === 'ida'));
  assert.strictEqual(Math.min(...r.ofertas.map((o) => o.preco_total)), 5421);
});

teste('6b real — calendário type=2 sem resultados (06/12, FCO→GRU): o 05c não repete e o 06a grava sem_tarifa, cota 1', () => {
  const resp = real('google_flights_calendar_type2_sem_resultados.json');
  assert.strictEqual(resp.search_information.flights_results_state, 'Fully empty');
  const pedido = { fonte: 'serpapi_calendar', modo: 'calendario', engine: 'google_flights_calendar', type: 2, rota: 'FCO→GRU', perna: 'volta',
    intervalo: { de: '2027-10-10', ate: '2027-11-01' }, intervalo_pedido: '[2027-10-10,2027-11-01]', requisicao: { engine: 'google_flights_calendar' } };
  const p = { hora: 3, cota_inicio: LIVRE, plano: { serpapi: pedido } };
  const c = rodaCode(W1, '05c_conferir_serpapi', { '00_config': CFG, '03_planejar_slot': p }, resp);
  assert.deepStrictEqual([c.primeira_falhou, c.sem_resultados, c.tentar_de_novo], [false, true, false]);
  const n = rodaCode(W1, '06a_normalizar_serpapi', { '00_config': CFG, '03_planejar_slot': p, '05a_buscar_serpapi': resp, '05c_conferir_serpapi': c }, resp);
  assert.deepStrictEqual(n.buscas.map((b) => [b.status, b.retry, b.cota_consumida, b.datas_recebidas]), [['sem_tarifa', false, 1, null]]);
  assert.strictEqual(n.serpapi_falhou, false);
});

teste('6b real — detalhe type=1 (08/12, 02/10→11/10): 10 ofertas confirmadas, price_insights, nenhuma frase de bagagem', () => {
  const f = real('google_flights_type1.json');
  assert.deepStrictEqual([f.best_flights.length, f.other_flights.length, f.price_insights.price_level], [3, 7, 'typical']);
  const r = NormSerp.normalizar(f, { engine: 'google_flights', type: 1, rota: 'GRU⇄FCO', perna: 'rt', data_ida: '2027-10-02', data_volta: '2027-10-11', noites: 9 }, CFG, Bagagem);
  assert.deepStrictEqual([r.status, r.ofertas.length], ['ok', 10]);
  assert.deepStrictEqual([r.ofertas[0].preco_total, r.ofertas[0].nivel_google, r.ofertas[0].tipico_min, r.ofertas[0].tipico_max], [10361, 'typical', 9600, 14000]);
  assert.ok(r.ofertas.every((o) => o.confirmada === true && o.regra_normalizacao === 'nenhuma' && o.bagagem_despachada === 'nao_informada'));
  // os extensions reais são de conforto e emissão, não de bagagem; "Wi-Fi for a fee" não pode virar bagagem paga
  const ext = [...new Set([].concat(...f.best_flights.concat(f.other_flights).map((o) => [].concat(...o.flights.map((v) => v.extensions || [])))))];
  assert.ok(ext.includes('Wi-Fi for a fee') && ext.every((e) => !/bag|bagag|mala/i.test(e)), ext.join(' | '));
  assert.strictEqual(Bagagem.ler(['Wi-Fi for a fee', 'In-seat USB outlet']), 'nao_informada');
});

teste('6b real — Aviasales (08/12): preço de 1 adulto ×2; 2 das 4 linhas voltam em 01/11 e caem em noites_fora_janela', () => {
  const r = NormAvia.normalizar(real('aviasales_prices_for_dates.json'), { origem: 'GRU', destino: 'FCO', ida_e_volta: true }, CFG);
  assert.deepStrictEqual(r.ofertas.map((o) => [o.data_ida, o.data_volta, o.noites, o.preco_total]),
    [['2027-10-08', '2027-11-01', 24, 10028], ['2027-10-08', '2027-10-17', 9, 10608], ['2027-10-07', '2027-10-17', 10, 10788], ['2027-10-09', '2027-11-01', 23, 10902]]);
  assert.ok(r.ofertas.every((o) => o.regra_normalizacao === 'aviasales_x2_adultos' && o.preco_total === o.preco_pp * 2 && o.confirmada === false));
  assert.deepStrictEqual(r.ofertas.map((o) => Veredito.sanidade(o, ctxSanidade, CFG).motivo_invalido), ['noites_fora_janela', null, null, 'noites_fora_janela']);
});

teste('6b — price com adults=2 é total: o mesmo voo no detalhe real e no Aviasales ×2 diferem 6–8%, não 50%', () => {
  // 08/10→17/10 (9 noites) e 07/10→17/10 (10 noites), mesmo dia de busca: banco do passo 6 (A8 do registro).
  for (const [serp, avia2] of [[11354, 10518], [11483, 10608], [11595, 10788], [11466, 10788]]) {
    const razao = serp / avia2;
    assert.ok(razao > 1.0 && razao < 1.15, 'razão ' + razao);
    assert.ok(Math.abs(serp / 2 - avia2) / avia2 > 0.4, 'parece por pessoa');
  }
});

// Decisão 44, no JSON gerado: "hasn't returned any results" vira sem_tarifa, sem retry e sem erro; qualquer outro erro segue igual.
teste('decisão 44 — 05c e 06a: sem resultados (calendário, detalhe, erro HTTP) vs outro erro; chave nunca vaza', () => {
  const pedidos = {
    cal: { fonte: 'serpapi_calendar', modo: 'calendario', engine: 'google_flights_calendar', type: 2, rota: 'NAP→GRU', perna: 'volta',
      intervalo: { de: '2027-10-10', ate: '2027-11-01' }, intervalo_pedido: '[2027-10-10,2027-11-01]', requisicao: { engine: 'google_flights_calendar' } },
    det: { fonte: 'serpapi_flights', modo: 'detalhe', engine: 'google_flights', type: 1, rota: 'GRU⇄FCO', perna: 'rt', data_ida: '2027-10-05',
      data_volta: '2027-10-15', noites: 10, bilhetes: 1, requisicao: { engine: 'google_flights' } },
  };
  const CHAVE = 'CHAVE_FALSA_TESTE_123';
  const casos = [
    ['cal', { error: "Google Flights Calendar hasn't returned any results for this query." }, false],
    ['det', { error: "Google Flights hasn't returned any results for this query." }, false],
    ['cal', { error: { message: "400 - {\"error\":\"Google Flights Calendar hasn't returned any results for this query.\"}" } }, false],
    ['det', { error: 'Invalid API key. Your API key should be here: https://serpapi.com/manage-api-key' }, true],
    ['cal', { error: { message: '500 - https://serpapi.com/search.json?engine=x&api_key=' + CHAVE } }, true],
  ];
  for (const [tipo, resp, outroErro] of casos) {
    const p = { hora: 3, cota_inicio: LIVRE, plano: { serpapi: pedidos[tipo] } };
    const c = rodaCode(W1, '05c_conferir_serpapi', { '00_config': CFG, '03_planejar_slot': p }, resp);
    const ctx = { '00_config': CFG, '03_planejar_slot': p, '05a_buscar_serpapi': resp, '05c_conferir_serpapi': c };
    if (c.tentar_de_novo) ctx['05e_buscar_serpapi_retry'] = resp;
    const n = rodaCode(W1, '06a_normalizar_serpapi', ctx, resp);
    assert.ok(!JSON.stringify(n).includes(CHAVE), 'chave vazou');
    if (!outroErro) {
      assert.deepStrictEqual([c.tentar_de_novo, c.sem_resultados, c.primeira_falhou, n.tentativas, n.serpapi_falhou], [false, true, false, 1, false]);
      assert.deepStrictEqual(n.buscas.map((b) => [b.status, b.retry, b.cota_consumida, b.datas_recebidas]), [['sem_tarifa', false, 1, null]]);
      assert.ok(/hasn't returned any results for this query/.test(n.buscas[0].erro_detalhe));
    } else {
      assert.deepStrictEqual([c.tentar_de_novo, c.sem_resultados, n.tentativas, n.serpapi_falhou], [true, false, 2, true]);
      assert.deepStrictEqual(n.buscas.map((b) => [b.status, b.retry]), [['erro', false], ['erro', true]]);
      assert.ok(n.serpapi_erro);
    }
  }
  const p = { hora: 2, cota_inicio: LIVRE, plano: { serpapi: pedidos.cal } };
  const bom = { prices: [{ outbound_date: '2027-10-12', price: 5000 }] };
  const c = rodaCode(W1, '05c_conferir_serpapi', { '00_config': CFG, '03_planejar_slot': p }, bom);
  const n = rodaCode(W1, '06a_normalizar_serpapi', { '00_config': CFG, '03_planejar_slot': p, '05a_buscar_serpapi': bom, '05c_conferir_serpapi': c }, bom);
  assert.deepStrictEqual([c.tentar_de_novo, n.buscas[0].status, n.ofertas.length, n.serpapi_falhou], [false, 'ok', 1, false]);
});

// W5 (decisão 43): só 4 campos saem; nada mais, nem em erro.
const W5_ARQ = path.join(SRC, '..', 'Voos_Italia_Cota.json');
const W5 = JSON.parse(fs.readFileSync(W5_ARQ, 'utf8'));
const rodaW5 = (item) => rodaCode(W5, '03_so_quatro_campos', {}, item);

teste('W5 — o JSON é o gerado pelo montar_w5.js, e o Code é w5_so_quatro_campos.js inteiro', () => {
  assert.deepStrictEqual(W5, JSON.parse(JSON.stringify(require(path.join(SRC, 'montar_w5.js')))), 'rode montar_w5.js');
  assert.strictEqual(W5.nodes.find((n) => n.name === '03_so_quatro_campos').parameters.jsCode, fs.readFileSync(path.join(SRC, 'w5_so_quatro_campos.js'), 'utf8'));
  assert.deepStrictEqual([W5.settings.saveDataSuccessExecution, W5.settings.saveDataErrorExecution, W5.settings.saveManualExecutions], ['none', 'none', false]);
  assert.strictEqual(W5.nodes.find((n) => n.name === '02_ler_conta_serpapi').parameters.url, 'https://serpapi.com/account.json');
});

teste('W5 — resposta completa: saem só os 4 campos, sem chave nem e-mail; a cota lê pela Account API', () => {
  const FALSA = 'x'.repeat(64);
  const out = rodaW5({ account_id: 'a1', api_key: FALSA, account_email: 'e@x', plan_id: 'free', searches_per_month: 250, plan_searches_left: 200,
    total_searches_left: 200, this_month_usage: 50, this_hour_searches: 1, plan_renewal_date: '2026-12-20' });
  assert.deepStrictEqual(out, { total_searches_left: 200, this_month_usage: 50, searches_per_month: 250, plan_renewal_date: '2026-12-20' });
  assert.ok(!JSON.stringify(out).includes(FALSA));
  assert.strictEqual(Cota.estado(Cota.extrairConta(out), 120, CFG).fonte, 'account_api');
});

teste('W5 — vazio, sem item, erro HTTP com a chave na URL e campos fora do formato: sai objeto vazio e vale a contagem própria', () => {
  const FALSA = 'y'.repeat(64);
  for (const item of [{}, undefined, { error: { message: 'Request failed https://serpapi.com/account.json?api_key=' + FALSA } },
    { total_searches_left: '200', this_month_usage: -1, searches_per_month: 2.5, plan_renewal_date: 'amanhã', api_key: FALSA },
    { error: 'falhou no meio', total_searches_left: 200, this_month_usage: 50, searches_per_month: 250, plan_renewal_date: '2026-12-20' }]) {
    const out = rodaW5(item);
    assert.deepStrictEqual(out, {}, JSON.stringify(item));
    assert.strictEqual(Cota.estado(Cota.extrairConta(out), 120, CFG).fonte, 'contagem_propria');
  }
});

teste('W1 — 02a chama o W5 (6a.2) e nenhum nó do W1 chama a Account API', () => {
  const n = noW1('02a_ler_conta_serpapi');
  assert.deepStrictEqual([n.type, n.parameters.workflowId.value, n.parameters.options.waitForSubWorkflow, n.credentials], ['n8n-nodes-base.executeWorkflow', W5.id, true, undefined]);
  // (o comentário de cota.js cita a URL; o que importa é nenhum nó HTTP do W1 chamá-la)
  assert.ok(W1.nodes.filter((x) => x.type === 'n8n-nodes-base.httpRequest').every((x) => !String(x.parameters.url).includes('account.json')));
});

const falharam = [];
// ================================================================== passo 7: decisões 47, 48 e 49 no W1
const AlvoDetalhe = require(path.join(SRC, 'alvo_detalhe.js'));
const AviasalesQuery = require(path.join(SRC, 'aviasales_query.js'));
const comb = (s, rota) => ({ rota: rota || 'GRU⇄FCO', data_ida: '2027-' + s.slice(0, 2) + '-' + s.slice(2, 4), data_volta: '2027-' + s.slice(5, 7) + '-' + s.slice(7, 9), noites: 10 });
const det = (s, status, em) => Object.assign(comb(s), { status, buscado_em: em });
const LIVRE7 = { travado: false, aviso: false, fonte: 'account_api', restantes: 200 };

teste('47 — último detalhe sem_tarifa: fora por 2 dias, depois 4, depois 7 (teto); passado o prazo, volta uma vez', () => {
  const c = comb('1021-1031');
  const s = (em) => det('1021-1031', 'sem_tarifa', em);
  const e1 = AlvoDetalhe.escolher([c], [s('2026-12-03T04:00:00Z')], '2026-12-05T03:59:59Z', CFG);
  assert.deepStrictEqual([e1.alvo, e1.pulados[0].regra, e1.pulados[0].ate], [null, 47, '2026-12-05T04:00:00.000Z']);
  assert.strictEqual(AlvoDetalhe.escolher([c], [s('2026-12-03T04:00:00Z')], '2026-12-05T04:00:00Z', CFG).alvo, c, 'não voltou depois de 2 dias');
  const hist = ['2026-12-03T04:00:00Z', '2026-12-05T04:00:00Z', '2026-12-09T04:00:00Z', '2026-12-16T04:00:00Z'].map(s);
  const prazos = [1, 2, 3, 4].map((n) => AlvoDetalhe.estado(hist.slice(0, n), CFG)[AlvoDetalhe.chave(c)].sem_tarifa_ate);
  assert.deepStrictEqual(prazos.map((t) => new Date(t).toISOString()),
    ['2026-12-05T04:00:00.000Z', '2026-12-09T04:00:00.000Z', '2026-12-16T04:00:00.000Z', '2026-12-23T04:00:00.000Z']);
});

teste('47 — um ok zera a contagem; erro de rede não bloqueia; tudo bloqueado às 09:00 não gasta busca', () => {
  const c = comb('1008-1017');
  const st = det('1008-1017', 'sem_tarifa', '2026-12-06T12:00:00Z');
  const est = AlvoDetalhe.estado([st, det('1008-1017', 'ok', '2026-12-06T18:00:00Z')], CFG)[AlvoDetalhe.chave(c)];
  assert.deepStrictEqual([est.seguidos, est.sem_tarifa_ate], [0, null]);
  assert.strictEqual(AlvoDetalhe.escolher([c], [det('1008-1017', 'erro', '2026-12-06T12:00:00Z')], '2026-12-06T13:00:00Z', CFG, { sem_repetir_ok: true }).alvo, c);
  const p = Planejamento.planejar({ data: '2026-12-06', hora: 9, agora: '2026-12-06T13:00:00Z', cota: LIVRE7, alvo_manha: c, fila_detalhe: [c], detalhes_recentes: [st] }, CFG);
  assert.deepStrictEqual([p.serpapi, p.motivo, p.pulados.length, p.aviasales.length], [null, 'alvos_bloqueados', 1, 6]);
});

teste('49 — detalhada com ok há menos de 2 dias não volta às 09:00 nem às 15:00; às 01:00 pode; depois de 2 dias volta', () => {
  const a = comb('1008-1017');
  const b = comb('1013-1023');
  const ok = [det('1008-1017', 'ok', '2026-12-03T18:00:13Z')];
  for (const hora of [9, 15]) {
    const p = Planejamento.planejar({ data: '2026-12-04', hora, agora: '2026-12-04T12:00:10Z', cota: LIVRE7, alvo_manha: hora === 9 ? a : null, fila_detalhe: [a, b], detalhes_recentes: ok }, CFG);
    assert.deepStrictEqual([p.serpapi.data_ida, p.pulados[0].regra], ['2027-10-13', 49], 'hora ' + hora);
  }
  const cedo = Planejamento.planejar({ data: '2026-12-04', hora: 1, agora: '2026-12-04T04:00:00Z', cota: LIVRE7, dias_historico_rt: 2,
    calendario_00h: [Object.assign({ preco_total: 9000, bilhetes: 1, valido: true }, a)], detalhes_recentes: ok }, CFG);
  assert.strictEqual(cedo.serpapi.data_ida, '2027-10-08', 'às 01:00 a regra 49 não vale');
  const depois = Planejamento.planejar({ data: '2026-12-05', hora: 9, agora: '2026-12-05T18:00:13Z', cota: LIVRE7, alvo_manha: a, detalhes_recentes: ok }, CFG);
  assert.strictEqual(depois.serpapi.data_ida, '2027-10-08');
});

// As 13 buscas de detalhe da coleta de 03 a 08/12 (voos.buscas, modo detalhe, ids 14 a 861; o 15 foi o retry do 14), com as
// candidatas que o 02_ler_fila daria em cada hora, recompostas do banco em 09/12/2026. O histórico é o que aconteceu de fato.
// O 14 foi gravado como erro antes da decisão 44, com o texto de "sem resultados": aqui entra como sem_tarifa.
const REPLAY_DETALHES = [
  [14, '2026-12-03T04:00:14Z', 1, '1021-1031', 'sem_tarifa', ['1021-1031']],
  [69, '2026-12-03T12:00:18Z', 9, '1021-1031', 'sem_tarifa', ['1021-1031', '1008-1017', '1013-1023', '1015-1025', '1017-1027', '1019-1029', '1020-1030', '1014-1024', '1008-1018', '1010-1020', '1021-1031']],
  [106, '2026-12-03T18:00:13Z', 15, '1008-1017', 'ok', ['1008-1017', '1013-1023', '1015-1025', '1017-1027', '1019-1029', '1020-1030', '1014-1024', '1008-1018', '1010-1020', '1021-1031']],
  [220, '2026-12-04T12:00:10Z', 9, '1008-1017', 'ok', ['1008-1017', '1013-1023', '1019-1029', '1020-1030', '1017-1027', '1015-1025', '1014-1024', '1011-1021', '1003-1013', '1021-1031', '1008-1017']],
  [257, '2026-12-04T18:00:18Z', 15, '1013-1023', 'ok', ['1013-1023', '1019-1029', '1020-1030', '1017-1027', '1015-1025', '1014-1024', '1011-1021', '1003-1013', '1021-1031', '1008-1017']],
  [371, '2026-12-05T12:00:19Z', 9, '1008-1017', 'ok', ['1008-1017', '1020-1031', '1019-1029', '1020-1030', '1015-1025', '1019-1030', '1015-1026', '1017-1027', '1013-1024', '1008-1017', '1013-1023']],
  [408, '2026-12-05T18:00:10Z', 15, '1020-1031', 'ok', ['1020-1031', '1019-1029', '1020-1030', '1015-1025', '1019-1030', '1015-1026', '1017-1027', '1013-1024', '1013-1023', '1008-1017']],
  [522, '2026-12-06T12:00:15Z', 9, '1008-1017', 'sem_tarifa', ['1008-1017', '1007-1017', '1002-1011', '1017-1026', '1015-1024', '1019-1029', '1015-1025', '1017-1027', '1013-1022', '1013-1023', '1008-1017']],
  [559, '2026-12-06T18:00:17Z', 15, '1007-1017', 'ok', ['1007-1017', '1002-1011', '1017-1026', '1015-1024', '1019-1029', '1015-1025', '1017-1027', '1013-1022', '1013-1023', '1008-1017']],
  [673, '2026-12-07T12:00:20Z', 9, '1001-1011', 'ok', ['1001-1011', '1001-1011', '1019-1030', '1015-1025', '1013-1024', '1017-1027', '1019-1029', '1015-1026', '1013-1023', '1008-1017', '1007-1017']],
  [710, '2026-12-07T18:00:15Z', 15, '1019-1030', 'ok', ['1019-1030', '1015-1026', '1015-1025', '1013-1024', '1017-1027', '1019-1029', '1013-1023', '1008-1017', '1007-1017', '1001-1011']],
  [824, '2026-12-08T12:00:14Z', 9, '1002-1011', 'ok', ['1002-1011', '1002-1011', '1001-1010', '1017-1026', '1015-1024', '1015-1025', '1013-1022', '1013-1023', '1008-1017', '1007-1017', '1001-1011']],
  [861, '2026-12-08T18:00:37Z', 15, '1001-1010', 'ok', ['1001-1010', '1017-1026', '1015-1024', '1015-1025', '1013-1022', '1013-1023', '1008-1017', '1007-1017', '1001-1011', '1002-1011']],
];
function replayDetalhes(cfg) {
  return REPLAY_DETALHES.map(([id, em, hora, real, status, cands], i) => {
    const historico = REPLAY_DETALHES.slice(0, i).map((r) => det(r[3], r[4], r[1]));
    const lista = cands.map((x) => comb(x));
    const entrada = { data: em.slice(0, 10), hora, agora: em, cota: LIVRE7, detalhes_recentes: historico, dias_historico_rt: 1 };
    if (hora === 1) entrada.calendario_00h = lista.map((x) => Object.assign({ preco_total: 9000, bilhetes: 1, valido: true }, x));
    else if (hora === 9) { entrada.alvo_manha = lista[0]; entrada.fila_detalhe = lista.slice(1); } else entrada.fila_detalhe = lista;
    const p = Planejamento.planejar(entrada, cfg);
    const depois = p.serpapi ? p.serpapi.data_ida.slice(5).replace('-', '') + '-' + p.serpapi.data_volta.slice(5).replace('-', '') : null;
    return { id, hora, antes: real, depois, status_real: status, pulados: p.pulados.map((x) => x.data_ida.slice(5).replace('-', '') + '-' + x.data_volta.slice(5).replace('-', '') + ' (' + x.regra + ')') };
  });
}

teste('47 e 49 — replay das 13 buscas reais de detalhe: 4 mudam de alvo (69, 220, 371, 522) e nenhuma combinação repete em 2 dias', () => {
  const r = replayDetalhes(CFG);
  const mudaram = r.filter((x) => x.antes !== x.depois);
  assert.deepStrictEqual(mudaram.map((x) => [x.id, x.antes, x.depois]),
    [[69, '1021-1031', '1008-1017'], [220, '1008-1017', '1013-1023'], [371, '1008-1017', '1020-1031'], [522, '1008-1017', '1007-1017']]);
  assert.deepStrictEqual(r.find((x) => x.id === 69).pulados, ['1021-1031 (47)']);
  assert.deepStrictEqual(r.find((x) => x.id === 220).pulados, ['1008-1017 (49)']);
  // Sem as regras (detalhes vazios), o planejamento escolhe exatamente o que a coleta escolheu.
  const semRegras = REPLAY_DETALHES.map(([id, em, hora, real, st, cands]) => {
    const l = cands.map((x) => comb(x));
    const e = hora === 9 ? { alvo_manha: l[0], fila_detalhe: l.slice(1) } : hora === 15 ? { fila_detalhe: l } : { calendario_00h: l.map((x) => Object.assign({ preco_total: 9000, bilhetes: 1, valido: true }, x)), dias_historico_rt: 1 };
    const p = Planejamento.planejar(Object.assign({ data: em.slice(0, 10), hora, agora: em, cota: LIVRE7 }, e), CFG);
    return p.serpapi.data_ida.slice(5).replace('-', '') + '-' + p.serpapi.data_volta.slice(5).replace('-', '') === real;
  });
  assert.ok(semRegras.every(Boolean), 'o replay sem regras não reproduz a coleta');
});

teste('48 — 05f do W1: return_at=2027-10 só na chamada de ida e volta; as 5 de só ida ficam como antes', () => {
  const s = { '00_config': [{ json: CFG }], '03_planejar_slot': [{ json: { plano: Planejamento.planejar({ data: '2026-12-10', hora: 5, cota: LIVRE7 }, CFG) } }] };
  const qs = rodarCode('05f_pedidos_aviasales', s, []).map((x) => x.json.query);
  assert.deepStrictEqual(qs.map((q) => q.return_at), ['2027-10', undefined, undefined, undefined, undefined, undefined]);
  assert.ok(qs.every((q) => q.departure_at === '2027-10' && q.limit === 1000 && q.currency === 'brl'));
  assert.deepStrictEqual(qs.map((q) => q.one_way), ['false', 'true', 'true', 'true', 'true', 'true']);
});

teste('48 — resposta real do Aviasales de 08/12: as linhas que o return_at tira são exatamente as noites_fora_janela', () => {
  const r = NormAvia.normalizar(real('aviasales_prices_for_dates.json'), { origem: 'GRU', destino: 'FCO', ida_e_volta: true }, CFG);
  const q = AviasalesQuery.query({ origem: 'GRU', destino: 'FCO', ida_e_volta: true, departure_at: CFG.aviasales_mes }, CFG);
  const fica = r.ofertas.filter((o) => o.data_volta.slice(0, 7) === q.return_at);
  const sai = r.ofertas.filter((o) => o.data_volta.slice(0, 7) !== q.return_at);
  const motivo = (o) => Veredito.sanidade(o, { adultos_busca: 2 }, CFG).motivo_invalido;
  assert.deepStrictEqual(sai.map((o) => [o.noites, motivo(o)]), [[24, 'noites_fora_janela'], [23, 'noites_fora_janela']]);
  assert.ok(fica.length === 2 && fica.every((o) => motivo(o) === null));
});

teste('47 e 49 — W1: o 02_ler_fila lê detalhes_recentes e agora; o 03 os passa ao planejamento', () => {
  const sql = noW1('02_ler_fila').parameters.query;
  assert.ok(/as detalhes_recentes/.test(sql) && /b\.modo = 'detalhe' and b\.perna = 'rt'/.test(sql) && /as agora/.test(sql));
  const c = comb('1008-1017');
  const s = { '00_config': [{ json: CFG }], '02b_extrair_conta': [{ json: { conta: { total_searches_left: 200, this_month_usage: 50, plan_renewal_date: '2027-01-01' } } }],
    '02_ler_fila': [{ json: { data: '2026-12-04', hora: 9, agora: '2026-12-04T12:00:10Z', cota_propria: 10, alvo_manha: c, fila_detalhe: [c, comb('1013-1023')],
      detalhes_recentes: [det('1008-1017', 'ok', '2026-12-03T18:00:13Z')] } }] };
  const p = j0(rodarCode('03_planejar_slot', s, []));
  assert.deepStrictEqual([p.plano.serpapi.data_ida, p.plano.pulados[0].regra], ['2027-10-13', 49]);
});


// ================================================================== W2 (passo 7): resumos às 7h, 12h e 19h

const W2_ARQ = path.join(SRC, '..', 'v13', 'Voos_Italia_Resumo.json'); // v13 congelada para reversão; a v14 tem os testes em v14/
const W2 = JSON.parse(fs.readFileSync(W2_ARQ, 'utf8'));
const noW2 = (nome) => W2.nodes.find((n) => n.name === nome);
// Roda um Code node do W2 como o n8n roda; $now só para o 02.
function rodarW2(nome, saidas, extra) {
  const e = extra || {};
  const ref = (n) => ({ isExecuted: n in saidas, first: () => saidas[n][0], all: () => saidas[n] });
  const inp = e.entrada || [];
  const fn = new Function('$', '$input', '$getWorkflowStaticData', '$now', noW2(nome).parameters.jsCode);
  const out = fn(ref, { first: () => inp[0], all: () => inp }, () => e.estado || {}, e.now);
  saidas[nome] = out;
  return out;
}
const agoraSP = (data, hora) => ({ setZone: (z) => { assert.strictEqual(z, 'America/Sao_Paulo'); return { toFormat: () => data, hour: hora }; } });
const OF2 = (preco, extra) => Object.assign({ rota: 'GRU⇄FCO', perna: 'rt', bilhetes: 1, data_ida: '2027-10-05', data_volta: '2027-10-15', noites: 10,
  preco_total: preco, preco_pp: preco / 2, cias: ['XA'], escalas: 1, via: ['LIS'], duracao_min: 900, bagagem_despachada: 'nao_informada',
  confirmada: false, valido: true, nivel_google: null, criado_em: '2026-12-10T12:00:00Z' }, extra || {});
// Uma execução do 00 ao 06, com o 03 e o 04 no lugar do banco.
function resumoW2(hora, d3, d4, estado) {
  const s = {};
  rodarW2('00_config', s);
  rodarW2('02_definir_janela', s, { now: agoraSP('2026-12-10', hora) });
  s['03_ler_ofertas_janela'] = [{ json: Object.assign({ fim_utc: '2026-12-10T' + String(hora + 3).padStart(2, '0') + ':00:00Z', ofertas: [], ofertas_anteriores: [],
    total_ofertas: (d3.ofertas || []).length, buscas: { ok: 5, sem_tarifa: 1, erro: 0 } }, d3) }];
  s['04_ler_referencias'] = [{ json: Object.assign({ referencias: [], historico: { 'GRU⇄FCO': 3 }, tipico: {}, cota_usadas: 50,
    horas: { horas_com_busca: 24, horas_esperadas: 24, ultima_busca: '10/12 09:00' } }, d4 || {}) }];
  const r5 = rodarW2('05_ranking_veredito', s);
  const est = estado || {};
  const r6 = rodarW2('06_vale_enviar', s, { entrada: r5, estado: est });
  return { r5: r5[0].json, r6: r6.length ? r6[0].json : null, estado: est, janela: s['02_definir_janela'][0].json };
}

teste('W2 — 22 completo: cada Code node do W2 começa com os módulos do manifesto; o 05 começa com o veredito.js', () => {
  const manifesto = JSON.parse(fs.readFileSync(path.join(SRC, 'manifesto_sha256.json'), 'utf8'));
  const m = manifesto.w2_code_nodes;
  const codeNodes = W2.nodes.filter((n) => n.type === 'n8n-nodes-base.code').map((n) => n.name).sort();
  assert.deepStrictEqual(m.nos.map((x) => x.no).sort(), codeNodes);
  for (const x of m.nos) {
    const prefixo = x.modulos.map((md) => {
      const t = fs.readFileSync(path.join(SRC, md.arquivo), 'utf8');
      assert.strictEqual(sha256(t), md.sha256, md.arquivo + ' mudou e o manifesto não (rode montar_w2.js)');
      return t;
    }).join('');
    const js = noW2(x.no).parameters.jsCode;
    assert.ok(js.slice(0, prefixo.length) === prefixo && js.length > prefixo.length, x.no + ': o começo do jsCode diverge dos módulos (rode montar_w2.js)');
  }
  assert.strictEqual(m.nos.find((x) => x.no === '05_ranking_veredito').modulos[0].arquivo, 'veredito.js');
  const c = manifesto.copias_nos_nodes.find((x) => x.workflow === 'Voos_Italia_Resumo');
  assert.strictEqual(c.situacao, 'no JSON desde o passo 7', 'a cópia do W2 ainda aparece como pendente');
});

teste('W2 — 8.4, 8.6 e 8.2: nós, inativo, VIAGEM, 0 7,12,19, configuração, credencial de cada nó, ordem linear', () => {
  assert.deepStrictEqual(W2.settings, { executionOrder: 'v1', timezone: 'America/Sao_Paulo', errorWorkflow: 'FMJxBOdhzPi7e74h',
    saveDataSuccessExecution: 'none', saveDataErrorExecution: 'all', availableInMCP: false });
  assert.strictEqual(W2.active, false);
  assert.deepStrictEqual(W2.tags, ['VIAGEM']);
  assert.ok(W2.description && W2.description.length > 40 && W2.description.length <= 255, 'descrição: o MCP do n8n aceita até 255');
  const funcionais = ['00_config', '01_agendamento_resumo', '02_definir_janela', '03_ler_ofertas_janela', '04_ler_referencias',
    '05_ranking_veredito', '06_vale_enviar', '07_ler_destinatarios', '08_enviar_whatsapp'];
  assert.deepStrictEqual(W2.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote').map((n) => n.name).sort(), funcionais);
  const t = noW2('01_agendamento_resumo').parameters.rule.interval[0];
  assert.deepStrictEqual([t.field, t.expression], ['cronExpression', '0 7,12,19 * * *']);
  const quem = {};
  for (const n of W2.nodes) if (n.credentials) for (const [tipo, v] of Object.entries(n.credentials)) quem[n.name] = [tipo, v.id, v.name];
  const PG = ['postgres', 'ESsOJiJVbTZ5O5Ux', 'postgres_cloudfy'];
  assert.deepStrictEqual(quem, { '03_ler_ofertas_janela': PG, '04_ler_referencias': PG, '07_ler_destinatarios': PG,
    '08_enviar_whatsapp': ['httpHeaderAuth', 'HUdYU4DsaLiopzhL', 'Header Auth - Evolution Camburí'] });
  const seq = ['01_agendamento_resumo', '00_config', '02_definir_janela', '03_ler_ofertas_janela', '04_ler_referencias', '05_ranking_veredito',
    '06_vale_enviar', '07_ler_destinatarios', '08_enviar_whatsapp'];
  for (let i = 0; i + 1 < seq.length; i++) assert.deepStrictEqual(W2.connections[seq[i]].main, [[{ node: seq[i + 1], type: 'main', index: 0 }]], seq[i]);
  assert.strictEqual(Object.keys(W2.connections).length, seq.length - 1);
  const titulo = noW2('Titulo');
  assert.ok(W2.nodes.every((n) => n.position[1] >= titulo.position[1]) && W2.nodes.every((n) => n.position[0] >= titulo.position[0]), 'título fora do canto');
  assert.ok(['Etapa 1', 'Etapa 2', 'Etapa 3'].every((n) => noW2(n)));
  assert.ok(!/RODRIGO|TODOS/.test(JSON.stringify(W2)), 'as constantes antigas voltaram');
  const e = noW2('08_enviar_whatsapp');
  assert.strictEqual(e.parameters.jsonBody, '={{ { "number": $json.numero, "text": $json.texto } }}');
  assert.deepStrictEqual(e.parameters.options.batching.batch, { batchSize: 1, batchInterval: 2000 });
});

teste('W2 — SQL: 03 e 04 só leem, com a janela como parâmetro único; 07 escolhe quem recebe pela marca, no banco', () => {
  const ESCRITA = /\b(insert|update|delete|truncate|alter|drop|create)\b/i;
  for (const n of ['03_ler_ofertas_janela', '04_ler_referencias', '07_ler_destinatarios']) {
    const p = noW2(n).parameters;
    assert.ok(!ESCRITA.test(p.query.replace(/--.*$/gm, '')), n + ' escreve');
    assert.ok(/\$1::jsonb/.test(p.query) && /^=\{\{ \[ JSON\.stringify\(/.test(p.options.queryReplacement), n + ': parâmetro');
  }
  assert.ok(!/now\(\)/.test((noW2('03_ler_ofertas_janela').parameters.query + noW2('04_ler_referencias').parameters.query).replace(/--.*$/gm, '')), 'o 03/04 dependem do relógio do banco');
  const d = noW2('07_ler_destinatarios').parameters.query;
  assert.ok(/m\.tipo = 'resumo' and d\.recebe_resumo/.test(d) && /m\.tipo = 'operacional' and d\.recebe_operacional/.test(d) && /d\.ativo/.test(d));
  assert.ok(/criado_em >= t\.inicio/.test(noW2('03_ler_ofertas_janela').parameters.query));
});

teste('W2 — janela de cada resumo: 7h = 19h→7h de ontem, 12h = 7h→12h, 19h = 12h→19h; anterior; disparo atrasado', () => {
  const j7 = Resumo.janela('2026-12-01', 7);
  assert.deepStrictEqual([j7.periodo, j7.rotulo, j7.inicio, j7.fim, j7.anterior_inicio, j7.quando],
    ['madrugada', '19h→7h', { data: '2026-11-30', hora: 19 }, { data: '2026-12-01', hora: 7 }, { data: '2026-11-30', hora: 12 }, '01/12 07:00']);
  const j12 = Resumo.janela('2026-12-01', 12);
  assert.deepStrictEqual([j12.periodo, j12.inicio, j12.anterior_inicio], ['manhã', { data: '2026-12-01', hora: 7 }, { data: '2026-11-30', hora: 19 }]);
  const j19 = Resumo.janela('2026-12-01', 19);
  assert.deepStrictEqual([j19.periodo, j19.inicio, j19.anterior_inicio], ['tarde', { data: '2026-12-01', hora: 12 }, { data: '2026-12-01', hora: 7 }]);
  assert.strictEqual(Resumo.janela('2026-12-01', 13).hora, 12, 'atrasado: vale o último resumo');
  assert.deepStrictEqual([Resumo.janela('2026-12-01', 3).hora, Resumo.janela('2026-12-01', 3).data], [19, '2026-11-30']);
  assert.deepStrictEqual(Resumo.janela('2027-01-01', 7).inicio, { data: '2026-12-31', hora: 19 });
  const s = {};
  rodarW2('02_definir_janela', s, { now: agoraSP('2026-12-10', 19) });
  assert.strictEqual(s['02_definir_janela'][0].json.rotulo, '12h→19h');
});

teste('W2 — 05: forte candidato em bloco e no Top, rótulos do 🟡, 2 bilhetes com comparação, Melhor por rota com a opção (decisão 46), sem 📊', () => {
  const forte = OF2(9000, { confirmada: true, nivel_google: 'low', tipico_min: 9500, tipico_max: 12000, link: 'https://www.google.com/travel/flights?tfs=X', data_ida: '2027-10-02', data_volta: '2027-10-12' });
  const aConf = OF2(9600, { data_ida: '2027-10-03', data_volta: '2027-10-13' });
  const dois = OF2(9300, { rota: 'GRU→FCO / NAP→GRU', bilhetes: 2, data_ida: '2027-10-05', noites: 10, data_volta: '2027-10-15' });
  const unico = OF2(9900, { data_ida: '2027-10-05' });
  const bri = OF2(9950, { rota: 'GRU→FCO / BRI→GRU', bilhetes: 2, data_ida: '2027-10-09', data_volta: '2027-10-19' });
  const r = resumoW2(12, { ofertas: [forte, aConf, dois, unico, bri, OF2(9999, { valido: false, motivo_invalido: 'suspeito_pp' })] },
    { tipico: { 'GRU⇄FCO': { tipico_min: 9500, tipico_max: 12000 } }, referencias: [{ rota: 'GRU⇄FCO', noites: 10, bilhetes: 1, min_hist_anterior: 9800, media_7d: 10100 }] });
  const t = r.r5.texto;
  assert.strictEqual(r.r6.acao, 'completa');
  assert.ok(t.includes('⭐ *FORTE CANDIDATO* (histórico insuficiente: 3 de 14 dias)'), 'sem bloco ⭐');
  assert.ok(t.includes('1. 🟡 ⭐ *R$ 9.000*'), 'forte fora da posição dele no Top');
  assert.strictEqual((t.match(/https:\/\/www\.google\.com\/travel\/flights\?tfs=X/g) || []).length, 2, 'link do forte: bloco e Top, só ele');
  assert.ok(t.startsWith('✈️ *Monitor Itália · Out/2027*\n🕗 10/12 12:00 · manhã (7h→12h)\n\n🟡 forte candidato'));
  assert.ok(t.includes('a confirmar · histórico insuficiente (3 de 14 dias) · bagagem não confirmada'), 'rótulos do 🟡');
  assert.ok(t.includes('GRU→FCO / NAP→GRU · bilhetes separados · vs 1 bilhete GRU⇄FCO R$ 9.900 (economia R$ 600)'));
  assert.ok(t.includes('• GRU⇄FCO (opções 1 e 2): *R$ 9.000* (02/10) · 🔥 novo mínimo · típico Google R$ 9.500–R$ 12.000'));
  assert.ok(t.includes('• GRU→FCO / NAP→GRU (opção 1): *R$ 9.300*') && t.includes('• GRU→FCO / BRI→GRU (opção 1): *R$ 9.950*'));
  assert.ok(t.includes('⚠️ sem oferta válida nas últimas 48h: GRU→FCO / BDS→GRU (opção 1)'));
  assert.ok(t.includes('⚠️ 1 oferta(s) inválida(s) na janela, fora do ranking (suspeito_pp: 1)'));
  assert.ok(t.includes('cota SerpApi 50/250 (20%)'));
  assert.ok(!t.includes('📊'), 'linha do painel sem token');
  assert.deepStrictEqual(r.r6.mensagens.map((m) => m.tipo), ['resumo']);
});

teste('W2 — 7.4: sem busca ok, nada; vazio 1 aviso por dia a quem opera; nada mudou, linha curta; forte novo é mudança; coletor parado às 7h', () => {
  const sem = resumoW2(12, { buscas: { ok: 0, sem_tarifa: 0, erro: 6 }, total_ofertas: 0 });
  assert.strictEqual(sem.r6, null, 'janela sem busca ok mandou algo');
  const est = {};
  const v1 = resumoW2(12, { total_ofertas: 0 }, null, est);
  assert.deepStrictEqual([v1.r6.acao, v1.r6.mensagens.map((m) => m.tipo), est.aviso_vazio_dia], ['aviso_vazio', ['operacional'], '2026-12-10']);
  assert.ok(/nenhuma oferta em nenhuma fonte na janela 7h→12h/.test(v1.r6.mensagens[0].texto));
  assert.strictEqual(resumoW2(19, { total_ofertas: 0 }, null, est).r6, null, 'segundo aviso vazio no mesmo dia');
  const a = OF2(10500);
  const b = OF2(10600, { data_ida: '2027-10-06', data_volta: '2027-10-16' });
  const igual = resumoW2(19, { ofertas: [a, b], ofertas_anteriores: [a, b] });
  assert.strictEqual(igual.r6.acao, 'linha_curta');
  assert.deepStrictEqual(igual.r6.mensagens.map((m) => m.texto), ['✈️ Monitor Itália · 10/12 19:00: nada mudou desde o resumo anterior.']);
  const mudouPreco = resumoW2(19, { ofertas: [a, OF2(10590, { data_ida: '2027-10-06', data_volta: '2027-10-16' })], ofertas_anteriores: [a, b] });
  assert.strictEqual(mudouPreco.r6.acao, 'completa');
  assert.ok(mudouPreco.r5.texto.includes('↓ R$ 10 vs janela anterior'));
  // Forte candidato novo conta como mudança, mesmo com o mesmo top: na janela anterior a oferta veio sem confirmação.
  const f = OF2(9000, { confirmada: true, nivel_google: 'low', tipico_min: 9500, tipico_max: 12000 });
  const virouForte = resumoW2(19, { ofertas: [f, b], ofertas_anteriores: [Object.assign({}, f, { confirmada: false }), b] });
  assert.strictEqual(virouForte.r6.acao, 'completa', 'forte novo virou linha curta');
  const parado = resumoW2(7, { ofertas: [a] }, { horas: { horas_com_busca: 11, horas_esperadas: 24, ultima_busca: '10/12 02:00' } });
  assert.deepStrictEqual(parado.r6.mensagens.map((m) => m.tipo), ['resumo', 'operacional']);
  assert.ok(parado.r6.mensagens[1].texto.includes('coletor: 11 de 24 horas com busca'));
  assert.strictEqual(resumoW2(12, { ofertas: [a] }, { horas: { horas_com_busca: 11, horas_esperadas: 24 } }).r6.mensagens.length, 1, 'conferência fora das 7h');
  assert.strictEqual(resumoW2(7, { ofertas: [a] }, { horas: { horas_com_busca: 12, horas_esperadas: 24 } }).r6.mensagens.length, 1, 'metade exata não é parado');
});

teste('W2 real 08/12 — as 3 janelas lidas do banco: veredito 🔴 (acima do teto), Melhor por rota com as opções, nada repetido', () => {
  const f = real('w2_janelas_2026-12-08.json');
  const ver = {};
  for (const h of [7, 12, 19]) {
    const d = f.janelas[String(h)];
    const d3 = d._03_ler_ofertas_janela;
    const invalidas = [];
    for (const [m, n] of Object.entries(d3.meta.invalidas || {})) for (let i = 0; i < n; i++) invalidas.push({ perna: 'rt', valido: false, motivo_invalido: m });
    const s = {};
    rodarW2('00_config', s);
    rodarW2('02_definir_janela', s, { now: agoraSP('2026-12-08', h) });
    s['03_ler_ofertas_janela'] = [{ json: { fim_utc: d3.meta.fim_utc, ofertas: d3.ofertas.map((o) => Object.assign({ perna: 'rt', valido: true }, o)).concat(invalidas),
      ofertas_anteriores: d3.anteriores, total_ofertas: d3.meta.total_ofertas, buscas: d3.meta.buscas } }];
    s['04_ler_referencias'] = [{ json: d._04_ler_referencias }];
    const r5 = rodarW2('05_ranking_veredito', s)[0].json;
    const r6 = rodarW2('06_vale_enviar', s, { entrada: [{ json: r5 }], estado: {} });
    ver[h] = { r5, acao: r6.length ? r6[0].json.acao : 'nada' };
  }
  assert.deepStrictEqual([ver[7].acao, ver[12].acao, ver[19].acao], ['completa', 'completa', 'completa']);
  assert.ok(ver[7].r5.texto.includes('🔴 caro · melhor: R$ 10.361 (GRU⇄FCO)'));
  assert.ok(ver[7].r5.texto.includes('• GRU→FCO / NAP→GRU (opção 1): *R$ 12.076* (15/10)'));
  assert.ok(ver[7].r5.texto.includes('• GRU→FCO / BDS→GRU (opção 1): *R$ 15.783*'));
  assert.ok(ver[12].r5.texto.includes('• GRU⇄FCO (opções 1 e 2): *R$ 10.361* (02/10) · mín. anterior R$ 10.273 · típico Google R$ 9.600–R$ 14.000'));
  assert.ok(ver[19].r5.texto.includes('🔴 caro · melhor: R$ 10.622 (GRU⇄FCO)'));
  assert.ok(ver[7].r5.texto.includes('cota SerpApi 43/250 (17,2%)'));
  for (const h of [7, 12, 19]) {
    const linhas = ver[h].r5.texto.split('\n').filter((l) => /^\d\. /.test(l));
    assert.strictEqual(new Set(linhas).size, linhas.length, h + 'h: linha repetida no Top');
    assert.ok(!ver[h].r5.texto.includes('📊'));
  }
});

teste('W2 — passo 8: Melhor por rota com o último valor das 48h e a idade; aviso só sem nada em 48h; o 03 lê as 48h', () => {
  const jan = OF2(10500);
  // NAP: nada na janela, mas o calendário de volta das 3h/4h deixou uma oferta há 14h (fim da janela 19h = 22:00Z).
  const nap = OF2(12124, { rota: 'GRU→FCO / NAP→GRU', bilhetes: 2, data_ida: '2027-10-21', data_volta: '2027-11-01', noites: 11,
    cias: null, escalas: null, via: null, duracao_min: null, criado_em: '2026-12-10T08:00:00Z' });
  // BRI: duas de mesmo preço nas 48h; vale a mais nova.
  const briVelha = OF2(12948, { rota: 'GRU→FCO / BRI→GRU', bilhetes: 2, data_ida: '2027-10-16', data_volta: '2027-10-26', criado_em: '2026-12-09T08:00:00Z' });
  const briNova = OF2(12948, { rota: 'GRU→FCO / BRI→GRU', bilhetes: 2, data_ida: '2027-10-20', data_volta: '2027-10-30', criado_em: '2026-12-10T08:00:00Z' });
  // BDS: só uma oferta que reprova na qualidade (2 escalas): não conta.
  const bds = OF2(15000, { rota: 'GRU→FCO / BDS→GRU', bilhetes: 2, escalas: 2, criado_em: '2026-12-10T08:00:00Z' });
  // Uma das 48h mais barata que a da janela, na GRU⇄FCO: o Melhor por rota mostra ela, o Top não.
  const fcoVelha = OF2(10400, { data_ida: '2027-10-01', data_volta: '2027-10-11', cias: null, escalas: null, via: null, duracao_min: null, criado_em: '2026-12-10T06:00:00Z' });
  const r = resumoW2(19, { ofertas: [jan], ofertas_48h: [nap, briVelha, briNova, bds, fcoVelha] });
  const t = r.r5.texto;
  assert.ok(t.includes('• GRU→FCO / NAP→GRU (opção 1): *R$ 12.124* (21/10)') && t.includes('· há 14h'), 'NAP sem o valor das 48h');
  assert.ok(t.includes('• GRU→FCO / BRI→GRU (opção 1): *R$ 12.948* (20/10)'), 'empate: não ficou com a mais nova');
  assert.ok(t.includes('• GRU⇄FCO (opções 1 e 2): *R$ 10.400* (01/10)') && t.includes('· há 16h'), 'GRU⇄FCO sem o mínimo das 48h');
  assert.ok(t.includes('⚠️ sem oferta válida nas últimas 48h: GRU→FCO / BDS→GRU (opção 1)'), 'BDS sem aviso');
  assert.ok(!t.includes('nesta janela'), 'aviso antigo da janela');
  assert.ok(t.includes('1. 🔴 *R$ 10.500*') || t.includes('1. 🟡 *R$ 10.500*'), 'o Top passou a usar as 48h');
  assert.ok(!/^\d\. .*R\$ 10\.400/m.test(t), 'a das 48h entrou no Top');
  const q = noW2('03_ler_ofertas_janela').parameters.query;
  assert.ok(/as ofertas_48h/.test(q) && /criado_em >= t\.fim - interval '48 hours' and r\.criado_em < t\.fim/.test(q) && /r\.valido and r\.perna = 'rt'/.test(q));
  assert.ok(/ofertas_48h: o\.ofertas_48h \|\| \[\]/.test(noW2('05_ranking_veredito').parameters.jsCode));
});

teste('W2 — passo 8: oferta não confirmada diz "só preço (calendário), a confirmar"; com detalhes, "a confirmar"; vale no 🔴', () => {
  const cal = OF2(11000, { cias: null, escalas: null, via: null, duracao_min: null });
  const avi = OF2(11100, { data_ida: '2027-10-06', data_volta: '2027-10-16', cias: ['CA'], escalas: 1, via: null, duracao_min: 805 });
  const conf = OF2(11200, { data_ida: '2027-10-07', data_volta: '2027-10-17', confirmada: true, link: 'https://www.google.com/travel/flights?tfs=Y' });
  const t = resumoW2(19, { ofertas: [cal, avi, conf] }, { referencias: [{ rota: 'GRU⇄FCO', noites: 10, bilhetes: 1, min_hist_anterior: 9000, media_7d: 9100 }] }).r5.texto;
  assert.ok(t.includes('1. 🔴 *R$ 11.000*'), 'não é 🔴');
  assert.ok(t.includes('📅 05/10 → 15/10 · 10 noites · só preço (calendário), a confirmar\n'), 'calendário');
  assert.ok(t.includes('📅 06/10 → 16/10 · 10 noites · CA · 1 escala · 13h25 · a confirmar\n'), 'Aviasales');
  assert.ok(t.includes('📅 07/10 → 17/10 · 10 noites · XA · 1 escala (LIS) · 15h00\n'), 'confirmada');
  assert.ok(!t.includes('cia —') && !t.includes('escalas —') && !t.includes('duração —'));
});

teste('W2 real 11/12 — as 3 janelas lidas do banco com as 48h: as voltas pelo Sul aparecem às 12h e às 19h, com a idade', () => {
  const f = real('w2_janelas_2026-12-11.json');
  const ver = {};
  for (const h of [7, 12, 19]) {
    const d = f.janelas[String(h)];
    const d3 = d._03_ler_ofertas_janela;
    const s = {};
    rodarW2('00_config', s);
    rodarW2('02_definir_janela', s, { now: agoraSP('2026-12-11', h) });
    s['03_ler_ofertas_janela'] = [{ json: { fim_utc: d3.meta.fim_utc, ofertas: d3.ofertas, ofertas_anteriores: d3.anteriores, ofertas_48h: d3.ofertas_48h,
      total_ofertas: d3.meta.total_ofertas, buscas: d3.meta.buscas } }];
    s['04_ler_referencias'] = [{ json: d._04_ler_referencias }];
    const r5 = rodarW2('05_ranking_veredito', s)[0].json;
    const r6 = rodarW2('06_vale_enviar', s, { entrada: [{ json: r5 }], estado: {} });
    ver[h] = { t: r5.texto, acao: r6.length ? r6[0].json.acao : 'nada' };
  }
  assert.deepStrictEqual([ver[7].acao, ver[12].acao, ver[19].acao], ['completa', 'completa', 'completa']);
  for (const h of [12, 19]) {
    assert.ok(!ver[h].t.includes('sem oferta válida'), h + 'h: rota sem oferta');
    assert.ok(ver[h].t.includes('• GRU→FCO / NAP→GRU (opção 1): *R$ 12.124*') && ver[h].t.includes('• GRU→FCO / BDS→GRU (opção 1): *R$ 15.821*'), h + 'h');
  }
  assert.ok(ver[19].t.includes('• GRU⇄FCO (opções 1 e 2): *R$ 10.506* (01/10) · mín. anterior R$ 10.273 · típico Google R$ 8.400–R$ 13.000 · há 19h'));
  assert.ok(ver[7].t.includes('1. 🔴 *R$ 10.506* (R$ 5.253/pp) · GRU⇄FCO · 1 bilhete\n   📅 01/10 → 11/10 · 10 noites · só preço (calendário), a confirmar\n'));
  assert.ok(ver[12].t.includes('British Airways · 1 escala (LHR) · 15h20\n'), 'confirmada com "a confirmar"');
  for (const h of [7, 12, 19]) assert.ok(!/cia —|escalas —|duração —/.test(ver[h].t), h + 'h: traço no lugar do detalhe');
});

// ================================================================== W3: o painel (passo 9, seções 7.1, 7.5 e 7.6)

const W3_ARQ = path.join(SRC, '..', 'v13', 'Voos_Italia_Painel_GET.json'); // v13 congelada para reversão; a v14 tem os testes em v14/
const W3 = JSON.parse(fs.readFileSync(W3_ARQ, 'utf8'));
const noW3 = (nome) => W3.nodes.find((n) => n.name === nome);
const Painel = require(path.join(SRC, 'painel.js'));
const TOKEN_TESTE = 'tokendeteste' + 'abc'.repeat(8);

// Roda um Code node do W3 como o n8n: $('nome'), $input, $now e $runIndex.
function rodarW3(nome, saidas, extra) {
  const e = extra || {};
  const ref = (n) => ({ isExecuted: n in saidas, first: () => saidas[n][0], all: () => saidas[n] });
  const inp = e.entrada || [];
  const fn = new Function('$', '$input', '$now', '$runIndex', noW3(nome).parameters.jsCode);
  const out = fn(ref, { first: () => inp[0], all: () => inp }, e.now || agoraSP('2026-12-12', 13), e.runIndex || 0);
  saidas[nome] = out;
  return out;
}
// Do GET ao 02b. linha: a linha de voos.painel_tokens (ou null: o 02 devolve um item vazio, alwaysOutputData).
function tokenW3(query, linha) {
  const s = { '01_webhook_get': [{ json: { query, headers: {} } }] };
  rodarW3('00_config', s);
  s['02_ler_token'] = [{ json: linha || {} }];
  rodarW3('02b_compara_token', s, { entrada: s['02_ler_token'] });
  return s;
}
const VIGENTE = { segredo: TOKEN_TESTE, valido_ate: '2027-03-12T00:00:00Z' };

teste('W3 — nós da 7.5, webhook GET em voos-italia com resposta pelo nó, só a credencial do Postgres, nenhuma execução guardada', () => {
  const nomes = W3.nodes.filter((n) => n.type !== 'n8n-nodes-base.stickyNote').map((n) => n.name).sort();
  assert.deepStrictEqual(nomes, ['00_config', '01_webhook_get', '02_ler_token', '02b_compara_token', '02c_valida_token', '02d_nega_acesso',
    '03_qual_aba', '04a_ler_resumo', '04b_ler_grafico', '04c_ler_quando_comprar', '04d_ler_fontes', '04e_ler_saude', '04f_leitura_falhou',
    '04g_nova_tentativa', '04h_desistir', '04i_esperar_1s', '05_montar_html', '06_responde_webhook']);
  const w = noW3('01_webhook_get').parameters;
  assert.deepStrictEqual([w.httpMethod, w.path, w.responseMode], ['GET', 'voos-italia', 'responseNode']);
  const comCred = W3.nodes.filter((n) => n.credentials);
  for (const n of comCred) assert.deepStrictEqual(n.credentials, { postgres: { id: 'ESsOJiJVbTZ5O5Ux', name: 'postgres_cloudfy' } }, n.name);
  assert.strictEqual(comCred.length, 6);
  assert.strictEqual(W3.active, false);
  assert.deepStrictEqual([W3.settings.errorWorkflow, W3.settings.saveDataSuccessExecution, W3.settings.saveDataErrorExecution, W3.settings.saveManualExecutions],
    ['FMJxBOdhzPi7e74h', 'none', 'none', false]);
  assert.strictEqual(W3.id, '0jlXX3Mn1nJzJyGu');
});

teste('W3 — SQL: só leitura; o 02 lê o vigente como na 7.5; o 04a usa a janela como parâmetro e não lê o token', () => {
  const ESCRITA = /\b(insert|update|delete|truncate|alter|drop|create)\b/i;
  for (const n of W3.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
    assert.ok(!ESCRITA.test(n.parameters.query.replace(/--.*$/gm, '')), n.name + ' escreve');
    assert.strictEqual(n.parameters.operation, 'executeQuery', n.name);
  }
  assert.ok(/select segredo, valido_ate from voos\.painel_tokens where servico = 'voos_italia_painel' and revogado_em is null/.test(noW3('02_ler_token').parameters.query));
  assert.strictEqual(noW3('02_ler_token').alwaysOutputData, true, 'sem linha, o 02b ainda roda e nega');
  const a = noW3('04a_ler_resumo').parameters;
  assert.ok(/\$1::jsonb/.test(a.query) && /02b_compara_token/.test(a.options.queryReplacement));
  assert.ok(!/painel_tokens|segredo from/.test(a.query.replace(/--.*$/gm, '')), 'o 04a lê o token');
  for (const n of ['04a_ler_resumo', '04b_ler_grafico', '04c_ler_quando_comprar', '04d_ler_fontes', '04e_ler_saude']) {
    assert.strictEqual(noW3(n).onError, 'continueErrorOutput', n);
    assert.ok(/ultima_por_rota/.test(noW3(n).parameters.query), n + ': sem a idade por rota (7.6)');
  }
});

teste('W3 — conexões: nega pelo 02d; cada aba lê o seu 04; falha volta pelo 04g, 04h e 04i; 05 responde pelo 06', () => {
  const c = W3.connections;
  const para = (de, s) => (c[de].main[s || 0] || []).map((x) => x.node);
  assert.deepStrictEqual(para('02c_valida_token', 0), ['03_qual_aba']);
  assert.deepStrictEqual(para('02c_valida_token', 1), ['02d_nega_acesso']);
  assert.deepStrictEqual([0, 1, 2, 3, 4].map((i) => para('03_qual_aba', i)[0]),
    ['04a_ler_resumo', '04b_ler_grafico', '04c_ler_quando_comprar', '04d_ler_fontes', '04e_ler_saude']);
  for (const n of ['04a_ler_resumo', '04b_ler_grafico', '04c_ler_quando_comprar', '04d_ler_fontes', '04e_ler_saude']) {
    assert.deepStrictEqual([para(n, 0), para(n, 1)], [['04f_leitura_falhou'], ['04g_nova_tentativa']], n);
  }
  assert.deepStrictEqual([para('04f_leitura_falhou', 0), para('04f_leitura_falhou', 1)], [['04g_nova_tentativa'], ['05_montar_html']]);
  assert.deepStrictEqual([para('04h_desistir', 0), para('04h_desistir', 1)], [['05_montar_html'], ['04i_esperar_1s']]);
  assert.deepStrictEqual(para('04i_esperar_1s'), ['03_qual_aba']);
  assert.deepStrictEqual(para('05_montar_html'), ['06_responde_webhook']);
  const sw = noW3('03_qual_aba').parameters.rules.values.map((r) => [r.outputKey, r.conditions.conditions[0].rightValue]);
  assert.deepStrictEqual(sw, [['resumo', 'resumo'], ['grafico', 'grafico'], ['quando-comprar', 'quando-comprar'], ['fontes', 'fontes'], ['saude', 'saude']]);
});

teste('W3 — 22: cada Code node do W3 começa com os módulos do manifesto, inteiros', () => {
  const m = JSON.parse(fs.readFileSync(path.join(SRC, 'manifesto_sha256.json'), 'utf8')).w3_code_nodes;
  assert.deepStrictEqual(m.nos.map((x) => x.no), ['00_config', '02b_compara_token', '05_montar_html']);
  const sha = (t) => require('crypto').createHash('sha256').update(t).digest('hex');
  for (const x of m.nos) {
    const inicio = x.modulos.map((mod) => fs.readFileSync(path.join(SRC, mod.arquivo), 'utf8')).join('');
    assert.ok(noW3(x.no).parameters.jsCode.startsWith(inicio), x.no);
    for (const mod of x.modulos) assert.strictEqual(mod.sha256, sha(fs.readFileSync(path.join(SRC, mod.arquivo), 'utf8')), mod.arquivo);
  }
});

teste('10.1 #9 (W3) — sem token, errado, vencido e sem token cadastrado: nega nos quatro; a negação é fixa; o token não sai do 02b', () => {
  const casos = [
    tokenW3({}, VIGENTE), tokenW3({ token: 'errado' }, VIGENTE),
    tokenW3({ token: TOKEN_TESTE }, { segredo: TOKEN_TESTE, valido_ate: '2026-12-01T00:00:00Z' }), tokenW3({ token: TOKEN_TESTE }, null),
  ];
  assert.deepStrictEqual(casos.map((s) => s['02b_compara_token'][0].json.motivo), ['sem_token', 'token_errado', 'token_vencido', 'sem_token_cadastrado']);
  for (const s of casos) {
    assert.strictEqual(s['02b_compara_token'][0].json.token_valido, false);
    assert.ok(!JSON.stringify(s['02b_compara_token']).includes(TOKEN_TESTE), 'o 02b devolveu o token');
  }
  const ok = tokenW3({ token: TOKEN_TESTE, aba: 'saude' }, VIGENTE)['02b_compara_token'][0].json;
  assert.deepStrictEqual([ok.token_valido, ok.aba, ok.token], [true, 'saude', '[token mascarado]']);
  // A resposta da negação não lê nada do item: corpo, código e cabeçalhos são constantes.
  const n = noW3('02d_nega_acesso').parameters;
  assert.ok(!JSON.stringify(n).includes('{{'), 'a negação depende do item');
  assert.deepStrictEqual([n.respondWith, n.responseBody, n.options.responseCode], ['text', 'Acesso negado', 401]);
  assert.ok(/\$json\.token_valido === true/.test(noW3('02c_valida_token').parameters.conditions.conditions[0].leftValue));
});

// Do 02b ao 05, com a linha da aba no lugar do banco.
function paginaW3(aba, linha, extra) {
  const s = tokenW3({ token: TOKEN_TESTE, aba }, VIGENTE);
  const e = extra || {};
  return rodarW3('05_montar_html', s, { entrada: [{ json: Object.assign({ ok: true }, linha) }], now: e.now })[0].json;
}
const FW3 = real('w3_abas_2026-12-12.json');
function linhaResumo() {
  const d = real('w2_janelas_2026-12-11.json').janelas['19'];
  const d3 = d._03_ler_ofertas_janela;
  return Object.assign({ fim_utc: d3.meta.fim_utc, ofertas: d3.ofertas, ofertas_anteriores: d3.anteriores, ofertas_48h: d3.ofertas_48h,
    total_ofertas: d3.meta.total_ofertas, buscas: d3.meta.buscas, ultima_por_rota: FW3.grafico.ultima_por_rota }, d._04_ler_referencias);
}

teste('W3 — as 5 abas com dados reais: total para 2 e por pessoa, idade por rota em todas, SVG sem biblioteca, o token nunca na página', () => {
  const linhas = { resumo: linhaResumo(), grafico: FW3.grafico, 'quando-comprar': FW3['quando-comprar'], fontes: FW3.fontes, saude: FW3.saude };
  for (const aba of Painel.ABAS) {
    const p = paginaW3(aba, linhas[aba]);
    assert.strictEqual(p.status, 200, aba);
    const h = p.html;
    assert.ok(!h.includes(TOKEN_TESTE) && !/token=/i.test(h), aba + ': token na página');
    assert.ok(/<meta name="referrer" content="no-referrer">/.test(h), aba);
    assert.ok(!/<script[^>]+src=|<link[^>]+href=|cdn|<canvas/i.test(h), aba + ': biblioteca externa');
    assert.ok(h.includes('Idade do dado por rota') && /GRU→FCO \/ BDS→GRU<\/td><td>há \d+(h| dias)/.test(h), aba + ': idade por rota');
    assert.ok(h.includes('class="ativa">'), aba);
    fs.writeFileSync(path.join(require('os').tmpdir(), 'w3_' + aba + '.html'), h);
  }
  const r = paginaW3('resumo', linhas.resumo).html;
  assert.ok(/R\$ [\d.]+ \(R\$ [\d.]+\/pp\)/.test(r), 'total e por pessoa');
  assert.ok(/acima do teto|abaixo do teto/.test(r), 'distância do teto');
  assert.ok(r.includes('<span class="selo">1 bilhete</span>'));
  assert.ok(r.includes('Melhor por rota'), 'o texto do resumo');
  assert.ok(r.includes('Os dois roteiros') && r.includes('Opção 1 · Roma e Sul') && r.includes('Opção 2 · Roma, Veneza e Florença'), 'decisão 46: os dois roteiros');
  assert.ok(/Opção 2 · Roma, Veneza e Florença<\/b><br><small>[^<]*<\/small><\/td><td>(<b>[^<]*<\/b><br><small>GRU⇄FCO|sem oferta)/.test(r), 'opção 2 só pela GRU⇄FCO');
  assert.ok(/GRU→FCO \/ NAP→GRU<br><small>opção 1<\/small>/.test(r) && /GRU⇄FCO<br><small>opções 1 e 2<\/small>/.test(r), 'rota diz a que roteiro serve');
  const g = paginaW3('grafico', FW3.grafico).html;
  assert.strictEqual((g.match(/<svg /g) || []).length, 4, 'duas linhas do tempo e dois mapas');
  assert.ok(g.includes('preço de rastreio (calendário)') && g.includes('ofertas confirmadas'), 'as duas camadas separadas');
});

teste('W3 — quando-comprar e fontes só abrem com 14 dias de histórico (passo 11); aba desconhecida vira resumo', () => {
  for (const aba of ['quando-comprar', 'fontes']) {
    const fechada = paginaW3(aba, FW3[aba]).html;
    assert.ok(fechada.includes('Esta aba abre com 14 dias de histórico. Hoje há 11 de 14.'), aba);
    const aberta = paginaW3(aba, Object.assign({}, FW3[aba], { dias_historico: 14 })).html;
    assert.ok(!aberta.includes('Esta aba abre com'), aba);
  }
  const q = paginaW3('quando-comprar', Object.assign({}, FW3['quando-comprar'], { dias_historico: 14 })).html;
  assert.ok(q.includes('-1,9%<br><small>9 coletas'), 'segunda de madrugada');
  const f = paginaW3('fontes', Object.assign({}, FW3.fontes, { dias_historico: 14 })).html;
  assert.ok(f.includes('<td>serpapi_calendar</td><td>1974</td><td>R$ 10.273 (R$ 5.137/pp)</td><td>21</td>'));
  assert.deepStrictEqual(['', 'xyz', 'SAUDE', undefined].map(Painel.aba), ['resumo', 'resumo', 'saude', 'resumo']);
  const s = tokenW3({ token: TOKEN_TESTE, aba: '<script>' }, VIGENTE);
  assert.strictEqual(s['02b_compara_token'][0].json.aba, 'resumo');
  // O 02b tem a lista de abas escrita no próprio código: tem de ser a mesma do painel.js, e decidir igual.
  for (const a of Painel.ABAS.concat(['', 'xyz', 'SAUDE', ' fontes '])) {
    assert.strictEqual(tokenW3({ token: TOKEN_TESTE, aba: a }, VIGENTE)['02b_compara_token'][0].json.aba, Painel.aba(a), a);
  }
});

teste('W3 — leitura que falha: 1 nova tentativa depois de 1 s; na segunda, página 503 sem detalhe do erro', () => {
  const s = tokenW3({ token: TOKEN_TESTE, aba: 'saude' }, VIGENTE);
  const t1 = rodarW3('04g_nova_tentativa', s, { runIndex: 0 })[0].json;
  const t2 = rodarW3('04g_nova_tentativa', s, { runIndex: 1 })[0].json;
  assert.deepStrictEqual([t1.desistir, t1.aba, t2.desistir], [false, 'saude', true]);
  assert.deepStrictEqual(noW3('04i_esperar_1s').parameters, { resume: 'timeInterval', amount: 1, unit: 'seconds' });
  const p = rodarW3('05_montar_html', s, { entrada: [{ json: t2 }] })[0].json;
  assert.strictEqual(p.status, 503);
  assert.ok(p.html.includes('Não consegui ler o banco agora') && !p.html.includes(TOKEN_TESTE));
  assert.ok(/\$json\.ok !== true/.test(noW3('04f_leitura_falhou').parameters.conditions.conditions[0].leftValue));
});

teste('W2 (passo 9) — 04 lê o token vigente e dentro da validade; 05 põe a linha 📊 com o link só quando ele existe', () => {
  const q = noW2('04_ler_referencias').parameters.query;
  assert.ok(/from voos\.painel_tokens v where v\.servico = 'voos_italia_painel' and v\.revogado_em is null\s+and \(v\.valido_ate is null or v\.valido_ate > t\.f\)/.test(q));
  const sem = resumoW2(19, { ofertas: [OF2(9400)] }).r5.texto;
  assert.ok(!sem.includes('📊'), 'sem token, sem linha');
  const com = resumoW2(19, { ofertas: [OF2(9400)] }, { painel_segredo: TOKEN_TESTE }).r5.texto;
  assert.ok(com.endsWith('📊 https://raregoat-n8n.cloudfy.live/webhook/voos-italia?token=' + TOKEN_TESTE + '  ⚠️ não compartilhe'), com.slice(-160));
});

for (const t of testes) {
  try {
    t.fn();
    console.log('  ok    ' + t.nome);
  } catch (e) {
    falharam.push(t.nome);
    console.log('  FALHA ' + t.nome);
    console.log('        ' + String((e && e.message) || e).split('\n').join('\n        '));
  }
}
console.log('');
for (const i of INFORMES) console.log('  informe: ' + i);
console.log(`${testes.length - falharam.length} passaram, ${falharam.length} falharam, ${testes.length} no total.`);
for (const n of falharam) console.log('  falhou: ' + n);
process.exit(falharam.length ? 1 : 0);
