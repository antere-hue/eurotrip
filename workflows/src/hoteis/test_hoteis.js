// hoteis/test_hoteis.js — roda os Code nodes dos dois workflows de hotéis e confere a estrutura. Sem rede, sem banco.
// Uso: node workflows/src/hoteis/test_hoteis.js. Saída 0 se tudo passar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..', '..');
const ler = (n) => JSON.parse(fs.readFileSync(path.join(RAIZ, n), 'utf8'));
const COLETA = ler('Voos_Italia_Hoteis_Coleta.json'), PAGINA = ler('Voos_Italia_Hoteis_Pagina.json'), ZZ = ler('ZZ_Voos_Hoteis_Tabelas.json');
const W1 = ler('Voos_Italia_Coleta.json'), FIX = ler('fixtures/sinteticas/google_hotels.json');
global.Periodo = require('../v14/periodo.js');
global.RoteiroDias = require('../v14/roteiro_dias.js');
global.Hoteis = require('./hoteis.js');
global.PaginaBase = require('../v14/pagina_base.js');
const PaginaHoteis = require('./pagina_hoteis.js');
const CFG = Object.assign({}, require('../config.js'), require('../v14/config_extra.js'), require('../v14/config_dias.js'), require('./config_hoteis.js'));
const M = require('./montar_hoteis.js');

const T = [];
const teste = (n, f) => T.push([n, f]);
const no = (wf, nome) => { const n = wf.nodes.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };
function rodar(wf, nome, s, entrada) {
  const ref = (n) => ({ isExecuted: n in s, all: () => s[n], first: () => s[n][0] });
  s[nome] = new Function('$', '$input', no(wf, nome).parameters.jsCode)(ref, { all: () => entrada, first: () => entrada[0] });
  return s[nome];
}
const PERIODO = { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15, dias_principal: 10 };
const BANCO = (extra) => Object.assign({ periodo: PERIODO, faixas: [{ cidade: 'Roma', preco_min: 0, preco_max: 100, nota_min: 4 }], ultimas: {}, gastas_hoje: 0, serpapi_usadas: 0 }, extra);
const CONTA = { total_searches_left: 200, this_month_usage: 50, searches_per_month: 250, plan_renewal_date: '2027-01-10' };
function planejar(banco, conta) {
  const s = {};
  rodar(COLETA, '00_config', s, [{ json: {} }]);
  s['02_ler_banco'] = [{ json: BANCO(banco) }];
  rodar(COLETA, '03_planejar', s, [{ json: conta || CONTA }]);
  return s;
}
const plano = (b, c) => planejar(b, c)['03_planejar'][0].json;

teste('estadias: 7 cidades em 10 dias, check-in no dia seguinte à saída; Roma vale a primeira passagem', () => {
  const e = Hoteis.estadias('2027-10-11', 10, CFG);
  assert.deepStrictEqual(e.map((x) => [x.cidade, x.check_in, x.check_out, x.noites]), [
    ['Roma', '2027-10-12', '2027-10-15', 3], ['Nápoles', '2027-10-15', '2027-10-16', 1], ['Sorrento', '2027-10-16', '2027-10-19', 3],
    ['Matera', '2027-10-19', '2027-10-20', 1], ['Polignano a Mare', '2027-10-20', '2027-10-21', 1], ['Veneza', '2027-10-15', '2027-10-17', 2], ['Florença', '2027-10-17', '2027-10-20', 3]]);
  assert.strictEqual(Hoteis.saidaRef(PERIODO), '2027-10-11');
});
teste('estadias de 3 a 30 dias: só cidades conhecidas, nunca noite zero, nunca "Dias livres"', () => {
  for (let d = 3; d <= 30; d++) for (const x of Hoteis.estadias('2027-10-21', d, CFG)) {
    assert.ok(CFG.hoteis.cidades.some((c) => c.cidade === x.cidade));
    assert.ok(x.noites > 0 && Hoteis.diasEntre(x.check_in, x.check_out) === x.noites);
  }
  assert.deepStrictEqual(Hoteis.estadias('2027-10-11', 7, CFG).map((x) => x.cidade), ['Roma', 'Nápoles', 'Sorrento', 'Veneza', 'Florença']);
});
teste('rodízio: em 7 dias seguidos, cada cidade é pesquisada uma vez', () => {
  const ultimas = {}, ordem = [];
  for (let d = 1; d <= 14; d++) { const p = plano({ ultimas: Object.assign({}, ultimas) }).pedido; ordem.push(p.cidade); ultimas[p.cidade] = '2027-01-' + String(d).padStart(2, '0') + 'T09:10:00Z'; }
  assert.strictEqual(new Set(ordem.slice(0, 7)).size, 7);
  assert.deepStrictEqual(ordem.slice(0, 7), ordem.slice(7));
});
teste('cota: trava com 25 restantes, contagem própria se a conta falhar, e nunca duas buscas no dia', () => {
  assert.strictEqual(plano({}, Object.assign({}, CONTA, { total_searches_left: 25 })).motivo, 'trava');
  assert.strictEqual(plano({ serpapi_usadas: 225 }, {}).motivo, 'trava');
  assert.strictEqual(plano({ serpapi_usadas: 224 }, {}).motivo, 'rodizio');
  assert.strictEqual(plano({ gastas_hoje: 1 }).motivo, 'ja_buscou_hoje');
  // voos + hotéis + página de pesquisa no mês mais longo cabem nos 90%
  const cfgP = require('../v14/config_pesquisa.js');
  assert.ok((CFG.serpapi_buscas_dia + CFG.hoteis.buscas_dia) * 31 + cfgP.pesquisa.google_max_mes <= CFG.cota_trava);
  assert.strictEqual(CFG.serpapi_buscas_dia, 6);
});
teste('pedido: euros, 2 adultos, cancelamento grátis, sem teto no pedido; piso só quando salvo; sem chave', () => {
  const r = plano().pedido.requisicao;
  assert.deepStrictEqual(r, { engine: 'google_hotels', q: 'Hotéis em Roma, Itália', check_in_date: '2027-10-12', check_out_date: '2027-10-15', adults: 2, currency: 'EUR',
    hl: 'pt-br', gl: 'br', sort_by: 3, rating: 8, free_cancellation: 'true' });
  assert.strictEqual(plano({ faixas: [{ cidade: 'Roma', preco_min: 80, preco_max: 150 }] }).pedido.requisicao.min_price, 80);
});
teste('período sem dias_principal (banco antes da v14d) usa 10; período vazio usa o inicial', () => {
  assert.strictEqual(plano({ periodo: { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15 } }).pedido.check_in, '2027-10-12');
  assert.strictEqual(plano({ periodo: null }).pedido.check_in, '2027-10-12');
});
const normal = (resp) => { const s = planejar(); return rodar(COLETA, '05_normalizar', s, [{ json: resp }])[0].json; };
teste('normalizar: repetido e sem preço saem; hostel e total incoerente ficam inválidos; link perigoso some', () => {
  const n = normal(FIX);
  assert.strictEqual(n.status, 'ok');
  assert.deepStrictEqual(n.hoteis.map((h) => [h.hotel, h.diaria, h.total, h.motivo_invalido]), [
    ['Hotel Exemplo Termini', 88, 264, null], ['Pensione Esempio <Monti>', 97, 291, null], ['Hotel Esempio Prati', 142, 426, null],
    ['Esempio Hostel Roma', 41, 123, 'hostel'], ['Total Estranho', 90, 90, 'total_nao_bate_com_diaria']]);
  assert.strictEqual(n.hoteis[1].link, null);
  assert.ok(n.hoteis.every((h) => h.valido === (h.motivo_invalido === null)));
});
teste('normalizar: sem resultado não é erro; erro de rede sai limpo, sem a chave; resposta sem lista é erro', () => {
  assert.strictEqual(normal({ error: "Google Hotels hasn't returned any results for this query." }).status, 'sem_tarifa');
  const e = normal({ error: { message: 'timeout https://serpapi.com/search.json?api_key=SEGREDO123&q=x' } });
  assert.strictEqual(e.status, 'erro');
  assert.ok(!JSON.stringify(e).includes('SEGREDO123'));
  assert.strictEqual(normal({ search_metadata: {} }).status, 'erro');
  assert.strictEqual(normal({ properties: [] }).status, 'sem_tarifa');
});

// ------------------------------------------------------------------ página
const LEITURA = 'token-de-leitura-abc', ESCRITA = 'token-de-escrita-xyz', DEPOIS = new Date(Date.now() + 9e9).toISOString();
function decidir(query, body, validade) {
  const s = {};
  rodar(PAGINA, '00_config', s, [{ json: { query, body: body || {}, headers: { 'user-agent': 'teste' } } }]);
  rodar(PAGINA, '03_decidir', s, [{ json: { leitura: { segredo: LEITURA, valido_ate: validade || DEPOIS }, escrita: { segredo: ESCRITA, valido_ate: validade || DEPOIS }, periodo: PERIODO } }]);
  return s;
}
const d1 = (q, b, v) => decidir(q, b, v)['03_decidir'][0].json;
teste('token: nega sem token, errado e vencido, com a mesma ação; nenhuma saída leva o token', () => {
  for (const d of [d1({}), d1({ token: 'x' }), d1({ token: LEITURA }, null, '2020-01-01T00:00:00Z')]) { assert.strictEqual(d.acao, 'negar'); assert.deepStrictEqual(Object.keys(d).sort(), ['acao', 'registro']); }
  for (const t of [LEITURA, ESCRITA]) { const d = d1({ token: t }); assert.strictEqual(d.acao, 'ver'); assert.strictEqual(d.escrita, t === ESCRITA); assert.ok(!JSON.stringify(d).includes(t)); }
});
teste('salvar: só com o token de escrita; máximo obrigatório; todas as cidades quando vazio', () => {
  const corpo = { acao: 'salvar_faixa', cidade: 'Matera', preco_de: '60', preco_ate: '120,50', nota: '4,3', saida: '2027-10-11', dias: '10' };
  const n = d1({ token: LEITURA }, corpo);
  assert.strictEqual(n.acao, 'ver'); assert.strictEqual(n.faixa, null); assert.ok(n.recusa);
  assert.deepStrictEqual(d1({ token: ESCRITA }, corpo).faixa, { cidade: 'Matera', preco_min: 60, preco_max: 120.5, nota_min: 4.3 });
  assert.deepStrictEqual(d1({ token: ESCRITA }, { acao: 'salvar_faixa', preco_ate: '100' }).faixa, { cidade: null, preco_min: 0, preco_max: 100, nota_min: null });
  for (const ruim of [{}, { preco_ate: 'abc' }, { preco_ate: '50', preco_de: '80' }, { preco_ate: '100', cidade: 'Paris' }, { preco_ate: '100', nota: '9' }]) {
    const r = d1({ token: ESCRITA }, Object.assign({ acao: 'salvar_faixa' }, ruim));
    assert.strictEqual(r.acao, 'ver', JSON.stringify(ruim)); assert.ok(r.erros.length);
  }
  assert.strictEqual(d1({ token: ESCRITA, acao: 'salvar_faixa', preco_ate: '10' }).acao, 'ver', 'o GET nunca salva');
});
teste('período: a barra do painel muda a referência; saída e dias da página vencem; fora do limite, aviso', () => {
  assert.strictEqual(d1({ token: LEITURA, ida_de: '2027-10-01', ida_ate: '2027-10-05', dias: '12' }).filtro.saida, '2027-10-03');
  const menu = { token: LEITURA, ida_de: '2027-10-02', ida_ate: '2027-10-20', dias_min: '9', dias_max: '15', dias: '12', ida: '2027-10-14', roteiro: '2', linhas: '1' };
  assert.deepStrictEqual([d1(menu).filtro.saida, d1(menu).filtro.dias, d1(menu).erros.length], ['2027-10-14', 12, 0]);
  assert.strictEqual(d1(Object.assign({}, menu, { saida: '2027-10-05' })).filtro.saida, '2027-10-05');
  const f = d1({ token: LEITURA, saida: '2027-10-05', dias: '12' });
  assert.strictEqual(f.estadias[0].check_in, '2027-10-06'); assert.strictEqual(f.filtro.dias, 12);
  const r = d1({ token: LEITURA, saida: '2027-12-01', dias: '99' });
  assert.strictEqual(r.erros.length, 2); assert.strictEqual(r.filtro.saida, '2027-10-11');
});
teste('números: 100, 100,50, 1.200 e € 90 entram; texto, negativo e SQL não', () => {
  assert.deepStrictEqual(['100', '100,50', '100.5', '1.200', '€ 90'].map(PaginaHoteis.numero), [100, 100.5, 100.5, 1200, 90]);
  for (const t of ['abc', '-1', '1;drop', '1e9', '']) assert.strictEqual(PaginaHoteis.numero(t), null);
});
function montar(query, dados, body) { const s = decidir(query, body); if (body) s['05_salvar_faixa'] = [{ json: { cidade: 'Roma' } }]; return rodar(PAGINA, '07_montar', s, [{ json: dados }])[0].json.html; }
const hotel = (o) => Object.assign({ cidade: 'Roma', classe: 3, nota: 4.4, avaliacoes: 10, noites: 3, link: null, lat: 41.9, lng: 12.5, na_faixa: true, anterior: null, menor_visto: 90 }, o);
const cidade = (o) => Object.assign({ faixa: { de: 0, ate: 100, nota: 4 }, visto: { coletado_em: new Date().toISOString(), dia: '2027-01-14', check_in: '2027-10-12', check_out: '2027-10-15' }, hoteis: [], historico: [], tentativa: null }, o);
teste('página: escapa o nome, mostra total e R$, variação e gráfico só com 2 coletas; sem token no HTML', () => {
  const c = cidade({ hoteis: [hotel({ hotel: 'A <script>x</script>', diaria: 88, total: 264, anterior: 95 }), hotel({ hotel: 'Melhor nota', nota: 4.8, diaria: 99, total: 297 })],
    historico: [{ dia: '2027-01-07', menor: 95, na_faixa: 2, vistos: 18 }, { dia: '2027-01-14', menor: 88, na_faixa: 3, vistos: 18 }] });
  const h = montar({ token: LEITURA, cidade: 'Roma' }, { cidades: { Roma: c }, eur_brl: '6.00' });
  assert.ok(!h.includes('<script>x')); assert.ok(h.includes('€ 88')); assert.ok(h.includes('R$ 1.584')); assert.ok(h.includes('Caiu € 7'));
  assert.ok(h.indexOf('Melhor nota') < h.indexOf('A &lt;script'), 'na faixa, a melhor nota vem primeiro');
  assert.ok(h.includes('<polyline')); assert.ok(!h.includes(LEITURA)); assert.ok(!h.includes('Salvar esta faixa'));
  c.historico.pop();
  assert.ok(!montar({ token: LEITURA, cidade: 'Roma' }, { cidades: { Roma: c }, eur_brl: null }).includes('<polyline'));
});
teste('página: sem coleta, com falha, fora da faixa, outras datas e banco fora têm texto próprio', () => {
  const ver = (c, q) => montar(Object.assign({ token: ESCRITA, cidade: 'Roma' }, q), { cidades: { Roma: c }, eur_brl: null });
  assert.ok(ver(cidade({ visto: null })).includes('Ainda não houve busca'));
  assert.ok(ver(cidade({ visto: null, tentativa: { status: 'erro', dia: '2027-01-14' } })).includes('falhou'));
  assert.ok(ver(cidade({ hoteis: [hotel({ hotel: 'Caro', diaria: 180, total: 540, na_faixa: false })] })).includes('Nenhum hotel na faixa'));
  assert.ok(ver(cidade(), { saida: '2027-10-05' }).includes('as datas mais próximas'));
  assert.ok(montar({ token: ESCRITA }, { error: 'x' }).includes('Não consegui ler'));
  assert.ok(ver(cidade()).includes('Salvar esta faixa'));
  assert.ok(montar({ token: ESCRITA }, { cidades: { Roma: cidade() }, eur_brl: null }, { acao: 'salvar_faixa', cidade: 'Roma', preco_ate: '100' }).includes('Faixa salva para Roma'));
});
teste('Booking: datas, casal e faixa no endereço', () => {
  const u = new URL(PaginaHoteis.linkBooking('Roma, Itália', { check_in: '2027-10-12', check_out: '2027-10-15' }, { de: 0, ate: 100 }));
  assert.strictEqual(u.searchParams.get('checkin'), '2027-10-12'); assert.strictEqual(u.searchParams.get('group_adults'), '2'); assert.strictEqual(u.searchParams.get('nflt'), 'price=EUR-min-100-1');
});
teste('estrutura: JSON igual ao gerado, credenciais só as do W1, W4 nos erros, página só escreve faixa e acesso, 06:10', () => {
  const igual = (a, b) => assert.deepStrictEqual(a, JSON.parse(JSON.stringify(b)));
  igual(COLETA, M.coleta); igual(PAGINA, M.pagina); igual(ZZ, M.zz);
  const ids = (w) => new Set(w.nodes.flatMap((n) => Object.values(n.credentials || {}).map((c) => c.id)));
  for (const w of [COLETA, PAGINA, ZZ]) for (const id of ids(w)) assert.ok(ids(W1).has(id));
  for (const w of [COLETA, PAGINA]) { assert.strictEqual(w.settings.errorWorkflow, 'FMJxBOdhzPi7e74h'); assert.strictEqual(w.active, false); }
  assert.strictEqual(no(COLETA, '01_todo_dia_0610').parameters.rule.interval[0].expression, '10 6 * * *');
  assert.strictEqual(COLETA.nodes.filter((n) => n.type.endsWith('httpRequest')).length, 1);
  assert.ok(!PAGINA.nodes.some((n) => /httpRequest|executeWorkflow/.test(n.type)), 'a página não gasta cota');
  for (const n of PAGINA.nodes.filter((x) => x.type.endsWith('postgres'))) {
    const q = n.parameters.query.replace(/^\s*--.*$/gm, '').toLowerCase();
    if (n.name === '05_salvar_faixa') assert.ok(/update voos\.hotel_faixas/.test(q));
    else if (n.name === '03b_registrar_acesso') assert.ok(/^\s*insert into voos\.painel_acessos/.test(q));
    else assert.ok(!/\b(insert|update|delete|drop|alter)\b/.test(q), n.name);
  }
});

let falhas = 0;
for (const [n, f] of T) { try { f(); console.log('  ok: ' + n); } catch (e) { falhas++; console.log('  FALHOU: ' + n + '\n    ' + (e.stack || e)); } }
console.log((T.length - falhas) + ' passaram, ' + falhas + ' falharam, ' + T.length + ' no total.');
process.exit(falhas ? 1 : 0);
