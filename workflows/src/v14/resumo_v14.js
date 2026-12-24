// v14/resumo_v14.js — o resumo v14 por rota (item 7), como função: o mesmo cálculo do 05_ranking_veredito do W2 v14,
// para o painel (W3) mostrar o mesmo texto. O teste v14/test_w3.js confere que os dois dão o mesmo resultado.
// Precisa de VereditoV14, AlertasV14 e LinkOferta colados antes. Sem require; nenhum número de regra aqui (tudo vem de cfg).
//   o: saída do 03_ler_ofertas_janela do W2 v14 (fim_utc, hoje, rotas, candidatas, confirmacoes, serie, variacao)
//   r: saída do 04_ler_referencias do W2 v14 (cota, falhas, horas, painel_segredo, painel_vence_em_dias)

const ResumoV14 = (function () {
  function montar(o, r, cfg) {
    const ctx = { agora: o.fim_utc, hoje: o.hoje };
    const reais = (v) => 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR');
    const ddmm = (d) => String(d).slice(0, 10).split('-').reverse().slice(0, 2).join('/');
    const FASE = 'fase de observação até';
    const ordem = Object.keys(cfg.rotas_retorno);
    const rotas = ordem.filter((x) => (o.rotas || []).indexOf(x) >= 0).concat((o.rotas || []).filter((x) => ordem.indexOf(x) < 0));
    const desat = {};
    for (const f of r.falhas || []) desat[f.fonte] = f;
    const separado = (x) => Number(x.bilhetes) === 2 || x.retorno_separado === true;
    const economia = (x) => (separado(x) && Number(x.unico_min) > 0 ? 1 - Number(x.preco_total) / Number(x.unico_min) : null);

    const linhas = [];
    const detalhe = [];
    for (const rota of rotas) {
      const est = VereditoV14.estatisticas((o.serie || []).filter((s) => s.rota === rota), o.hoje);
      const v24 = (o.variacao || {})[rota] || {};
      const variacao_pct = Number(v24.melhor_24h) > 0 && Number(v24.melhor_24h_antes) > 0
        ? Math.round(1000 * (Number(v24.melhor_24h) / Number(v24.melhor_24h_antes) - 1)) / 10 : null;
      const avaliadas = [];
      for (const c of (o.confirmacoes || []).filter((c) => c.rota === rota)) {
        const x = Object.assign({}, c, { perna: 'rt', valido: true, fonte: 'confirmacao', economia_vs_unico_pct: economia(c),
          confirmacao: { tipo: 'checkout', passageiros: c.passageiros, inclui_taxas: c.inclui_taxas, bagagem_23kg_pp: c.bagagem_23kg_pp } });
        avaliadas.push({ x, v: VereditoV14.avaliar(x, est, ctx, cfg), conf: true });
      }
      for (const c of (o.candidatas || []).filter((c) => c.rota === rota)) {
        const x = Object.assign({}, c, { economia_vs_unico_pct: economia(c), confirmacao: { tipo: c.confirmacao } });
        avaliadas.push({ x, v: VereditoV14.avaliar(x, est, ctx, cfg), conf: false });
      }
      const boas = avaliadas.filter((a) => !a.v.fora.length);
      const e = boas.find((a) => a.conf && !a.v.so_historico) || boas.find((a) => !a.v.so_historico) || boas[0] || null;
      if (!e) { linhas.push({ rota, preco_total: null }); detalhe.push({ rota, est, variacao_pct, escolhida: null }); continue; }
      const fonteDesat = desat[e.x.fonte] && desat[e.x.fonte].desatualizada === true;
      const quando = '📅 ' + ddmm(e.x.data_ida) + '→' + ddmm(e.x.data_volta) + ' (' + e.x.noites + ' noites)' + (e.conf ? ' · ✅ confirmado (' + e.x.onde + ')' : '');
      const motivos = [quando].concat(separado(e.x) ? ['⚠️ bilhetes separados: sem proteção se perder a conexão'] : [],
        (e.v.motivos || []).filter((m) => m.indexOf(FASE) !== 0));
      linhas.push({ rota, preco_total: Number(e.x.preco_total), cor: e.v.cor, motivos, variacao_pct,
        idade_horas: e.v.idade_horas, status_preco: e.v.so_historico || fonteDesat ? 'desatualizado' : 'atual',
        voo: e.conf ? e.x.onde || null : LinkOferta.voo(e.x), links: LinkOferta.links(e.x) });
      detalhe.push({ rota, est, variacao_pct, escolhida: { preco_total: Number(e.x.preco_total), fonte: e.x.fonte, confirmada: e.conf,
        data_ida: e.x.data_ida, data_volta: e.x.data_volta, veredito: e.v } });
    }

    const extras = [];
    if (VereditoV14.fase(o.hoje, cfg) === 'observacao') {
      extras.push('🔎 Fase de observação até ' + ddmm(cfg.fase_observacao_ate) + '/' + cfg.fase_observacao_ate.slice(0, 4) + ': no máximo 🟡, salvo preço confirmado de até ' + reais(cfg.observacao_excecao_total) + ' (' + reais(cfg.observacao_excecao_total / 2) + '/pp).');
    }
    extras.push('ℹ️ Preço de vitrine nunca vira 🟢: só a simulação de compra para 2, com taxas e mala de 23 kg.');
    if (linhas.some((l) => l.links && l.links.length)) extras.push(LinkOferta.AVISO);
    const NOME = { serpapi: 'Google Voos (SerpApi)', travelpayouts: 'Aviasales', bcb: 'Banco Central (PTAX)' };
    for (const c of r.cota || []) {
      if (c.travado === true) extras.push('⛔ Cota ' + (NOME[c.provedor] || c.provedor) + ' no teto (' + c.usadas + ' de ' + c.teto_interno_mes + '): parada até o mês virar.');
      else if (c.aviso_80 === true) extras.push('⚠️ Cota ' + (NOME[c.provedor] || c.provedor) + ': ' + c.usadas + ' de ' + c.teto_interno_mes + ' no mês.');
    }
    for (const f of Object.values(desat)) {
      if (f.desatualizada === true) extras.push('⚠️ Fonte ' + f.fonte + ' falhou ' + f.falhas_seguidas + ' coletas seguidas: os preços dela estão desatualizados.');
    }
    return { data: o.hoje, texto: LinkOferta.noTexto(AlertasV14.resumo07(linhas, extras), linhas), linhas, detalhe };
  }
  return { montar };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ResumoV14;
