// v14/ptax.js — câmbio do Banco Central (PTAX, API Olinda), fonte pública e sem chave (item 6).
// Colado no 07b_pedidos_ptax e no 07e_normalizar_ptax do W1. Sem require.
// Resposta: { value: [{ cotacaoCompra, cotacaoVenda, dataHoraCotacao, tipoBoletim }] }.

const Ptax = (function () {
  const URL = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)';
  const mdY = (d) => d.slice(5, 7) + '-' + d.slice(8, 10) + '-' + d.slice(0, 4);

  // Os últimos 7 dias corridos: cobre fim de semana e feriado com o último boletim.
  function requisicoes(hoje) {
    const ini = new Date(Date.parse(hoje + 'T00:00:00Z') - 7 * 86400000).toISOString().slice(0, 10);
    return ['USD', 'EUR'].map((m) => ({
      fonte: 'bcb_ptax', modo: 'cambio', rota: m + '/BRL', perna: 'na', moeda: m, hoje, url: URL,
      query: { '@moeda': "'" + m + "'", '@dataInicial': "'" + mdY(ini) + "'", '@dataFinalCotacao': "'" + mdY(hoje) + "'", '$format': 'json' },
    }));
  }

  function normalizar(resposta, req) {
    const v = resposta && Array.isArray(resposta.value) ? resposta.value : null;
    if (!v) return { status: 'erro', erro_detalhe: 'resposta da PTAX sem "value"', cambio: null };
    const fech = v.filter((x) => (x.tipoBoletim || 'Fechamento') === 'Fechamento' && Number(x.cotacaoVenda) > 0)
      .sort((a, b) => String(a.dataHoraCotacao).localeCompare(String(b.dataHoraCotacao)));
    if (!fech.length) return { status: 'sem_tarifa', erro_detalhe: 'sem boletim de fechamento no período', cambio: null };
    const u = fech[fech.length - 1];
    const boletim = String(u.dataHoraCotacao).slice(0, 10);
    return { status: 'ok', erro_detalhe: null,
      cambio: { dia: req.hoje, moeda: req.moeda, cotacao_venda: Number(u.cotacaoVenda), boletim_de: boletim, status: boletim === req.hoje ? 'ok' : 'boletim_anterior' } };
  }

  return { URL, requisicoes, normalizar };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Ptax;
