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

// PTAX: https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(...)
// Resposta: { value: [{ cotacaoCompra, cotacaoVenda, dataHoraCotacao, tipoBoletim }] }.
const bcbPtax = {
  id: 'bcb_ptax', provedor: 'bcb', custo_zero: true,
  montarRequisicoes(plano) {
    // Pede os últimos 7 dias corridos: cobre fim de semana e feriado com o último boletim.
    const fim = plano.hoje; const ini = new Date(Date.parse(fim) - 7 * 86400000).toISOString().slice(0, 10);
    const mdY = (d) => d.slice(5, 7) + '-' + d.slice(8, 10) + '-' + d.slice(0, 4);
    return ['USD', 'EUR'].map((m) => ({
      modo: 'cambio', rota: m + '/BRL', perna: 'na', moeda: m, hoje: fim,
      url: 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)',
      query: { '@moeda': "'" + m + "'", '@dataInicial': "'" + mdY(ini) + "'", '@dataFinalCotacao': "'" + mdY(fim) + "'", '$format': 'json', '$filter': "tipoBoletim eq 'Fechamento'" },
    }));
  },
  normalizar(resposta, req, cfg, agora) {
    const v = resposta && Array.isArray(resposta.value) ? resposta.value : null;
    if (!v) return { status: 'erro', erro_detalhe: 'resposta sem value', cambio: null };
    const fech = v.filter((x) => (x.tipoBoletim || 'Fechamento') === 'Fechamento' && Number(x.cotacaoVenda) > 0)
      .sort((a, b) => String(a.dataHoraCotacao).localeCompare(String(b.dataHoraCotacao)));
    if (!fech.length) return { status: 'sem_tarifa', erro_detalhe: 'sem boletim no período', cambio: null };
    const u = fech[fech.length - 1];
    const boletim = String(u.dataHoraCotacao).slice(0, 10);
    return { status: 'ok', erro_detalhe: null, ofertas: [], cambio: {
      moeda: req.moeda, cotacao_venda: Number(u.cotacaoVenda), boletim_de: boletim,
      status: boletim === req.hoje ? 'ok' : 'boletim_anterior' } };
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
