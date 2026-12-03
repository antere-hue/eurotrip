// alertas.js — quem dispara alerta imediato (7.3), o limite de 1 por rota por dia compartilhado pelos dois gatilhos
// (o único estado do W1 no staticData), o filtro de destinatários por marca (3.5) e a chave ENVIAR_ALERTAS (v11):
// desligada, tudo é decidido e o que seria enviado fica registrado, mas nada é enviado e o limite não é gasto.
// Usado pelos nodes 13 e 14b do W1 e pelo W2 para escolher destinatários. Os destinatários vêm de
// voos.destinatarios: nenhum número aqui.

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

  // 7.3 (v11): o limite de 1 por rota por dia, aplicado a uma lista de alertas da execução. A decisão é a mesma com os
  // envios ligados ou desligados; o que muda é o estado: desligado (cfg.ENVIAR_ALERTAS !== true), o limite não é
  // gasto — o estado devolvido é o de entrada e gravar_estado é false —, senão o passo 8 começaria com o limite gasto.
  // alertas: [{ rota, ... }] (só os que deveAlertar aprovou). estado: o do staticData. dia: AAAA-MM-DD de São Paulo.
  function aplicarLimite(alertas, estado, dia, cfg) {
    let simulado = estado || null;
    const permitidos = [];
    const bloqueados = [];
    for (const a of alertas || []) {
      const l = limitarPorRotaDia(simulado, a.rota, dia);
      simulado = l.estado;
      (l.enviar ? permitidos : bloqueados).push(a);
    }
    const ligado = cfg.ENVIAR_ALERTAS === true;
    return {
      enviar_ligado: ligado,
      permitidos,
      bloqueados,
      estado: ligado ? simulado : (estado || null),
      gravar_estado: ligado && permitidos.length > 0,
    };
  }

  // mensagens: [{ tipo: 'alerta' | 'operacional', rota, texto }]. linhas: as de voos.destinatarios.
  // Devolve o que seria enviado (só nomes, nunca número) e, só com os envios ligados, os envios de fato.
  function montarEnvios(mensagens, linhas, cfg) {
    const ligado = cfg.ENVIAR_ALERTAS === true;
    const seria_enviado = [];
    const envios = [];
    for (const m of mensagens || []) {
      const para = destinatarios(linhas, m.tipo);
      seria_enviado.push({ tipo: m.tipo, rota: m.rota || null, para: para.map((d) => d.nome), texto: m.texto });
      if (ligado) for (const d of para) envios.push({ tipo: m.tipo, rota: m.rota || null, nome: d.nome, numero: d.numero, texto: m.texto });
    }
    return { enviar_ligado: ligado, seria_enviado, envios };
  }

  return { deveAlertar, limitarPorRotaDia, destinatarios, aplicarLimite, montarEnvios };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Alertas;
