// alvo_detalhe.js — quem pode ser alvo de uma busca detalhada agora (decisões 47 e 49, passo 7). Colado no
// 03_planejar_slot (W1) antes do planejamento.js, que o usa para escolher o alvo das 01:00, 09:00 e 15:00.
//
// Decisão 47: uma combinação (rota, ida, volta) cujo ÚLTIMO detalhe veio sem_tarifa sai da fila por
//   cfg.pular_sem_tarifa_dias[k-1] dias, onde k é o número de sem_tarifa seguidos: 2, depois 4, depois 7 (teto).
//   Passado o prazo, volta uma vez. Um ok zera a contagem. Erro de rede não diz nada sobre a combinação: não bloqueia.
// Decisão 49: uma combinação detalhada com ok há menos de cfg.repetir_ok_dias dias não volta a ser alvo das 09:00 nem
//   das 15:00, mesmo que a linha do Aviasales dela siga sem confirmação. Não vale para o slot das 01:00.
// Se todas as candidatas estiverem de fora, não há alvo e a busca não é gasta.
//
// Entrada: detalhes = voos.buscas com modo 'detalhe' e perna 'rt' dos últimos dias (02_ler_fila, detalhes_recentes):
//   [{ rota, data_ida, data_volta, status, buscado_em }]. Nenhum número de regra escrito aqui: tudo vem de cfg.

const AlvoDetalhe = (function () {
  const DIA_MS = 86400000;
  const dia = (x) => String(x).slice(0, 10);
  const chave = (x) => [x.rota, dia(x.data_ida), x.data_volta ? dia(x.data_volta) : ''].join('|');

  // { chave: { seguidos, sem_tarifa_ate (ms) | null, ultimo_ok (ms) | null } }
  function estado(detalhes, cfg) {
    const por = {};
    const dias = cfg.pular_sem_tarifa_dias;
    const ordem = (detalhes || []).slice().sort((a, b) => new Date(a.buscado_em) - new Date(b.buscado_em));
    for (const d of ordem) {
      const k = chave(d);
      const t = new Date(d.buscado_em).getTime();
      const e = por[k] || (por[k] = { seguidos: 0, sem_tarifa_ate: null, ultimo_ok: null });
      if (d.status === 'ok') { e.seguidos = 0; e.sem_tarifa_ate = null; e.ultimo_ok = t; continue; }
      if (d.status !== 'sem_tarifa') continue;
      e.seguidos += 1;
      e.sem_tarifa_ate = t + dias[Math.min(e.seguidos, dias.length) - 1] * DIA_MS;
    }
    return por;
  }

  // Devolve null (pode ser alvo) ou { regra: 47 | 49, ate, seguidos }.
  function bloqueio(cand, est, agoraMs, cfg, semRepetirOk) {
    const e = est[chave(cand)];
    if (!e) return null;
    if (e.sem_tarifa_ate !== null && agoraMs < e.sem_tarifa_ate) {
      return { regra: 47, ate: new Date(e.sem_tarifa_ate).toISOString(), seguidos: e.seguidos };
    }
    if (semRepetirOk && e.ultimo_ok !== null && agoraMs < e.ultimo_ok + cfg.repetir_ok_dias * DIA_MS) {
      return { regra: 49, ate: new Date(e.ultimo_ok + cfg.repetir_ok_dias * DIA_MS).toISOString(), seguidos: 0 };
    }
    return null;
  }

  // candidatos: na ordem de preferência do slot. opcoes.sem_repetir_ok: true às 09:00 e 15:00 (decisão 49).
  function escolher(candidatos, detalhes, agora, cfg, opcoes) {
    const est = estado(detalhes, cfg);
    const t = new Date(agora).getTime();
    const semRepetirOk = !!(opcoes && opcoes.sem_repetir_ok);
    const pulados = [];
    const vistos = {};
    for (const c of candidatos || []) {
      if (!c || vistos[chave(c)]) continue;
      vistos[chave(c)] = true;
      const b = bloqueio(c, est, t, cfg, semRepetirOk);
      if (b) { pulados.push({ rota: c.rota, data_ida: dia(c.data_ida), data_volta: c.data_volta ? dia(c.data_volta) : null, regra: b.regra, ate: b.ate }); continue; }
      return { alvo: c, pulados };
    }
    return { alvo: null, pulados };
  }

  return { estado, escolher, chave };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AlvoDetalhe;
