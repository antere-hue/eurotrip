// dois_bilhetes.js — corpo do node 10_montar_2_bilhetes (W1): soma a melhor ida de só ida com a melhor volta de só ida
// para cada data e duração (5.6), sem gastar busca. Também acha o melhor bilhete único do mesmo período, que toda
// oferta de 2 bilhetes tem de mostrar ao lado (5.6 e 6, condição 6). Só usa pernas válidas.

const DoisBilhetes = (function () {
  function somaDias(data, n) {
    const [y, m, d] = data.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + n));
    return t.toISOString().slice(0, 10);
  }
  function melhorPor(linhas, chave) {
    const m = {};
    for (const l of linhas) {
      if (l.valido === false) continue;
      const k = chave(l);
      if (!m[k] || Number(l.preco_total) < Number(m[k].preco_total)) m[k] = l;
    }
    return m;
  }
  const maisRecente = (a, b) => (String(a.buscado_em || '') >= String(b.buscado_em || '') ? a : b);

  // idas: pernas 'ida' (rota GRU→FCO); voltas: pernas 'volta' (rota X→GRU). Cada uma com busca_id e buscado_em.
  function montar(idas, voltas, cfg) {
    const j = cfg.janelas.rt;
    const melhorIda = melhorPor(idas.filter((l) => l.perna === 'ida'), (l) => l.data_ida);
    const melhorVolta = melhorPor(voltas.filter((l) => l.perna === 'volta'), (l) => l.rota + '|' + l.data_ida);
    const rotasVolta = Object.keys(melhorVolta).map((k) => k.split('|')[0]).filter((r, i, xs) => xs.indexOf(r) === i);
    const ofertas = [];
    for (const dataIda of Object.keys(melhorIda).sort()) {
      if (dataIda < j.ida_de || dataIda > j.ida_ate) continue;
      const ida = melhorIda[dataIda];
      for (const rotaVolta of rotasVolta) {
        const aeroporto = rotaVolta.split('→')[0];
        for (let n = j.noites_min; n <= j.noites_max; n++) {
          const volta = melhorVolta[rotaVolta + '|' + somaDias(dataIda, n)];
          if (!volta) continue;
          const total = Number(ida.preco_total) + Number(volta.preco_total);
          ofertas.push({
            rota: aeroporto === 'FCO' ? 'GRU⇄FCO' : 'GRU→FCO / ' + rotaVolta,
            perna: 'rt', bilhetes: 2, data_ida: dataIda, data_volta: volta.data_ida, noites: n,
            preco_total: total, preco_pp: total / cfg.adultos, moeda: cfg.moeda,
            confirmada: false, bagagem_despachada: 'nao_informada', regra_normalizacao: 'soma_2_bilhetes',
            busca_id: maisRecente(ida, volta).busca_id, busca_ida_id: ida.busca_id, busca_volta_id: volta.busca_id,
            link: ida.link || null, link_volta: volta.link || null,
          });
        }
      }
    }
    return ofertas;
  }

  // 5.6 (v10): o melhor bilhete único do mesmo período, nesta ordem:
  //   1. mesma rota, mesma data de ida, mesmas noites;
  //   2. senão, GRU⇄FCO com a mesma data de ida e as mesmas noites (a mensagem diz a rota);
  //   3. senão, null: não há comparação, e a oferta não vai à confirmação.
  // Devolve { oferta, rota, origem: 'mesma_rota' | 'fallback_gru_fco' } ou null.
  const ROTA_FALLBACK = 'GRU⇄FCO';
  function melhorDaRota(ofertaDois, unicos, rota) {
    let melhor = null;
    for (const u of unicos) {
      if (u.valido === false || Number(u.bilhetes) !== 1 || u.perna !== 'rt') continue;
      if (u.rota !== rota || u.data_ida !== ofertaDois.data_ida || Number(u.noites) !== Number(ofertaDois.noites)) continue;
      if (!melhor || Number(u.preco_total) < Number(melhor.preco_total)) melhor = u;
    }
    return melhor;
  }
  function melhorUnicoDoPeriodo(ofertaDois, unicos) {
    const mesma = melhorDaRota(ofertaDois, unicos, ofertaDois.rota);
    if (mesma) return { oferta: mesma, rota: mesma.rota, origem: 'mesma_rota' };
    if (ofertaDois.rota !== ROTA_FALLBACK) {
      const fb = melhorDaRota(ofertaDois, unicos, ROTA_FALLBACK);
      if (fb) return { oferta: fb, rota: fb.rota, origem: 'fallback_gru_fco' };
    }
    return null;
  }

  return { montar, melhorUnicoDoPeriodo, somaDias };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DoisBilhetes;
