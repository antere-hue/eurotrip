// Testes locais das propostas do passo 6b (D1, D2, D3). Nenhuma está aplicada no n8n.
// Uso: node workflows/src/propostas/test_propostas.js
const assert = require('assert');
const path = require('path');
const D1 = require('./d1_pular_sem_tarifa.js');
const D2 = require('./d2_aviasales_return_at.js');
const SRC = path.join(__dirname, '..');
const CFG = require(path.join(SRC, 'config.js'));
const Bagagem = require(path.join(SRC, 'bagagem.js'));
const Veredito = require(path.join(SRC, 'veredito.js'));
const NormAvia = require(path.join(SRC, 'normalizar_aviasales.js'));
const real = (n) => require(path.join(SRC, '..', 'fixtures', n));

const testes = [];
const teste = (nome, fn) => testes.push({ nome, fn });
const A = (rota, ida, volta) => ({ rota, data_ida: ida, data_volta: volta });
const RT = 'GRU⇄FCO';

teste('D1 — combinação com sem_tarifa recente é pulada; a próxima candidata vira o alvo', () => {
  const det = [Object.assign(A(RT, '2027-10-21', '2027-10-31'), { status: 'sem_tarifa', buscado_em: '2026-12-03T04:00:00Z' })];
  const r = D1.escolher([A(RT, '2027-10-21', '2027-10-31'), A(RT, '2027-10-08', '2027-10-17')], det, '2026-12-03T12:00:00Z');
  assert.deepStrictEqual([r.alvo.data_ida, r.pulados.length, r.pulados[0].ate], ['2027-10-08', 1, '2026-12-05T04:00:00.000Z']);
});

teste('D1 — passado o prazo, volta uma vez; sem_tarifa de novo dobra o prazo (2, 4, 7 e fica em 7)', () => {
  const c = A(RT, '2027-10-21', '2027-10-31');
  const s = (quando) => Object.assign({}, c, { status: 'sem_tarifa', buscado_em: quando });
  assert.strictEqual(D1.escolher([c], [s('2026-12-03T04:00:00Z')], '2026-12-05T04:00:01Z').alvo, c, 'não voltou depois de 2 dias');
  const dois = [s('2026-12-03T04:00:00Z'), s('2026-12-05T12:00:00Z')];
  assert.strictEqual(D1.bloqueios(dois)[D1.chave(c)].ate.toISOString(), '2026-12-09T12:00:00.000Z');
  const quatro = dois.concat([s('2026-12-09T12:00:00Z'), s('2026-12-16T12:00:00Z')]);
  assert.deepStrictEqual([D1.bloqueios(quatro)[D1.chave(c)].seguidos, D1.bloqueios(quatro)[D1.chave(c)].ate.toISOString()], [4, '2026-12-23T12:00:00.000Z']);
});

teste('D1 — ok depois do sem_tarifa zera; erro de rede não bloqueia; tudo bloqueado dá sem alvo', () => {
  const c = A(RT, '2027-10-08', '2027-10-17');
  const det = [Object.assign({}, c, { status: 'sem_tarifa', buscado_em: '2026-12-06T12:00:00Z' }), Object.assign({}, c, { status: 'ok', buscado_em: '2026-12-06T18:00:00Z' })];
  assert.strictEqual(D1.escolher([c], det, '2026-12-07T00:00:00Z').alvo, c);
  assert.strictEqual(D1.escolher([c], [Object.assign({}, c, { status: 'erro', buscado_em: '2026-12-06T12:00:00Z' })], '2026-12-06T13:00:00Z').alvo, c);
  const r = D1.escolher([c], [det[0]], '2026-12-06T13:00:00Z');
  assert.deepStrictEqual([r.alvo, r.pulados.length], [null, 1]);
});

teste('D1 — replay das 14 buscas de detalhe de 03/12 a 08/12: só a das 09:00 de 03/12 teria ido para outro alvo', () => {
  // voos.buscas, modo = 'detalhe' (ids 14 a 861). 14 e 15 foram gravadas como erro antes da decisão 44; o texto é o de sem resultados.
  const reais = [
    [14, '2026-12-03T04:00:00Z', '2027-10-21', '2027-10-31', 'sem_tarifa'], [15, '2026-12-03T04:00:30Z', '2027-10-21', '2027-10-31', 'sem_tarifa'],
    [69, '2026-12-03T12:00:00Z', '2027-10-21', '2027-10-31', 'sem_tarifa'], [106, '2026-12-03T18:00:00Z', '2027-10-08', '2027-10-17', 'ok'],
    [220, '2026-12-04T12:00:00Z', '2027-10-08', '2027-10-17', 'ok'], [257, '2026-12-04T18:00:00Z', '2027-10-13', '2027-10-23', 'ok'],
    [371, '2026-12-05T12:00:00Z', '2027-10-08', '2027-10-17', 'ok'], [408, '2026-12-05T18:00:00Z', '2027-10-20', '2027-10-31', 'ok'],
    [522, '2026-12-06T12:00:00Z', '2027-10-08', '2027-10-17', 'sem_tarifa'], [559, '2026-12-06T18:00:00Z', '2027-10-07', '2027-10-17', 'ok'],
    [673, '2026-12-07T12:00:00Z', '2027-10-01', '2027-10-11', 'ok'], [710, '2026-12-07T18:00:00Z', '2027-10-19', '2027-10-30', 'ok'],
    [824, '2026-12-08T12:00:00Z', '2027-10-02', '2027-10-11', 'ok'], [861, '2026-12-08T18:00:00Z', '2027-10-01', '2027-10-10', 'ok'],
  ].map(([id, em, ida, volta, status]) => ({ id, rota: RT, data_ida: ida, data_volta: volta, status, buscado_em: em }));
  const desviados = [];
  for (let i = 0; i < reais.length; i++) {
    if (reais[i].id === 15) continue; // retry da mesma busca, a decisão 44 já tirou
    const r = D1.escolher([reais[i]], reais.slice(0, i), reais[i].buscado_em);
    if (r.alvo === null) desviados.push(reais[i].id);
  }
  assert.deepStrictEqual(desviados, [69]);
});

teste('D2 — return_at só na chamada ida e volta; as 5 de só ida ficam iguais', () => {
  const cfg = Object.assign({}, CFG, { aviasales_mes_volta: '2027-10' });
  const qs = CFG.aviasales_chamadas.map((c) => D2.query(Object.assign({ departure_at: CFG.aviasales_mes }, c), cfg));
  assert.deepStrictEqual(qs.map((q) => q.return_at), ['2027-10', undefined, undefined, undefined, undefined, undefined]);
  assert.ok(qs.every((q) => q.departure_at === '2027-10' && q.limit === 1000));
  assert.strictEqual(D2.query(Object.assign({ departure_at: '2027-10' }, CFG.aviasales_chamadas[0]), CFG).return_at, undefined, 'sem config, sem return_at');
});

teste('D2 — na resposta real de 08/12, as linhas que o return_at=2027-10 tiraria são exatamente as de noites_fora_janela', () => {
  const r = NormAvia.normalizar(real('aviasales_prices_for_dates.json'), { origem: 'GRU', destino: 'FCO', ida_e_volta: true }, CFG);
  const fora = r.ofertas.filter((o) => Veredito.sanidade(o, { adultos_busca: 2 }, CFG).motivo_invalido === 'noites_fora_janela');
  const tiradas = r.ofertas.filter((o) => o.data_volta.slice(0, 7) !== '2027-10');
  assert.deepStrictEqual(tiradas.map((o) => o.noites), fora.map((o) => o.noites));
  assert.deepStrictEqual(fora.map((o) => o.noites), [24, 23]);
});

teste('D3 — com os textos reais não há o que rever: nenhum extensions fala de bagagem; a regra atual dá nao_informada', () => {
  const f = real('google_flights_type1.json');
  const textos = [].concat(...f.best_flights.concat(f.other_flights).map((o) => [].concat(...o.flights.map((v) => v.extensions || []))));
  assert.ok(textos.length > 50 && textos.every((t) => !/bag|bagag|mala|carry/i.test(t)));
  assert.strictEqual(Bagagem.ler(textos), 'nao_informada');
});

let falhou = 0;
for (const t of testes) {
  try { t.fn(); console.log('  ok    ' + t.nome); } catch (e) { falhou++; console.log('  FALHA ' + t.nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}
console.log(testes.length - falhou + ' passaram, ' + falhou + ' falharam.');
process.exit(falhou ? 1 : 0);
