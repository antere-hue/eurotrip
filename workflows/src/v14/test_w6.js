// v14/test_w6.js — roda os Code nodes do W6 (workflows/Voos_Italia_Confirmacao.json) e confere a estrutura do W6, do
// ZZ do token e da mudança do W2 (link de confirmação). Sem rede, sem banco. Saída 0 se tudo passar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const ler = (n) => JSON.parse(fs.readFileSync(path.join(RAIZ, n), 'utf8'));
const W6 = ler('Voos_Italia_Confirmacao.json');
const ZZ = ler('ZZ_Voos_Token_Confirmacao.json');
const W2 = ler('Voos_Italia_Resumo.json');
const W3 = ler('Voos_Italia_Painel_GET.json');
const no = (wf, nome) => { const n = wf.nodes.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };
const Form = require('./confirmacao.js');

const T = [];
const teste = (n, f) => T.push([n, f]);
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
  const linha = validoAte === null ? [] : [{ json: { segredo: SEGREDO, valido_ate: validoAte } }];
  return rodar(W6, '03_decidir', s, linha)[0].json;
}
const BOM = () => ({
  rota: 'GRU→FCO / NAP→GRU', data_ida: '2027-10-05', data_volta: '2027-10-15',
  aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'fco', aeroporto_volta_origem: 'NAP', aeroporto_volta_destino: 'GRU',
  bilhetes: '1', preco_total: '7.380,00', onde: 'ITA Airways', coletado_em: horaLocal(20),
  passageiros_2: 'on', inclui_taxas: 'on', bagagem_23kg_pp: 'on', observacao: 'tarifa Classic',
});

teste('GET com token certo mostra o formulário; a página nunca escreve o token', () => {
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

teste('volta de 9, 15 e 20 dias depois da ida é aceita; 8 e 21 não', () => {
  for (const [volta, ok] of [['2027-10-13', false], ['2027-10-14', true], ['2027-10-20', true], ['2027-10-25', true], ['2027-10-26', false]]) {
    assert.strictEqual(decidir({ token: SEGREDO }, Object.assign(BOM(), { data_volta: volta }), daqui(60)).acao, ok ? 'gravar' : 'formulario', volta);
  }
});

teste('a explicação e a legenda vêm antes do formulário e dos erros, na página nova e na que volta com erro', () => {
  const nova = decidir({ token: SEGREDO }, null, daqui(60)).html;
  const erro = decidir({ token: SEGREDO }, Object.assign(BOM(), { onde: '' }), daqui(60)).html;
  for (const h of [nova, erro]) {
    const como = h.indexOf('Como preencher');
    assert.ok(como > 0 && como < h.indexOf('Legenda dos aeroportos') && h.indexOf('Legenda dos aeroportos') < h.indexOf('<form'));
    for (const s of ['GRU', 'VCP', 'CGH', 'FCO', 'NAP', 'BRI', 'BDS', 'CIA', 'QSR', 'FLR', 'PSA', 'VCE']) assert.ok(h.includes('<td>' + s + '</td>'), s);
    assert.ok(h.includes('de 9 a 20 dias depois da ida'));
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
    [{ data_volta: '2027-10-26' }, 'de 9 a 20 dias'], [{ data_volta: '2027-10-13' }, 'de 9 a 20 dias'], [{ preco_total: 'abc' }, 'Preço total'], [{ onde: '' }, 'onde simulou'],
    [{ coletado_em: horaLocal(-120) }, 'futuro'], [{ retorno_separado: 'on' }, 'conexão entre os bilhetes'], [{ rota: 'GRU→MXP' }, '4 rotas'],
  ];
  for (const [mud, trecho] of casos) {
    const d = decidir({ token: SEGREDO }, Object.assign(BOM(), mud), daqui(60));
    assert.strictEqual(d.acao, 'formulario', trecho);
    assert.strictEqual(d.status, 422);
    assert.ok(d.html.includes(trecho), 'falta o erro: ' + trecho);
    assert.ok(d.html.includes('ITA Airways') || mud.onde === '', 'mantém o digitado');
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
  assert.deepStrictEqual(W6.settings, W3.settings);
  const cred = JSON.stringify(no(W3, '02_ler_token').credentials);
  for (const n of W6.nodes.filter((x) => x.credentials)) assert.strictEqual(JSON.stringify(n.credentials), cred);
  assert.strictEqual(W6.settings.errorWorkflow, 'FMJxBOdhzPi7e74h');
  assert.ok(!/serpapi|evolution|whatsapp/i.test(JSON.stringify(W6.nodes.map((n) => n.type))));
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

let falhas = 0;
for (const [n, f] of T) {
  try { f(); console.log('  ok: ' + n); } catch (e) { falhas++; console.log('FALHOU: ' + n + '\n   ' + (e && e.message)); }
}
console.log((T.length - falhas) + ' passaram, ' + falhas + ' falharam, ' + T.length + ' no total.');
process.exit(falhas ? 1 : 0);
