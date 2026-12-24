// v14/test_w3.js — roda os Code nodes do W3 v14 (workflows/Voos_Italia_Painel_GET.json) com a saída real das consultas
// num Postgres 16 local com dados sintéticos (fixtures w3v14_*.json). Sem rede, sem banco. Saída 0 se tudo passar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const W3 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'Voos_Italia_Painel_GET.json'), 'utf8'));
const V13 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'v13', 'Voos_Italia_Painel_GET.json'), 'utf8'));
const W2 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'Voos_Italia_Resumo.json'), 'utf8'));
const FIX = path.join(RAIZ, 'fixtures', 'sinteticas');
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const no = (wf, nome) => { const n = wf.nodes.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };
const PainelAcesso = require('./painel_acesso.js');

const T = [];
const teste = (n, f) => T.push([n, f]);
const SEGREDO = 'segredo-de-teste-abc123';
const $now = { setZone: () => ({ toFormat: () => '2027-04-10', hour: 7 }) };

function rodar(wf, nome, s, entrada) {
  const ref = (n) => ({ isExecuted: n in s, all: () => s[n], first: () => s[n][0] });
  const inp = entrada || [];
  s[nome] = new Function('$', '$input', '$now', '$getWorkflowStaticData', no(wf, nome).parameters.jsCode)(ref, { all: () => inp, first: () => inp[0] }, $now, () => ({}));
  return s[nome];
}
function token(query, validoAte) {
  const s = {};
  rodar(W3, '00_config', s);
  s['01_webhook_get'] = [{ json: { query, headers: { 'user-agent': 'Navegador de teste' } } }];
  const linha = validoAte === null ? [] : [{ json: { segredo: SEGREDO, valido_ate: validoAte } }];
  return rodar(W3, '02b_compara_token', s, linha)[0].json;
}
const daqui = (dias) => new Date(Date.now() + dias * 86400000).toISOString();
function pagina(aba, fixtureNome, aviso, mudar) {
  const s = {};
  const dados = fixture(fixtureNome);
  if (mudar) mudar(dados);
  rodar(W3, '00_config', s);
  s['02b_compara_token'] = [{ json: { aba, aviso_vencimento: aviso || null } }];
  return rodar(W3, '05_montar_html', s, [{ json: dados }])[0].json;
}

teste('02b: token certo abre, com a aba pedida (inclusive "mapa"); a saída nunca leva o token', () => {
  const t = token({ token: SEGREDO, aba: 'mapa' }, daqui(60));
  assert.strictEqual(t.token_valido, true);
  assert.strictEqual(t.aba, 'mapa');
  assert.strictEqual(t.aviso_vencimento, null);
  assert.ok(!JSON.stringify(t).includes(SEGREDO));
  assert.deepStrictEqual(t.registro, { aba: 'mapa', resultado: 'ok', motivo_interno: null, agente: 'Navegador de teste' });
});

teste('02b: errado, vencido, sem token e sem token cadastrado são negados e registrados como negado', () => {
  for (const [q, v, motivo] of [[{ token: 'outro' }, daqui(60), 'token_errado'], [{ token: SEGREDO }, daqui(-1), 'token_vencido'],
    [{}, daqui(60), 'sem_token'], [{ token: SEGREDO }, null, 'sem_token_cadastrado']]) {
    const t = token(q, v);
    assert.strictEqual(t.token_valido, false, motivo);
    assert.strictEqual(t.registro.resultado, 'negado');
    assert.strictEqual(t.registro.motivo_interno, motivo);
    assert.ok(!JSON.stringify(t).includes(SEGREDO));
  }
});

teste('02b: aba desconhecida vira resumo; token perto de vencer traz o aviso', () => {
  assert.strictEqual(token({ token: SEGREDO, aba: 'xpto' }, daqui(60)).aba, 'resumo');
  assert.ok(/vence em [0-9]+ dia/.test(token({ token: SEGREDO }, daqui(5)).aviso_vencimento));
});

teste('05 resumo: faixa de aviso, 6 abas, veredito v14, estatística por rota e custo total dos roteiros', () => {
  const p = pagina('resumo', 'w3v14_resumo.json', 'O link do painel vence em 4 dia(s).');
  assert.strictEqual(p.status, 200);
  assert.ok(p.html.includes('Não encaminhe nem publique o link'));
  assert.ok(p.html.includes('vence em 4 dia(s)'));
  for (const a of PainelAcesso.ABAS) assert.ok(p.html.includes('data-aba="' + a + '"'), a);
  assert.ok(p.html.includes('class="ativa">Resumo'));
  assert.ok(p.html.includes('🟢 GRU⇄FCO: <b>R$ 9.900</b>'));
  assert.ok(p.html.includes('Mediana') && p.html.includes('Percentil 25') && p.html.includes('Menor já visto') && p.html.includes('de 14'));
  assert.ok(p.html.includes('Custo total de cada roteiro') && p.html.includes('class="eur"') && p.html.includes('Total do roteiro'));
});

teste('05 resumo: a estatística da tabela é a mesma conta do veredito (mediana e P25 da série das âncoras)', () => {
  const p = pagina('resumo', 'w3v14_resumo.json');
  assert.ok(/GRU⇄FCO<\/td><td>R\$ 10\.212<\/td><td>R\$ 10\.106<\/td>/.test(p.html), 'linha GRU⇄FCO');
});

teste('05 gráfico: preço nas âncoras em R$, € e US$ pela PTAX do dia, e o gráfico da v13 continua', () => {
  const p = pagina('grafico', 'w3v14_grafico.json');
  assert.ok(p.html.includes('R$, € e US$'));
  assert.ok(/€ 1\.579/.test(p.html), 'R$ 9.950 / 6,30');
  assert.ok(/US\$ 1\.843/.test(p.html), 'R$ 9.950 / 5,40');
  assert.ok(p.html.includes('Linha do tempo: preço de rastreio'));
});

teste('05 mapa: saída × noites do range, células clicáveis, âncora contornada e filtro dentro do range', () => {
  const p = pagina('mapa', 'w3v14_mapa.json');
  assert.ok(p.html.includes('<svg id="mapa"'));
  assert.strictEqual((p.html.match(/class="cel"/g) || []).length, 21 * 3);
  assert.ok(p.html.includes('stroke="#1B1E27"'));
  assert.ok(p.html.includes('min="2027-10-01"') && p.html.includes('max="2027-10-21"'));
});

teste('link: o resumo tem botão para abrir a passagem, e cada célula do mapa leva o link no detalhe', () => {
  const p = pagina('resumo', 'w3v14_resumo.json');
  assert.ok(/<a class="abrir" href="https:\/\/www\.google\.com\/travel\/flights\?[^"]+" rel="noreferrer noopener" target="_blank">Abrir/.test(p.html));
  assert.ok(!p.html.includes('🔗'), 'endereço solto na página');
  // A fixture é de antes dos links: aqui entram os campos que o 04j passou a trazer (oferta de calendário, sem link salvo).
  const m = pagina('mapa', 'w3v14_mapa.json', null, (d) => {
    for (const c of d.mapa) Object.assign(c, { aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_destino: 'GRU', link: null, link_volta: null,
      data_volta: new Date(Date.parse(c.data_ida) + c.noites * 86400000).toISOString().slice(0, 10) });
  });
  const dets = Array.from(m.html.matchAll(/data-det="([^"]+)"/g)).map((x) => JSON.parse(x[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
  assert.ok(dets.length > 0);
  for (const d of dets) assert.ok(d.links.length >= 1 && d.links.every((l) => l.url.startsWith('https://www.google.com/travel/flights?')), JSON.stringify(d));
});

teste('05 saúde: taxa de sucesso por fonte, cota por provedor e acessos ao painel, mais a saúde da v13', () => {
  const p = pagina('saude', 'w3v14_saude.json');
  assert.ok(p.html.includes('Fontes nos últimos 7 dias') && p.html.includes('Cota do mês por provedor') && p.html.includes('Acessos ao painel'));
  assert.ok(p.html.includes('Coletor nas últimas 24h'));
});

teste('05: leitura que falhou duas vezes dá a página de erro, com as 6 abas', () => {
  const s = {};
  rodar(W3, '00_config', s);
  s['02b_compara_token'] = [{ json: { aba: 'mapa' } }];
  const p = rodar(W3, '05_montar_html', s, [{ json: { desistir: true } }])[0].json;
  assert.strictEqual(p.status, 503);
  assert.ok(p.html.includes('data-aba="mapa" class="ativa"'));
});

teste('o resumo do painel é o mesmo texto do resumo das 7h do W2 (mesma função)', () => {
  const o = fixture('w2v14_03_ler_ofertas.json');
  const r = Object.assign(fixture('w2v14_04_ler_referencias.json'), { painel_segredo: null });
  const s = { '03_ler_ofertas_janela': [{ json: o }], '04_ler_referencias': [{ json: r }] };
  rodar(W2, '00_config', s);
  const w2 = rodar(W2, '05_ranking_veredito', s)[0].json;
  const env = {};
  rodar(W3, '00_config', env);
  const cod = no(W3, '05_montar_html').parameters.jsCode;
  const corpo = cod.slice(0, cod.indexOf('// ---- código do node')) + '\nreturn ResumoV14.montar(o, r, cfg);';
  const w3 = new Function('o', 'r', 'cfg', corpo)(o, r, env['00_config'][0].json);
  assert.strictEqual(w3.texto, w2.texto);
});

teste('estrutura: só leitura (salvo o registro), conexões novas, mesmas credenciais, webhook e settings da v13', () => {
  for (const n of W3.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
    assert.ok(PainelAcesso.consultaPermitida(n.parameters.query.replace(/^\s*--.*$/gm, '').trim()), n.name);
    assert.ok(!/\$['&`]/.test(n.parameters.query), n.name);
  }
  assert.deepStrictEqual(W3.connections['02b_compara_token'].main, [[{ node: '02e_registrar_acesso', type: 'main', index: 0 }]]);
  assert.deepStrictEqual(W3.connections['02e_registrar_acesso'].main, [[{ node: '02c_valida_token', type: 'main', index: 0 }]]);
  assert.strictEqual(W3.connections['03_qual_aba'].main.length, 6);
  assert.strictEqual(no(W3, '02e_registrar_acesso').onError, 'continueRegularOutput');
  assert.deepStrictEqual(W3.settings, V13.settings);
  for (const n of V13.nodes) {
    const m = no(W3, n.name);
    assert.deepStrictEqual(m.credentials, n.credentials, n.name);
    assert.strictEqual(m.id, n.id, n.name);
    assert.strictEqual(m.webhookId, n.webhookId, n.name);
  }
  for (const n of ['01_webhook_get', '02_ler_token', '02d_nega_acesso', '04c_ler_quando_comprar', '04d_ler_fontes', '04f_leitura_falhou', '04g_nova_tentativa', '04h_desistir', '04i_esperar_1s', '06_responde_webhook']) {
    assert.deepStrictEqual(no(W3, n), no(V13, n), n + ' não deveria mudar');
  }
  assert.ok(!/[0-9]{11,}/.test(JSON.stringify(W3).replace(/"id":"[^"]+"/g, '')));
});

let falhas = 0;
for (const [nome, f] of T) {
  try { f(); console.log('  ok: ' + nome); } catch (e) { falhas++; console.log('  falhou: ' + nome + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
}
console.log((T.length - falhas) + ' passaram, ' + falhas + ' falharam, ' + T.length + ' no total.');
process.exit(falhas ? 1 : 0);
