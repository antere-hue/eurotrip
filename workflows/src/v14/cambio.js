// v14/cambio.js — câmbio junto de cada preço (item 6) e a série do gráfico em reais e em moeda estrangeira.
// As fontes devolvem o preço em BRL (a busca pede currency=BRL). Não existe outra "moeda original" no dado;
// a série em USD e EUR é o preço em reais dividido pela PTAX do dia. Se o preço em euro fica parado enquanto o
// preço em reais sobe, o que mudou foi o câmbio, não a tarifa.

const Cambio = (function () {
  // tabela: [{ dia, moeda, cotacao_venda, boletim_de }] (voos.cambio_diario)
  function doDia(tabela, dia) {
    const pega = (m) => (tabela || []).find((c) => c.dia === dia && c.moeda === m) || null;
    const usd = pega('USD'), eur = pega('EUR');
    if (!usd || !eur) return { usd_brl: usd ? Number(usd.cotacao_venda) : null, eur_brl: eur ? Number(eur.cotacao_venda) : null, cambio_status: 'pendente' };
    const anterior = usd.boletim_de !== dia || eur.boletim_de !== dia;
    return { usd_brl: Number(usd.cotacao_venda), eur_brl: Number(eur.cotacao_venda), cambio_status: anterior ? 'boletim_anterior' : 'ok' };
  }

  // pontos: [{ dia, preco_total, usd_brl, eur_brl, cambio_status }] -> série na moeda pedida.
  // Ponto sem câmbio (histórico migrado) fica nulo e sinalizado, nunca inventado.
  function serie(pontos, moeda) {
    return pontos.map((p) => {
      if (moeda === 'BRL') return { dia: p.dia, valor: Number(p.preco_total), sinal: null };
      const taxa = moeda === 'USD' ? p.usd_brl : p.eur_brl;
      if (taxa === null || taxa === undefined) return { dia: p.dia, valor: null, sinal: p.cambio_status === 'retroativo_nulo' ? 'câmbio retroativo nulo' : 'sem câmbio' };
      return { dia: p.dia, valor: Math.round(100 * Number(p.preco_total) / Number(taxa)) / 100, sinal: p.cambio_status === 'boletim_anterior' ? 'PTAX do último dia útil' : null };
    });
  }

  return { doDia, serie };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Cambio;
