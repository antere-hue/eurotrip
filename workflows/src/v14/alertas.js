// v14/alertas.js — o que vai ao WhatsApp (item 7): um resumo às 07:00 e alerta imediato só em dois casos.
//   1. 🟢 confirmado (pela simulação de compra), já com a regra de fase aplicada pelo veredito
//   2. queda >= 10% em 24h na melhor rota (a rota com o menor preço atual nas âncoras)
// O limite de 1 alerta por rota por dia continua, contado só quando o envio acontece.
// O "forte candidato" da v13 deixa de existir. Os resumos das 12:00 e das 19:00 saem.

const AlertasV14 = (function () {
  const reais = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  const pp = (v) => '(' + reais(v / 2) + '/pp)';

  // avaliadas: [{ rota, preco_total, veredito: {cor, motivos, avisos}, ... }] só frescas
  // variacao:  { [rota]: { melhor_24h, melhor_24h_antes } }
  // jaAlertadasHoje: [rota]
  function decidirImediato(avaliadas, variacao, jaAlertadasHoje, cfg) {
    const alertas = [];
    const ja = new Set(jaAlertadasHoje || []);
    for (const o of avaliadas) {
      if (o.veredito.cor === '🟢' && !ja.has(o.rota)) { alertas.push({ tipo: 'verde', rota: o.rota, oferta: o }); ja.add(o.rota); }
    }
    let melhor = null;
    for (const [rota, v] of Object.entries(variacao || {})) {
      if (v.melhor_24h === null || v.melhor_24h === undefined) continue;
      if (!melhor || Number(v.melhor_24h) < Number(melhor.v.melhor_24h)) melhor = { rota, v };
    }
    if (melhor && melhor.v.melhor_24h_antes) {
      const queda = 1 - Number(melhor.v.melhor_24h) / Number(melhor.v.melhor_24h_antes);
      if (Number(melhor.v.melhor_24h) <= Number(melhor.v.melhor_24h_antes) * (1 - cfg.alerta_queda_pct) + 1e-9 && !ja.has(melhor.rota)) {
        alertas.push({ tipo: 'queda', rota: melhor.rota, queda_pct: Math.round(queda * 1000) / 10,
          de: Number(melhor.v.melhor_24h_antes), para: Number(melhor.v.melhor_24h) });
      }
    }
    return alertas;
  }

  function textoAlerta(a) {
    if (a.tipo === 'verde') {
      const o = a.oferta;
      const linhas = ['🟢 *COMPRE* · ' + a.rota, '*' + reais(o.preco_total) + '* ' + pp(o.preco_total) + ' · confirmado na tela de pagamento (' + (o.onde || 'companhia/agência') + ')',
        '📅 ' + o.data_ida.split('-').reverse().slice(0, 2).join('/') + ' → ' + o.data_volta.split('-').reverse().slice(0, 2).join('/') + ' · ' + o.aeroporto_ida_origem + '→' + o.aeroporto_ida_destino + ' / ' + o.aeroporto_volta_origem + '→' + o.aeroporto_volta_destino];
      for (const m of o.veredito.motivos || []) linhas.push('ℹ️ ' + m);
      for (const w of o.veredito.avisos || []) linhas.push(w);
      return linhas.join('\n');
    }
    return '📉 *Queda de ' + String(a.queda_pct).replace('.', ',') + '% em 24h* · ' + a.rota + '\n' + reais(a.de) + ' → *' + reais(a.para) + '* ' + pp(a.para) + ' (preço de vitrine, falta confirmar)';
  }

  // Resumo das 07:00: melhor preço por rota, veredito e variação em 24h.
  // linhas: [{ rota, preco_total, cor, motivos, variacao_pct, idade_horas, status_preco }]
  function resumo07(linhas, extras) {
    const out = ['✈️ *Monitor Itália · Out/2027* · resumo das 7h', ''];
    for (const l of linhas) {
      if (l.preco_total === null || l.preco_total === undefined) { out.push('• ' + l.rota + ': sem preço atual'); continue; }
      const v = l.variacao_pct === null || l.variacao_pct === undefined ? 'sem base de 24h'
        : (l.variacao_pct > 0 ? '▲ ' : l.variacao_pct < 0 ? '▼ ' : '= ') + String(Math.abs(l.variacao_pct)).replace('.', ',') + '% em 24h';
      const desat = l.status_preco === 'desatualizado' ? ' · ⚠️ desatualizado' : '';
      out.push('• ' + (l.cor || '·') + ' ' + l.rota + ': *' + reais(l.preco_total) + '* ' + pp(l.preco_total) + ' · ' + v + desat);
      if (l.motivos && l.motivos.length) out.push('   ' + l.motivos.join(' · '));
    }
    if (extras && extras.length) { out.push(''); for (const e of extras) out.push(e); }
    return out.join('\n');
  }

  return { decidirImediato, textoAlerta, resumo07 };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AlertasV14;
