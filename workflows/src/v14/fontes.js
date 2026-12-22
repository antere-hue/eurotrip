// v14/fontes.js — interface comum de fonte de preço (item 5) e regras de saúde e de cota.
//
// PLUGAR UMA FONTE NOVA, SEM REESCREVER O MONITOR
//   1. Documentar em projeto-italia/PLANO-V14.md (seção "Fontes"): limite gratuito, o que acontece ao estourar
//      e onde está a trava. Sem isso a fonte não entra.
//   2. Inserir a linha em voos.fontes (custo_zero = true; o banco recusa ativar fonte paga).
//   3. Escrever um adaptador com o contrato abaixo e registrá-lo com Fontes.registrar(adaptador).
//   O W1 só conversa com o contrato: planeja com montarRequisicoes, grava o que normalizar devolve em
//   voos.buscas/voos.ofertas e consulta podeChamar antes de cada chamada.
//
// CONTRATO DO ADAPTADOR
//   id                 texto igual a voos.fontes.id e voos.buscas.fonte
//   provedor           a cota é somada por provedor
//   custo_zero         tem de ser true; registrar() recusa o contrário
//   montarRequisicoes(plano, cfg) -> [{ url, query, rota, perna, data_ida, data_volta, noites, modo }]
//                      (sem chave: a credencial fica no nó HTTP do n8n)
//   normalizar(resposta, requisicao, cfg) -> { status: 'ok'|'sem_tarifa'|'erro', erro_detalhe, ofertas: [...] }
//                      cada oferta já com aeroporto_* exatos, moeda, preco_total para 2 e coletado_em
//
// Sem require: este texto também é colado no Code node.

const Fontes = (function () {
  const registro = {};

  function registrar(ad) {
    const faltam = ['id', 'provedor', 'montarRequisicoes', 'normalizar'].filter((k) => !ad[k]);
    if (faltam.length) throw new Error('adaptador incompleto: falta ' + faltam.join(', '));
    if (ad.custo_zero !== true) throw new Error('fonte ' + ad.id + ' recusada: só entra fonte de custo zero');
    registro[ad.id] = ad;
    return ad;
  }
  function lista() { return Object.keys(registro); }
  function obter(id) { return registro[id] || null; }

  // ---------------------------------------------------------------- cota por provedor
  // fonte: linha de voos.fontes; usadas: chamadas do mês (para a SerpApi, a Account API manda).
  // Devolve { pode, aviso, travado, pct } — "aviso" só na chamada que cruza os 80% (sem estado).
  function cota(fonte, usadasAntes, custoDaChamada) {
    const limite = fonte.limite_mensal_gratis || fonte.teto_interno_mes;
    const teto = Math.min(fonte.teto_interno_mes, Math.floor(limite * fonte.trava_pct));
    const avisoEm = Math.ceil(limite * fonte.aviso_pct);
    const depois = usadasAntes + (custoDaChamada === undefined ? 1 : custoDaChamada);
    return {
      pode: fonte.ativo === true && fonte.custo_zero === true && depois <= teto,
      aviso: usadasAntes < avisoEm && depois >= avisoEm,
      travado: depois > teto,
      pct: Math.round(1000 * usadasAntes / limite) / 10,
      teto,
    };
  }

  // ---------------------------------------------------------------- saúde (item 5)
  // chamadas: [{ fonte, buscado_em, status }]. sem_tarifa é resposta válida.
  function taxaSucesso7d(chamadas, agora) {
    const desde = new Date(agora).getTime() - 7 * 86400000;
    const por = {};
    for (const c of chamadas) {
      if (new Date(c.buscado_em).getTime() < desde) continue;
      const p = por[c.fonte] || (por[c.fonte] = { chamadas: 0, sucesso: 0 });
      p.chamadas++;
      if (c.status === 'ok' || c.status === 'sem_tarifa') p.sucesso++;
    }
    for (const k of Object.keys(por)) por[k].taxa_pct = Math.round(1000 * por[k].sucesso / por[k].chamadas) / 10;
    return por;
  }

  // Uma coleta = as chamadas da fonte na mesma hora; falha quando nenhuma respondeu.
  function falhasSeguidas(chamadas, fonte) {
    const horas = {};
    for (const c of chamadas) {
      if (c.fonte !== fonte) continue;
      const h = new Date(c.buscado_em).toISOString().slice(0, 13);
      horas[h] = horas[h] || (c.status === 'ok' || c.status === 'sem_tarifa');
    }
    const ordem = Object.keys(horas).sort().reverse();
    let n = 0;
    for (const h of ordem) { if (horas[h]) break; n++; }
    return n;
  }

  // Alerta sem estado: só na coleta em que a contagem chega exatamente ao limite.
  function estadoFonte(chamadas, fonte, cfg) {
    const n = falhasSeguidas(chamadas, fonte);
    return { falhas_seguidas: n, desatualizada: n >= cfg.falhas_seguidas_alerta, alertar_agora: n === cfg.falhas_seguidas_alerta };
  }

  // Preço exibido: nunca mostrar como atual o que veio de fonte desatualizada.
  function rotuloPreco(oferta, estadoPorFonte) {
    const e = estadoPorFonte[oferta.fonte];
    return e && e.desatualizada ? 'desatualizado' : 'atual';
  }

  return { registrar, lista, obter, cota, taxaSucesso7d, falhasSeguidas, estadoFonte, rotuloPreco };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Fontes;
