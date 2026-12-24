// v14/painel_v14.js — peças novas do HTML do painel (W3 05_montar_html): mapa de calor com clique e filtro de
// range (item 10), estatística por rota (item 1), custo total dos roteiros editável na tela (item 4), saúde das
// fontes e acessos (itens 5 e 9). Tudo SVG/HTML inline, sem biblioteca externa (decisão 10).
// O filtro e a edição de custos rodam só no navegador: o painel continua só leitura.

const PainelV14 = (function () {
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reais = (v) => (v === null || v === undefined ? '—' : 'R$ ' + Math.round(v).toLocaleString('pt-BR'));
  const COR = ['#12786B', '#5FA36A', '#D9C44A', '#D9822B', '#DC2626']; // barato → caro

  // celulas: v_mapa_calor; range: limites duros (o filtro só estreita dentro deles)
  function mapaCalor(celulas, limites) {
    const datas = [];
    for (let t = Date.parse(limites.ida_de); t <= Date.parse(limites.ida_ate); t += 86400000) datas.push(new Date(t).toISOString().slice(0, 10));
    const noites = []; for (let n = limites.noites_min; n <= limites.noites_max; n++) noites.push(n);
    const precos = celulas.map((c) => Number(c.preco_total)).sort((a, b) => a - b);
    const faixa = (p) => { if (!precos.length) return 0; const i = precos.findIndex((x) => x >= p); return Math.min(4, Math.floor(5 * i / precos.length)); };
    const W = 30, H = 34, X0 = 40, Y0 = 18;
    let svg = '<svg id="mapa" viewBox="0 0 ' + (X0 + W * datas.length) + ' ' + (Y0 + H * noites.length + 4) + '" role="img" aria-label="Mapa de calor: saída por noites">';
    datas.forEach((d, i) => { svg += '<text x="' + (X0 + i * W + W / 2) + '" y="12" font-size="9" text-anchor="middle">' + d.slice(8) + '</text>'; });
    noites.forEach((n, j) => {
      svg += '<text x="34" y="' + (Y0 + j * H + H / 2 + 3) + '" font-size="9" text-anchor="end">' + n + 'n</text>';
      datas.forEach((d, i) => {
        const c = celulas.find((x) => x.data_ida === d && Number(x.noites) === n);
        const det = c ? esc(JSON.stringify({ d, n, preco: reais(c.preco_total), rota: c.rota, volta: c.aeroporto_volta_origem, cias: (c.cias || []).join(', '),
          escalas: c.escalas, separado: Number(c.bilhetes) === 2 || c.retorno_separado ? 'sim' : 'não', coleta: c.coletado_em, ancora: c.eh_ancora, voo: c.voo || null, links: c.links || [] })) : '';
        svg += '<rect class="cel" data-d="' + d + '" data-n="' + n + '" data-det="' + det + '" x="' + (X0 + i * W + 1) + '" y="' + (Y0 + j * H + 1) + '" width="' + (W - 2) + '" height="' + (H - 2) + '" rx="3" fill="' +
          (c ? COR[faixa(Number(c.preco_total))] : '#E5E2DC') + '"' + (c && c.eh_ancora ? ' stroke="#1B1E27" stroke-width="1.5"' : '') + '><title>' + d.split('-').reverse().join('/') + ' · ' + n + ' noites · ' + (c ? reais(c.preco_total) : 'sem preço') + '</title></rect>';
      });
    });
    svg += '</svg>';
    const filtro = '<form id="filtro" class="filtro">Saída de <input type="date" name="de" min="' + limites.ida_de + '" max="' + limites.ida_ate + '" value="' + limites.ida_de + '"> a ' +
      '<input type="date" name="ate" min="' + limites.ida_de + '" max="' + limites.ida_ate + '" value="' + limites.ida_ate + '"> · noites ' +
      '<input type="number" name="nmin" min="' + limites.noites_min + '" max="' + limites.noites_max + '" value="' + limites.noites_min + '"> a ' +
      '<input type="number" name="nmax" min="' + limites.noites_min + '" max="' + limites.noites_max + '" value="' + limites.noites_max + '"></form>';
    const js = '<div id="detalhe" class="detalhe">Clique numa célula para ver o detalhe.</div><script>(function(){' +
      'var L=' + JSON.stringify(limites) + ';function cl(v,a,b){return v<a?a:v>b?b:v;}' +
      'function apl(){var f=document.getElementById("filtro");var de=cl(f.de.value||L.ida_de,L.ida_de,L.ida_ate),ate=cl(f.ate.value||L.ida_ate,L.ida_de,L.ida_ate);' +
      'var a=cl(+f.nmin.value||L.noites_min,L.noites_min,L.noites_max),b=cl(+f.nmax.value||L.noites_max,L.noites_min,L.noites_max);f.de.value=de;f.ate.value=ate;f.nmin.value=a;f.nmax.value=b;' +
      'document.querySelectorAll(".cel").forEach(function(r){var ok=r.dataset.d>=de&&r.dataset.d<=ate&&+r.dataset.n>=a&&+r.dataset.n<=b;r.style.opacity=ok?1:0.15;});}' +
      'document.getElementById("filtro").addEventListener("change",apl);' +
      'document.querySelectorAll(".cel").forEach(function(r){r.addEventListener("click",function(){var t=r.dataset.det;var el=document.getElementById("detalhe");' +
      'if(!t){el.textContent="Sem preço nesta combinação.";return;}var o=JSON.parse(t);el.textContent=o.d.split("-").reverse().join("/")+" · "+o.n+" noites · "+o.preco+" · volta por "+o.volta+" · "+(o.voo||"companhia não informada pela fonte")+" · bilhete separado: "+o.separado+" · coleta: "+new Date(o.coleta).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+(o.ancora?" · âncora":"");' +
      'if(o.links.length){var p=document.createElement("div");p.className="links";o.links.forEach(function(k){var a=document.createElement("a");a.className="abrir";a.href=k.url;a.target="_blank";a.rel="noreferrer noopener";a.textContent=k.nome;p.appendChild(a);});' +
      'var s=document.createElement("small");s.textContent="Abre a busca (2 adultos), não o voo exato: procure o preço e a companhia na lista. O preço pode ter mudado.";p.appendChild(s);el.appendChild(p);}});});})();</script>';
    return filtro + svg + js;
  }

  // est: v_estatisticas_rota; estadoPreco: { [rota]: 'atual'|'desatualizado' }; ancorasNovas: { [rota]: 'dd/mm' }
  function tabelaEstatisticas(est, estadoPreco, ancorasNovas) {
    let h = '<table><tr><th>Rota</th><th>Mediana</th><th>Percentil 25</th><th>Menor já visto</th><th>Dias de histórico válido</th></tr>';
    for (const e of est) {
      const desat = estadoPreco && estadoPreco[e.rota] === 'desatualizado' ? ' <b>(desatualizado)</b>' : '';
      const nova = ancorasNovas && ancorasNovas[e.rota] ? ' <small>âncora nova desde ' + esc(ancorasNovas[e.rota]) + ', histórico do zero</small>' : '';
      h += '<tr><td>' + esc(e.rota) + desat + nova + '</td><td>' + reais(e.mediana) + '</td><td>' + reais(e.p25) + '</td><td>' + reais(e.menor_ja_visto) + '</td><td>' + esc(e.dias_historico_valido) + ' de 14</td></tr>';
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

  return { mapaCalor, tabelaEstatisticas, custosRoteiros, saudeFontes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PainelV14;
