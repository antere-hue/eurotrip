// aviasales_query.js — a query de cada chamada do Aviasales (5.5), colada no 05f_pedidos_aviasales (W1).
// Decisão 48 (passo 7): a chamada de ida e volta leva return_at = cfg.aviasales_mes_volta. O prices_for_dates não tem
// parâmetro de noites; com o mês da volta somem as voltas em 01/11, que davam 23 e 24 noites (passo 6b, A5).
// As chamadas de só ida não mudam. Nenhum valor escrito aqui: os meses vêm de cfg.

const AviasalesQuery = (function () {
  function query(pedido, cfg) {
    const q = { origin: pedido.origem, destination: pedido.destino, departure_at: pedido.departure_at,
      one_way: pedido.ida_e_volta ? 'false' : 'true', currency: 'brl', sorting: 'price', direct: 'false', unique: 'false', limit: 1000, page: 1 };
    if (pedido.ida_e_volta) q.return_at = cfg.aviasales_mes_volta;
    return q;
  }
  return { query };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AviasalesQuery;
