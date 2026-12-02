// buscas.js — monta a linha de voos.buscas de cada chamada (3.1): período, consumo de cota, retry e a requisição
// limpa, SEM api_key e SEM token. Fica separado porque é usado pelos normalizadores (06a, 06b) e pela gravação (08),
// não pelo veredito.

const Buscas = (function () {
  // 4.2 do CONTEXTO: madrugada/noite 19h → 7h, manhã 7h → 12h, tarde 12h → 19h (hora de São Paulo).
  function periodoDaHora(hora) {
    const h = Number(hora);
    if (h >= 7 && h < 12) return 'manha';
    if (h >= 12 && h < 19) return 'tarde';
    return 'madrugada';
  }

  // Tira da requisição qualquer chave que pareça credencial, em qualquer nível. Nunca grava segredo em requisicao.
  const CHAVE_SENSIVEL = /(api_?key|token|secret|senha|auth)/i;
  function limparRequisicao(req) {
    if (Array.isArray(req)) return req.map(limparRequisicao);
    if (req && typeof req === 'object') {
      const out = {};
      for (const k of Object.keys(req)) if (!CHAVE_SENSIVEL.test(k)) out[k] = limparRequisicao(req[k]);
      return out;
    }
    return req;
  }

  // pedido: { fonte, modo, rota, perna, data_ida, data_volta, noites, intervalo_pedido, requisicao }
  // resultado: { status, erro_detalhe, latencia_ms, datas_recebidas, cache }
  function linhaBusca(pedido, resultado, ctx) {
    const serpapi = String(pedido.fonte || '').indexOf('serpapi') === 0;
    return {
      fonte: pedido.fonte,
      modo: pedido.modo,
      rota: pedido.rota,
      perna: pedido.perna,
      data_ida: pedido.data_ida || null,
      data_volta: pedido.data_volta || null,
      noites: pedido.noites == null ? null : pedido.noites,
      adultos: ctx.adultos,
      periodo: periodoDaHora(ctx.hora),
      status: resultado.status,
      erro_detalhe: resultado.erro_detalhe || null,
      // 3.1: 0 para cache da SerpApi e para Aviasales; 1 quando gastou busca, inclusive erro e retry.
      cota_consumida: serpapi && !resultado.cache ? 1 : 0,
      retry: ctx.retry === true,
      latencia_ms: resultado.latencia_ms == null ? null : resultado.latencia_ms,
      intervalo_pedido: pedido.intervalo_pedido || null,
      datas_recebidas: resultado.datas_recebidas == null ? null : resultado.datas_recebidas,
      requisicao: limparRequisicao(pedido.requisicao || {}),
    };
  }

  return { periodoDaHora, limparRequisicao, linhaBusca };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Buscas;
