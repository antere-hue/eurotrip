// v14/demo.js — veredito com dados simulados: um 🟢, um 🟡 e um 🔴 (e a exceção da fase de observação).
// Uso: node workflows/src/v14/demo.js   (sem rede, sem banco, sem envio)
const path = require('path');
const CFG = require(path.join(__dirname, 'config.js'));
const V = require(path.join(__dirname, 'veredito.js'));
const Al = require(path.join(__dirname, 'alertas.js'));

const reais = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
function historico(hoje, dias, base, passo) {
  const s = [];
  for (let i = 1; i <= dias; i++) s.push({ dia: new Date(Date.parse(hoje) - i * 86400000).toISOString().slice(0, 10), preco_min: base + ((i * 7) % dias) * passo });
  return s;
}
const checkout = (onde) => ({ tipo: 'checkout', passageiros: 2, inclui_taxas: true, bagagem_23kg_pp: true, onde });
const base = (x) => Object.assign({ perna: 'rt', valido: true, bilhetes: 1, escalas: 1, duracao_min: 960,
  aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_destino: 'GRU', data_ida: '2027-10-11', data_volta: '2027-10-21' }, x);

function caso(titulo, hoje, agora, rota, serie, oferta) {
  const est = V.estatisticas(serie, hoje);
  const r = V.avaliar(oferta, est, { agora, hoje }, CFG);
  console.log('──────── ' + titulo);
  console.log('Rota ' + rota + ' · hoje ' + hoje.split('-').reverse().join('/') + ' · fase ' + r.fase);
  console.log('Histórico da rota: mediana ' + reais(est.mediana) + ' · P25 ' + reais(est.p25) + ' · menor ' + reais(est.minimo) + ' · ' + est.dias_historico_valido + ' dias válidos');
  console.log('Oferta: ' + reais(oferta.preco_total) + ' (' + reais(oferta.preco_total / 2) + '/pp) · ' + oferta.aeroporto_ida_origem + '→' + oferta.aeroporto_ida_destino + ' / ' +
    oferta.aeroporto_volta_origem + '→' + oferta.aeroporto_volta_destino + ' · ' + (oferta.bilhetes === 2 ? 'bilhetes separados' : '1 bilhete') +
    ' · confirmação: ' + oferta.confirmacao.tipo + ' · coletada há ' + String(r.idade_horas).replace('.', ',') + 'h');
  console.log('VEREDITO: ' + r.cor + (r.excecao_observacao ? ' (exceção da observação)' : ''));
  for (const m of r.motivos) console.log('  motivo: ' + m);
  for (const a of r.avisos) console.log('  aviso:  ' + a);
  return Object.assign({ rota, veredito: r }, oferta);
}

const HOJE = '2027-04-10', AGORA = '2027-04-10T07:00:00-03:00';
const verde = caso('Caso 1', HOJE, AGORA, 'GRU⇄FCO', historico(HOJE, 21, 9100, 60),
  base({ rota: 'GRU⇄FCO', preco_total: 9050, aeroporto_volta_origem: 'FCO', coletado_em: '2027-04-10T05:10:00-03:00', confirmacao: checkout('site da companhia'), onde: 'site da companhia' }));
caso('Caso 2', HOJE, AGORA, 'GRU→FCO / NAP→GRU', historico(HOJE, 16, 9300, 70),
  base({ rota: 'GRU→FCO / NAP→GRU', bilhetes: 2, economia_vs_unico_pct: 0.09, preco_total: 9350, aeroporto_volta_origem: 'NAP', coletado_em: '2027-04-10T04:05:00-03:00', confirmacao: { tipo: 'vitrine' } }));
caso('Caso 3', HOJE, AGORA, 'GRU→FCO / BRI→GRU', historico(HOJE, 18, 9400, 50),
  base({ rota: 'GRU→FCO / BRI→GRU', preco_total: 10380, aeroporto_volta_origem: 'BRI', coletado_em: '2027-04-10T03:20:00-03:00', confirmacao: checkout('agência') }));
caso('Caso 4', '2026-12-20', '2026-12-20T07:00:00-03:00', 'GRU⇄FCO', historico('2026-12-20', 17, 10300, 40),
  base({ rota: 'GRU⇄FCO', preco_total: 7400, aeroporto_volta_origem: 'FCO', coletado_em: '2026-12-20T05:40:00-03:00', confirmacao: checkout('site da companhia') }));

console.log('──────── Alerta imediato que o caso 1 dispararia');
console.log(Al.textoAlerta({ tipo: 'verde', rota: verde.rota, oferta: verde }));
