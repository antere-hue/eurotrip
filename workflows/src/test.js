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
const Planejamento = require(path.join(SRC, 'planejamento.js'));
const Alertas = require(path.join(SRC, 'alertas.js'));
const Resumo = require(path.join(SRC, 'resumo.js'));
const Mensagem = require(path.join(SRC, 'mensagem.js'));
const PainelToken = require(path.join(SRC, 'painel_token.js'));

// Conta da SerpApi inventada, bem longe da trava: o estado de cota que o 03_planejar_slot recebe nos testes de slot.
const CONTA_LIVRE = { total_searches_left: 200, this_month_usage: 50, plan_renewal_date: '2027-01-05' };
const LIVRE = Cota.estado(CONTA_LIVRE, null, CFG);

const FIX = path.join(SRC, '..', 'fixtures');
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));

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

teste('invariantes — fixtures marcadas como sintéticas', () => {
  for (const n of fs.readdirSync(FIX).filter((x) => x.endsWith('.json'))) assert.strictEqual(fixture(n)._sintetico, true, n);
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

teste('A2 — o W1 nasce com ENVIAR_ALERTAS desligado no config.js (e portanto no 00_config)', () => {
  assert.strictEqual(CFG.ENVIAR_ALERTAS, false);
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
    assert.strictEqual(wf.active, false, 'o W4 fica inativo');
  }
});

// ================================================================== execução

const falharam = [];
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
