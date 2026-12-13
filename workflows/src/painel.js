// painel.js — o miolo do 05_montar_html do W3 (7.5 e 7.6): das linhas que o banco devolveu para uma aba, monta a
// página inteira, com SVG escrito à mão e sem biblioteca nem CDN (7.1). Também decide a aba pedida (03_qual_aba).
//
// O token nunca entra aqui: a página não recebe o token, e os links das abas são relativos ("?aba=x"). Um script
// curto troca só o parâmetro aba da URL atual, mantendo o resto. Assim nenhum HTML gerado carrega o token.
// "no-referrer" impede que a URL com o token vá para os sites dos links de oferta.

const Painel = (function () {
  const ABAS = ['resumo', 'grafico', 'quando-comprar', 'fontes', 'saude'];
  const NOME_ABA = { resumo: 'Resumo', grafico: 'Gráfico', 'quando-comprar': 'Quando comprar', fontes: 'Fontes', saude: 'Saúde' };
  const PALETA = { azul: '#3A34D6', verde: '#12786B', laranja: '#D9822B', vermelho: '#DC2626', fundo: '#F7F5F1', texto: '#1B1E27' };
  const COR_ROTA = [PALETA.azul, PALETA.verde, PALETA.laranja, PALETA.vermelho];
  const PERIODOS = ['madrugada', 'manhã', 'tarde', 'noite'];
  const DIAS_SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

  // Aba pedida na URL; qualquer outra coisa (ou nada) vira a padrão.
  function aba(valor) {
    const v = String(valor || '').trim().toLowerCase();
    return ABAS.indexOf(v) >= 0 ? v : 'resumo';
  }

  function esc(t) {
    return String(t === null || t === undefined ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function reais(v) {
    if (v === null || v === undefined || v === '' || isNaN(Number(v))) return '—';
    const n = Math.round(Number(v));
    return (n < 0 ? '-' : '') + 'R$ ' + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  // Total para 2, com o valor por pessoa entre parênteses.
  const total2 = (v) => (v === null || v === undefined ? '—' : reais(v) + ' (' + reais(Number(v) / 2) + '/pp)');
  const ddmm = (d) => (d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) : '—');
  function idade(iso, agora) {
    if (!iso) return 'sem dado';
    const min = Math.max(0, Math.round((Date.parse(agora) - Date.parse(iso)) / 60000));
    if (min < 60) return 'há ' + min + ' min';
    if (min < 48 * 60) return 'há ' + Math.round(min / 60) + 'h';
    return 'há ' + Math.round(min / 1440) + ' dias';
  }

  // ------------------------------------------------------------------ peças da página
  function idadePorRota(ultima, cfg, agora) {
    const u = ultima || {};
    return '<section><h2>Idade do dado por rota</h2><table><tr><th>Rota</th><th>Última oferta válida</th></tr>' +
      cfg.rotas.map((r) => '<tr><td>' + esc(r) + '</td><td>' + esc(idade(u[r], agora)) + '</td></tr>').join('') + '</table></section>';
  }

  // Texto do WhatsApp (7.2) em HTML: *negrito*, quebras de linha e links clicáveis.
  function textoWhatsApp(t) {
    return esc(t)
      .replace(/\*([^*\n]+)\*/g, '<b>$1</b>')
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" rel="noreferrer noopener" target="_blank">abrir oferta</a>');
  }

  function bloqueada(nome, dias, cfg) {
    return '<section><h2>' + esc(nome) + '</h2><p class="aviso">Esta aba abre com ' + cfg.dias_minimos_historico +
      ' dias de histórico. Hoje há ' + Number(dias || 0) + ' de ' + cfg.dias_minimos_historico + '.</p></section>';
  }

  // Gráfico de linhas em SVG: series = [{ nome, cor, pontos: [{ dia, preco }] }]
  function svgLinhas(series, teto) {
    const W = 600, H = 260, E = 64, D = 16, T = 14, B = 34;
    const pts = [].concat(...series.map((s) => s.pontos));
    if (!pts.length) return '<p class="vazio">Sem dados ainda.</p>';
    const dias = Array.from(new Set(pts.map((p) => p.dia))).sort();
    const precos = pts.map((p) => Number(p.preco)).concat(teto ? [teto] : []);
    let min = Math.min(...precos), max = Math.max(...precos);
    if (min === max) { min -= 500; max += 500; }
    const x = (dia) => E + (dias.length === 1 ? (W - E - D) / 2 : (dias.indexOf(dia) * (W - E - D)) / (dias.length - 1));
    const y = (p) => T + ((max - Number(p)) * (H - T - B)) / (max - min);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" xmlns="http://www.w3.org/2000/svg">';
    for (let i = 0; i <= 4; i++) {
      const v = min + ((max - min) * i) / 4;
      s += '<line x1="' + E + '" x2="' + (W - D) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="grade"/>' +
        '<text x="' + (E - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end" class="eixo">' + esc(reais(v)) + '</text>';
    }
    if (teto) s += '<line x1="' + E + '" x2="' + (W - D) + '" y1="' + y(teto).toFixed(1) + '" y2="' + y(teto).toFixed(1) + '" class="teto"/>' +
      '<text x="' + (W - D) + '" y="' + (y(teto) - 4).toFixed(1) + '" text-anchor="end" class="eixo">teto ' + esc(reais(teto)) + '</text>';
    const passo = Math.max(1, Math.ceil(dias.length / 8));
    dias.forEach((d, i) => {
      if (i % passo === 0 || i === dias.length - 1) s += '<text x="' + x(d).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" class="eixo">' + esc(ddmm(d)) + '</text>';
    });
    for (const se of series) {
      const p = se.pontos.slice().sort((a, b) => (a.dia < b.dia ? -1 : 1));
      if (!p.length) continue;
      if (p.length > 1) s += '<polyline fill="none" stroke="' + se.cor + '" stroke-width="2" points="' + p.map((q) => x(q.dia).toFixed(1) + ',' + y(q.preco).toFixed(1)).join(' ') + '"/>';
      for (const q of p) s += '<circle cx="' + x(q.dia).toFixed(1) + '" cy="' + y(q.preco).toFixed(1) + '" r="3" fill="' + se.cor + '"><title>' + esc(se.nome + ' · ' + ddmm(q.dia) + ' · ' + reais(q.preco)) + '</title></circle>';
    }
    return s + '</svg>' + legenda(series);
  }
  const legenda = (series) => '<p class="legenda">' + series.map((s) => '<span><i style="background:' + s.cor + '"></i>' + esc(s.nome) + '</span>').join('') + '</p>';

  // Mapa de calor em SVG: linhas = rotas, colunas = data de ida; mais barato em verde, mais caro em vermelho.
  // datas: todas as datas de ida da janela (cfg.janelas.rt), para o mapa ter sempre a mesma largura.
  function svgCalor(celulas, rotas, datas) {
    if (!celulas.length) return '<p class="vazio">Sem dados nas últimas 48h.</p>';
    const vals = celulas.map((c) => Number(c.preco));
    const min = Math.min(...vals), max = Math.max(...vals);
    const CW = 30, CH = 26, E = 150, T = 20;
    const W = E + datas.length * CW + 10, H = T + rotas.length * CH + 6;
    const cor = (v) => {
      const f = max === min ? 0 : (v - min) / (max - min);
      const a = [0x12, 0x78, 0x6b], b = [0xd9, 0x82, 0x2b], c = [0xdc, 0x26, 0x26];
      const [p, q, g] = f < 0.5 ? [a, b, f * 2] : [b, c, (f - 0.5) * 2];
      return 'rgb(' + p.map((v0, i) => Math.round(v0 + (q[i] - v0) * g)).join(',') + ')';
    };
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" xmlns="http://www.w3.org/2000/svg">';
    datas.forEach((d, j) => { s += '<text x="' + (E + j * CW + CW / 2) + '" y="14" text-anchor="middle" class="eixo">' + esc(String(d).slice(8, 10)) + '</text>'; });
    rotas.forEach((r, i) => {
      s += '<text x="' + (E - 6) + '" y="' + (T + i * CH + 17) + '" text-anchor="end" class="eixo">' + esc(r) + '</text>';
      datas.forEach((d, j) => {
        const c = celulas.find((k) => k.rota === r && k.data_ida === d);
        if (!c) return;
        s += '<rect x="' + (E + j * CW + 1) + '" y="' + (T + i * CH + 1) + '" width="' + (CW - 2) + '" height="' + (CH - 2) + '" rx="3" fill="' + cor(Number(c.preco)) + '">' +
          '<title>' + esc(r + ' · ida ' + ddmm(d) + ' · ' + reais(c.preco)) + '</title></rect>' +
          '<text x="' + (E + j * CW + CW / 2) + '" y="' + (T + i * CH + 17) + '" text-anchor="middle" class="celula">' + Math.round(Number(c.preco) / 1000) + '</text>';
      });
    });
    return s + '</svg><p class="legenda">Ida em outubro de 2027. Número na célula: total para 2, em milhares de reais. Verde é o mais barato do mapa; vermelho, o mais caro.</p>';
  }

  // Decisão 46 (09/12/2026): descrição do roteiro, não número de regra; por isso fica aqui, e não no config.js.
  const ROTEIROS = [
    { nome: 'Opção 1 · Roma e Sul', descricao: 'volta por Roma, Nápoles, Bari ou Brindisi',
      rotas: ['GRU⇄FCO', 'GRU→FCO / NAP→GRU', 'GRU→FCO / BRI→GRU', 'GRU→FCO / BDS→GRU'] },
    { nome: 'Opção 2 · Roma, Veneza e Florença', descricao: 'só de trem, ida e volta por Roma', rotas: ['GRU⇄FCO'] },
  ];
  const serveA = (rota) => (rota === 'GRU⇄FCO' ? 'opções 1 e 2' : 'opção 1');

  // ------------------------------------------------------------------ abas
  // resumo: d = linhas do 04a; extra.texto = o texto do resumo do W2 (RankingResumo.montar), sem a linha do painel.
  function abaResumo(d, cfg, agora, extra) {
    const melhor = {};
    for (const o of d.ofertas_48h || []) {
      if (o.valido === false) continue;
      const m = melhor[o.rota];
      if (!m || Number(o.preco_total) < Number(m.preco_total)) melhor[o.rota] = o;
    }
    // Decisão 46: duas opções de roteiro. A GRU⇄FCO serve às duas; as voltas pelo Sul, só à opção 1.
    const roteiros = ROTEIROS.map((rt) => {
      const o = rt.rotas.map((r) => melhor[r]).filter(Boolean).sort((a, b) => Number(a.preco_total) - Number(b.preco_total))[0];
      const corpo = !o ? 'sem oferta válida nas últimas 48h'
        : '<b>' + esc(total2(o.preco_total)) + '</b><br><small>' + esc(o.rota + ' · ' + ddmm(o.data_ida) + ' → ' + ddmm(o.data_volta) + ' · ' +
          (Number(o.bilhetes) === 2 ? 'bilhetes separados' : '1 bilhete') + ' · ' + (o.confirmada ? 'confirmada' : 'a confirmar')) + '</small>';
      return '<tr><td><b>' + esc(rt.nome) + '</b><br><small>' + esc(rt.descricao) + '</small></td><td>' + corpo + '</td></tr>';
    }).join('');
    const linhas = cfg.rotas.map((r) => {
      const o = melhor[r];
      if (!o) return '<tr><td>' + esc(r) + '<br><small>' + esc(serveA(r)) + '</small></td><td colspan="4">sem oferta válida nas últimas 48h</td></tr>';
      const dist = Number(cfg.teto_total) - Number(o.preco_total);
      const selo = Number(o.bilhetes) === 2 ? '<span class="selo dois">bilhetes separados</span>' : '<span class="selo">1 bilhete</span>';
      return '<tr><td>' + esc(r) + '<br><small>' + esc(serveA(r)) + '</small></td><td><b>' + esc(total2(o.preco_total)) + '</b><br><small>' + esc(ddmm(o.data_ida) + ' → ' + ddmm(o.data_volta) + ' · ' + (o.confirmada ? 'confirmada' : 'a confirmar')) + '</small></td><td>' + selo +
        '</td><td class="' + (dist >= 0 ? 'abaixo' : 'acima') + '">' + esc(dist >= 0 ? reais(dist) + ' abaixo do teto' : reais(-dist) + ' acima do teto') + '</td><td>' + esc(idade(o.criado_em, agora)) + '</td></tr>';
    }).join('');
    return '<section><h2>Os dois roteiros</h2><p class="nota">A melhor oferta válida das últimas 48h para cada opção de roteiro.</p><table><tr><th>Roteiro</th><th>Melhor</th></tr>' + roteiros + '</table></section>' +
      '<section><h2>Distância do teto (' + esc(reais(cfg.teto_total)) + ' para 2)</h2><p class="nota">A melhor oferta válida de cada rota nas últimas 48h.</p><table><tr><th>Rota</th><th>Melhor</th><th>Bilhetes</th><th>Teto</th><th>Idade</th></tr>' + linhas + '</table></section>' +
      '<section><h2>Último resumo</h2><div class="whats">' + textoWhatsApp(extra && extra.texto) + '</div></section>';
  }

  function abaGrafico(d, cfg) {
    const series = (camada) => cfg.rotas.map((r, i) => ({ nome: r, cor: COR_ROTA[i % COR_ROTA.length],
      pontos: (d.serie || []).filter((p) => p.rota === r && p.camada === camada).map((p) => ({ dia: p.dia, preco: p.preco })) }));
    const calor = (camada) => (d.calor || []).filter((c) => c.camada === camada);
    const j = cfg.janelas.rt;
    const datas = [];
    for (let t = Date.parse(j.ida_de + 'T00:00:00Z'); t <= Date.parse(j.ida_ate + 'T00:00:00Z'); t += 86400000) datas.push(new Date(t).toISOString().slice(0, 10));
    return '<section><h2>Linha do tempo: preço de rastreio (calendário)</h2><p class="nota">Menor preço do dia por rota, só do calendário. Sem cia, escalas nem bagagem.</p>' + svgLinhas(series('calendario'), cfg.teto_total) + '</section>' +
      '<section><h2>Linha do tempo: ofertas confirmadas</h2><p class="nota">Menor preço do dia por rota, só ofertas com detalhe confirmado.</p>' + svgLinhas(series('confirmada'), cfg.teto_total) + '</section>' +
      '<section><h2>Mapa de calor: calendário, últimas 48h</h2>' + svgCalor(calor('calendario'), cfg.rotas, datas) + '</section>' +
      '<section><h2>Mapa de calor: confirmadas, últimas 48h</h2>' + svgCalor(calor('confirmada'), cfg.rotas, datas) + '</section>';
  }

  function abaQuandoComprar(d, cfg) {
    if (Number(d.dias_historico || 0) < cfg.dias_minimos_historico) return bloqueada('Quando comprar', d.dias_historico, cfg);
    const m = {};
    for (const c of d.matriz || []) m[c.dow + '|' + c.periodo] = c;
    let s = '<table class="matriz"><tr><th></th>' + PERIODOS.map((p) => '<th>' + esc(p) + '</th>').join('') + '</tr>';
    DIAS_SEMANA.forEach((nome, i) => {
      s += '<tr><th>' + esc(nome) + '</th>' + PERIODOS.map((p) => {
        const c = m[(i + 1) + '|' + p];
        if (!c) return '<td>—</td>';
        const pct = Math.round((Number(c.indice) - 1) * 1000) / 10;
        return '<td class="' + (pct <= 0 ? 'abaixo' : 'acima') + '">' + esc((pct > 0 ? '+' : '') + String(pct).replace('.', ',') + '%') + '<br><small>' + Number(c.n) + ' coletas</small></td>';
      }).join('') + '</tr>';
    });
    return '<section><h2>Quando comprar</h2><p class="nota">Preço da coleta comparado com a média da própria rota. Negativo é mais barato que a média. Horário de São Paulo.</p>' + s + '</table></section>';
  }

  function abaFontes(d, cfg) {
    if (Number(d.dias_historico || 0) < cfg.dias_minimos_historico) return bloqueada('Fontes', d.dias_historico, cfg);
    const linhas = (d.fontes || []).map((f) => '<tr><td>' + esc(f.fonte) + '</td><td>' + Number(f.ofertas) + '</td><td>' + esc(total2(f.menor)) + '</td><td>' + Number(f.vezes_mais_barata) + '</td></tr>').join('');
    return '<section><h2>Quem acha mais barato (últimos 30 dias)</h2><p class="nota">"Vezes a mais barata": em quantos pares de rota e dia a fonte trouxe o menor preço.</p><table><tr><th>Fonte</th><th>Ofertas válidas</th><th>Menor preço</th><th>Vezes a mais barata</th></tr>' +
      (linhas || '<tr><td colspan="4">Sem dados.</td></tr>') + '</table></section>';
  }

  function abaSaude(d, cfg, agora) {
    const c = d.cota || {};
    const h = d.horas || {};
    const tab = (titulo, cab, linhas, vazio) => '<section><h2>' + esc(titulo) + '</h2><table><tr>' + cab.map((x) => '<th>' + esc(x) + '</th>').join('') + '</tr>' +
      (linhas.length ? linhas.map((l) => '<tr>' + l.map((x) => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cab.length + '">' + esc(vazio) + '</td></tr>') + '</table></section>';
    const usadas = Number(c.serpapi_usadas || 0);
    const pct = String(Math.round((1000 * usadas) / cfg.cota_limite_mes) / 10).replace('.', ',');
    return '<section><h2>Cota SerpApi do mês</h2><p><b>' + usadas + ' de ' + cfg.cota_limite_mes + '</b> (' + esc(pct) + '%)' + (c.travado ? ' · <span class="acima">travada</span>' : c.aviso_80 ? ' · <span class="acima">acima de 80%</span>' : '') + '</p></section>' +
      '<section><h2>Coletor nas últimas 24h</h2><p><b>' + Number(h.horas_com_busca || 0) + ' de ' + Number(h.horas_esperadas || 24) + '</b> horas com busca · última busca ' + esc(idade(h.ultima_busca, agora)) + '</p>' +
      ((d.horas_sem_coleta || []).length ? '<p class="aviso">Horas sem coleta: ' + esc(d.horas_sem_coleta.join(', ')) + '</p>' : '') + '</section>' +
      tab('Execuções (7 dias)', ['Dia', 'Fonte', 'Modo', 'Situação', 'Buscas', 'Retries'], (d.execucoes || []).map((e) => [ddmm(e.dia), e.fonte, e.modo, e.status, e.n, e.n_retry]), 'Sem buscas nos últimos 7 dias.') +
      tab('Erros (7 dias)', ['Fonte', 'Situação', 'Quantas', 'Última'], (d.erros || []).map((e) => [e.fonte, e.status, e.n, idade(e.ultima, agora)]), 'Nenhum erro nos últimos 7 dias.') +
      tab('Ofertas inválidas por motivo (7 dias)', ['Motivo', 'Quantas'], (d.invalidas || []).map((e) => [e.motivo, e.n]), 'Nenhuma oferta inválida nos últimos 7 dias.') +
      tab('Cobertura por rota', ['Rota', 'Dias de histórico', 'Primeira coleta', 'Última coleta'], (d.cobertura || []).map((e) => [e.rota, e.dias_de_historico, ddmm(e.primeira_coleta), idade(e.ultima_coleta, agora)]), 'Sem histórico ainda.');
  }

  // ------------------------------------------------------------------ página
  const CSS = 'body{margin:0;background:' + PALETA.fundo + ';color:' + PALETA.texto + ';font:15px/1.45 -apple-system,Segoe UI,Roboto,sans-serif}' +
    'header{background:' + PALETA.azul + ';color:#fff;padding:14px 18px}header h1{margin:0;font-size:19px}header p{margin:2px 0 0;opacity:.85;font-size:13px}' +
    'nav{display:flex;flex-wrap:wrap;gap:6px;padding:10px 18px;background:#fff;border-bottom:1px solid #e3e0d8}nav a{padding:6px 11px;border-radius:16px;color:' + PALETA.azul + ';text-decoration:none;font-size:14px}' +
    'nav a.ativa{background:' + PALETA.azul + ';color:#fff}main{max-width:900px;margin:0 auto;padding:6px 14px 30px}section{background:#fff;border-radius:10px;padding:12px 14px;margin:12px 0;overflow-x:auto}' +
    'h2{font-size:16px;margin:0 0 8px}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee;vertical-align:top}' +
    '.abaixo{color:' + PALETA.verde + '}.acima{color:' + PALETA.vermelho + '}.nota,.legenda,small{color:#666;font-size:13px}.aviso{color:' + PALETA.laranja + '}.vazio{color:#888}' +
    '.selo{font-size:12px;padding:2px 7px;border-radius:9px;background:#eef;color:' + PALETA.azul + '}.selo.dois{background:#fdf1e6;color:' + PALETA.laranja + '}' +
    '.whats{white-space:pre-wrap;font-size:14px}svg{width:100%;height:auto}.grade{stroke:#eee}.teto{stroke:' + PALETA.vermelho + ';stroke-dasharray:5 4}' +
    '.eixo{font-size:12px;fill:#666}.celula{font-size:11px;fill:#fff}.legenda span{margin-right:14px;white-space:nowrap}.legenda i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}' +
    '.matriz td,.matriz th{text-align:center}footer{text-align:center;color:#888;font-size:12px;padding:10px}';

  // Troca só o parâmetro aba da URL atual; o resto (o token) fica onde está e nunca é escrito na página.
  const SCRIPT = 'document.querySelectorAll("nav a").forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();' +
    'var u=new URL(location.href);u.searchParams.set("aba",a.getAttribute("data-aba"));location.href=u.toString();});});';

  function moldura(abaAtual, corpo, agora) {
    const nav = ABAS.map((a) => '<a href="?aba=' + a + '" data-aba="' + a + '"' + (a === abaAtual ? ' class="ativa"' : '') + '>' + esc(NOME_ABA[a]) + '</a>').join('');
    const quando = new Date(Date.parse(agora) - 3 * 3600000).toISOString();
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>Monitor Itália · Out/2027</title><style>' + CSS + '</style></head><body>' +
      '<header><h1>✈️ Monitor Itália · Out/2027</h1><p>Preços sempre do total para 2, com o valor por pessoa entre parênteses · ' + esc(ddmm(quando.slice(0, 10)) + '/' + quando.slice(0, 4) + ' ' + quando.slice(11, 16)) + ' (São Paulo)</p></header>' +
      '<nav>' + nav + '</nav><main>' + corpo + '</main><footer>Painel pessoal. Não compartilhe o link.</footer><script>' + SCRIPT + '</script></body></html>';
  }

  // abaAtual: de aba(); d: a linha do 04 da aba; cfg: 00_config; agora: ISO; extra: { texto } na aba resumo.
  function pagina(abaAtual, d, cfg, agora, extra) {
    const a = aba(abaAtual);
    const dd = d || {};
    const corpo = { resumo: abaResumo, grafico: abaGrafico, 'quando-comprar': abaQuandoComprar, fontes: abaFontes, saude: abaSaude }[a](dd, cfg, agora, extra);
    return { status: 200, html: moldura(a, corpo + idadePorRota(dd.ultima_por_rota, cfg, agora), agora) };
  }

  // Duas leituras falharam (04h_desistir): página curta, sem detalhe do erro.
  function paginaErro(abaAtual, agora) {
    return { status: 503, html: moldura(aba(abaAtual), '<section><h2>Não consegui ler o banco agora</h2><p>Tentei duas vezes. Recarregue em um minuto.</p></section>', agora) };
  }

  return { aba, pagina, paginaErro, ABAS, PALETA, esc, svgLinhas, svgCalor };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Painel;
