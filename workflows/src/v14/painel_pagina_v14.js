// v14/painel_pagina_v14.js — a página do painel com as regras de 14/12/2026 (itens 1, 4, 5, 6, 9 e 10).
// Reaproveita a moldura do painel.js da v13 (cabeçalho, estilo, script que troca só o ?aba=) e troca:
//   - a navegação: 6 abas (entra "Mapa de calor");
//   - Resumo: o resumo v14 por rota (ResumoV14), a estatística por rota (mediana, P25, menor, dias) e o custo total
//     dos roteiros, editável na tela;
//   - Gráfico: o da v13 mais o preço nas âncoras em R$, € e US$ (PTAX do dia);
//   - Mapa de calor: saída × noites do range, com clique e filtro (PainelV14.mapaCalor);
//   - Saúde: a da v13 mais fontes (7 dias), cota por provedor e acessos ao painel;
//   - em toda aba: a faixa de aviso do link e o aviso de vencimento do token.
// Precisa de Painel, VereditoV14, AlertasV14, Roteiros, Cambio, PainelV14, LinkOferta e ResumoV14 colados antes. Sem require.
// O painel continua só leitura: a edição de custos e o filtro rodam só no navegador.

const PainelPaginaV14 = (function () {
  const ABAS = ['resumo', 'grafico', 'mapa', 'quando-comprar', 'fontes', 'saude'];
  const NOME = { resumo: 'Resumo', grafico: 'Gráfico', mapa: 'Mapa de calor', 'quando-comprar': 'Quando comprar', fontes: 'Fontes', saude: 'Saúde' };
  const FAIXA = 'Este endereço contém sua chave de acesso. Não encaminhe nem publique o link.';
  const ESTILO = 'a.abrir{display:inline-block;margin:4px 8px 4px 0;padding:8px 14px;border-radius:8px;background:#3A34D6;color:#fff;text-decoration:none;font-weight:600}' +
    '.detalhe{margin-top:10px}.detalhe .links{margin-top:6px}.detalhe small{display:block}';
  const esc = Painel.esc;
  const reais = (v) => (v === null || v === undefined || isNaN(Number(v)) ? '—' : 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR'));
  const moeda = (v, s) => (v === null || v === undefined ? '—' : s + ' ' + Math.round(Number(v)).toLocaleString('pt-BR'));
  const ddmm = (d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7);

  function aba(valor) {
    const v = String(valor || '').trim().toLowerCase();
    return ABAS.indexOf(v) >= 0 ? v : 'resumo';
  }

  function nav(atual) {
    return '<nav>' + ABAS.map((a) => '<a href="?aba=' + a + '" data-aba="' + a + '"' + (a === atual ? ' class="ativa"' : '') + '>' + esc(NOME[a]) + '</a>').join('') + '</nav>';
  }

  // Miolo de uma aba da v13 (tudo dentro de <main>), com a seção "Idade do dado por rota" no fim.
  function mioloV13(abaV13, d, cfg, agora) {
    const html = Painel.pagina(abaV13, d, cfg, agora, { texto: '' }).html;
    return html.slice(html.indexOf('<main>') + 6, html.lastIndexOf('</main>'));
  }
  // Só a seção da idade do dado (a última do miolo da v13).
  function idade(d, cfg, agora) {
    const m = mioloV13('fontes', { dias_historico: 0, ultima_por_rota: d.ultima_por_rota }, cfg, agora);
    return m.slice(m.lastIndexOf('<section>'));
  }
  function trocarMoldura(html, atual, corpo) {
    return html.replace('</style>', () => ESTILO + '</style>').replace(/<nav>[\s\S]*?<\/nav>/, () => nav(atual)).replace(/<main>[\s\S]*<\/main>/, () => '<main>' + corpo + '</main>');
  }

  // O texto do resumo em HTML: negrito, e cada "🔗 nome: endereço" vira um botão. O endereço já saiu do LinkOferta.
  function textoComLinks(t) {
    return esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>')
      .replace(/🔗 ([^:\n]+): (https:\/\/[^\s<]+)/g, '<a class="abrir" href="$2" rel="noreferrer noopener" target="_blank">$1</a>');
  }

  function abaResumo(d, cfg) {
    const r = ResumoV14.montar(d, d, cfg);
    // A mesma conta do veredito (série das âncoras até o dia anterior); o "menor já visto" vem de v_estatisticas_rota.
    const visto = {};
    for (const e of d.estatisticas || []) visto[e.rota] = e.menor_ja_visto;
    const est = r.detalhe.map((x) => ({ rota: x.rota, mediana: x.est.mediana, p25: x.est.p25, menor_ja_visto: visto[x.rota] === undefined ? null : visto[x.rota],
      dias_historico_valido: x.est.dias_historico_valido }));
    const desat = {};
    for (const l of r.linhas) if (l.status_preco === 'desatualizado') desat[l.rota] = 'desatualizado';
    const novas = {};
    for (const a of d.promovidas || []) novas[a.rota] = ddmm(a.desde);
    const melhor = {};
    for (const l of r.linhas) if (l.preco_total !== null && l.preco_total !== undefined) melhor[l.rota] = l.preco_total;
    const eur = d.eur_brl === null || d.eur_brl === undefined ? null : Number(d.eur_brl);
    const roteiros = Roteiros.comparar(melhor, d.custos || [], eur, cfg.rotas_retorno);
    return '<section><h2>Melhor por rota agora (datas âncora)</h2><div class="whats">' + textoComLinks(r.texto) + '</div></section>' +
      '<section><h2>Estatística por rota (só âncoras, sem o dia de hoje)</h2><p class="nota">🟢 só com preço confirmado na tela de pagamento, até ' + esc(reais(cfg.teto_total)) +
      ', no P25 ou abaixo e com ' + cfg.dias_minimos_historico + ' dias de histórico. 🔴 acima do teto ou da mediana.</p>' + PainelV14.tabelaEstatisticas(est, desat, novas) + '</section>' +
      '<section><h2>Custo total de cada roteiro</h2><p class="nota">O veredito e o teto valem só para a passagem. Trens e deslocamento entram ao lado, para decidir.</p>' +
      (roteiros.length ? PainelV14.custosRoteiros(roteiros, eur) : '<p class="vazio">Sem preço atual nas âncoras.</p>') + '</section>';
  }

  function abaGrafico(d, cfg, agora) {
    const pontos = d.serie_ancoras || [];
    const rotas = Object.keys(cfg.rotas_retorno);
    const cores = ['#3A34D6', '#12786B', '#D9822B', '#DC2626'];
    const series = rotas.map((r, i) => ({ nome: r, cor: cores[i % cores.length],
      pontos: pontos.filter((p) => p.rota === r).map((p) => ({ dia: p.dia, preco: Number(p.preco) })) }));
    let tab = '<table><tr><th>Dia</th><th>Rota</th><th>R$</th><th>€</th><th>US$</th></tr>';
    const ult = pontos.slice().sort((a, b) => (a.dia < b.dia ? 1 : -1)).slice(0, 4 * 7);
    for (const p of ult) {
      const ponto = { dia: p.dia, preco_total: p.preco, usd_brl: p.usd_brl, eur_brl: p.eur_brl, cambio_status: p.cambio_status };
      const e = Cambio.serie([ponto], 'EUR')[0], u = Cambio.serie([ponto], 'USD')[0];
      tab += '<tr><td>' + esc(ddmm(p.dia)) + '</td><td>' + esc(p.rota) + '</td><td>' + esc(reais(p.preco)) + '</td><td>' + esc(e.valor === null ? e.sinal : moeda(e.valor, '€')) +
        '</td><td>' + esc(u.valor === null ? u.sinal : moeda(u.valor, 'US$')) + '</td></tr>';
    }
    tab += '</table>';
    return '<section><h2>Preço nas datas âncora: R$, € e US$</h2><p class="nota">Menor preço do dia por rota, só nas âncoras (a base do veredito). As fontes cobram em reais; € e US$ são o mesmo preço pela PTAX do dia (Banco Central). Se o € fica parado e o R$ sobe, mudou o câmbio, não a tarifa.</p>' +
      Painel.svgLinhas(series, cfg.teto_total) + tab + '</section>' + mioloV13('grafico', d, cfg, agora);
  }

  function abaMapa(d) {
    const L = d.range || { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 11 };
    const cel = (d.mapa || []).map((c) => Object.assign({}, c, { data_ida: String(c.data_ida).slice(0, 10), voo: LinkOferta.voo(c), links: LinkOferta.links(c) }));
    return '<section><h2>Mapa de calor: saída × noites (últimos 7 dias)</h2><p class="nota">Menor preço válido de cada combinação. Contorno escuro = data âncora (só elas entram no veredito). Verde é mais barato, vermelho mais caro. O filtro só estreita dentro do range. Toque numa célula para ver o detalhe e abrir a passagem.</p>' +
      PainelV14.mapaCalor(cel, L) + '</section>';
  }

  function abaSaude(d, cfg, agora) {
    return '<section><h2>Fontes, cotas e acessos</h2>' + PainelV14.saudeFontes(d.saude_fontes || [], d.falhas || [], d.cota_fontes || [], d.acessos || []) + '</section>' +
      mioloV13('saude', d, cfg, agora);
  }

  // abaAtual: de aba(); d: a linha do 04 da aba; extra: { aviso_vencimento }
  function pagina(abaAtual, d, cfg, agora, extra) {
    const a = aba(abaAtual);
    const dd = d || {};
    const avisos = '<section class="aviso"><b>🔒 ' + esc(FAIXA) + '</b>' + (extra && extra.aviso_vencimento ? '<br>🔑 ' + esc(extra.aviso_vencimento) : '') + '</section>';
    let corpo;
    if (a === 'resumo') corpo = abaResumo(dd, cfg) + idade(dd, cfg, agora);
    else if (a === 'grafico') corpo = abaGrafico(dd, cfg, agora);
    else if (a === 'mapa') corpo = abaMapa(dd) + idade(dd, cfg, agora);
    else if (a === 'saude') corpo = abaSaude(dd, cfg, agora);
    else corpo = mioloV13(a, dd, cfg, agora);
    const base = Painel.pagina('fontes', { dias_historico: 0 }, cfg, agora, {}).html;
    return { status: 200, html: trocarMoldura(base, a, avisos + corpo) };
  }

  function paginaErro(abaAtual, agora) {
    const e = Painel.paginaErro('resumo', agora);
    return { status: e.status, html: e.html.replace(/<nav>[\s\S]*?<\/nav>/, () => nav(aba(abaAtual))) };
  }

  return { ABAS, FAIXA, aba, pagina, paginaErro };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PainelPaginaV14;
