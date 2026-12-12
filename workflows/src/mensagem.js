// mensagem.js — monta o texto dos 3 resumos no formato da seção 7.2 e a linha curta de "nada mudou" (7.4).
// Fica fora do veredito.js porque só o W2 monta resumo; recebe as avaliações já prontas (Veredito.avaliar).
// Regras de 7.2 que este módulo garante: até cfg.top_n opções sem repetir; link só em oferta confirmada;
// "bilhetes separados" sempre explícito e sempre com a comparação contra bilhete único; idade do dado em toda linha;
// faixa típica some quando o campo não veio; forte candidato no bloco do topo E na posição dele no Top, sem contar
// duas vezes.

const Mensagem = (function () {
  function reais(v) {
    if (v === null || v === undefined || v === '') return '—';
    const n = Math.round(Number(v));
    return 'R$ ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  const ddmm = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '—');
  function duracao(min) {
    if (min === null || min === undefined) return 'duração —';
    const h = Math.floor(Number(min) / 60);
    const m = Number(min) % 60;
    return h + 'h' + String(m).padStart(2, '0');
  }
  function escalas(o) {
    if (o.escalas === null || o.escalas === undefined) return 'escalas —';
    if (Number(o.escalas) === 0) return 'direto';
    const via = o.via && o.via.length ? ' (' + o.via.join(', ') + ')' : '';
    return o.escalas + (Number(o.escalas) === 1 ? ' escala' : ' escalas') + via;
  }
  const cias = (o) => (o.cias && o.cias.length ? o.cias.join(', ') : 'cia —');
  // Passo 8: oferta não confirmada por busca detalhada. Do calendário, só há preço: no lugar de "cia — · escalas — ·
  // duração —", diz isso. Com detalhes (Aviasales), mostra os detalhes e avisa que falta confirmar.
  const semDetalhe = (o) => !(o.cias && o.cias.length) && (o.escalas === null || o.escalas === undefined) &&
    (o.duracao_min === null || o.duracao_min === undefined);
  function detalhes(o) {
    if (o.confirmada !== true && semDetalhe(o)) return 'só preço (calendário), a confirmar';
    return cias(o) + ' · ' + escalas(o) + ' · ' + duracao(o.duracao_min) + (o.confirmada === true ? '' : ' · a confirmar');
  }
  const bilhetes = (o) => (Number(o.bilhetes) === 2 ? 'bilhetes separados' : '1 bilhete');
  function bagagem(o) {
    if (o.bagagem_despachada === 'incluida') return 'bagagem despachada incluída';
    return 'bagagem não confirmada';
  }
  function faixa(o) {
    return o.tipico_min != null && o.tipico_max != null ? reais(o.tipico_min) + '–' + reais(o.tipico_max) : null;
  }
  function comparacao(item) {
    if (Number(item.oferta.bilhetes) !== 2) return '';
    const c = item.comparacao || {};
    const u = c.preco_unico;
    if (u === null || u === undefined) return ' · sem bilhete único para comparar';
    // 7.2 (v10): quando a comparação veio do fallback de 5.6, a mensagem diz a rota dela.
    const rota = c.rota_unico && c.rota_unico !== item.oferta.rota ? c.rota_unico + ' ' : '';
    const dif = Number(u) - Number(item.oferta.preco_total);
    return ' · vs 1 bilhete ' + rota + reais(u) + (dif >= 0 ? ' (economia ' + reais(dif) + ')' : ' (' + reais(-dif) + ' a mais)');
  }
  function links(o) {
    if (o.confirmada !== true) return [];
    return [o.link, Number(o.bilhetes) === 2 ? o.link_volta : null].filter(Boolean);
  }
  const chave = (o) => [o.rota, o.data_ida, o.data_volta, o.bilhetes, Number(o.preco_total)].join('|');
  const TEXTO_COR = { '🟢': 'abaixo do histórico', '🟡': 'dentro do normal', '🔴': 'caro' };

  function linhaVeredito(item) {
    if (!item) return 'Sem ofertas válidas na janela.';
    const r = item.av.rotulos && item.av.rotulos.length ? item.av.rotulos.join(' · ') : TEXTO_COR[item.av.cor];
    return item.av.cor + ' ' + r + ' · melhor: ' + reais(item.oferta.preco_total) + ' (' + item.oferta.rota + ')';
  }

  function blocoForte(item, cfg) {
    const o = item.oferta;
    const dias = item.ref ? item.ref.dias_de_historico : '?';
    const f = faixa(o);
    return [
      '⭐ *FORTE CANDIDATO* (histórico insuficiente: ' + dias + ' de ' + cfg.dias_minimos_historico + ' dias)',
      '*' + reais(o.preco_total) + '* (' + reais(o.preco_pp) + '/pp) · ' + o.rota + ' · ' + bilhetes(o) + comparacao(item),
      '📅 ' + ddmm(o.data_ida) + ' → ' + ddmm(o.data_volta) + ' · ' + o.noites + ' noites · ' + detalhes(o),
      '🧳 ' + bagagem(o) + ' · Google: abaixo da faixa típica' + (f ? ' (' + f + ')' : ''),
    ].concat(links(o)).join('\n');
  }

  function linhaTop(i, item) {
    const o = item.oferta;
    const r = item.ref || {};
    const marca = item.av.forte_candidato ? ' ⭐' : '';
    const linhas = [
      i + '. ' + item.av.cor + marca + ' *' + reais(o.preco_total) + '* (' + reais(o.preco_pp) + '/pp) · ' + o.rota + ' · ' + bilhetes(o) + comparacao(item),
      '   📅 ' + ddmm(o.data_ida) + ' → ' + ddmm(o.data_volta) + ' · ' + o.noites + ' noites · ' + detalhes(o),
      '   ' + bagagem(o) + (item.variacao ? ' · ' + item.variacao : '') + ' · mín. anterior ' + reais(r.min_hist_anterior) +
        ' · média 7d ' + reais(r.media_7d) + ' · ' + (item.idade || 'idade —'),
    ];
    if (item.av.rotulos && item.av.rotulos.length) linhas.push('   ' + item.av.rotulos.join(' · '));
    for (const l of links(o)) linhas.push('   ' + l);
    return linhas.join('\n');
  }

  function linhaRota(m) {
    const f = m.tipico_min != null && m.tipico_max != null ? ' · típico Google ' + reais(m.tipico_min) + '–' + reais(m.tipico_max) : '';
    const hist = m.novo_minimo ? ' · 🔥 novo mínimo' : (m.min_hist_anterior != null ? ' · mín. anterior ' + reais(m.min_hist_anterior) : '');
    return '• ' + m.rota + ': *' + reais(m.preco_total) + '* (' + ddmm(m.data_ida) + ')' + hist + f + ' · ' + (m.idade || 'idade —');
  }

  // d: { quando, periodo, janela, itens: [{ oferta, av, ref, idade, variacao, comparacao }], melhor_por_rota: [...],
  //      status: { janela, horas_com_busca, horas_esperadas, cota_usadas, cota_pct, avisos: [] }, link_painel }
  function montar(d, cfg) {
    const elegiveis = (d.itens || []).filter((x) => x.av && x.av.elegivel);
    const vistos = {};
    const top = elegiveis.slice().sort((a, b) => Number(a.oferta.preco_total) - Number(b.oferta.preco_total))
      .filter((x) => (vistos[chave(x.oferta)] ? false : (vistos[chave(x.oferta)] = true))).slice(0, cfg.top_n);
    const fortes = top.filter((x) => x.av.forte_candidato);
    const s = d.status || {};
    const partes = [
      '✈️ *Monitor Itália · Out/2027*',
      '🕗 ' + d.quando + ' · ' + d.periodo + ' (' + d.janela + ')',
      '',
      linhaVeredito(top[0]),
    ];
    for (const f of fortes) partes.push('', blocoForte(f, cfg));
    partes.push('', '*Top ' + top.length + '* (total para 2 · ida e volta)');
    top.forEach((x, i) => partes.push(linhaTop(i + 1, x)));
    if (d.melhor_por_rota && d.melhor_por_rota.length) {
      partes.push('', '*Melhor por rota*');
      for (const m of d.melhor_por_rota) partes.push(linhaRota(m));
    }
    partes.push('', '*Status*',
      s.janela + ' · coletor: ' + s.horas_com_busca + ' de ' + s.horas_esperadas + ' horas com busca · cota SerpApi ' +
      s.cota_usadas + '/' + cfg.cota_limite_mes + ' (' + s.cota_pct + '%)');
    for (const a of s.avisos || []) partes.push(a);
    if (d.link_painel) partes.push('', '📊 ' + d.link_painel + '  ⚠️ não compartilhe');
    return partes.join('\n');
  }

  function linhaCurta(quando) {
    return '✈️ Monitor Itália · ' + quando + ': nada mudou desde o resumo anterior.';
  }

  // 7.3: o alerta imediato do W1. item: { oferta, av, ref, comparacao }. Forte candidato usa o mesmo bloco do resumo;
  // 🟢 novo mínimo mostra o mínimo anterior que foi batido.
  function alerta(item, cfg) {
    const o = item.oferta;
    const cab = '🚨 *Alerta de preço · Monitor Itália Out/2027*';
    if (item.av.forte_candidato) return [cab, '', blocoForte(item, cfg)].join('\n');
    const r = item.ref || {};
    return [
      cab, '',
      '🟢 🔥 *novo mínimo* · *' + reais(o.preco_total) + '* (' + reais(o.preco_pp) + '/pp) · ' + o.rota + ' · ' + bilhetes(o) + comparacao(item),
      '📅 ' + ddmm(o.data_ida) + ' → ' + ddmm(o.data_volta) + ' · ' + o.noites + ' noites · ' + detalhes(o),
      '🧳 ' + bagagem(o) + ' · mín. anterior ' + reais(r.min_hist_anterior) + ' · média 7d ' + reais(r.media_7d),
    ].concat(links(o)).join('\n');
  }

  // 5.1 e 7.4: o aviso de cota, para quem tem recebe_operacional. tipo: 'aviso_80' | 'trava'. e: Cota.estado.
  function avisoCota(tipo, e, cfg) {
    const fonte = e.fonte === 'account_api' ? 'conta da SerpApi' : 'contagem própria (a Account API não respondeu)';
    const numeros = e.fonte === 'account_api'
      ? e.restantes + ' buscas restantes de ' + cfg.cota_limite_mes + (e.renova_em ? ', renova em ' + ddmm(e.renova_em) + '/' + e.renova_em.slice(0, 4) : '')
      : e.usadas + ' de ' + cfg.cota_limite_mes + ' buscas usadas no mês';
    const o_que = tipo === 'trava'
      ? '⛔ *Cota SerpApi na trava*: a coleta SerpApi parou; o Aviasales continua.'
      : '⚠️ *Cota SerpApi em 80%*.';
    return [o_que, numeros + ' · fonte: ' + fonte + '.'].join('\n');
  }

  return { montar, linhaCurta, reais, alerta, avisoCota };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Mensagem;
