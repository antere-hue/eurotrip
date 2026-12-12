// ranking_resumo.js — o miolo do 05_ranking_veredito (W2): das linhas que o banco devolveu para a janela, monta o
// Top 5 com o veredito, o "Melhor por rota", o status e as decisões de 7.4 ("nada mudou", vazio, coletor parado).
// Usa Veredito (veredito.js), DoisBilhetes (dois_bilhetes.js), Mensagem (mensagem.js) e Resumo (resumo.js), colados
// antes deste módulo no Code node. No Node (runner), o test.js publica os quatro como globais.
//
// Decisão 46 (09/12/2026): duas opções de roteiro. A GRU⇄FCO serve às duas; as voltas pelo Sul (NAP, BRI, BDS) só à
// opção 1. Isso é descrição do roteiro, não número de regra: por isso fica aqui, e não no config.js.

const RankingResumo = (function () {
  const OPCAO = { 'GRU⇄FCO': 'opções 1 e 2' };
  const rotuloRota = (rota) => rota + ' (' + (OPCAO[rota] || 'opção 1') + ')';
  const combinacao = (o) => [o.rota, o.data_ida, o.data_volta, o.bilhetes].join('|');
  const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));

  function precisa() {
    const faltando = [];
    if (typeof Veredito === 'undefined') faltando.push('Veredito');
    if (typeof DoisBilhetes === 'undefined') faltando.push('DoisBilhetes');
    if (typeof Mensagem === 'undefined') faltando.push('Mensagem');
    if (typeof Resumo === 'undefined') faltando.push('Resumo');
    if (faltando.length) throw new Error('ranking_resumo.js: ' + faltando.join(', ') + ' não foi colado antes');
  }

  // Idade do dado (7.2): do momento da coleta ao horário do resumo.
  function idade(criado, fim) {
    const min = Math.max(0, Math.round((Date.parse(fim) - Date.parse(criado)) / 60000));
    return min < 60 ? 'há ' + min + ' min' : 'há ' + Math.round(min / 60) + 'h';
  }

  // A melhor linha de cada combinação (rota, ida, volta, bilhetes): a mais barata; no empate, a confirmada.
  function melhoresPorCombinacao(ofertas) {
    const m = {};
    for (const o of ofertas || []) {
      if (o.valido === false || (o.perna || 'rt') !== 'rt') continue;
      const k = combinacao(o);
      const a = m[k];
      if (!a || Number(o.preco_total) < Number(a.preco_total) ||
          (Number(o.preco_total) === Number(a.preco_total) && o.confirmada === true && a.confirmada !== true)) m[k] = o;
    }
    return Object.keys(m).map((k) => m[k]);
  }

  // ctx: { refs: { 'rota|noites|bilhetes': {min_hist_anterior, media_7d} }, historico: { rota: dias } }
  function avaliar(ofertas, ctx, cfg) {
    const unicos = (ofertas || []).filter((o) => o.valido !== false && Number(o.bilhetes) === 1 && (o.perna || 'rt') === 'rt');
    return melhoresPorCombinacao(ofertas).map((o) => {
      const r = ctx.refs[o.rota + '|' + o.noites + '|' + o.bilhetes] || {};
      let comparacao = null;
      if (Number(o.bilhetes) === 2) {
        const c = DoisBilhetes.melhorUnicoDoPeriodo(o, unicos);
        comparacao = c ? { preco_unico: Number(c.oferta.preco_total), rota_unico: c.rota } : {};
      }
      const ref = {
        min_hist_anterior: num(r.min_hist_anterior), media_7d: num(r.media_7d),
        dias_de_historico: Number(ctx.historico[o.rota] || 0),
        tem_comparacao_bilhete_unico: !!(comparacao && comparacao.preco_unico !== undefined),
      };
      return { oferta: o, av: Veredito.avaliar(o, ref, cfg), ref, comparacao };
    });
  }

  // O mesmo corte do Mensagem.montar: elegíveis, do mais barato, até cfg.top_n.
  function top(itens, cfg) {
    return itens.filter((x) => x.av.elegivel).sort((a, b) => Number(a.oferta.preco_total) - Number(b.oferta.preco_total)).slice(0, cfg.top_n);
  }
  const resumoTop = (t) => t.map((x) => ({ rota: x.oferta.rota, data_ida: x.oferta.data_ida, data_volta: x.oferta.data_volta,
    bilhetes: x.oferta.bilhetes, preco_total: x.oferta.preco_total, forte_candidato: x.av.forte_candidato }));

  function variacao(o, anteriores) {
    const a = anteriores[combinacao(o)];
    if (!a) return null;
    const d = Math.round(Number(o.preco_total) - Number(a.preco_total));
    if (d === 0) return 'igual à janela anterior';
    return (d < 0 ? '↓ ' : '↑ ') + Mensagem.reais(Math.abs(d)) + ' vs janela anterior';
  }

  // dados (do 02, 03 e 04):
  //   janela: Resumo.janela(...); fim_utc: ISO do fim da janela
  //   ofertas / ofertas_anteriores: linhas rt da janela e da janela anterior (válidas e inválidas)
  //   ofertas_48h: as linhas rt válidas mais baratas de cada rota nas 48h até o fim da janela (Melhor por rota)
  //   buscas: { ok, sem_tarifa, erro }; total_ofertas: ofertas válidas de qualquer perna na janela
  //   referencias: [{ rota, noites, bilhetes, min_hist_anterior, media_7d }] (até o dia do resumo, sem ele)
  //   historico: { rota: dias }; tipico: { rota: { tipico_min, tipico_max } }
  //   horas: { horas_com_busca, horas_esperadas, ultima_busca }; cota_usadas; link_painel (ou null)
  function montar(dados, cfg) {
    precisa();
    const j = dados.janela;
    const refs = {};
    const minRota = {};
    for (const r of dados.referencias || []) {
      refs[r.rota + '|' + r.noites + '|' + r.bilhetes] = r;
      const m = num(r.min_hist_anterior);
      if (m !== null && (minRota[r.rota] === undefined || m < minRota[r.rota])) minRota[r.rota] = m;
    }
    const ctx = { refs, historico: dados.historico || {} };

    const itens = avaliar(dados.ofertas, ctx, cfg);
    const anteriores = {};
    for (const o of melhoresPorCombinacao(dados.ofertas_anteriores)) anteriores[combinacao(o)] = o;
    for (const x of itens) {
      x.idade = idade(x.oferta.criado_em, dados.fim_utc);
      x.variacao = variacao(x.oferta, anteriores);
    }
    const atual = top(itens, cfg);
    const antes = top(avaliar(dados.ofertas_anteriores, ctx, cfg), cfg);

    // 7.2 (passo 8): "Melhor por rota" usa o último valor conhecido, com a idade, e não só a janela. Os calendários de
    // volta rodam às 3h e às 4h; só com a janela, às 12h e às 19h as rotas com volta pelo Sul cairiam sempre em "sem
    // oferta". Por isso: a melhor oferta válida das últimas 48h (ofertas_48h, do 03) junto com as da janela. No empate
    // de preço, a mais nova.
    const recentes = avaliar((dados.ofertas_48h || []).concat(dados.ofertas || []), ctx, cfg);
    for (const x of recentes) x.idade = idade(x.oferta.criado_em, dados.fim_utc);
    const melhor_por_rota = [];
    const semOferta = [];
    for (const rota of cfg.rotas) {
      const b = recentes.filter((x) => x.av.elegivel && x.oferta.rota === rota)
        .sort((a, c) => Number(a.oferta.preco_total) - Number(c.oferta.preco_total) ||
          Date.parse(c.oferta.criado_em) - Date.parse(a.oferta.criado_em))[0];
      if (!b) { semOferta.push(rotuloRota(rota)); continue; }
      const t = (dados.tipico || {})[rota] || {};
      const min = minRota[rota] === undefined ? null : minRota[rota];
      melhor_por_rota.push({
        rota: rotuloRota(rota), preco_total: b.oferta.preco_total, data_ida: b.oferta.data_ida,
        novo_minimo: min !== null && Number(b.oferta.preco_total) < min, min_hist_anterior: min,
        tipico_min: num(t.tipico_min), tipico_max: num(t.tipico_max), idade: b.idade,
      });
    }

    const bu = dados.buscas || {};
    const ok = Number(bu.ok || 0);
    const invalidas = {};
    for (const o of dados.ofertas || []) if (o.valido === false) invalidas[o.motivo_invalido || 'sem motivo'] = (invalidas[o.motivo_invalido || 'sem motivo'] || 0) + 1;
    const nInv = Object.keys(invalidas).reduce((s, k) => s + invalidas[k], 0);
    const avisos = [];
    if (nInv) avisos.push('⚠️ ' + nInv + ' oferta(s) inválida(s) na janela, fora do ranking (' + Object.keys(invalidas).map((k) => k + ': ' + invalidas[k]).join(', ') + ')');
    if (semOferta.length) avisos.push('⚠️ sem oferta válida nas últimas 48h: ' + semOferta.join(', '));
    const h = dados.horas || {};
    const usadas = Number(dados.cota_usadas || 0);
    const status = {
      janela: 'janela: ' + ok + ' buscas ok · ' + Number(bu.sem_tarifa || 0) + ' sem tarifa · ' + Number(bu.erro || 0) + ' com erro',
      horas_com_busca: Number(h.horas_com_busca || 0), horas_esperadas: Number(h.horas_esperadas || 24),
      cota_usadas: usadas, cota_pct: String(Math.round((1000 * usadas) / cfg.cota_limite_mes) / 10).replace('.', ','), avisos,
    };

    const texto = Mensagem.montar({ quando: j.quando, periodo: j.periodo, janela: j.rotulo, itens, melhor_por_rota, status,
      link_painel: dados.link_painel || null }, cfg);
    const coletor_parado = Resumo.coletorParado(status, j.hora, cfg);
    return {
      data: j.data, hora: j.hora, quando: j.quando,
      texto,
      linha_curta: Mensagem.linhaCurta(j.quando),
      nada_mudou: Resumo.nadaMudou(resumoTop(antes), resumoTop(atual)),
      top: resumoTop(atual),
      buscas_ok: ok,
      total_ofertas: Number(dados.total_ofertas || 0),
      aviso_vazio: '✈️ Monitor Itália · ' + j.quando + ': nenhuma oferta em nenhuma fonte na janela ' + j.rotulo + ' (' + ok + ' buscas ok). O resumo não saiu.',
      coletor_parado,
      aviso_coletor: coletor_parado
        ? '⚠️ Monitor Itália · coletor: ' + status.horas_com_busca + ' de ' + status.horas_esperadas + ' horas com busca nas últimas 24h (menos da metade).' +
          (h.ultima_busca ? ' Última busca: ' + h.ultima_busca + '.' : ' Nenhuma busca no período.')
        : null,
    };
  }

  return { montar, rotuloRota, idade, melhoresPorCombinacao };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = RankingResumo;
