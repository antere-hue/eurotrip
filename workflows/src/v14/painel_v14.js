// v14/painel_v14.js — peças novas do HTML do painel (W3 05_montar_html): barra do período (seção 13.2), mapa de calor
// com clique, linha do tempo sem ligar dias sem coleta, estatística por rota (item 1), custo total dos roteiros editável na tela (item 4), saúde das
// fontes e acessos (itens 5 e 9). Tudo SVG/HTML inline, sem biblioteca externa (decisão 10).
// A barra só troca parâmetros do endereço e a edição de custos roda no navegador: o painel continua só leitura.
// Precisa de Periodo.

const PainelV14 = (function () {
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reais = (v) => (v === null || v === undefined ? '—' : 'R$ ' + Math.round(v).toLocaleString('pt-BR'));
  const COR = ['#12786B', '#5FA36A', '#D9C44A', '#D9822B', '#DC2626']; // barato → caro

  const ddmm = Periodo.ddmm;

  // ------------------------------------------------------------------ barra do período
  // v: { periodo, periodo_salvo, erros, avisos }. Os links e o formulário mexem só nos parâmetros do endereço atual, no
  // navegador; o token fica onde está e nunca é escrito na página.
  function barra(v, cfg) {
    const p = v.periodo, s = v.periodo_salvo, L = cfg.limites_duros, volta = Periodo.voltas(p);
    const data = (n, x, r) => '<input type="date" name="' + n + '" aria-label="' + r + '" min="' + L.ida_de + '" max="' + L.ida_ate + '" value="' + x + '" required>';
    const num = (n, x, r) => '<input type="number" name="' + n + '" aria-label="' + r + '" min="' + L.noites_min + '" max="' + L.noites_max + '" value="' + x + '" required>';
    let h = '<section class="periodo"><form id="periodo"><span>Saída de ' + data('ida_de', p.ida_de, 'Primeira saída') + ' a ' + data('ida_ate', p.ida_ate, 'Última saída') + '</span>' +
      '<span>Duração de ' + num('dias_min', p.noites_min, 'Duração mínima') + ' a ' + num('dias_max', p.noites_max, 'Duração máxima') + ' dias</span>' +
      '<span>Principal ' + num('dias', p.dias_principal, 'Duração principal') + '</span><button>Atualizar</button></form>' +
      '<p class="nota">Voltas de ' + ddmm(volta.de) + ' a ' + ddmm(volta.ate) + ' · principal: ' + esc(Periodo.duracao(p.dias_principal)) + ' · período salvo: ' + esc(Periodo.texto(s)) + '</p>';
    for (const e of v.erros || []) h += '<p class="aviso">⚠️ ' + esc(e) + '</p>';
    if ((v.erros || []).length) h += '<p class="aviso">A tela está mostrando o período salvo.</p>';
    for (const e of v.avisos || []) h += '<p class="aviso">ℹ️ ' + esc(e) + '</p>';
    if (!Periodo.igual(p, s)) {
      h += '<p class="aviso">👀 Você está só vendo outro período. A coleta, o resumo das 7h e os alertas seguem o salvo. Para mudar o salvo, use o link do formulário no resumo das 7h. ' +
        '<a href="#" id="periodo-salvo">Voltar ao período salvo</a></p>';
    }
    return h + '</section><script>(function(){var K=' + JSON.stringify(Periodo.CAMPOS) + ',f=document.getElementById("periodo");' +
      'function ir(m){var u=new URL(location.href);Object.keys(m).forEach(function(k){if(m[k]===null)u.searchParams.delete(k);else u.searchParams.set(k,m[k]);});location.href=u.toString();}' +
      'window.irPara=ir;f.addEventListener("submit",function(e){e.preventDefault();var m={ida:null};K.forEach(function(k){m[k]=f.elements[k].value;});ir(m);});' +
      'var s=document.getElementById("periodo-salvo");if(s)s.addEventListener("click",function(e){e.preventDefault();var m={ida:null};K.forEach(function(k){m[k]=null;});ir(m);});' +
      'document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[data-ir]");if(a){e.preventDefault();ir(JSON.parse(a.getAttribute("data-ir")));}});})();</script>';
  }
  // Link que troca parâmetros do endereço atual (o script da barra cuida do clique).
  const irPara = (m, texto) => '<a href="#" data-ir="' + esc(JSON.stringify(m)) + '">' + esc(texto) + '</a>';

  // ------------------------------------------------------------------ mapa de calor
  // celulas: a melhor oferta de cada saída × duração, já filtrada pelo período; as cores saem só do que está na tela.
  function mapaCalor(celulas, periodo, salvo, cfg, agora) {
    const datas = Periodo.saidas(periodo), duracoes = Periodo.duracoes(periodo);
    const ve = celulas.filter((c) => Periodo.contem(periodo, c.data_ida, c.noites));
    const idade = (c) => (Date.parse(agora) - Date.parse(c.coletado_em)) / 86400000;
    const precos = ve.map((c) => Number(c.preco_total)).sort((a, b) => a - b);
    const faixa = (p) => Math.min(4, Math.floor(5 * precos.findIndex((x) => x >= p) / precos.length));
    const por = {};
    for (const c of ve) por[c.data_ida + '|' + Number(c.noites)] = c;
    const W = 36, H = 32, X0 = 52, Y0 = 20, larg = X0 + W * datas.length;
    let svg = '<div class="rolar"><svg id="mapa" style="min-width:' + Math.round(larg * 0.85) + 'px;max-width:' + Math.round(larg * 1.3) + 'px" viewBox="0 0 ' + larg + ' ' + (Y0 + H * duracoes.length + 4) + '" role="img" aria-label="Mapa de calor: saída por duração">';
    datas.forEach((d, i) => { svg += '<text x="' + (X0 + i * W + W / 2) + '" y="13" font-size="10" text-anchor="middle">' + ddmm(d) + '</text>'; });
    duracoes.forEach((n, j) => {
      const coletada = n >= salvo.noites_min && n <= salvo.noites_max;
      svg += '<text x="' + (X0 - 6) + '" y="' + (Y0 + j * H + H / 2 + 4) + '" font-size="11" text-anchor="end"' + (n === periodo.dias_principal ? ' font-weight="700"' : '') + '>' + n + ' dias</text>';
      datas.forEach((d, i) => {
        const c = por[d + '|' + n], volta = Periodo.soma(d, n), x = X0 + i * W, y = Y0 + j * H;
        const f = c ? faixa(Number(c.preco_total)) : null, velho = c && idade(c) > cfg.mapa_dias_fresco, dias = c ? Math.floor(idade(c)) : null;
        const falta = coletada && d >= salvo.ida_de && d <= salvo.ida_ate ? 'sem preço ainda' : 'sem preço ainda: a coleta não busca esta combinação, ela segue o período salvo';
        const det = c ? { d, n, volta_em: volta, preco: reais(c.preco_total) + ' (' + reais(c.preco_total / 2) + '/pp)', rota: c.rota, voo: c.voo || null, separado: Number(c.bilhetes) === 2 || c.retorno_separado ? 'sim' : 'não',
          coleta: c.coletado_em, dias, ancora: c.eh_ancora, links: c.links || [] } : { d, n, volta_em: volta, falta };
        const txt = !velho && f !== 2 && f !== null ? '#fff' : '#1B1E27';
        svg += '<g class="cel" tabindex="0" role="button" data-det="' + esc(JSON.stringify(det)) + '"><rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="' + (W - 2) + '" height="' + (H - 2) + '" rx="3" fill="' +
          (c ? COR[f] : '#E5E2DC') + '"' + (velho ? ' fill-opacity="0.35"' : '') + (c && c.eh_ancora ? ' stroke="#1B1E27" stroke-width="1.5"' : '') + '/><title>' +
          ddmm(d) + ' → ' + ddmm(volta) + ' · ' + n + ' dias · ' + (c ? reais(c.preco_total) + (velho ? ' · visto há ' + dias + ' dias' : '') : falta) + '</title>' +
          (c ? '<text x="' + (x + W / 2) + '" y="' + (y + 14) + '" font-size="11" font-weight="600" text-anchor="middle" fill="' + txt + '">' + (Number(c.preco_total) / 1000).toFixed(1).replace('.', ',') + '</text>' : '') +
          '<text x="' + (x + W / 2) + '" y="' + (y + 25) + '" font-size="8.5" text-anchor="middle" fill="' + (c ? txt : '#777') + '">' + ddmm(volta) + '</text></g>';
      });
    });
    svg += '</svg></div>';
    const semDado = duracoes.filter((n) => !ve.some((c) => Number(c.noites) === n));
    const nota = semDado.length ? '<p class="nota">Sem preço ainda: ' + semDado.join(', ') + ' dias.' + (semDado.some((n) => n < salvo.noites_min || n > salvo.noites_max) ? ' A coleta não busca as durações fora do período salvo.' : '') + '</p>' : '';
    const js = '<div id="detalhe" class="detalhe" aria-live="polite">Toque numa célula para ver o detalhe.</div><script>(function(){' +
      'function br(d){return d.split("-").reverse().join("/");}function abrir(r){var o=JSON.parse(r.dataset.det),el=document.getElementById("detalhe");' +
      'var t=br(o.d)+" → "+br(o.volta_em)+" · "+o.n+" dias ("+(o.n-1)+" noites de hotel) · ";if(o.falta){el.textContent=t+o.falta;}else{' +
      'el.textContent=t+o.preco+" · "+o.rota+" · "+(o.voo||"companhia não informada pela fonte")+" · bilhete separado: "+o.separado+" · coleta: "+new Date(o.coleta).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+(o.dias>=1?" (há "+o.dias+(o.dias===1?" dia)":" dias)"):"")+(o.ancora?" · data âncora":"");}' +
      'var p=document.createElement("div");p.className="links";(o.links||[]).forEach(function(k){var a=document.createElement("a");a.className="abrir";a.href=k.url;a.target="_blank";a.rel="noreferrer noopener";a.textContent=k.nome;p.appendChild(a);});' +
      'var g=document.createElement("a");g.className="abrir claro";g.href="#";g.textContent="Ver o roteiro com estas datas";g.setAttribute("data-ir",JSON.stringify({aba:"roteiro",ida:o.d,dias:o.n}));p.appendChild(g);' +
      'if((o.links||[]).length){var s=document.createElement("small");s.textContent="Abre a busca (2 adultos), não o voo exato: procure o preço e a companhia na lista. O preço pode ter mudado.";p.appendChild(s);}el.appendChild(p);}' +
      'document.querySelectorAll(".cel").forEach(function(r){r.addEventListener("click",function(){abrir(r);});r.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();abrir(r);}});});})();</script>';
    return svg + nota + js;
  }

  // ------------------------------------------------------------------ linha do tempo
  // series: [{ nome, cor, grossa, pontos: [{ dia, preco }] }]. O eixo é o calendário: dia sem coleta fica sem ponto e a
  // linha para ali, em vez de ligar dois dias como se houvesse preço no meio.
  function linhaDoTempo(series, teto) {
    const pts = [].concat(...series.map((s) => s.pontos));
    if (!pts.length) return '<p class="vazio">Sem preço ainda para esta escolha.</p>';
    const W = 640, H = 270, E = 66, D = 16, T = 16, B = 30;
    const dias = pts.map((p) => p.dia).sort(), d0 = dias[0], n = Math.max(1, Periodo.diasEntre(d0, dias[dias.length - 1]));
    const vals = pts.map((p) => Number(p.preco)).concat(teto ? [teto] : []);
    let min = Math.min(...vals), max = Math.max(...vals);
    const folga = Math.max(100, (max - min) * 0.06); min -= folga; max += folga;
    const x = (d) => (E + Periodo.diasEntre(d0, d) * (W - E - D) / n).toFixed(1), y = (v) => (T + (max - Number(v)) * (H - T - B) / (max - min)).toFixed(1);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Preço por dia de coleta">';
    for (let i = 0; i <= 4; i++) { const v = min + (max - min) * i / 4; s += '<line x1="' + E + '" x2="' + (W - D) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grade"/><text x="' + (E - 6) + '" y="' + (+y(v) + 4) + '" text-anchor="end" class="eixo">' + reais(v) + '</text>'; }
    if (teto) s += '<line x1="' + E + '" x2="' + (W - D) + '" y1="' + y(teto) + '" y2="' + y(teto) + '" class="teto"/><text x="' + (W - D) + '" y="' + (+y(teto) - 5) + '" text-anchor="end" class="eixo">teto ' + reais(teto) + '</text>';
    const passo = Math.max(1, Math.ceil(n / 7));
    for (let k = 0; k <= n; k += passo) { const d = Periodo.soma(d0, k); s += '<text x="' + x(d) + '" y="' + (H - 10) + '" text-anchor="middle" class="eixo">' + ddmm(d) + '</text>'; }
    for (const se of series) {
      const p = se.pontos.slice().sort((a, b) => (a.dia < b.dia ? -1 : 1));
      let trecho = [];
      const fecha = () => { if (trecho.length > 1) s += '<polyline class="linha" fill="none" stroke="' + se.cor + '" stroke-width="' + (se.grossa ? 3 : 2) + '" points="' + trecho.map((q) => x(q.dia) + ',' + y(q.preco)).join(' ') + '"/>'; trecho = []; };
      for (const q of p) { if (trecho.length && Periodo.diasEntre(trecho[trecho.length - 1].dia, q.dia) > 1) fecha(); trecho.push(q); }
      fecha();
      for (const q of p) s += '<circle cx="' + x(q.dia) + '" cy="' + y(q.preco) + '" r="' + (se.grossa ? 4 : 3) + '" fill="' + se.cor + '"><title>' + esc(se.nome + ' · ' + ddmm(q.dia) + ' · ' + reais(q.preco)) + '</title></circle>';
    }
    return s + '</svg><p class="legenda">' + series.filter((q) => q.pontos.length).map((q) => '<span><i style="background:' + q.cor + '"></i>' + (q.grossa ? '<b>' + esc(q.nome) + '</b>' : esc(q.nome)) + '</span>').join('') + '</p>';
  }

  // est: v_estatisticas_rota; estadoPreco: { [rota]: 'atual'|'desatualizado' }; ancorasNovas: { [rota]: 'dd/mm' }
  function tabelaEstatisticas(est, estadoPreco, ancorasNovas, minimo) {
    let h = '<table><tr><th>Rota</th><th>Mediana</th><th>Percentil 25</th><th>Menor já visto</th><th>Dias de histórico válido</th></tr>';
    for (const e of est) {
      const desat = estadoPreco && estadoPreco[e.rota] === 'desatualizado' ? ' <b>(desatualizado)</b>' : '';
      const nova = ancorasNovas && ancorasNovas[e.rota] ? ' <small>âncora nova desde ' + esc(ancorasNovas[e.rota]) + ', histórico do zero</small>' : '';
      h += '<tr><td>' + esc(e.rota) + desat + nova + '</td><td>' + reais(e.mediana) + '</td><td>' + reais(e.p25) + '</td><td>' + reais(e.menor_ja_visto) + '</td><td>' + (Number(e.dias_historico_valido) < minimo ? 'histórico insuficiente (' + esc(e.dias_historico_valido) + ' de ' + minimo + ' dias)' : esc(e.dias_historico_valido) + ' dias') + '</td></tr>';
    }
    return h + '</table>';
  }

  // roteiros: saída de Roteiros.comparar; eurBrl para converter a edição
  function custosRoteiros(roteiros, eurBrl) {
    let h = '<div id="roteiros">';
    roteiros.forEach((r, k) => {
      h += '<div class="card"><h3>' + esc(r.roteiro) + ' <small>' + esc(r.rota) + '</small></h3><table><tr><td>Passagem (veredito e teto)</td><td>' + reais(r.passagem) + '</td></tr>';
      r.linhas.forEach((l, i) => { h += '<tr><td>' + esc(l.item) + '</td><td>€ <input class="eur" data-r="' + k + '" data-i="' + i + '" type="number" min="0" step="5" value="' + l.eur + '"> <span class="brl"></span></td></tr>'; });
      h += '<tr><td><b>Total do roteiro</b></td><td><b class="tot" data-r="' + k + '" data-p="' + (r.passagem || 0) + '"></b></td></tr></table></div>';
    });
    h += '<small>Estimativas editáveis só nesta tela (nada é gravado). Câmbio: PTAX EUR ' + (eurBrl ? eurBrl.toFixed(4).replace('.', ',') : 'indisponível') + '.</small></div>';
    h += '<script>(function(){var E=' + (eurBrl || 0) + ';function f(v){return "R$ "+Math.round(v).toLocaleString("pt-BR");}function calc(){document.querySelectorAll(".tot").forEach(function(t){var s=0;' +
      'document.querySelectorAll(\'.eur[data-r="\'+t.dataset.r+\'"]\').forEach(function(i){var b=(+i.value||0)*E;s+=b;i.nextElementSibling.textContent=E?"≈ "+f(b):"";});t.textContent=E?f(+t.dataset.p+s):"—";});}' +
      'document.querySelectorAll(".eur").forEach(function(i){i.addEventListener("input",calc);});calc();})();</script>';
    return h;
  }

  // saude: v_fontes_saude_7d + v_fontes_falhas_seguidas + v_cota_fontes_mes; acessos: v_painel_acessos_7d
  function saudeFontes(saude, falhas, cota, acessos) {
    let h = '<h3>Fontes nos últimos 7 dias</h3><table><tr><th>Fonte</th><th>Taxa de sucesso</th><th>Falhas seguidas</th><th>Estado</th></tr>';
    for (const s of saude) {
      const f = falhas.find((x) => x.fonte === s.fonte) || {};
      h += '<tr><td>' + esc(s.fonte) + '</td><td>' + (s.taxa_sucesso_pct === null ? '—' : esc(s.taxa_sucesso_pct) + '% (' + esc(s.sucesso) + ' de ' + esc(s.chamadas) + ')') + '</td><td>' + esc(f.falhas_seguidas || 0) + '</td><td>' + (f.desatualizada ? '⚠️ desatualizada' : 'ok') + '</td></tr>';
    }
    h += '</table><h3>Cota do mês por provedor</h3><table><tr><th>Provedor</th><th>Usadas</th><th>Teto interno</th><th>%</th><th>Estado</th></tr>';
    for (const c of cota) h += '<tr><td>' + esc(c.provedor) + '</td><td>' + esc(c.usadas) + '</td><td>' + esc(c.teto_interno_mes) + '</td><td>' + esc(c.pct_do_teto) + '%</td><td>' + (c.travado ? '⛔ parada' : c.aviso_80 ? '⚠️ 80%' : 'ok') + '</td></tr>';
    h += '</table><h3>Acessos ao painel (7 dias)</h3><table><tr><th>Dia</th><th>Resultado</th><th>Acessos</th></tr>';
    for (const a of acessos) h += '<tr><td>' + esc(String(a.dia).split('-').reverse().join('/')) + '</td><td>' + esc(a.resultado) + '</td><td>' + esc(a.n) + '</td></tr>';
    return h + '</table>';
  }

  return { esc, barra, irPara, mapaCalor, linhaDoTempo, tabelaEstatisticas, custosRoteiros, saudeFontes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PainelV14;
