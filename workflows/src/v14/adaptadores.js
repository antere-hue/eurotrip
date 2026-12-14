// v14/adaptadores.js — as fontes de custo zero, no contrato de fontes.js.
// Os normalizadores de preço da v13 (normalizar_serpapi.js, normalizar_aviasales.js) continuam sendo a fonte da
// leitura das respostas; aqui eles só ganham o envelope comum e os campos novos (aeroportos, coletado_em, fonte).
// O BCB/PTAX é uma fonte de câmbio, com o mesmo contrato, para entrar na mesma conta de saúde e de cota.

function aeroportosDaRota(rota, perna) {
  // 'GRU⇄FCO' | 'GRU→FCO / NAP→GRU' | perna só ida 'GRU→FCO' ou 'NAP→GRU'
  if (rota === 'GRU⇄FCO') return { aeroporto_ida_origem: 'GRU', aeroporto_ida_destino: 'FCO', aeroporto_volta_origem: 'FCO', aeroporto_volta_destino: 'GRU' };
  const [ida, volta] = rota.split(' / ');
  const r = { aeroporto_ida_origem: null, aeroporto_ida_destino: null, aeroporto_volta_origem: null, aeroporto_volta_destino: null };
  if (perna === 'volta') { [r.aeroporto_volta_origem, r.aeroporto_volta_destino] = ida.split('→'); return r; }
  [r.aeroporto_ida_origem, r.aeroporto_ida_destino] = ida.split('→');
  if (volta) [r.aeroporto_volta_origem, r.aeroporto_volta_destino] = volta.split('→');
  return r;
}

function envelope(id, provedor, normalizarV13) {
  return {
    id, provedor, custo_zero: true,
    montarRequisicoes(plano) { return plano.requisicoes || []; },
    normalizar(resposta, req, cfg, agora) {
      const r = normalizarV13(resposta, req, cfg);
      const coletado = agora || new Date().toISOString();
      r.ofertas = (r.ofertas || []).map((o) => Object.assign({}, aeroportosDaRota(o.rota || req.rota, o.perna || req.perna), o,
        { fonte: id, coletado_em: coletado, confirmacao: { tipo: req.modo === 'detalhe' ? 'detalhe' : 'vitrine' } }));
      return r;
    },
  };
}

// PTAX: o mesmo módulo que vai colado no W1 (ptax.js), no contrato comum.
const Ptax = require('./ptax.js');
const bcbPtax = {
  id: 'bcb_ptax', provedor: 'bcb', custo_zero: true,
  montarRequisicoes(plano) { return Ptax.requisicoes(plano.hoje); },
  normalizar(resposta, req) {
    const r = Ptax.normalizar(resposta, req);
    return r.cambio ? Object.assign(r, { ofertas: [], cambio: { moeda: r.cambio.moeda, cotacao_venda: r.cambio.cotacao_venda, boletim_de: r.cambio.boletim_de, status: r.cambio.status } }) : r;
  },
};

function registrarTodas(Fontes, normalizadores) {
  Fontes.registrar(envelope('serpapi_flights', 'serpapi', normalizadores.serpapi_flights));
  Fontes.registrar(envelope('serpapi_calendar', 'serpapi', normalizadores.serpapi_calendar));
  Fontes.registrar(envelope('aviasales_dates', 'travelpayouts', normalizadores.aviasales_dates));
  Fontes.registrar(bcbPtax);
  return Fontes.lista();
}

module.exports = { aeroportosDaRota, envelope, bcbPtax, registrarTodas };
