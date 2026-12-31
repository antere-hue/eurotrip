// v14/roteiros.js — custo total de cada roteiro (item 4): passagem + deslocamento, lado a lado.
// O veredito e o teto valem só para a passagem; o total do roteiro aparece ao lado, para decidir.
// Os custos vêm de voos.custos_roteiro (euros, para 2 pessoas) e o painel deixa editar na tela,
// sem gravar no servidor (o painel é só leitura, item 9).

const Roteiros = (function () {
  // melhorPorRota: { 'GRU⇄FCO': 10500, 'GRU→FCO / NAP→GRU': 11200, ... }
  // custos: linhas de voos.custos_roteiro; eurBrl: PTAX do dia; aeroportoDaRota: cfg.rotas_retorno
  // rotasCapri: as rotas que servem ao roteiro de Milão a Capri, no mesmo formato.
  function comparar(melhorPorRota, custos, eurBrl, aeroportoDaRota, rotasCapri) {
    const brl = (eur) => (eurBrl ? Math.round(eur * eurBrl) : null);
    const trens = custos.filter((c) => c.roteiro === 'roma_veneza_florenca');
    const tremEur = trens.reduce((s, c) => s + Number(c.valor_eur_2), 0);
    const rvf = melhorPorRota['GRU⇄FCO'];
    const opc2 = {
      roteiro: 'Roma, Veneza e Florença', rota: 'GRU⇄FCO', passagem: rvf ?? null,
      linhas: trens.map((c) => ({ item: c.item, eur: Number(c.valor_eur_2), brl: brl(Number(c.valor_eur_2)) })),
      extra_brl: brl(tremEur),
    };
    opc2.total_brl = opc2.passagem !== null && opc2.extra_brl !== null ? opc2.passagem + opc2.extra_brl : null;

    let opc1 = null;
    for (const [rota, aero] of Object.entries(aeroportoDaRota)) {
      const p = melhorPorRota[rota];
      if (p === undefined || p === null) continue;
      const c = custos.find((x) => x.roteiro === 'roma_sul' && x.aeroporto === aero);
      const extra = c ? brl(Number(c.valor_eur_2)) : null;
      const total = extra === null ? null : p + extra;
      if (!opc1 || (total !== null && total < opc1.total_brl)) {
        opc1 = { roteiro: 'Roma e Sul', rota, passagem: p, linhas: c ? [{ item: c.item + ' (' + aero + ')', eur: Number(c.valor_eur_2), brl: extra }] : [], extra_brl: extra, total_brl: total };
      }
    }
    const doCapri = custos.filter((c) => c.roteiro === 'milao_capri');
    const opc3 = Object.keys(rotasCapri || {}).filter((r) => melhorPorRota[r] !== undefined && melhorPorRota[r] !== null).map((rota) => {
      const linhas = doCapri.filter((c) => !c.aeroporto || c.aeroporto === rotasCapri[rota])
        .map((c) => ({ item: c.item + (c.aeroporto ? ' (' + c.aeroporto + ')' : ''), eur: Number(c.valor_eur_2), brl: brl(Number(c.valor_eur_2)) }));
      const extra = brl(linhas.reduce((s, l) => s + l.eur, 0));
      return { roteiro: 'Milão a Capri', rota, passagem: melhorPorRota[rota], linhas, extra_brl: extra, total_brl: extra === null ? null : melhorPorRota[rota] + extra };
    }).sort((a, b) => (a.total_brl === null ? a.passagem - b.passagem : a.total_brl - b.total_brl))[0] || null;
    return [opc3, opc1, opc2].filter(Boolean);
  }
  return { comparar };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Roteiros;
