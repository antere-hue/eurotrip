// PROPOSTA D1 (passo 6b) — NÃO APLICADA. Não está no W1 nem no manifesto; aguarda decisão.
//
// Problema visto nas 48h: o slot de detalhe repetiu GRU⇄FCO 21/10→31/10 em 03/12 (01:00, retry e 09:00), e as três
// voltaram "sem resultados". O alvo das 09:00 (alvo_manha) é a mais barata de bilhete único da madrugada, sem olhar se
// aquela combinação acabou de voltar vazia; a fila_detalhe ordena por ultimo_detalhe, mas não sabe o status dele.
//
// Regra proposta para o 03_planejar_slot:
//   - Uma combinação (rota, data_ida, data_volta) cujo ÚLTIMO detalhe foi sem_tarifa fica de fora por
//     PULAR_SEM_TARIFA_DIAS[k-1] dias, onde k é o número de sem_tarifa seguidos (sem ok no meio): 2, 4 e depois 7 dias.
//   - Passado o prazo, volta a ser candidata UMA vez (é a nova tentativa). Se vier ok, a contagem zera.
//   - Se todas as candidatas estiverem de fora, o slot fica sem alvo (sem_alvo): não gasta busca à toa.
// Por que 2 dias: a data mais distante da janela entra à venda ~1 dia por dia (A3: a volta de 01/11 só apareceu quando
// faltavam 329 dias). Uma combinação vazia por estar além da janela tende a abrir em 1 a 3 dias; o recuo para 4 e 7
// dias cobre o caso de rota sem voo naquela data, sem nunca abandoná-la.
//
// Entrada nova, que o 02_ler_fila passaria a ler (sem custo de cota):
//   detalhes_recentes: [{ rota, data_ida, data_volta, status, buscado_em }]  (modo = 'detalhe', últimos 15 dias)

const PularSemTarifa = (function () {
  const PULAR_SEM_TARIFA_DIAS = [2, 4, 7];
  const chave = (x) => [x.rota, String(x.data_ida).slice(0, 10), x.data_volta ? String(x.data_volta).slice(0, 10) : ''].join('|');

  // Devolve { chave: { ate: Date|null, seguidos } } para as combinações cujo último detalhe foi sem_tarifa.
  function bloqueios(detalhes) {
    const por = {};
    for (const d of (detalhes || []).slice().sort((a, b) => new Date(a.buscado_em) - new Date(b.buscado_em))) {
      const k = chave(d);
      if (d.status === 'ok') { delete por[k]; continue; }
      if (d.status !== 'sem_tarifa') continue; // erro de rede não diz nada sobre a combinação
      const seguidos = ((por[k] && por[k].seguidos) || 0) + 1;
      const dias = PULAR_SEM_TARIFA_DIAS[Math.min(seguidos, PULAR_SEM_TARIFA_DIAS.length) - 1];
      por[k] = { seguidos, ate: new Date(new Date(d.buscado_em).getTime() + dias * 86400000) };
    }
    return por;
  }

  // candidatos: na ordem em que o planejamento já escolhe (alvo_manha primeiro às 09:00, depois a fila).
  function escolher(candidatos, detalhes, agora) {
    const b = bloqueios(detalhes);
    const t = new Date(agora).getTime();
    const pulados = [];
    for (const c of candidatos || []) {
      if (!c) continue;
      const x = b[chave(c)];
      if (x && t < x.ate.getTime()) { pulados.push({ alvo: c, ate: x.ate.toISOString(), seguidos: x.seguidos }); continue; }
      return { alvo: c, pulados };
    }
    return { alvo: null, pulados };
  }

  return { PULAR_SEM_TARIFA_DIAS, bloqueios, escolher, chave };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PularSemTarifa;
