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
const SALVO = { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15, dias_principal: 10 };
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
  const linha = validoAte === null ? [] : [{ json: { segredo: SEGREDO, valido_ate: validoAte, periodo_salvo: SALVO } }];
  return rodar(W3, '02b_compara_token', s, linha)[0].json;
}
const daqui = (dias) => new Date(Date.now() + dias * 86400000).toISOString();
// O endereço como a pessoa abre: o 02b de verdade valida o período e o 05 monta a página com a saída dele.
function abrir(query, dados) {
  const s = {};
  const t = token(Object.assign({ token: SEGREDO }, query), daqui(60));
  rodar(W3, '00_config', s);
  s['02b_compara_token'] = [{ json: t }];
  return { t, html: rodar(W3, '05_montar_html', s, [{ json: dados }])[0].json.html };
}
const celulas = (html) => (html.match(/class="cel"/g) || []).length;
const recente = (d, campo) => { for (const c of d[campo]) c.coletado_em = daqui(-1); return d; };
function pagina(aba, fixtureNome, aviso, mudar) {
  const s = {};
  const dados = fixture(fixtureNome);
  if (mudar) mudar(dados);
  rodar(W3, '00_config', s);
  s['02b_compara_token'] = [{ json: { aba, aviso_vencimento: aviso || null, visao: token({ token: SEGREDO }, daqui(60)).visao } }];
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

teste('05 resumo: faixa de aviso, 8 abas, veredito v14, estatística por rota e custo total dos roteiros', () => {
  const p = pagina('resumo', 'w3v14_resumo.json', 'O link do painel vence em 4 dia(s).');
  assert.strictEqual(p.status, 200);
  assert.ok(p.html.includes('Não encaminhe nem publique o link'));
  assert.ok(p.html.includes('vence em 4 dia(s)'));
  for (const a of PainelAcesso.ABAS) assert.ok(p.html.includes('data-aba="' + a + '"'), a);
  assert.ok(p.html.includes('class="ativa">Resumo'));
  assert.ok(p.html.includes('🟢 GRU⇄FCO: <b>R$ 9.900</b>'));
  assert.ok(p.html.includes('Mediana') && p.html.includes('Percentil 25') && p.html.includes('Menor já visto') && p.html.includes('Dias de histórico válido'));
  global.Periodo = require('./periodo.js');
  const curto = require('./painel_v14.js').tabelaEstatisticas([{ rota: 'GRU⇄FCO', mediana: 1, p25: 1, menor_ja_visto: 1, dias_historico_valido: 5 }], {}, [], 14);
  assert.ok(curto.includes('histórico insuficiente (5 de 14 dias)'));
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

teste('05 mapa: saída × noites do range, células clicáveis e âncora contornada', () => {
  const p = pagina('mapa', 'w3v14_mapa.json');
  assert.ok(p.html.includes('<svg id="mapa"'));
  assert.strictEqual(celulas(p.html), 21 * 7);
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
  assert.ok(dets.some((x) => !x.falta));
  for (const d of dets.filter((x) => !x.falta)) assert.ok(d.links.length >= 1 && d.links.every((l) => l.url.startsWith('https://www.google.com/travel/flights?')), JSON.stringify(d));
});

teste('05 saúde: taxa de sucesso por fonte, cota por provedor e acessos ao painel, mais a saúde da v13', () => {
  const p = pagina('saude', 'w3v14_saude.json');
  assert.ok(p.html.includes('Fontes nos últimos 7 dias') && p.html.includes('Cota do mês por provedor') && p.html.includes('Acessos ao painel'));
  assert.ok(p.html.includes('Coletor nas últimas 24h'));
});

teste('05: leitura que falhou duas vezes dá a página de erro, com as 8 abas', () => {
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
  assert.strictEqual(W3.connections['03_qual_aba'].main.length, 8);
  assert.strictEqual(no(W3, '02e_registrar_acesso').onError, 'continueRegularOutput');
  assert.deepStrictEqual(W3.settings, V13.settings);
  for (const n of V13.nodes) {
    const m = no(W3, n.name);
    assert.deepStrictEqual(m.credentials, n.credentials, n.name);
    assert.strictEqual(m.id, n.id, n.name);
    assert.strictEqual(m.webhookId, n.webhookId, n.name);
  }
  for (const n of ['01_webhook_get', '02d_nega_acesso', '04f_leitura_falhou', '04g_nova_tentativa', '04h_desistir', '04i_esperar_1s', '06_responde_webhook']) {
    assert.deepStrictEqual(no(W3, n), no(V13, n), n + ' não deveria mudar');
  }
  assert.ok(!/[0-9]{11,}/.test(JSON.stringify(W3).replace(/"id":"[^"]+"/g, '')));
});

teste('27: período de 12 a 14 dias, principal 13: vale em toda aba menos saúde, e o mapa tem 3 linhas', () => {
  const q = { dias_min: '12', dias_max: '14', dias: '13' };
  const m = abrir(Object.assign({ aba: 'mapa' }, q), recente(fixture('w3v14_periodo_mapa.json'), 'mapa'));
  assert.deepStrictEqual(m.t.janela.periodo, { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 12, noites_max: 14, dias_principal: 13 });
  assert.strictEqual(celulas(m.html), 21 * 3);
  assert.ok(!m.html.includes('>10 dias</text>') && m.html.includes('>13 dias</text>'));
  // o período vai como parâmetro para a consulta de cada aba, menos saúde
  for (const n of ['04a_ler_resumo', '04b_ler_grafico', '04c_ler_quando_comprar', '04d_ler_fontes', '04j_ler_mapa', '04k_ler_roteiro']) {
    const p = no(W3, n).parameters;
    assert.ok(p.query.includes("->'periodo'->>'ida_de'") && /janela/.test(p.options.queryReplacement), n);
  }
  assert.ok(!no(W3, '04e_ler_saude').parameters.query.includes('$1'));
  const ro = abrir(Object.assign({ aba: 'roteiro' }, q), { ok: true, ofertas: [] });
  assert.ok(ro.html.includes('Roteiro de 13 dias (12 noites de hotel)') && ro.html.includes('Sem preço ainda para 13 dias'));
});

teste('28: 7 a 20 dias com 9 a 15 salvo: o mapa alarga para 14 linhas, cinza sem dado, e a barra avisa que a coleta segue o salvo', () => {
  const m = abrir({ aba: 'mapa', dias_min: '7', dias_max: '20' }, recente(fixture('w3v14_periodo_mapa.json'), 'mapa'));
  assert.strictEqual(celulas(m.html), 21 * 14);
  assert.ok(m.html.includes('Você está só vendo outro período') && m.html.includes('id="periodo-salvo"'));
  assert.ok(m.html.includes('sem preço ainda: a coleta não busca esta combinação') && m.html.includes('A coleta não busca as durações fora do período salvo.'));
  assert.ok(!abrir({ aba: 'mapa' }, recente(fixture('w3v14_periodo_mapa.json'), 'mapa')).html.includes('Você está só vendo outro período'));
});

teste('29: duração exata (mínimo igual ao máximo) funciona nas abas', () => {
  const q = { dias_min: '12', dias_max: '12' };
  const m = abrir(Object.assign({ aba: 'mapa' }, q), recente(fixture('w3v14_periodo_mapa.json'), 'mapa'));
  assert.strictEqual(m.t.janela.periodo.dias_principal, 12);
  assert.strictEqual(celulas(m.html), 21);
  const g = abrir(Object.assign({ aba: 'grafico', linhas: 'duracoes' }, q), fixture('w3v14_periodo_grafico.json'));
  assert.ok(g.html.includes('12 dias') && !g.html.includes('>9 dias<'));
});

teste('mapa: as cores saem só do que está na tela; preço de mais de 7 dias fica em tom claro e com a idade', () => {
  const um = (p, n, dias) => ({ data_ida: '2027-10-05', noites: n, preco_total: p, rota: 'GRU⇄FCO', coletado_em: daqui(-dias), eh_ancora: false });
  const cor = (html, n) => new RegExp('fill="(#[0-9A-F]{6})"[^>]*/><title>05/10 → [0-9/]+ · ' + n + ' dias · R').exec(html)[1];
  const d = () => ({ ok: true, mapa: [um(9000, 9, 1), um(10000, 12, 1), um(11000, 13, 10)] });
  const todo = abrir({ aba: 'mapa' }, d()).html, perto = abrir({ aba: 'mapa', dias_min: '12', dias_max: '15' }, d()).html;
  assert.notStrictEqual(cor(todo, 12), cor(perto, 12));
  assert.strictEqual(cor(perto, 12), cor(todo, 9));
  assert.ok(/fill-opacity="0.35"/.test(todo) && todo.includes('visto há 10 dias'));
});

teste('31 e 33: o painel lê só ofertas válidas do período, e a estatística é a da duração principal desde a primeira coleta', () => {
  assert.ok(/estatisticas_do_periodo\([^;]*'dias_principal'\)::int\)/.test(no(W3, '04a_ler_resumo').parameters.query));
  assert.ok(/serie_do_periodo\(per\.ida_de, per\.ida_ate, per\.dias_principal\)/.test(no(W3, '04b_ler_grafico').parameters.query));
  for (const n of ['04b_ler_grafico', '04c_ler_quando_comprar', '04d_ler_fontes', '04j_ler_mapa']) {
    assert.ok(/noites between per\.noites_min and per\.noites_max/.test(no(W3, n).parameters.query), n);
  }
  // 18 dias com 9 a 15 salvo: fora da tela; aparece quando ele escolhe 18
  const d = () => ({ ok: true, mapa: [{ data_ida: '2027-10-05', noites: 18, preco_total: 9999, rota: 'GRU⇄FCO', coletado_em: daqui(-1) }] });
  assert.ok(!abrir({ aba: 'mapa' }, d()).html.includes('R$ 9.999'));
  assert.ok(abrir({ aba: 'mapa', dias_max: '18' }, d()).html.includes('R$ 9.999'));
});

teste('34: valor inválido no endereço: vale o salvo inteiro, com aviso, e nada do que veio chega à consulta nem à página', () => {
  for (const q of [{ dias_min: "1'; drop table x" }, { ida_de: '2027-09-30' }, { dias_min: '2' }, { dias_max: '40' }, { dias_min: '14', dias_max: '10' }, { ida_de: '<script>alert(1)</script>' }]) {
    const r = abrir(Object.assign({ aba: 'mapa', dias: '12' }, q), { ok: true, mapa: [] });
    assert.deepStrictEqual(r.t.janela.periodo, SALVO, JSON.stringify(q));
    assert.ok(r.html.includes('A tela está mostrando o período salvo.'));
    assert.ok(!JSON.stringify(r.t).includes('drop table') && !r.html.includes('alert(1)'));
  }
  const i = abrir({ aba: 'roteiro', ida: '2027-11-30' }, { ok: true, ofertas: [] });
  assert.ok(i.t.visao.ida === null && i.html.includes('fora do período'));
});

teste('gráfico: uma linha por duração, e dia sem coleta nunca é ligado', () => {
  const g = abrir({ aba: 'grafico', linhas: 'duracoes' }, fixture('w3v14_periodo_grafico.json')).html;
  assert.ok(g.includes('GRU⇄FCO: uma linha por duração') && g.includes('sem preço ainda'));
  const s = (dias) => ({ ok: true, serie_duracoes: [], serie_ancoras: dias.map((d) => ({ rota: 'GRU⇄FCO', dia: d, preco: 10000 })) });
  const linhas = (h) => (h.match(/<polyline/g) || []).length;
  assert.strictEqual(linhas(abrir({ aba: 'grafico' }, s(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06'])).html), 2);
  assert.strictEqual(linhas(abrir({ aba: 'grafico' }, s(['2026-12-01', '2026-12-03'])).html), 0);
});

teste('roteiro: usa a saída escolhida no mapa ou a mais barata que serve à opção, com o link da passagem', () => {
  const d = () => recente(fixture('w3v14_periodo_roteiro.json'), 'ofertas');
  const r = abrir({ aba: 'roteiro', ida: '2027-10-07', dias: '10' }, d()).html;
  assert.ok(r.includes('07/10/2027') && r.includes('17/10/2027') && r.includes('id="mapa-roteiro"') && r.includes('Usar a saída mais barata'));
  assert.ok(/class="abrir" href="https:\/\/www\.google\.com\/travel\/flights/.test(r));
  // opção 2 só com volta por Roma
  const barata = (rota, vo, n) => ({ rota, data_ida: '2027-10-05', data_volta: '2027-10-1' + (n - 5), noites: n, preco_total: 5000, coletado_em: daqui(-1), aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_origem: vo, aeroporto_volta_destino: 'GRU' });
  assert.ok(!abrir({ aba: 'roteiro', roteiro: '2' }, { ok: true, ofertas: [barata('GRU→FCO / NAP→GRU', 'NAP', 10)] }).html.includes('R$ 5.000'));
  assert.ok(abrir({ aba: 'roteiro', roteiro: '1' }, { ok: true, ofertas: [barata('GRU→FCO / NAP→GRU', 'NAP', 10)] }).html.includes('R$ 5.000'));
  // sem escolha, vale Milão a Capri: só rota que chega por Milão serve; sem preço, sai a pesquisa pronta e a volta por Nápoles
  const m = abrir({ aba: 'roteiro', dias: '14' }, { ok: true, ofertas: [barata('GRU⇄FCO', 'FCO', 10)] }).html;
  assert.ok(m.includes('<b>Milão a Capri</b>') && !m.includes('R$ 5.000') && m.includes('volta por Nápoles') && m.includes('Pesquisar no Google Voos') && m.includes('Ilha de Capri'));
  assert.ok(abrir({ aba: 'roteiro' }, { ok: true, ofertas: [Object.assign(barata('GRU→MXP / NAP→GRU', 'NAP', 10), { aeroporto_ida_destino: 'MXP' })] }).html.includes('R$ 5.000'));
});

teste('saúde mostra a última coleta de cada duração; toda aba tem a barra e o link dos hotéis, sem token', () => {
  assert.ok(abrir({ aba: 'saude' }, fixture('w3v14_periodo_saude.json')).html.includes('Última coleta por duração'));
  const h = abrir({ aba: 'mapa' }, { ok: true, mapa: [] }).html;
  assert.ok(h.includes('id="periodo"') && h.includes('id="hoteis"') && h.includes('/webhook/voos-italia-hoteis'));
  assert.ok(!h.includes(SEGREDO) && !h.includes('voos-italia-confirmar'));
});

// ---------------------------------------------------------------- seção 16: roteiro norte
const RN = require('./roteiro_norte.js'), N = RN.nucleo();
const linhasNorte = [['GRU⇄FCO', '2027-10-04', 14, 10900, null, '2026-12-30', 1], ['GRU→MXP / FCO→GRU', '2027-10-05', 14, 10400, ['ITA Airways'], '2026-12-31', 1]];
teste('norte: o sugerido é o rascunho combinado, em 14 dias, chegando em Milão numa terça e voltando por Roma', () => {
  const p = N.ler(N.PADRAO), r = N.montar(p);
  assert.deepStrictEqual(p.itens.map((x) => x.c + (x.t === 'd' ? x.n : x.t)), ['mil3', 'verp', 'vce1', 'bolp', 'flo3', 'sieb', 'spe2', 'rom4']);
  assert.deepStrictEqual([r.total, r.noites, N.semana(r.chegada), r.chegada, r.volta], [14, 13, 'ter', '2027-10-05', '2027-10-18']);
  assert.strictEqual(r.dias.length, 14);
  assert.deepStrictEqual(r.avisos, []);
  assert.ok(r.dias.find((d) => d.c === 'vce').txt.startsWith('Parada em Verona'));
  assert.strictEqual(r.dias.filter((d) => d.txt.startsWith('Bate-volta a Siena')).length, 1);
  assert.strictEqual(N.escrever(p), N.PADRAO);
});
teste('norte: todo par de cidades tem tempo de trem e de carro; só o trecho consultado sai sem "≈"', () => {
  for (const a of Object.keys(N.C)) for (const b of Object.keys(N.C)) for (const m of ['t', 'c']) assert.ok(Number.isFinite(N.trajeto(a, b, m).min), a + b + m);
  for (const k of Object.keys(N.T)) for (const c of k.split('-')) assert.ok(N.C[c], k);
  assert.ok(N.trajeto('mil', 'ver', 't').conferido && !N.trajeto('mil', 'ver', 'c').conferido && !N.trajeto('mil', 'sie', 't').conferido);
});
teste('norte: mover, inverter e incluir nunca perdem cidade nem soltam o bate-volta da base', () => {
  const p = N.ler(N.PADRAO), ids = (q) => q.itens.map((x) => x.c).join();
  const i = N.inverter(p);
  assert.strictEqual(ids(i), 'rom,spe,flo,sie,bol,vce,ver,mil');
  assert.deepStrictEqual([i.chega, i.volta, N.montar(i).total], ['FCO', 'MXP', 14]);
  assert.strictEqual(ids(N.mover(p, 4, 1)), 'mil,ver,vce,bol,spe,flo,sie,rom');
  assert.strictEqual(N.mover(p, 0, -1), p);
  assert.strictEqual(ids(N.incluir(p, 'pad', 'p')), 'mil,ver,vce,pad,bol,flo,sie,spe,rom');
  assert.strictEqual(ids(N.incluir(p, 'com', 'b')), 'mil,com,ver,vce,bol,flo,sie,spe,rom');
  const q = N.ler('20271004.MXP.FCO.vce1t-pad' + 'Bt-rom2t');
  assert.ok(N.montar(q).avisos.some((a) => a.includes('Pádua não coube')));
});
teste('norte: endereço adulterado não vira plano, e a busca do Google é a mesma do LinkOferta', () => {
  for (const t of ['', null, 'x', N.PADRAO + '<script>', N.PADRAO.replace('mil', 'xxx'), N.PADRAO.replace('MXP', 'JFK'), N.PADRAO.replace('20271004', '20271104'), '20271004.MXP.FCO.mil0t', '20271004.MXP.FCO.mil30t', '20271004.MXP.FCO.constructor1t']) assert.strictEqual(N.ler(t), null, String(t));
  const busca = require('./link_oferta.js').busca;
  for (const [c, v] of [['MXP', 'FCO'], ['FCO', 'FCO']]) {
    const p = Object.assign(N.ler(N.PADRAO), { chega: c, volta: v });
    assert.strictEqual(N.busca(p), busca([{ de: 'GRU', para: c, data: '2027-10-04' }, { de: v, para: 'GRU', data: '2027-10-18' }]));
  }
});
teste('norte: a aba mostra só preço já coletado, não consulta com parâmetro, não grava e não leva token', () => {
  const q = no(W3, '04l_ler_norte').parameters;
  assert.ok(PainelAcesso.consultaPermitida(q.query.replace(/^\s*--.*$/gm, '').trim()) && !q.query.includes('$1') && !q.options.queryReplacement);
  const { t, html } = abrir({ aba: 'norte' }, { ok: true, ofertas: linhasNorte });
  assert.strictEqual(t.aba, 'norte');
  assert.ok(html.includes('id="rn-cidades"') && !html.includes('id="periodo"') && html.includes('id="hoteis"') && !html.includes(SEGREDO));
  assert.ok(html.includes('["MXP","FCO","2027-10-05",14,10400,"ITA Airways","2026-12-31",1]'));
  for (const m of html.match(/<script>[\s\S]*?<\/script>/g)) new Function(m.slice(8, -9));
  const of = [['MXP', 'FCO', '2027-10-05', 14, 10400, '', '2026-12-31', 1], ['FCO', 'FCO', '2027-10-04', 14, 10900, '', '2026-12-30', 1]], v = N.voos(N.ler(N.PADRAO), of);
  assert.deepStrictEqual([v.exata, v.datas.length, v.outros.length], [null, 1, 1]);
});

teste('quando comprar: diz se há preço na meta, não conclui com amostra curta e mostra data e antecedência', () => {
  const o = (p, dias) => ({ rota: 'GRU⇄FCO', data_ida: '2027-10-14', data_volta: '2027-10-26', noites: 12, preco_total: p, coletado_em: daqui(-dias), aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_origem: 'FCO', aeroporto_volta_destino: 'GRU' });
  const d = { ok: true, dias: [{ dia: '2026-12-08', dow: 2, r: 0.9 }], horas: [], menor_por_dia: [{ dia: '2026-12-08', menor: 9708 }, { dia: '2026-12-09', menor: 10300 }], ofertas: [o(9708, 0), o(10049, 3)],
    leque: { dia: '2026-12-26', noites: 10, menor: 10049, maior: 11620, menor_ida: '2027-10-16', maior_ida: '2027-10-04' } };
  const h = abrir({ aba: 'quando-comprar' }, d).html;
  assert.ok(h.includes('Há preço dentro da meta: R$ 9.708, R$ 292 abaixo de R$ 10.000') && h.includes('1 de 2 dias com coleta') && h.includes('visto há 3 dias'));
  assert.ok(h.includes('O dia com menos medições tem 0 de 4') && h.includes('A hora com menos medições tem 0 de 5') && !h.includes('saiu mais barato'));
  assert.ok(h.includes('diferença de R$ 1.571') && h.includes('21/05/2027 a 01/09/2027'));
  const n = abrir({ aba: 'quando-comprar' }, { ok: true, ofertas: [o(10049, 0)] }).html;
  assert.ok(n.includes('faltam R$ 49 para a meta') && !/NaN|undefined|null/.test(n.slice(n.indexOf('<main>'), n.indexOf('</main>')).replace(/<script>[^]*?<\/script>/g, '')));
  assert.ok(abrir({ aba: 'quando-comprar' }, { ok: true }).html.includes('Nenhum preço do período'));
});

let falhas = 0;
for (const [nome, f] of T) {
  try { f(); console.log('  ok: ' + nome); } catch (e) { falhas++; console.log('  falhou: ' + nome + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
}
console.log((T.length - falhas) + ' passaram, ' + falhas + ' falharam, ' + T.length + ' no total.');
process.exit(falhas ? 1 : 0);
