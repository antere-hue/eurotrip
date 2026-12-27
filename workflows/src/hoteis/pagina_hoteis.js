// hoteis/pagina_hoteis.js — a página de hospedagem: filtros (faixa por noite, nota, cidade, saída e dias), hotéis de cada
// cidade com o histórico guardado, e a gravação da faixa. Precisa de PaginaBase, Periodo e Hoteis colados antes. Sem require.
//
// Dois tokens abrem a página: o do painel (ver e filtrar) e o de escrita do formulário (também salvar). Nenhum HTML leva o
// token: os links e o botão Ver mudam só os outros parâmetros do endereço, no navegador, como nas abas do painel.

const PaginaHoteis = (function () {
  const CAMPOS = ['cidade', 'preco_de', 'preco_ate', 'nota', 'saida', 'dias'];
  const euros = (v) => '€ ' + Math.round(Number(v)).toLocaleString('pt-BR');
  const nota1 = (v) => Number(v).toFixed(1).replace('.', ',');
  const tem = (v) => v !== undefined && v !== null && String(v).trim() !== '';
  // Aceita 100, 100,50 e 1.200. Qualquer outra coisa é null.
  function numero(t) {
    const s = String(t).trim().replace(/^€\s*/, '');
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d{1,6}([.,]\d{1,2})?$/.test(s)) return null;
    return Number(/^\d{1,3}(\.\d{3})+(,|$)/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(',', '.'));
  }

  // q: os campos como texto (endereço ou formulário). salvo: o período (Periodo.salvo). Campo com erro fica de fora, com aviso.
  // Sem saída, vale a data de referência da coleta; sem preço ou nota, vale a faixa salva de cada cidade.
  function filtro(q, salvo, cfg) {
    const e = q || {}, L = cfg.limites_duros, erros = [];
    // Vindo do menu do painel, o endereço traz o período da barra: a saída de referência segue o meio dele.
    const per = Periodo.validar(e, salvo, cfg).periodo;
    const f = { cidade: null, preco_de: null, preco_ate: null, nota: null, saida: Hoteis.saidaRef(per), dias: per.dias_principal };
    if (tem(e.cidade)) {
      const c = cfg.hoteis.cidades.find((x) => x.cidade === String(e.cidade).trim());
      if (c) f.cidade = c.cidade; else erros.push('Cidade fora da lista.');
    }
    const valor = (k, nome, max) => {
      if (!tem(e[k])) return null;
      const n = numero(e[k]);
      if (n === null || n > max) { erros.push(nome + ' tem de ser um número de 0 a ' + max.toLocaleString('pt-BR') + '.'); return null; }
      return n;
    };
    f.preco_de = valor('preco_de', 'O preço mínimo', cfg.hoteis.preco_max_aceito);
    f.preco_ate = valor('preco_ate', 'O preço máximo', cfg.hoteis.preco_max_aceito);
    f.nota = valor('nota', 'A nota mínima', 5);
    if (f.preco_ate !== null && f.preco_ate <= (f.preco_de || 0)) { erros.push('O preço máximo tem de ser maior que o mínimo.'); f.preco_de = null; f.preco_ate = null; }
    // ida: a saída escolhida no painel, que vem no link do menu. A desta página (saida) vence.
    if (tem(e.saida) || tem(e.ida)) {
      const s = String(tem(e.saida) ? e.saida : e.ida).trim();
      if (Periodo.dataValida(s) && s >= L.ida_de && s <= L.ida_ate) f.saida = s;
      else erros.push('A saída tem de ser de ' + Periodo.br(L.ida_de) + ' a ' + Periodo.br(L.ida_ate) + '.');
    }
    if (tem(e.dias)) {
      const n = /^\d{1,2}$/.test(String(e.dias).trim()) ? Number(e.dias) : 0;
      if (n >= L.noites_min && n <= L.noites_max) f.dias = n;
      else erros.push('A duração tem de ser de ' + L.noites_min + ' a ' + L.noites_max + ' dias.');
    }
    return { filtro: f, erros };
  }

  // Para salvar, o máximo é obrigatório; mínimo vazio é 0. Cidade vazia vale para todas.
  function faixaParaSalvar(r) {
    const f = r.filtro, erros = r.erros.slice();
    if (f.preco_ate === null && !erros.length) erros.push('Para salvar, informe o preço máximo por noite.');
    return { ok: !erros.length, erros, faixa: { cidade: f.cidade, preco_min: f.preco_de || 0, preco_max: f.preco_ate, nota_min: f.nota } };
  }

  function linkBooking(texto, est, faixa) {
    const p = [['ss', texto], ['checkin', est.check_in], ['checkout', est.check_out], ['group_adults', 2], ['no_rooms', 1], ['selected_currency', 'EUR']];
    if (faixa) p.push(['nflt', 'price=EUR-' + (faixa.de > 0 ? Math.floor(faixa.de) : 'min') + '-' + Math.ceil(faixa.ate) + '-1']);
    return 'https://www.booking.com/searchresults.pt-br.html?' + p.map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  }

  const CSS = '.hotel{border-top:1px solid #eee;padding:10px 0}.hotel b{font-size:15px}.preco{float:right;text-align:right;margin-left:10px}.preco b{font-size:17px}' +
    '.hotel p{margin:3px 0;font-size:14px}.hotel:after{content:"";display:block;clear:both}nav{padding:10px 14px 0;max-width:640px;margin:0 auto}nav a{margin-right:14px}' +
    '.fora{color:#666}svg{width:100%;height:auto}.eixo{font-size:17px;fill:#666}button+button{margin-left:8px}';

  // Uma linha só: a diária mais barata dentro da faixa, por coleta. O eixo x é o tempo de verdade.
  function grafico(hist) {
    const p = hist.filter((h) => h.menor !== null).map((h) => ({ t: Date.parse(h.dia + 'T00:00:00Z'), dia: h.dia, v: Number(h.menor) }));
    if (p.length < 2) return '';
    const W = 600, H = 200, E = 66, D = 20, T = 18, B = 34;
    let min = Math.min(...p.map((x) => x.v)), max = Math.max(...p.map((x) => x.v));
    const folga = Math.max(5, (max - min) * 0.15); min = Math.max(0, min - folga); max += folga;
    const t0 = p[0].t, t1 = p[p.length - 1].t;
    const x = (t) => E + ((t - t0) * (W - E - D)) / Math.max(1, t1 - t0), y = (v) => T + ((max - v) * (H - T - B)) / (max - min);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Diária mais barata na faixa, por coleta">';
    for (const v of [min, (min + max) / 2, max]) s += '<line x1="' + E + '" x2="' + (W - D) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" stroke="#e6e3dc"/>' +
      '<text class="eixo" x="' + (E - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end">' + euros(v) + '</text>';
    s += '<text class="eixo" x="' + E + '" y="' + (H - 6) + '">' + Periodo.ddmm(p[0].dia) + '</text><text class="eixo" x="' + (W - D) + '" y="' + (H - 6) + '" text-anchor="end">' + Periodo.ddmm(p[p.length - 1].dia) + '</text>' +
      '<polyline fill="none" stroke="#3A34D6" stroke-width="2" points="' + p.map((q) => x(q.t).toFixed(1) + ',' + y(q.v).toFixed(1)).join(' ') + '"/>';
    for (const q of p) s += '<circle cx="' + x(q.t).toFixed(1) + '" cy="' + y(q.v).toFixed(1) + '" r="4" fill="#3A34D6" stroke="#fff" stroke-width="2"><title>' + Periodo.br(q.dia) + ': ' + euros(q.v) + ' por noite</title></circle>';
    return s + '</svg>';
  }

  function historico(hist) {
    const esc = PaginaBase.esc;
    if (!hist.length) return '';
    const linhas = hist.slice().reverse().map((h) => '<tr><td style="width:auto;font-weight:400">' + esc(Periodo.br(h.dia)) + '</td><td>' + (h.menor === null ? 'nenhum na faixa' : euros(h.menor)) + '</td><td>' + Number(h.na_faixa) + ' de ' + Number(h.vistos) + '</td></tr>').join('');
    return '<h3>Histórico da diária mais barata na faixa</h3>' + (grafico(hist) || '<p><small>O gráfico aparece a partir da segunda coleta com hotel na faixa.</small></p>') +
      '<details><summary>Ver as ' + hist.length + ' coletas</summary><table><tr><td style="width:auto">Coleta</td><td><b>Mais barata</b></td><td><b>Na faixa</b></td></tr>' + linhas + '</table></details>';
  }

  function cartao(h, est, eur, c, faixa) {
    const esc = PaginaBase.esc, km = Hoteis.distanciaKm(h.lat, h.lng, c), noites = Number(h.noites);
    const partes = [];
    if (h.nota !== null) partes.push('★ ' + nota1(h.nota) + ' de 5' + (h.avaliacoes ? ' (' + Number(h.avaliacoes).toLocaleString('pt-BR') + ' avaliações)' : ''));
    if (h.classe) partes.push(Number(h.classe) + ' estrelas');
    if (km !== null) partes.push(km.toFixed(1).replace('.', ',') + ' km ' + c.ref);
    let muda = '';
    if (h.anterior !== null && h.anterior !== undefined) {
      const d = Math.round(Number(h.diaria) - Number(h.anterior));
      muda = d === 0 ? 'Mesmo preço da coleta anterior.' : (d < 0 ? '📉 Caiu ' : '📈 Subiu ') + euros(Math.abs(d)) + ' por noite desde a coleta anterior.';
      if (Number(h.menor_visto) < Number(h.diaria)) muda += ' Menor já visto: ' + euros(h.menor_visto) + '.';
    }
    const links = (h.link ? '<a href="' + esc(h.link) + '" target="_blank" rel="noreferrer noopener">Site do hotel</a> · ' : '') +
      '<a href="' + esc(linkBooking(h.hotel + ', ' + h.cidade + ', Itália', est)) + '" target="_blank" rel="noreferrer noopener">Procurar no Booking</a>';
    return '<div class="hotel' + (faixa ? '' : ' fora') + '"><div class="preco"><b>' + euros(h.diaria) + '</b> por noite<br><small>' + euros(h.total) + ' por ' + noites + (noites === 1 ? ' noite' : ' noites') +
      (eur ? '<br>≈ ' + PaginaBase.reais(Number(h.total) * eur) : '') + '</small></div><b>' + esc(h.hotel) + '</b><p>' + esc(partes.join(' · ')) + '</p>' + (muda ? '<p>' + esc(muda) + '</p>' : '') + '<p>' + links + '</p></div>';
  }

  function secao(est, d, eur, cfg, agora) {
    const esc = PaginaBase.esc, c = cfg.hoteis.cidades.find((x) => x.cidade === est.cidade);
    const f = d.faixa, noites = (n) => n + (n === 1 ? ' noite' : ' noites');
    const datas = (x) => Periodo.ddmm(x.check_in) + ' a ' + Periodo.ddmm(x.check_out);
    const faixaTxt = (Number(f.de) > 0 ? euros(f.de) + ' a ' : 'até ') + euros(f.ate) + ' por noite, nota ' + nota1(f.nota) + ' ou mais';
    let s = '<section><h2>' + esc(est.cidade) + ' · ' + noites(est.noites) + '</h2><p>' + datas(est) + ' · ' + esc(faixaTxt) + '</p>';
    const livre = '<p><a href="' + esc(linkBooking(est.cidade + ', Itália', est, f)) + '" target="_blank" rel="noreferrer noopener">Procurar ' + esc(est.cidade) + ' no Booking nestas datas</a></p>';
    const t = d.tentativa;
    if (!d.visto) {
      const porque = !t ? 'Ainda não houve busca nesta cidade. A coleta visita uma cidade por dia.'
        : t.status === 'erro' ? 'A última busca, em ' + Periodo.br(t.dia) + ', falhou. A cidade volta na próxima rodada.'
          : 'A última busca, em ' + Periodo.br(t.dia) + ', não trouxe hotel com cancelamento grátis para estas datas.';
      return s + '<p class="aviso">' + esc(porque) + '</p>' + livre + '</section>';
    }
    const v = d.visto, dias = Math.floor((Date.parse(agora) - Date.parse(v.coletado_em)) / 86400000);
    s += '<p><small>Preços vistos em ' + Periodo.br(v.dia) + (dias > 0 ? ' (há ' + dias + (dias === 1 ? ' dia' : ' dias') + ')' : ' (hoje)') + ', com cancelamento grátis.</small></p>';
    if (v.check_in !== est.check_in || v.check_out !== est.check_out) s += '<p class="aviso">Ainda não há preço para ' + datas(est) + '. Abaixo, os de ' + datas(v) + ', as datas mais próximas já pesquisadas.</p>';
    const hs = d.hoteis || [], dentro = hs.filter((h) => h.na_faixa), M = cfg.hoteis.max_linhas;
    // Na faixa: melhor nota primeiro; no empate, o mais barato.
    dentro.sort((a, b) => Number(b.nota) - Number(a.nota) || Number(a.diaria) - Number(b.diaria));
    const estV = { check_in: v.check_in, check_out: v.check_out };
    if (dentro.length) {
      s += dentro.slice(0, M).map((h) => cartao(h, estV, eur, c, true)).join('');
      if (dentro.length > M) s += '<details><summary>Mais ' + (dentro.length - M) + ' na faixa</summary>' + dentro.slice(M).map((h) => cartao(h, estV, eur, c, true)).join('') + '</details>';
    } else {
      s += '<p class="aviso">Nenhum hotel na faixa nesta coleta.' + (hs.length ? ' Os mais baratos encontrados:' : '') + '</p>' + hs.slice().sort((a, b) => Number(a.diaria) - Number(b.diaria)).slice(0, 3).map((h) => cartao(h, estV, eur, c, false)).join('');
    }
    return s + livre + historico(d.historico || []) + '</section>';
  }

  // Só no navegador: Ver troca os parâmetros do endereço e mantém o resto (o token). Enter no formulário faz o mesmo.
  const SCRIPT = '(function(){var f=document.getElementById("filtro");function ver(){var u=new URL(location.href);' + JSON.stringify(CAMPOS) + '.forEach(function(k){var v=f.elements[k].value;if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);});location.href=u.href;}' +
    'document.getElementById("ver").addEventListener("click",ver);f.addEventListener("keydown",function(e){if(e.key==="Enter"&&e.target.tagName==="INPUT"){e.preventDefault();ver();}});' +
    'document.querySelectorAll("a[data-ir]").forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();var u=new URL(location.href),t=u.searchParams.get("token");u.pathname=u.pathname.replace(/[^/]+$/,a.getAttribute("data-ir"));u.search="";if(t)u.searchParams.set("token",t);location.href=u.href;});});})();';

  // x: { filtro, estadias, erros, aviso, escrita, dados: { cidades: { nome: {...} }, eur_brl } | null, agora }
  function pagina(x, cfg) {
    const esc = PaginaBase.esc, f = x.filtro, L = cfg.limites_duros;
    const v = (k) => (f[k] === null ? '' : esc(String(f[k]).replace('.', ',')));
    let corpo = x.erros.length ? '<section class="erro"><b>Confira:</b><ul>' + x.erros.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ul></section>' : '';
    if (x.aviso) corpo += '<section class="' + (x.aviso.ok ? 'ok' : 'erro') + '">' + esc(x.aviso.texto) + '</section>';
    corpo += '<section><form id="filtro" method="post"><label for="cidade">Cidade</label><select id="cidade" name="cidade"><option value="">Todas</option>' +
      cfg.hoteis.cidades.map((c) => '<option' + (c.cidade === f.cidade ? ' selected' : '') + '>' + esc(c.cidade) + '</option>').join('') + '</select>' +
      '<div class="lado"><div><label for="preco_de">Por noite, de (€)</label><input id="preco_de" name="preco_de" inputmode="decimal" placeholder="faixa salva" value="' + v('preco_de') + '"></div>' +
      '<div><label for="preco_ate">até (€)</label><input id="preco_ate" name="preco_ate" inputmode="decimal" placeholder="faixa salva" value="' + v('preco_ate') + '"></div>' +
      '<div><label for="nota">Nota mínima</label><input id="nota" name="nota" inputmode="decimal" placeholder="faixa salva" value="' + v('nota') + '"></div></div>' +
      '<div class="lado"><div><label for="saida">Saída do Brasil</label><input id="saida" name="saida" type="date" min="' + L.ida_de + '" max="' + L.ida_ate + '" value="' + esc(f.saida) + '"></div>' +
      '<div><label for="dias">Dias de viagem</label><input id="dias" name="dias" type="number" min="' + L.noites_min + '" max="' + L.noites_max + '" value="' + esc(f.dias) + '"></div></div>' +
      '<button type="button" id="ver">Ver</button>' + (x.escrita ? '<button class="claro" name="acao" value="salvar_faixa">Salvar esta faixa</button>' : '') + '</form>' +
      '<p><small>Quarto para 2 adultos, preço do quarto. A nota vai até 5. ' + (x.escrita ? '<b>Salvar</b> guarda preço e nota para a cidade escolhida, ou para todas. A saída e os dias não são salvos aqui: a coleta segue o período da viagem.'
        : 'Para salvar a faixa, abra esta página pelo link do formulário.') + ' A taxa de turismo da cidade costuma ser paga no hotel, à parte.</small></p></section>';
    if (!x.dados) corpo += '<section class="erro">Não consegui ler o histórico agora. Tente de novo em alguns minutos.</section>';
    else {
      const lista = x.estadias.filter((e) => !f.cidade || e.cidade === f.cidade);
      if (!lista.length) corpo += '<section class="aviso">' + (f.cidade ? esc(f.cidade) + ' fica fora do roteiro com ' + f.dias + ' dias. Aumente a duração para ver.' : 'Nenhuma cidade no roteiro.') + '</section>';
      corpo += lista.map((e) => (x.dados.cidades[e.cidade] ? secao(e, x.dados.cidades[e.cidade], x.dados.eur_brl === null ? null : Number(x.dados.eur_brl), cfg, x.agora) : '')).join('');
    }
    const nav = '<nav>' + (x.escrita ? '<a href="#" data-ir="voos-italia-confirmar">← Pesquisa de voos</a>' : '<a href="#" data-ir="voos-italia">← Painel de passagens</a>') + '</nav>';
    const html = PaginaBase.moldura(corpo, '🏨 Hotéis · Itália Out/2027', 'Preço por noite para o casal. ' + (x.escrita ? 'Link pessoal de escrita: não repasse.' : 'Link pessoal: não repasse.'));
    return html.replace('</style>', () => CSS + '</style>').replace('<main>', () => nav + '<main>').replace('</body>', () => '<script>' + SCRIPT + '</script></body>');
  }

  return { CAMPOS, numero, filtro, faixaParaSalvar, linkBooking, grafico, pagina };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PaginaHoteis;
