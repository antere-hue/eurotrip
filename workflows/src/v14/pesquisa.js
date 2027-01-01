// v14/pesquisa.js — a página de pesquisa do W6 (pedido de 26/12/2026): o Rodrigo dá datas e aeroportos e recebe o que
// há no histórico do monitor, o que o Aviasales tem agora (gratuito) e, só se tocar no botão, uma busca nova no Google
// Voos (SerpApi, com limite por mês). Registrar um preço visto virou uma segunda página (confirmacao.js).
//
// Colado inteiro nos Code nodes do W6. Sem require; os números vêm de cfg (cfg.pesquisa, cfg.limites_duros,
// cfg.confirmacao_noites). F é o PaginaBase (moldura, legenda, esc, reais); L é o LinkOferta. A página nunca
// escreve o token: todo formulário manda o POST para a própria URL.

const Pesquisa = (function () {
  const dia = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim()) && !isNaN(Date.parse(String(v).trim() + 'T00:00:00Z')) ? String(v).trim() : null);
  const br = (d) => String(d).slice(0, 10).split('-').reverse().join('/');
  const curta = (d) => br(d).slice(0, 5);
  const entre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const quando = (iso) => { const t = new Date(new Date(iso).getTime() - 3 * 3600000).toISOString(); return curta(t) + ' às ' + t.slice(11, 16); };

  // O filtro: { io, id, vo, vd, ida, volta, dias, rota, mesma }. mesma = ida e volta pelo mesmo par (um bilhete comum).
  function filtro(corpo, cfg) {
    const b = corpo || {}, P = cfg.pesquisa, D = cfg.limites_duros, N = cfg.confirmacao_noites;
    const erros = [];
    const s = (v) => String(v || '').trim().toUpperCase();
    const f = { io: s(b.io), id: s(b.id), vo: s(b.vo), vd: s(b.vd), ida: dia(b.ida), volta: dia(b.volta) };
    if (P.origens.indexOf(f.io) < 0 || P.origens.indexOf(f.vd) < 0) erros.push('Escolha o aeroporto de São Paulo na ida e na volta.');
    if (P.italia.indexOf(f.id) < 0 || P.italia.indexOf(f.vo) < 0) erros.push('Escolha na lista o aeroporto da Itália, na chegada e na volta.');
    if (!f.ida || f.ida < D.ida_de || f.ida > D.ida_ate) erros.push('A ida tem de ser entre ' + br(D.ida_de) + ' e ' + br(D.ida_ate) + '.');
    f.dias = f.ida && f.volta ? entre(f.ida, f.volta) : null;
    if (f.dias === null || f.dias < N.min || f.dias > N.max) erros.push('A volta tem de ser de ' + N.min + ' a ' + N.max + ' dias depois da ida.');
    f.mesma = f.io === f.vd && f.id === f.vo;
    f.rota = f.mesma ? f.io + '⇄' + f.id : f.io + '→' + f.id + ' / ' + f.vo + '→' + f.vd;
    return { ok: !erros.length, erros, filtro: f };
  }

  // Aviasales: uma chamada para ida e volta pelo mesmo par, duas (só ida) quando a volta sai de outra cidade. Pede o
  // mês inteiro, porque o cache deles tem poucas datas: a página separa a data exata das próximas.
  function pedidosAviasales(f) {
    const q = (o, d, saida, retorno) => Object.assign({ origin: o, destination: d, departure_at: saida.slice(0, 7), one_way: retorno ? 'false' : 'true',
      currency: 'brl', sorting: 'price', direct: 'false', unique: 'false', limit: 1000, page: 1 }, retorno ? { return_at: retorno.slice(0, 7) } : {});
    if (f.mesma) return [{ perna: 'rt', origem: f.io, destino: f.id, ida_e_volta: true, query: q(f.io, f.id, f.ida, f.volta) }];
    return [{ perna: 'ida', origem: f.io, destino: f.id, ida_e_volta: false, query: q(f.io, f.id, f.ida) },
      { perna: 'volta', origem: f.vo, destino: f.vd, ida_e_volta: false, query: q(f.vo, f.vd, f.volta) }];
  }

  // Google Voos pela SerpApi: a mesma requisição que a coleta usa (tipo 1 ida e volta, tipo 3 volta por outra cidade).
  function pedidoGoogle(f, cfg) {
    const base = f.mesma ? { engine: 'google_flights', type: '1', departure_id: f.io, arrival_id: f.id, outbound_date: f.ida, return_date: f.volta }
      : { engine: 'google_flights', type: '3', multi_city_json: JSON.stringify([
        { departure_id: f.io, arrival_id: f.id, date: f.ida }, { departure_id: f.vo, arrival_id: f.vd, date: f.volta }]) };
    return Object.assign(base, cfg.serpapi_fixos);
  }

  // Pode gastar uma busca? hist: a linha do 10_ler_historico; cota: Cota.estado (null quando ainda não foi lida).
  function podeGoogle(hist, cota, cfg) {
    const resta = Math.max(0, cfg.pesquisa.google_max_mes - (Number(hist.google_mes) || 0));
    if (cota && cota.travado) return { pode: false, resta, motivo: 'A cota gratuita da busca no Google acabou por agora.' + (cota.renova_em ? ' Ela volta em ' + br(cota.renova_em) + '.' : '') };
    if (!resta) return { pode: false, resta, motivo: 'As ' + cfg.pesquisa.google_max_mes + ' buscas no Google deste mês já foram usadas.' };
    return { pode: true, resta, motivo: null };
  }

  const comAeroportos = (f, o) => Object.assign({}, o, { aeroporto_ida_origem: f.io, aeroporto_ida_destino: f.id, aeroporto_volta_origem: f.vo, aeroporto_volta_destino: f.vd });
  const total = (F, v) => '<b>' + F.esc(F.reais(v)) + '</b> <small>(' + F.esc(F.reais(v / 2)) + ' por pessoa)</small>';

  function linha(F, L, titulo, o, links) {
    const voo = L.voo(o);
    return '<li>' + (titulo ? F.esc(titulo) + ': ' : '') + total(F, Number(o.preco_total)) +
      (Number(o.bilhetes) === 2 ? '<br><small>2 bilhetes separados</small>' : '') +
      (voo ? '<br><small>✈️ ' + F.esc(voo) + '</small>' : '') +
      (o.visto ? '<br><small>visto em ' + F.esc(quando(o.visto)) + (o.fonte ? ' · ' + (String(o.fonte).indexOf('aviasales') === 0 ? 'Aviasales' : 'Google Voos') : '') + '</small>' : '') +
      (links || []).map((k) => '<br><a href="' + F.esc(k.url) + '" target="_blank" rel="noopener noreferrer">' + F.esc(k.nome) + '</a>').join('') + '</li>';
  }

  const oculto = (F, f, acao) => '<input type="hidden" name="acao" value="' + acao + '">' +
    ['io', 'id', 'vo', 'vd', 'ida', 'volta'].map((k) => '<input type="hidden" name="' + k + '" value="' + F.esc(f[k] || '') + '">').join('');

  function campos(cfg, v, F, erros) {
    const P = cfg.pesquisa, D = cfg.limites_duros;
    const sel = (nome, lista, atual) => '<select name="' + nome + '">' + lista.map((s) => '<option value="' + s + '"' + (s === atual ? ' selected' : '') + '>' + F.esc(s + ' · ' + F.nomeDe(s)) + '</option>').join('') + '</select>';
    return ((erros || []).length ? '<section class="erro" id="erros"><b>Não pesquisei. Corrija:</b><br>' + erros.map(F.esc).join('<br>') + '</section>' : '') +
      '<section><h2>Pesquisar</h2><form method="post"><input type="hidden" name="acao" value="pesquisar">' +
      '<div class="lado"><div><label>Ida</label><input type="date" name="ida" min="' + D.ida_de + '" max="' + D.ida_ate + '" value="' + F.esc(v.ida || '') + '"></div>' +
      '<div><label>Volta</label><input type="date" name="volta" value="' + F.esc(v.volta || '') + '"></div></div>' +
      '<div class="lado"><div><label>Sai de</label>' + sel('io', P.origens, v.io || 'GRU') + '</div><div><label>Chega em</label>' + sel('id', P.italia, v.id || 'FCO') + '</div></div>' +
      '<div class="lado"><div><label>Volta saindo de</label>' + sel('vo', P.italia, v.vo || 'FCO') + '</div><div><label>Volta para</label>' + sel('vd', P.origens, v.vd || 'GRU') + '</div></div>' +
      '<button type="submit">Pesquisar</button></form></section>';
  }

  function registrar(F, f) {
    return '<section><small>Já simulou a compra e viu o preço na tela de pagamento? Registre para o monitor avaliar se vale comprar.</small>' +
      '<form method="post">' + oculto(F, f || {}, 'abrir_registro') + '<button class="claro" type="submit">Registrar um preço que eu vi</button></form></section>';
  }

  function ajuda(cfg, F) {
    const D = cfg.limites_duros, N = cfg.confirmacao_noites;
    return '<h2>Como preencher</h2><ol>' +
      '<li><b>Datas:</b> ida de ' + br(D.ida_de) + ' a ' + br(D.ida_ate) + ' e volta de ' + N.min + ' a ' + N.max + ' dias depois.</li>' +
      '<li><b>Aeroportos:</b> escolha onde chegam e de onde voltam. Podem ser cidades diferentes, como chegar em Milão e voltar de Roma.</li>' +
      '<li><b>Toque em Pesquisar.</b> A página mostra o histórico do monitor, o preço de agora no Aviasales e um link para abrir no Google Voos.</li></ol>' +
      '<p><small>Os preços são sempre o total para 2 pessoas, com o valor por pessoa entre parênteses.</small></p>' +
      '<h2 style="margin-top:16px">Legenda dos aeroportos</h2>' + F.legenda(cfg.pesquisa.origens.concat(cfg.pesquisa.italia));
  }
  const TITULO = ['🔎 Pesquisar voos · Itália Out/2027', 'Histórico e preço de agora, para 2 pessoas. Link pessoal: não repasse.'];

  // extra: o que entra no fim da página inicial (o acesso ao período da viagem e aos hotéis).
  function form(cfg, valores, erros, F, extra) {
    return F.moldura('<section id="como">' + ajuda(cfg, F) + '</section>' + campos(cfg, valores || {}, F, erros) + registrar(F, valores) + (extra || ''), TITULO[0], TITULO[1]);
  }

  // As ofertas do Aviasales separadas: exatas (a data pedida) e próximas (outras datas do mês, viagem de N.min a N.max dias).
  function separarAviasales(f, respostas, cfg) {
    const N = cfg.confirmacao_noites, D = cfg.limites_duros;
    const barata = (xs) => xs.slice().sort((a, b) => a.preco_total - b.preco_total);
    if (f.mesma) {
      const os = barata((respostas[0] || {}).ofertas || []);
      const umaPorData = {};
      for (const o of os) {
        const k = o.data_ida + o.data_volta;
        if ((o.data_ida !== f.ida || o.data_volta !== f.volta) && o.noites >= N.min && o.noites <= N.max && o.data_ida >= D.ida_de && o.data_ida <= D.ida_ate && !umaPorData[k]) umaPorData[k] = o;
      }
      return { exatas: os.filter((o) => o.data_ida === f.ida && o.data_volta === f.volta), proximas: barata(Object.values(umaPorData)), ida: null, volta: null };
    }
    const perna = (r, d) => barata((r || {}).ofertas || []).filter((o) => o.data_ida === d)[0] || null;
    return { exatas: [], proximas: [], ida: perna(respostas[0], f.ida), volta: perna(respostas[1], f.volta) };
  }

  // d: { filtro, hist, aviasales: [{status, ofertas}], google: null | {status, ofertas, visto, reuso}, pode }
  function resultado(cfg, d, F, L) {
    const f = d.filtro, h = d.hist || {}, max = cfg.pesquisa.max_linhas;
    const avia = d.aviasales || [];
    const a = separarAviasales(f, avia, cfg);
    const buscaGoogle = L.links(comAeroportos(f, { data_ida: f.ida, data_volta: f.volta, bilhetes: 1 }));
    const sec = (titulo, corpo) => '<section><h2>' + titulo + '</h2>' + corpo + '</section>';
    const lista = (xs) => '<ul>' + xs.join('') + '</ul>';
    const datas = (o) => curta(o.data_ida) + ' a ' + curta(o.data_volta) + ', ' + (o.noites === undefined || o.noites === null ? entre(String(o.data_ida).slice(0, 10), String(o.data_volta).slice(0, 10)) : o.noites) + ' dias';
    const linksDe = (o) => L.links(Object.assign(comAeroportos(f, o), { data_ida: o.data_ida || f.ida, data_volta: o.data_volta || f.volta }));

    // ---- preço de agora
    let agora = '';
    if (d.google) {
      const g = d.google;
      agora += '<h3>Google Voos' + (g.reuso ? ' <small>(busca de ' + F.esc(quando(g.visto)) + ', reaproveitada)</small>' : '') + '</h3>';
      if (g.status === 'ok') {
        const os = g.ofertas.slice().sort((x, y) => x.preco_total - y.preco_total).slice(0, max);
        agora += lista(os.map((o) => linha(F, L, null, o, [])));
      } else agora += g.status === 'sem_tarifa' ? '<p>O Google não mostrou nenhum voo com até 1 escala nestas datas.</p>' : '<p class="erro">A busca no Google falhou agora. Tente pelo link abaixo.</p>';
    }
    agora += '<h3>Aviasales <small>(preços vistos por outras pessoas nos últimos dias)</small></h3>';
    if (!avia.length) agora += '<p>Não consultei agora: o limite de consultas deste mês foi atingido.</p>';
    else if (avia.some((r) => r.status === 'erro')) agora += '<p class="erro">O Aviasales não respondeu agora.</p>';
    else if (a.exatas.length) agora += lista(a.exatas.slice(0, max).map((o) => linha(F, L, null, o, linksDe(o))));
    else if (a.ida && a.volta) {
      const soma = a.ida.preco_total + a.volta.preco_total;
      agora += '<p>2 bilhetes separados: ' + total(F, soma) + '</p>' + lista([['Ida', a.ida], ['Volta', a.volta]].map(([n, o]) => linha(F, L, n, Object.assign({}, o, { bilhetes: 1 }), [])));
    } else agora += '<p>Nenhum preço para estas datas exatas.</p>';
    if (a.proximas.length) agora += '<p>Em outras datas:</p>' + lista(a.proximas.slice(0, 3).map((o) => linha(F, L, datas(o), o, linksDe(o))));
    if (!d.google || d.google.status !== 'ok' || d.google.reuso) {
      agora += '<h3>Buscar no Google</h3>';
      agora += d.pode.pode ? '<form method="post">' + oculto(F, f, 'google') + '<button type="submit">Buscar preço de agora no Google</button></form><p><small>Leva até 1 minuto. Restam ' + d.pode.resta + ' de ' + cfg.pesquisa.google_max_mes + ' buscas neste mês, para não faltar cota à coleta diária.</small></p>'
        : '<p class="aviso">' + F.esc(d.pode.motivo) + '</p>';
    }
    if (buscaGoogle.length) agora += '<p><a href="' + F.esc(buscaGoogle[0].url) + '" target="_blank" rel="noopener noreferrer">Abrir esta pesquisa no Google Voos</a> <small>(grátis, sem limite)</small></p>';

    // ---- histórico do monitor
    let hist = '';
    const ex = h.exatas || [], px = h.proximas || [], r = h.rota || null;
    if (d.hist_falhou) hist = '<p class="erro">Não consegui ler o histórico agora. Tente de novo em um minuto.</p>';
    else if (!r || !Number(r.n)) {
      hist = '<p>O monitor ainda não tem histórico de ' + F.esc(f.rota) + '. A coleta automática acompanha a chegada em Roma ou Milão, com volta por Roma, Nápoles, Bari ou Brindisi.</p>';
    } else {
      hist += '<h3>Nestas datas</h3>' + (ex.length ? lista(ex.slice(0, max).map((o) => linha(F, L, null, o, linksDe(o)))) : '<p>Nenhum preço guardado para estas datas exatas.</p>');
      if (h.exata_min) hist += '<p>Menor já visto nestas datas: ' + total(F, Number(h.exata_min.preco_total)) + '<br><small>em ' + F.esc(quando(h.exata_min.visto)) + '</small></p>';
      if (px.length) hist += '<h3>Datas próximas, últimos 7 dias</h3>' + lista(px.slice(0, max).map((o) => linha(F, L, datas(o), o, linksDe(o))));
      hist += '<h3>Esta rota, em qualquer data</h3><p>Menor preço em 30 dias: ' + total(F, Number(r.menor)) + '<br><small>viagem de ' + F.esc(datas(r)) + '</small></p>';
    }
    if (h.roma && h.roma.preco_total) hist += '<h3>Para comparar: ida e volta por Roma, nas mesmas datas</h3>' + lista([linha(F, L, null, h.roma, [])]);

    return F.moldura('<section id="como"><details><summary>Como preencher e legenda dos aeroportos</summary>' + ajuda(cfg, F) + '</details></section>' +
      '<section><h2>' + F.esc(F.nomeDe(f.io)) + ' → ' + F.esc(F.nomeDe(f.id)) + '<br>' + F.esc(F.nomeDe(f.vo)) + ' → ' + F.esc(F.nomeDe(f.vd)) + '</h2><p>' + br(f.ida) + ' a ' + br(f.volta) + ' · ' + f.dias + ' dias · 2 pessoas</p></section>' +
      sec('Preço de agora', agora) + sec('Histórico do monitor', hist) + campos(cfg, f, F, []) + registrar(F, f) +
      '<section><small>O preço pode mudar até a compra. Confira a mala de 23 kg antes de pagar.</small></section>', TITULO[0], TITULO[1]);
  }

  // O que volta para o formulário de registro já preenchido.
  function paraRegistro(corpo, cfg) {
    const b = corpo || {};
    const rota = Object.keys(cfg.rotas_retorno).find((r) => cfg.rotas_retorno[r] === b.vo && cfg.rotas_chegada[r] === b.id);
    const v = { data_ida: dia(b.ida) || '', data_volta: dia(b.volta) || '' };
    return rota ? Object.assign(v, { rota, aeroporto_ida_origem: b.io, aeroporto_ida_destino: b.id, aeroporto_volta_origem: b.vo, aeroporto_volta_destino: b.vd }) : v;
  }

  // Linha para voos.buscas. O nome da rota leva "pesquisa " na frente para a coleta nunca confundir com uma busca dela.
  function linhaBusca(f, x) {
    const dados = { origem: 'formulario', filtro: { io: f.io, id: f.id, vo: f.vo, vd: f.vd, ida: f.ida, volta: f.volta }, pedido: x.pedido };
    if (x.fonte === 'serpapi_flights' && x.status === 'ok') {
      dados.ofertas = x.ofertas.slice().sort((a, b) => a.preco_total - b.preco_total).slice(0, 10).map((o) => ({ preco_total: o.preco_total, cias: o.cias, escalas: o.escalas, via: o.via, duracao_min: o.duracao_min, bilhetes: 1, bagagem_despachada: o.bagagem_despachada }));
    }
    return { fonte: x.fonte, modo: 'detalhe', rota: 'pesquisa ' + f.rota, perna: x.perna, data_ida: x.perna === 'volta' ? null : f.ida, data_volta: x.perna === 'ida' ? null : f.volta,
      noites: x.perna === 'rt' ? f.dias : null, adultos: 2, status: x.status, erro_detalhe: x.erro_detalhe ? String(x.erro_detalhe).slice(0, 300) : null,
      cota_consumida: x.fonte === 'serpapi_flights' ? 1 : 0, requisicao: dados };
  }

  return { filtro, pedidosAviasales, pedidoGoogle, podeGoogle, form, resultado, paraRegistro, linhaBusca, separarAviasales };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Pesquisa;
