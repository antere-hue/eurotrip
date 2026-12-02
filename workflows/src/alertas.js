// alertas.js — quem dispara alerta imediato (7.3), o limite de 1 por rota por dia compartilhado pelos dois gatilhos
// (o único estado do W1 no staticData) e o filtro de destinatários por marca (3.5). Usado pelos nodes 12 a 15 do
// W1 e pelo W2 e W4 para escolher destinatários. Os destinatários vêm de voos.destinatarios: nenhum número aqui.

const Alertas = (function () {
  // 7.3: 🟢 confirmado e novo mínimo (14+ dias), ou 🟡 forte candidato (menos de 14).
  function deveAlertar(avaliacao) {
    if (!avaliacao || !avaliacao.elegivel) return false;
    return (avaliacao.cor === '🟢' && avaliacao.novo_minimo === true) || avaliacao.forte_candidato === true;
  }

  // estado = staticData do W1: { dia: 'AAAA-MM-DD', rotas: [...] }. Devolve se envia e o estado novo.
  function limitarPorRotaDia(estado, rota, dia) {
    const atual = estado && estado.dia === dia ? { dia, rotas: (estado.rotas || []).slice() } : { dia, rotas: [] };
    if (atual.rotas.indexOf(rota) >= 0) return { enviar: false, estado: atual };
    atual.rotas.push(rota);
    return { enviar: true, estado: atual };
  }

  // tipo: 'resumo' | 'alerta' | 'operacional'. linhas: as de voos.destinatarios.
  function destinatarios(linhas, tipo) {
    const marca = 'recebe_' + tipo;
    return (linhas || []).filter((l) => l.ativo !== false && l[marca] === true).map((l) => ({ nome: l.nome, numero: l.numero }));
  }

  return { deveAlertar, limitarPorRotaDia, destinatarios };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Alertas;
