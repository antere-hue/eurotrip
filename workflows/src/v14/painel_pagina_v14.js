// v14/painel_pagina_v14.js — a página do painel com as regras de 14/12/2026 (itens 1, 4, 5, 6, 9 e 10) e a duração
// flexível (seção 13). Reaproveita a moldura do painel.js da v13 (cabeçalho, estilo, script que troca só o ?aba=) e troca:
//   - a navegação: 8 abas (entram "Roteiro" e "Roteiro norte") e o link da página de hotéis;
//   - no topo de toda aba: a barra do período, a faixa de aviso do link e o aviso de vencimento do token;
//   - Resumo: o resumo v14 por rota (ResumoV14), a melhor de qualquer duração, a estatística da duração principal e o
//     custo total dos roteiros, editável na tela;
//   - Gráfico: preço nas âncoras em R$, € e US$, ou uma linha por duração; calendário e confirmadas da duração principal;
//   - Mapa de calor: saída × duração do período escolhido, que pode ser maior que o salvo;
//   - Roteiro: mapa das paradas e dia a dia com datas, para a saída e a duração escolhidas;
//   - Roteiro norte: rascunho para mexer em cidades, trajetos e voo, só na tela (RoteiroNorte, seção 16);
//   - Quando comprar: a meta, o dia da semana e a hora, só com preço lido na hora (QuandoComprar, seção 15);
//   - Saúde: a da v13 mais fontes (7 dias), cota por provedor, última coleta por duração e acessos ao painel.
// Precisa de Painel, Periodo, QuandoComprar, RoteiroNorte, VereditoV14, AlertasV14, Roteiros, RoteiroDias, Cambio, PainelV14, LinkOferta e ResumoV14
// colados antes. Sem require. O painel continua só leitura.

const PainelPaginaV14 = (function () {
  const ABAS = ['resumo', 'grafico', 'mapa', 'roteiro', 'norte', 'quando-comprar', 'fontes', 'saude'];
  const NOME = { resumo: 'Resumo', grafico: 'Gráfico', mapa: 'Mapa de calor', roteiro: 'Roteiro', norte: 'Roteiro norte', 'quando-comprar': 'Quando comprar', fontes: 'Fontes', saude: 'Saúde' };
  const FAIXA = 'Este endereço contém sua chave de acesso. Não encaminhe nem publique o link.';
  const ESTILO = 'a.abrir{display:inline-block;margin:4px 8px 4px 0;padding:8px 14px;border-radius:8px;background:#3A34D6;color:#fff;text-decoration:none;font-weight:600}' +
    'a.abrir.claro{background:#fff;color:#3A34D6;border:1px solid #3A34D6;padding:7px 13px}.rolar{overflow-x:auto}.cel{cursor:pointer}.cel:focus{outline:2px solid #3A34D6}' +
    '.periodo form{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}.periodo input{font:inherit;padding:5px;border:1px solid #bbb;border-radius:6px}.periodo input[type=number]{width:58px}' +
    '.periodo button{font:inherit;padding:7px 14px;border:0;border-radius:8px;background:#3A34D6;color:#fff;font-weight:600}.periodo p{margin:6px 0 0}' +
    '.opcoes{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.opcoes a,.opcoes b{padding:6px 12px;border-radius:16px;border:1px solid #3A34D6;color:#3A34D6;text-decoration:none;font-weight:400}.opcoes b{background:#3A34D6;color:#fff}' +
    '#mapa-roteiro{border-radius:8px}ol.paradas{padding-left:20px}ol.paradas li{margin:4px 0}.grade2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;align-items:start}' +
    '.detalhe{margin-top:10px}.detalhe .links{margin-top:6px}.detalhe small{display:block}';
  const esc = Painel.esc;
  const reais = (v) => (v === null || v === undefined || isNaN(Number(v)) ? '—' : 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR'));
  const moeda = (v, s) => (v === null || v === undefined ? '—' : s + ' ' + Math.round(Number(v)).toLocaleString('pt-BR'));
  const ddmm = (d) => String(d).slice(8, 10) + '/' + String(d).slice(5, 7);

  const quando = (iso) => { if (!iso) return '—'; const t = new Date(Date.parse(iso) - 3 * 3600000).toISOString(); return ddmm(t) + ' ' + t.slice(11, 16); };

  function aba(valor) {
    const v = String(valor || '').trim().toLowerCase();
    return ABAS.indexOf(v) >= 0 ? v : 'resumo';
  }

  function nav(atual) {
    return '<nav>' + ABAS.map((a) => '<a href="?aba=' + a + '" data-aba="' + a + '"' + (a === atual ? ' class="ativa"' : '') + '>' + esc(NOME[a]) + '</a>').join('') + '<a href="#" id="hoteis">Hotéis</a></nav>';
  }

  // Outra página, mesmo host: troca só o caminho e leva o token e o período que já estão no endereço. Na fase de
  // captura, para o script da navegação (que trata todo link do menu como aba) não ver o clique.
  const scriptHoteis = (cfg) => '<script>document.addEventListener("click",function(e){if(e.target.id!=="hoteis")return;e.preventDefault();e.stopPropagation();var u=new URL(location.href);u.pathname=' + JSON.stringify(cfg.caminho_hoteis) + ';u.searchParams.delete("aba");location.href=u.toString();},true);</script>';

  // Botões de escolha que trocam um parâmetro do endereço.
  const opcoes = (atual, lista) => '<div class="opcoes">' + lista.map((o) => (o.valor === atual ? '<b>' + esc(o.nome) + '</b>' : PainelV14.irPara(o.ir, o.nome))).join('') + '</div>';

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

  function abaResumo(d, cfg, v) {
    const P = v.periodo;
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
    const roteiros = Roteiros.comparar(melhor, d.custos || [], eur, RoteiroDias.rotasDaOpcao(1, P.dias_principal, cfg), RoteiroDias.rotasDaOpcao(3, P.dias_principal, cfg));
    const o = r.melhor_outra;
    const outra = o
      ? '<p><b>' + esc(reais(o.preco_total)) + ' (' + esc(reais(o.preco_total / 2)) + '/pp)</b> com <b>' + esc(Periodo.duracao(Number(o.noites))) + '</b><br>' + esc(ddmm(o.data_ida) + ' → ' + ddmm(o.data_volta) + ' · ' + o.rota + ' · ' +
        (LinkOferta.voo(o) || 'companhia não informada pela fonte') + ' · ' + (o.confirmacao === 'checkout' ? 'confirmado' : 'a confirmar') + (o.idade_dias >= 1 ? ' · visto há ' + o.idade_dias + (o.idade_dias === 1 ? ' dia' : ' dias') : '')) + '</p>' +
        LinkOferta.links(o).map((k) => '<a class="abrir" href="' + esc(k.url) + '" rel="noreferrer noopener" target="_blank">' + esc(k.nome) + '</a>').join('') +
        '<p>' + PainelV14.irPara({ dias: Number(o.noites) }, 'Ver o painel com ' + o.noites + ' dias como principal') + '</p>'
      : '<p>Nenhuma outra duração do período custa menos que a melhor de ' + esc(P.dias_principal) + ' dias.</p>';
    return '<section><h2>Melhor por rota agora, com ' + esc(Periodo.duracao(P.dias_principal)) + '</h2><p class="nota">Saídas de referência: primeira, meio e última do período.</p><div class="whats">' + textoComLinks(r.texto) + '</div></section>' +
      '<section><h2>Melhor de qualquer duração (' + esc(Periodo.faixa(P)) + ')</h2>' + outra + '<p class="nota">É informação, não veredito: a regra 🟢🟡🔴 usa só a duração principal. Preços dos últimos 7 dias.</p></section>' +
      '<section><h2>Estatística por rota (' + esc(P.dias_principal) + ' dias, sem o dia de hoje)</h2><p class="nota">🟢 só com preço confirmado na tela de pagamento, até ' + esc(reais(cfg.teto_total)) +
      ', no P25 ou abaixo e com ' + cfg.dias_minimos_historico + ' dias de histórico. 🔴 acima do teto ou da mediana. Durações diferentes nunca entram na mesma mediana.</p>' + PainelV14.tabelaEstatisticas(est, desat, novas, cfg.dias_minimos_historico) + '</section>' +
      '<section><h2>Custo total de cada roteiro</h2><p class="nota">O veredito e o teto valem só para a passagem. Trens e deslocamento entram ao lado, para decidir.</p>' +
      (roteiros.length ? PainelV14.custosRoteiros(roteiros, eur) : '<p class="vazio">Sem preço atual nas âncoras.</p>') + '</section>';
  }

  const COR_ROTA = ['#3A34D6', '#12786B', '#D9822B', '#DC2626', '#7A3E9D', '#5B6470'];
  // Durações em escala, da mais curta (clara) à mais longa (escura); a principal sai em destaque.
  function corDuracao(i, total) {
    const a = [150, 200, 190], b = [16, 74, 80], f = total < 2 ? 1 : i / (total - 1);
    return 'rgb(' + a.map((x, k) => Math.round(x + (b[k] - x) * f)).join(',') + ')';
  }

  function graficoPorDuracao(d, cfg, P) {
    return Object.keys(cfg.rotas_retorno).map((rota) => {
      const p = (d.serie_duracoes || []).filter((x) => x.rota === rota);
      const ds = Periodo.duracoes(P).filter((n) => p.some((x) => Number(x.noites) === n));
      const series = ds.map((n, i) => ({ nome: n + ' dias', cor: n === P.dias_principal ? '#3A34D6' : corDuracao(i, ds.length), grossa: n === P.dias_principal,
        pontos: p.filter((x) => Number(x.noites) === n).map((x) => ({ dia: x.dia, preco: Number(x.preco) })) }));
      const linhas = Periodo.duracoes(P).map((n) => {
        const q = p.filter((x) => Number(x.noites) === n).sort((a, b) => (a.dia < b.dia ? 1 : -1));
        return '<tr><td>' + n + ' dias</td>' + (q.length ? '<td>' + esc(reais(q[0].preco)) + ' em ' + esc(ddmm(q[0].dia)) + '</td><td>' + esc(reais(Math.min(...q.map((x) => Number(x.preco))))) + '</td><td>' + q.length + '</td>' : '<td colspan="3" class="vazio">sem preço ainda</td>') + '</tr>';
      }).join('');
      return '<section><h2>' + esc(rota) + ': uma linha por duração</h2>' + PainelV14.linhaDoTempo(series, cfg.teto_total) +
        '<details><summary>Números de cada duração</summary><table><tr><th>Duração</th><th>Último preço</th><th>Menor</th><th>Dias com preço</th></tr>' + linhas + '</table></details></section>';
    }).join('');
  }

  function abaGrafico(d, cfg, v) {
    const P = v.periodo, porDuracao = v.linhas === 'duracoes', rotas = Object.keys(cfg.rotas_retorno);
    const topo = '<section><h2>Histórico de preços</h2>' + opcoes(porDuracao ? 'duracoes' : 'rotas', [
      { valor: 'rotas', nome: 'Uma linha por rota (' + P.dias_principal + ' dias)', ir: { linhas: null } }, { valor: 'duracoes', nome: 'Uma linha por duração', ir: { linhas: 'duracoes' } }]) +
      '<p class="nota">' + (porDuracao ? 'Menor preço do dia em qualquer saída do período, por duração. ' : '') + 'Dia sem coleta fica sem ponto e a linha para ali.</p></section>';
    if (porDuracao) return topo + graficoPorDuracao(d, cfg, P);
    const pontos = d.serie_ancoras || [];
    const linhas = (lista) => rotas.map((r, i) => ({ nome: r, cor: COR_ROTA[i % COR_ROTA.length], pontos: lista.filter((p) => p.rota === r).map((p) => ({ dia: p.dia, preco: Number(p.preco) })) }));
    let tab = '<table><tr><th>Dia</th><th>Rota</th><th>R$</th><th>€</th><th>US$</th></tr>';
    const ult = pontos.slice().sort((a, b) => (a.dia < b.dia ? 1 : -1)).slice(0, 4 * 7);
    for (const p of ult) {
      const ponto = { dia: p.dia, preco_total: p.preco, usd_brl: p.usd_brl, eur_brl: p.eur_brl, cambio_status: p.cambio_status };
      const e = Cambio.serie([ponto], 'EUR')[0], u = Cambio.serie([ponto], 'USD')[0];
      tab += '<tr><td>' + esc(ddmm(p.dia)) + '</td><td>' + esc(p.rota) + '</td><td>' + esc(reais(p.preco)) + '</td><td>' + esc(e.valor === null ? e.sinal : moeda(e.valor, '€')) +
        '</td><td>' + esc(u.valor === null ? u.sinal : moeda(u.valor, 'US$')) + '</td></tr>';
    }
    tab += '</table>';
    const camada = (c) => (d.serie || []).filter((p) => p.camada === c), calor = (c) => (d.calor || []).filter((p) => p.camada === c);
    return topo + '<section><h2>Preço nas datas âncora, ' + esc(P.dias_principal) + ' dias: R$, € e US$</h2><p class="nota">Menor preço do dia por rota, só nas âncoras (a base do veredito). As fontes cobram em reais; € e US$ são o mesmo preço pela PTAX do dia (Banco Central). Se o € fica parado e o R$ sobe, mudou o câmbio, não a tarifa.</p>' +
      PainelV14.linhaDoTempo(linhas(pontos), cfg.teto_total) + (ult.length ? tab : '') + '</section>' +
      '<section><h2>Linha do tempo: preço de rastreio (calendário), ' + esc(P.dias_principal) + ' dias</h2><p class="nota">Menor preço do dia por rota em qualquer saída do período. Sem companhia, escalas nem bagagem.</p>' + PainelV14.linhaDoTempo(linhas(camada('calendario')), cfg.teto_total) + '</section>' +
      '<section><h2>Linha do tempo: ofertas confirmadas, ' + esc(P.dias_principal) + ' dias</h2><p class="nota">Menor preço do dia por rota, só ofertas com detalhe confirmado.</p>' + PainelV14.linhaDoTempo(linhas(camada('confirmada')), cfg.teto_total) + '</section>' +
      '<section><h2>Saída × rota: últimas 48h, ' + esc(P.dias_principal) + ' dias</h2>' + Painel.svgCalor(calor('calendario').concat(calor('confirmada')).sort((a, b) => a.preco - b.preco), rotas, Periodo.saidas(P)) + '</section>';
  }

  function abaMapa(d, cfg, agora, v) {
    const cel = (d.mapa || []).map((c) => Object.assign({}, c, { data_ida: String(c.data_ida).slice(0, 10), voo: LinkOferta.voo(c), links: LinkOferta.links(c) }));
    return '<section><h2>Mapa de calor: saída × duração (' + esc(Periodo.faixa(v.periodo)) + ')</h2><p class="nota">Em cada célula, o menor preço para 2 em milhares de reais e a data da volta. Verde é o mais barato desta tela; vermelho, o mais caro. Contorno escuro: data âncora, a base do veredito. ' +
      'Tom claro: preço de ' + (cfg.mapa_dias_fresco + 1) + ' a ' + cfg.mapa_dias_max + ' dias atrás. Cinza: sem preço ainda. Use a barra do topo para alargar ou estreitar.</p>' +
      PainelV14.mapaCalor(cel, v.periodo, v.periodo_salvo, cfg, agora) + '</section>';
  }

  function abaRoteiro(d, cfg, agora, v) {
    const P = v.periodo, n = P.dias_principal, op = RoteiroDias.opcao(v.roteiro), O = RoteiroDias.OPCOES[op];
    const rotas = RoteiroDias.rotasDaOpcao(op, n, cfg);
    // A saída é a escolhida no mapa de calor; sem escolha, a da oferta mais barata que serve a esta opção.
    const servem = (d.ofertas || []).filter((o) => rotas[o.rota] && (!v.ida || String(o.data_ida).slice(0, 10) === v.ida)).sort((a, b) => Number(a.preco_total) - Number(b.preco_total));
    const o = servem[0] || null, ida = v.ida || (o ? String(o.data_ida).slice(0, 10) : P.ida_de);
    const semPreco = O.aeroportos[0], r = RoteiroDias.montar(op, n, ida, o ? rotas[o.rota] : semPreco);
    const buscar = LinkOferta.busca([{ de: 'GRU', para: O.chegada || 'FCO', data: r.ida }, { de: semPreco, para: 'GRU', data: r.volta }]);
    const dias = o ? Math.floor((Date.parse(agora) - Date.parse(o.coletado_em)) / 86400000) : 0;
    const passagem = o
      ? '<p><b>' + esc(reais(o.preco_total)) + ' (' + esc(reais(o.preco_total / 2)) + '/pp)</b> · ' + esc(o.rota) + ' · ' + esc(LinkOferta.voo(o) || 'companhia não informada pela fonte') + (dias >= 1 ? ' · visto há ' + dias + (dias === 1 ? ' dia' : ' dias') : '') + '</p>' +
        LinkOferta.links(o).map((k) => '<a class="abrir" href="' + esc(k.url) + '" rel="noreferrer noopener" target="_blank">' + esc(k.nome) + '</a>').join('')
      : '<p class="aviso">Sem preço ainda para ' + esc(n) + ' dias' + (v.ida ? ' com saída em ' + esc(ddmm(v.ida)) : '') + '. ' + (Periodo.contem(v.periodo_salvo, ida, n) ? '' : 'A coleta segue o período salvo e não busca esta combinação. ') + 'O roteiro abaixo usa a volta por ' + (semPreco === 'NAP' ? 'Nápoles' : 'Roma') + '.</p><a class="abrir" href="' + esc(buscar) + '" rel="noreferrer noopener" target="_blank">Pesquisar no Google Voos</a>';
    const seq = RoteiroDias.sequencia(r).map((p) => '<li><b>' + esc(p.cidade) + '</b> · ' + p.noites + (p.noites === 1 ? ' noite' : ' noites') + ' · ' + esc(p.de) + ' a ' + esc(p.ate) + (p.como ? '<br><small>' + esc(p.como) + '</small>' : '') + '</li>').join('');
    const curto = op === 1 && n <= O.sem_puglia_ate ? '<p class="nota">Com ' + esc(n) + ' dias, este roteiro não chega a Matera e à Puglia. Por isso a volta é por Roma ou Nápoles.</p>' : '';
    const livres = r.livres ? '<p class="nota">' + r.livres + (r.livres === 1 ? ' dia ficou livre' : ' dias ficaram livres') + ', sem programa: o roteiro escrito vai até ' + Math.max(...Object.keys(O.noites).map(Number)) + ' dias.</p>' : '';
    return '<section><h2>Roteiro de ' + esc(Periodo.duracao(n)) + '</h2>' + opcoes(op, [3, 1, 2].map((k) => ({ valor: k, nome: RoteiroDias.OPCOES[k].nome, ir: { roteiro: k } }))) +
      '<p>Saída do Brasil em <b>' + esc(Periodo.br(r.ida)) + '</b>, chegada em <b>' + esc(Periodo.br(r.programa[0].data)) + '</b>, volta em <b>' + esc(Periodo.br(r.volta)) + '</b>.' +
      (v.ida ? ' ' + PainelV14.irPara({ ida: null }, 'Usar a saída mais barata') : ' <small>É a saída mais barata' + (o ? '' : ' (ainda sem preço: primeira do período)') + '. Para escolher outra, toque numa célula do mapa de calor.</small>') + '</p>' + passagem + curto + livres + '</section>' +
      '<section><div class="grade2"><div>' + RoteiroDias.mapa(r) + '<p class="nota">O número é a quantidade de noites. Posições aproximadas. Laranja: caminho até o aeroporto da volta.</p></div><ol class="paradas">' + seq + '</ol></div></section>' +
      '<section><h2>Dia a dia</h2><table><tr><th>Dia</th><th>Data</th><th>Onde</th><th>O que fazer</th></tr>' + r.programa.map((x) => '<tr><td>' + x.dia + '</td><td>' + esc(ddmm(x.data)) + '</td><td>' + esc(x.cidade) + '</td><td><b>' + esc(x.titulo) + '</b><br>' + esc(x.texto) + '</td></tr>').join('') + '</table></section>';
  }

  function abaSaude(d, cfg, agora) {
    return '<section><h2>Fontes, cotas e acessos</h2>' + PainelV14.saudeFontes(d.saude_fontes || [], d.falhas || [], d.cota_fontes || [], d.acessos || []) + '</section>' +
      '<section><h2>Última coleta por duração (GRU⇄FCO)</h2><table><tr><th>Duração</th><th>Último preço válido</th><th>Último calendário</th></tr>' + (d.duracoes || []).map((x) => '<tr><td>' + esc(x.noites) + ' dias</td><td>' + esc(quando(x.ultima)) + '</td><td>' + esc(quando(x.calendario)) + '</td></tr>').join('') + '</table></section>' +
      mioloV13('saude', d, cfg, agora);
  }

  // abaAtual: de aba(); d: a linha do 04 da aba; extra: { aviso_vencimento, visao: a saída periodo do 02b }
  function pagina(abaAtual, d, cfg, agora, extra) {
    const a = aba(abaAtual);
    const dd = d || {};
    const v = extra.visao;
    const avisos = '<section class="aviso"><b>🔒 ' + esc(FAIXA) + '</b>' + (extra.aviso_vencimento ? '<br>🔑 ' + esc(extra.aviso_vencimento) : '') + '</section>' + (a === 'norte' ? '' : PainelV14.barra(v, cfg)) + scriptHoteis(cfg);
    let corpo;
    if (a === 'resumo') corpo = abaResumo(dd, cfg, v) + idade(dd, cfg, agora);
    else if (a === 'grafico') corpo = abaGrafico(dd, cfg, v) + idade(dd, cfg, agora);
    else if (a === 'mapa') corpo = abaMapa(dd, cfg, agora, v) + idade(dd, cfg, agora);
    else if (a === 'roteiro') corpo = abaRoteiro(dd, cfg, agora, v);
    // O rascunho tem data e duração próprias: a barra do período não entra nesta aba.
    else if (a === 'norte') corpo = RoteiroNorte.pagina(dd, cfg, v.periodo_salvo);
    else if (a === 'quando-comprar') corpo = QuandoComprar.pagina(dd, cfg, agora, v.periodo) + idade(dd, cfg, agora);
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
