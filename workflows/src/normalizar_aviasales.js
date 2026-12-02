// normalizar_aviasales.js — corpo do node 06b_normalizar_aviasales (W1): entra a resposta de prices_for_dates e o
// pedido, saem as ofertas. O preço do Aviasales é por 1 adulto: multiplica pelos adultos da viagem e grava
// regra_normalizacao (4.2). Descarta resultado de outro aeroporto (5.5: SAO traz VCP e CGH, ROM traz CIA).
// Nunca é oferta confirmada nem gera 🟢 ou forte candidato.

const NormalizarAviasales = (function () {
  const soData = (iso) => (iso ? String(iso).slice(0, 10) : null);
  function diasEntre(a, b) {
    const [ya, ma, da] = a.split('-').map(Number);
    const [yb, mb, db] = b.split('-').map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  }

  // pedido: { origem, destino, ida_e_volta }
  function normalizar(resposta, pedido, cfg) {
    if (!resposta || resposta.success === false) {
      return { status: 'erro', erro_detalhe: String((resposta && resposta.error) || 'resposta vazia'), descartadas_aeroporto: 0, ofertas: [] };
    }
    const linhas = Array.isArray(resposta.data) ? resposta.data : [];
    const moeda = String(resposta.currency || '').toUpperCase();
    let descartadas = 0;
    const ofertas = [];
    for (const l of linhas) {
      if (l.origin_airport !== pedido.origem || l.destination_airport !== pedido.destino) { descartadas++; continue; }
      const bruto = Number(l.price);
      const ida = soData(l.departure_at);
      const volta = pedido.ida_e_volta ? soData(l.return_at) : null;
      const perna = pedido.ida_e_volta ? 'rt' : (pedido.origem === 'GRU' ? 'ida' : 'volta');
      const rota = pedido.ida_e_volta ? pedido.origem + '⇄' + pedido.destino : pedido.origem + '→' + pedido.destino;
      ofertas.push({
        rota, perna, data_ida: ida, data_volta: volta,
        noites: volta ? diasEntre(ida, volta) : null,
        bilhetes: 1,
        preco_total: bruto * cfg.adultos, preco_pp: bruto, moeda,
        regra_normalizacao: 'aviasales_x' + cfg.adultos + '_adultos',
        cias: l.airline ? [l.airline] : null,
        escalas: Math.max(Number(l.transfers) || 0, Number(l.return_transfers) || 0),
        duracao_min: Math.max(Number(l.duration_to) || 0, Number(l.duration_back) || 0) || (l.duration == null ? null : Number(l.duration)),
        link: l.link ? 'https://www.aviasales.com' + l.link : null,
        confirmada: false, bagagem_despachada: 'nao_informada',
        encontrado_em: l.found_at || null, expira_em: l.expires_at || null,
      });
    }
    return { status: ofertas.length ? 'ok' : 'sem_tarifa', descartadas_aeroporto: descartadas, ofertas };
  }

  return { normalizar };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = NormalizarAviasales;
