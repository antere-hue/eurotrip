// v14/test_w2.js — roda os Code nodes do W2 v14 (workflows/Voos_Italia_Resumo.json) com a saída real das consultas
// 03 e 04 num Postgres 16 local com dados sintéticos (fixtures w2v14_*.json, resumo de 10/04/2027 às 07:00).
// Uso: node workflows/src/v14/test_w2.js (sem rede, sem banco). Termina com saída 0 se tudo passar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const W2 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'Voos_Italia_Resumo.json'), 'utf8'));
const V13 = JSON.parse(fs.readFileSync(path.join(RAIZ, 'v13', 'Voos_Italia_Resumo.json'), 'utf8'));
const FIX = path.join(RAIZ, 'fixtures', 'sinteticas');
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));
const no = (wf, nome) => { const n = wf.nodes.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };

const T = [];
const teste = (n, f) => T.push([n, f]);

function rodar(nome, s, entrada) {
  const ref = (n) => ({ isExecuted: n in s, all: () => s[n], first: () => s[n][0] });
  const inp = entrada || [];
  s[nome] = new Function('$', '$input', '$getWorkflowStaticData', no(W2, nome).parameters.jsCode)(ref, { all: () => inp, first: () => inp[0] }, () => ({}));
  return s[nome];
}
// Um resumo inteiro: 00 → (03, 04 simulados) → 05 → 06. mudar(o, r) altera as saídas do banco antes do 05.
function resumo(mudar) {
  const s = {};
  rodar('00_config', s);
  const o = fixture('w2v14_03_ler_ofertas.json');
  const r = fixture('w2v14_04_ler_referencias.json');
  if (mudar) mudar(o, r);
  s['03_ler_ofertas_janela'] = [{ json: o }];
  s['04_ler_referencias'] = [{ json: r }];
  const r5 = rodar('05_ranking_veredito', s)[0].json;
  const r6 = rodar('06_vale_enviar', s, [{ json: r5 }])[0].json;
  const linha = (rota) => r5.linhas.find((l) => l.rota === rota);
  return { r5, r6, linha, texto: r5.texto };
}
const HORAS_OK = (o, r) => { r.horas = { horas_com_busca: 24, horas_esperadas: 24, ultima_busca: '10/04 06:00' }; };

teste('fase de compra: confirmação de R$ 9.900 com 21 dias de histórico e abaixo do P25 dá 🟢', () => {
  const x = resumo(HORAS_OK);
  const l = x.linha('GRU⇄FCO');
  assert.strictEqual(l.cor, '🟢');
  assert.strictEqual(l.preco_total, 9900);
  assert.ok(x.texto.includes('🟢 GRU⇄FCO: *R$ 9.900* (R$ 4.950/pp)'), x.texto);
  assert.ok(x.texto.includes('✅ confirmado (ITA Airways)'));
  assert.ok(!x.texto.includes('Fase de observação'));
});

teste('vitrine nunca dá 🟢: sem a confirmação, a melhor fresca (R$ 9.950) fica 🟡 por falta de confirmação', () => {
  const x = resumo((o, r) => { HORAS_OK(o, r); o.confirmacoes = []; });
  const l = x.linha('GRU⇄FCO');
  assert.strictEqual(l.cor, '🟡');
  assert.strictEqual(l.preco_total, 9950);
  assert.ok(l.motivos.some((m) => m.includes('não confirmado')), JSON.stringify(l));
});

teste('preço com mais de 6h não ganha da fresca e, sozinho, aparece como desatualizado (só histórico)', () => {
  const x = resumo(HORAS_OK);
  // GRU⇄FCO tem R$ 9.000 de 8h atrás: não é a escolhida.
  assert.notStrictEqual(x.linha('GRU⇄FCO').preco_total, 9000);
  const nap = x.linha('GRU→FCO / NAP→GRU');
  assert.strictEqual(nap.cor, null);
  assert.strictEqual(nap.status_preco, 'desatualizado');
  assert.ok(nap.motivos.some((m) => m.includes('só histórico')));
});

teste('bilhete separado leva o aviso mesmo 🔴, e o teto de R$ 10.000 dá 🔴', () => {
  const x = resumo(HORAS_OK);
  const bri = x.linha('GRU→FCO / BRI→GRU');
  assert.strictEqual(bri.cor, '🔴');
  assert.ok(bri.motivos.some((m) => m.includes('bilhetes separados')));
  assert.ok(bri.motivos.some((m) => m.includes('acima do teto')));
});

teste('acima da mediana dá 🔴 mesmo abaixo do teto', () => {
  const x = resumo((o, r) => {
    HORAS_OK(o, r);
    o.confirmacoes = [];
    o.serie = o.serie.map((s) => (s.rota === 'GRU⇄FCO' ? Object.assign({}, s, { preco_min: 9000 }) : s));
  });
  const l = x.linha('GRU⇄FCO');
  assert.strictEqual(l.cor, '🔴');
  assert.ok(l.motivos.some((m) => m.includes('mediana')));
});

teste('o veredito usa só as âncoras: BDS sem oferta em âncora sai "sem preço atual"', () => {
  const x = resumo(HORAS_OK);
  assert.strictEqual(x.linha('GRU→FCO / BDS→GRU').preco_total, null);
  assert.ok(x.texto.includes('GRU→FCO / BDS→GRU: sem preço atual'));
});

teste('fase de observação: R$ 9.900 confirmado vira 🟡; R$ 7.400 confirmado é a exceção 🟢', () => {
  const a = resumo((o, r) => { HORAS_OK(o, r); o.hoje = '2027-03-31'; });
  assert.strictEqual(a.linha('GRU⇄FCO').cor, '🟡');
  assert.ok(a.texto.includes('🔎 Fase de observação até 31/03/2027'));
  const b = resumo((o, r) => { HORAS_OK(o, r); o.hoje = '2027-03-31'; o.confirmacoes[0].preco_total = 7400; });
  assert.strictEqual(b.linha('GRU⇄FCO').cor, '🟢');
});

teste('variação em 24h aparece com sinal e vírgula', () => {
  const x = resumo(HORAS_OK);
  assert.ok(/GRU⇄FCO: .*▼ 10,9% em 24h/.test(x.texto), x.texto);
});

teste('rodapé: cota em 80%, fonte com 3 falhas seguidas, link do painel com aviso e vencimento próximo', () => {
  const x = resumo((o, r) => {
    HORAS_OK(o, r);
    r.cota = [{ provedor: 'travelpayouts', usadas: 4800, teto_interno_mes: 6000, aviso_80: true, travado: false },
      { provedor: 'serpapi', usadas: 225, teto_interno_mes: 225, aviso_80: true, travado: true }];
    r.falhas = [{ fonte: 'aviasales_dates', falhas_seguidas: 3, desatualizada: true }];
    r.painel_vence_em_dias = 4;
  });
  assert.ok(x.texto.includes('⚠️ Cota Aviasales: 4800 de 6000'));
  assert.ok(x.texto.includes('⛔ Cota Google Voos (SerpApi) no teto'));
  assert.ok(x.texto.includes('⚠️ Fonte aviasales_dates falhou 3 coletas seguidas'));
  assert.ok(x.texto.includes('não repasse'));
  assert.ok(x.texto.includes('🔑 O link do painel vence em 4 dia(s).'));
  // fonte desatualizada marca a linha cuja oferta veio dela
  assert.strictEqual(x.linha('GRU→FCO / BRI→GRU').status_preco, 'desatualizado');
});

teste('06: o resumo sai todo dia; aviso a quem opera só com o coletor parado', () => {
  assert.deepStrictEqual(resumo(HORAS_OK).r6.mensagens.map((m) => m.tipo), ['resumo']);
  const x = resumo();
  assert.deepStrictEqual(x.r6.mensagens.map((m) => m.tipo), ['resumo', 'operacional']);
  assert.ok(x.r6.mensagens[1].texto.includes('Coletor'));
  const vazio = resumo((o, r) => { HORAS_OK(o, r); o.candidatas = []; o.confirmacoes = []; });
  assert.strictEqual(vazio.r6.mensagens.length, 1);
  assert.ok(vazio.texto.includes('GRU⇄FCO: sem preço atual'));
});

teste('estrutura: só às 7h, mesmos nós, conexões, credenciais e settings da v13; sem telefone; sem $ antes de aspa', () => {
  assert.strictEqual(no(W2, '01_agendamento_resumo').parameters.rule.interval[0].expression, '0 7 * * *');
  assert.deepStrictEqual(W2.nodes.map((n) => n.name).sort(), V13.nodes.map((n) => n.name).sort());
  assert.deepStrictEqual(W2.connections, V13.connections);
  assert.deepStrictEqual(W2.settings, V13.settings);
  for (const n of V13.nodes) {
    const m = no(W2, n.name);
    assert.deepStrictEqual(m.credentials, n.credentials, n.name);
    assert.strictEqual(m.id, n.id, n.name);
    assert.deepStrictEqual(m.position, n.position, n.name);
  }
  const iguais = ['02_definir_janela', '07_ler_destinatarios', '08_enviar_whatsapp'];
  for (const n of iguais) assert.deepStrictEqual(no(W2, n), no(V13, n), n + ' não deveria mudar');
  assert.ok(!/[0-9]{11,}/.test(JSON.stringify(W2).replace(/"id":"[^"]+"/g, '')));
  for (const n of W2.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) assert.ok(!/\$['&`]/.test(n.parameters.query), n.name);
});

let falhas = 0;
for (const [nome, f] of T) {
  try { f(); console.log('  ok: ' + nome); } catch (e) { falhas++; console.log('  falhou: ' + nome + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
}
console.log((T.length - falhas) + ' passaram, ' + falhas + ' falharam, ' + T.length + ' no total.');
process.exit(falhas ? 1 : 0);
