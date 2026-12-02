// resumo.js — as decisões do W2 sobre o que mandar (7.4): "nada mudou" recomputado das ofertas (sem estado), a
// conferência diária de coletor parado às 7h e a regra de silêncio. Fica fora do veredito.js porque o W1 não usa.

const Resumo = (function () {
  const chave = (o) => [o.rota, o.data_ida, o.data_volta, o.bilhetes, Number(o.preco_total)].join('|');

  // anterior e atual: o top da janela anterior e o da atual, cada item com { rota, data_ida, data_volta, bilhetes,
  // preco_total, forte_candidato }. Forte candidato novo conta como mudança.
  function nadaMudou(anterior, atual) {
    const a = (anterior || []).map(chave).sort();
    const b = (atual || []).map(chave).sort();
    if (a.length !== b.length || a.some((k, i) => k !== b[i])) return false;
    const fortesAntes = (anterior || []).filter((o) => o.forte_candidato).map(chave);
    return !(atual || []).some((o) => o.forte_candidato && fortesAntes.indexOf(chave(o)) < 0);
  }

  // v = linha de voos.v_horas_coletadas_24h. Só na conferência das 7h.
  function coletorParado(v, hora, cfg) {
    if (Number(hora) !== cfg.hora_conferencia_coletor) return false;
    return Number(v.horas_com_busca) < Number(v.horas_esperadas) * cfg.fracao_minima_horas_coletor;
  }

  // 7.4: o que este resumo faz. aviso_vazio_ja_enviado_hoje vem do staticData do W2.
  function decidirEnvio(s) {
    if (!s.buscas_ok_na_janela) return { acao: 'nada', para: null };
    if (!s.total_ofertas) return s.aviso_vazio_ja_enviado_hoje ? { acao: 'nada', para: null } : { acao: 'aviso_vazio', para: 'operacional' };
    if (s.nada_mudou) return { acao: 'linha_curta', para: 'resumo' };
    return { acao: 'completa', para: 'resumo' };
  }

  return { nadaMudou, coletorParado, decidirEnvio };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Resumo;
