// normalizar_serpapi.js — corpo do node 06a_normalizar_serpapi (W1): entra a resposta da SerpApi e o pedido que a
// gerou, saem as linhas de ofertas e os dados da busca (datas_recebidas). Três formatos: google_flights type 1/3
// (detalhe, oferta confirmada), google_flights type 2 (detalhe de uma perna de 2 bilhetes) e google_flights_calendar
// type 1/2 (rastreio, nunca confirmada). Não decide validade: quem grava passa cada oferta pela sanidade do veredito.
// Formatos presumidos (fixtures sintéticas); o passo 6 confirma com respostas reais.
// Depende de Bagagem (bagagem.js), que no n8n é colado antes deste texto no mesmo node.

const NormalizarSerpApi = (function () {
  function diasEntre(a, b) {
    const [ya, ma, da] = a.split('-').map(Number);
    const [yb, mb, db] = b.split('-').map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  }
  function diasNoIntervalo(de, ate) { return diasEntre(de, ate) + 1; }
  const unicos = (xs) => xs.filter((x, i) => x && xs.indexOf(x) === i);

  // pedido: { engine, type, rota, perna, data_ida, data_volta, noites, intervalo: {de, ate}, round_trip_days }
  function normalizar(resposta, pedido, cfg, Bagagem) {
    if (!resposta || resposta.error) {
      return { status: 'erro', erro_detalhe: String((resposta && resposta.error) || 'resposta vazia'), datas_recebidas: null, ofertas: [] };
    }
    if (pedido.engine === 'google_flights_calendar') return calendario(resposta, pedido, cfg);
    return detalhe(resposta, pedido, cfg, Bagagem);
  }

  // 5.8: { prices: [{ outbound_date, return_date (só type=1), price (inteiro), low_price }] }.
  // Resposta sem o array "prices" é FORMATO INESPERADO, não zero tarifas: vira status 'erro' com o motivo, para o
  // W1 nunca coletar vazio sem acusar (foi o que o formato presumido no passo 3 faria).
  function calendario(resposta, pedido, cfg) {
    if (!Array.isArray(resposta.prices)) {
      const chaves = Object.keys(resposta).filter((k) => k !== 'search_metadata' && k !== 'search_parameters').join(', ');
      return { status: 'erro', erro_detalhe: 'formato inesperado: resposta do calendário sem "prices" (chaves: ' + (chaves || 'nenhuma') + ')',
        datas_recebidas: null, datas_esperadas: null, truncado: false, ofertas: [] };
    }
    const linhas = resposta.prices;
    const ofertas = [];
    for (const l of linhas) {
      if (l.price == null) continue;
      const rt = pedido.perna === 'rt';
      ofertas.push({
        rota: pedido.rota, perna: pedido.perna, data_ida: l.outbound_date,
        data_volta: rt ? (l.return_date || null) : null,
        noites: rt ? (l.return_date ? diasEntre(l.outbound_date, l.return_date) : Number(pedido.round_trip_days)) : null,
        bilhetes: 1, preco_total: Number(l.price), preco_pp: Number(l.price) / cfg.adultos, moeda: cfg.moeda,
        confirmada: false, bagagem_despachada: 'nao_informada', regra_normalizacao: 'nenhuma',
        low_price: l.low_price === true ? true : (l.low_price === false ? false : null),
        link: null, cias: null, escalas: null,
      });
    }
    const esperadas = pedido.intervalo ? diasNoIntervalo(pedido.intervalo.de, pedido.intervalo.ate) : null;
    return {
      status: ofertas.length ? 'ok' : 'sem_tarifa',
      datas_recebidas: linhas.length,
      datas_esperadas: esperadas,
      truncado: esperadas !== null && pedido.perna !== 'rt' ? linhas.length < esperadas : false,
      ofertas,
    };
  }

  function detalhe(resposta, pedido, cfg, Bagagem) {
    const itens = [].concat(resposta.best_flights || [], resposta.other_flights || []);
    const pi = resposta.price_insights || null;
    const faixa = pi && Array.isArray(pi.typical_price_range) ? pi.typical_price_range : null;
    const link = (resposta.search_metadata && resposta.search_metadata.google_flights_url) || null;
    const ofertas = itens.filter((it) => it.price != null).map((it) => {
      const voos = it.flights || [];
      const layovers = it.layovers || [];
      const textos = [].concat(it.extensions || [], ...voos.map((v) => v.extensions || []));
      const espera = layovers.length ? Math.max(...layovers.map((l) => Number(l.duration) || 0)) : 0;
      return {
        rota: pedido.rota, perna: pedido.perna, data_ida: pedido.data_ida, data_volta: pedido.data_volta || null,
        noites: pedido.perna === 'rt' ? pedido.noites : null,
        bilhetes: 1, preco_total: Number(it.price), preco_pp: Number(it.price) / cfg.adultos, moeda: cfg.moeda,
        cias: unicos(voos.map((v) => v.airline)), escalas: layovers.length, via: unicos(layovers.map((l) => l.id)),
        duracao_min: it.total_duration == null ? null : Number(it.total_duration),
        espera_conexao_min: espera,
        pernoite_conexao: layovers.some((l) => l.overnight === true) || espera > cfg.espera_max_conexao_min,
        bagagem_despachada: Bagagem.ler(textos),
        link, confirmada: true, regra_normalizacao: 'nenhuma',
        nivel_google: pi && ['low', 'typical', 'high'].indexOf(pi.price_level) >= 0 ? pi.price_level : null,
        tipico_min: faixa ? Number(faixa[0]) : null, tipico_max: faixa ? Number(faixa[1]) : null,
      };
    });
    return { status: ofertas.length ? 'ok' : 'sem_tarifa', datas_recebidas: null, ofertas };
  }

  return { normalizar, diasEntre, diasNoIntervalo };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = NormalizarSerpApi;
