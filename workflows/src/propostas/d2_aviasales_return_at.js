// PROPOSTA D2 (passo 6b) — NÃO APLICADA. Aguarda decisão.
//
// O que o banco mostrou (A5): a chamada GRU⇄FCO ida e volta do Aviasales devolveu 474 linhas em 145 chamadas, e 250
// delas (52,7%) caíram em noites_fora_janela: 08/10→01/11 (24 noites) e 09/10→01/11 (23 noites). As duas voltam em
// 01/11, porque a chamada só limita a ida (departure_at=2027-10).
//
// O que a documentação diz (Travelpayouts, consultada em 09/12/2026 pelo resumo da busca; as páginas da
// support.travelpayouts.com não abriram nesta sessão): o prices_for_dates NÃO tem parâmetro de duração ou de noites;
// tem return_at ("the return date (YYYY-MM or YYYY-MM-DD)"). Pedir 9 a 11 noites exatas exigiria uma chamada por data
// de volta (21 datas × 3 noites = 63 chamadas por hora), o que não vale.
//
// Proposta: na chamada ida e volta, mandar também return_at = mês da volta (2027-10). Some a volta de 01/11, que é
// quem gera as 23 e 24 noites. Custo: zero chamada a mais. Perda: a combinação 21/10→01/11 (11 noites) sai do
// Aviasales; o calendário type=1 de 11 noites da SerpApi continua cobrindo (5.2). As chamadas só de ida não mudam.
// Depois de aplicar, conferir em 24 h: noites_fora_janela do Aviasales deve cair a zero; se a API ignorar o
// return_at, nada piora.

const AviasalesReturnAt = (function () {
  // Mesmo formato do 05f_pedidos_aviasales de hoje, com return_at só na chamada ida e volta.
  function query(pedido, cfg) {
    const q = { origin: pedido.origem, destination: pedido.destino, departure_at: pedido.departure_at,
      one_way: pedido.ida_e_volta ? 'false' : 'true', currency: 'brl', sorting: 'price', direct: 'false', unique: 'false', limit: 1000, page: 1 };
    if (pedido.ida_e_volta && cfg.aviasales_mes_volta) q.return_at = cfg.aviasales_mes_volta;
    return q;
  }
  return { query };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AviasalesReturnAt;
