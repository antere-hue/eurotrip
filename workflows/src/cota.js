// cota.js — cota mensal da SerpApi (5.1): trava, aviso no cruzamento dos limites e a regra de no máximo 1 retry.
// Fica fora do veredito.js porque só o W1 usa (03_planejar_slot e o envio do aviso de cota).

const Cota = (function () {
  function estado(usadas, cfg) {
    const u = Number(usadas) || 0;
    return { usadas: u, travado: u >= cfg.cota_trava, aviso: u >= cfg.cota_aviso, pct: Math.round((1000 * u) / cfg.cota_limite_mes) / 10 };
  }

  // 7.4: o aviso sai na execução em que a cota CRUZA o limite. Sem estado: o cruzamento acontece uma vez.
  // Devolve a lista de avisos que esta execução tem de mandar (pode ser os dois, se pular de 199 para 225).
  function avisosDoCruzamento(antes, depois, cfg) {
    const a = Number(antes) || 0;
    const d = Number(depois) || 0;
    const avisos = [];
    if (a < cfg.cota_aviso && d >= cfg.cota_aviso) avisos.push('aviso_80');
    if (a < cfg.cota_trava && d >= cfg.cota_trava) avisos.push('trava');
    return avisos;
  }

  // 5.1: no máximo cfg.max_retries_por_busca retry por busca; o retry conta na cota (linha própria, retry = true).
  // tentativasFeitas conta a primeira chamada. Devolve se pode tentar de novo e como marcar a próxima linha.
  function decidirRetry(tentativasFeitas, ultimaFalhou, cotaUsadas, cfg) {
    const retriesFeitos = Math.max(0, tentativasFeitas - 1);
    if (!ultimaFalhou) return { tentar_de_novo: false };
    if (retriesFeitos >= cfg.max_retries_por_busca) return { tentar_de_novo: false };
    if (estado(cotaUsadas, cfg).travado) return { tentar_de_novo: false };
    return { tentar_de_novo: true, retry: true };
  }

  return { estado, avisosDoCruzamento, decidirRetry };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Cota;
