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
console.log(`${testes.length - falharam.length} passaram, ${falharam.length} falharam, ${testes.length} no total.`);
for (const n of falharam) console.log('  falhou: ' + n);
process.exit(falharam.length ? 1 : 0);
