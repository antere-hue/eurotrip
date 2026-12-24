// v14/link_oferta.js — o link para abrir a passagem (pedido de 24/12/2026). Usado pelo resumo das 7h e pelo painel.
// O link salvo em voos.ofertas abre a busca no Google Voos (rota, datas, 2 adultos, até 1 escala), não o voo exato:
// companhia, conexão e duração ajudam a achar o voo na lista. Oferta de calendário não tem link salvo; aí a mesma
// busca é montada aqui, no formato "tfs" que a SerpApi devolve (o teste confere que dá o mesmo texto do link salvo).
// Bilhetes separados viram duas buscas só de ida: a da ida e a da volta. Sem require e sem Buffer.

const LinkOferta = (function () {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const HOSTS = /^https:\/\/www\.(google\.com\/travel\/flights|aviasales\.com\/search\/)/;

  function base64url(b) {
    let s = '';
    for (let i = 0; i < b.length; i += 3) {
      const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
      const falta = Math.max(0, i + 3 - b.length);
      s += (B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]).slice(0, 4 - falta);
    }
    return s;
  }
  const letras = (t) => Array.from(t).map((c) => c.charCodeAt(0));
  const campo = (tag, bytes) => [tag, bytes.length].concat(bytes);

  // trechos: [{ de, para, data }]. Tipo da busca: 1 ida e volta, 2 só ida, 3 vários trechos (volta por outra cidade). 2 adultos, no máximo 1 escala, econômica.
  function busca(trechos) {
    const aero = (a) => [8, 1].concat(campo(18, letras(a)));
    const [a, z] = trechos;
    const tipo = !z ? 2 : a.de === z.para && a.para === z.de ? 1 : 3;
    let b = [8, 28, 16, 2];
    for (const t of trechos) {
      if (!/^[A-Z]{3}$/.test(t.de || '') || !/^[A-Z]{3}$/.test(t.para || '') || !/^\d{4}-\d{2}-\d{2}$/.test(t.data || '')) return null;
      b = b.concat(campo(26, campo(18, letras(t.data)).concat([40, 1], campo(106, aero(t.de)), campo(114, aero(t.para)))));
    }
    b = b.concat([64, 1, 64, 1, 72, 1, 112, 1, 152, 1, tipo]);
    return 'https://www.google.com/travel/flights?hl=pt&gl=br&curr=BRL&tfs=' + base64url(b);
  }

  const separados = (o) => Number(o.bilhetes) === 2 || o.retorno_separado === true;

  // Devolve [{ nome, url }]: um link, dois (bilhetes separados) ou nenhum. Só sites conhecidos, sempre https.
  function links(o) {
    const data = (d) => String(d || '').slice(0, 10);
    const ok = (u) => (typeof u === 'string' && HOSTS.test(u) ? u : null);
    const ida = { de: o.aeroporto_ida_origem, para: o.aeroporto_ida_destino, data: data(o.data_ida) };
    const volta = { de: o.aeroporto_volta_origem, para: o.aeroporto_volta_destino, data: data(o.data_volta) };
    const pares = separados(o) ? [['Abrir a ida', ok(o.link) || busca([ida])], ['Abrir a volta', ok(o.link_volta) || busca([volta])]]
      : [['Abrir', ok(o.link) || busca([ida, volta])]];
    return pares.filter((p) => p[1]).map((p) => ({ nome: p[0] + ' no ' + (p[1].indexOf('aviasales') > 0 ? 'Aviasales' : 'Google Voos'), url: p[1] }));
  }

  // "British Airways · 1 escala em LHR · ida em 20h10"; null quando a fonte não informou nada (calendário).
  // No bilhete único, companhia, escala e duração são as do voo de ida (o Google lista as idas com o preço de ida e
  // volta); nos separados, a duração é a do trecho mais longo.
  function voo(o) {
    const p = [];
    if (o.cias && o.cias.length) p.push(o.cias.join(' + '));
    if (o.escalas !== null && o.escalas !== undefined) {
      const n = Number(o.escalas);
      p.push(n === 0 ? 'direto' : n + (n === 1 ? ' escala' : ' escalas') + (o.via && o.via.length ? ' em ' + o.via.join(', ') : ''));
    }
    if (Number(o.duracao_min) > 0) p.push((separados(o) ? 'até ' : 'ida em ') + Math.floor(o.duracao_min / 60) + 'h' + String(o.duracao_min % 60).padStart(2, '0') + (separados(o) ? ' por trecho' : ''));
    return p.length ? p.join(' · ') : null;
  }

  const AVISO = 'ℹ️ Cada link abre a busca (2 adultos), não o voo exato: procure o preço e a companhia na lista. O preço pode ter mudado.';

  // Põe o voo e os links embaixo de cada rota do resumo das 7h. linhas: as do resumo07, com voo e links.
  // Fica aqui, e não no alertas.js, porque aquele arquivo também está colado no W1, que não muda.
  function noTexto(texto, linhas) {
    const saida = [];
    let extra = [];
    for (const t of texto.split('\n')) {
      if (t.slice(0, 3) !== '   ') { saida.push(...extra); extra = []; }
      saida.push(t);
      const l = linhas.find((x) => x.links && t.slice(0, 2) === '• ' && t.indexOf(' ' + x.rota + ': *') > 0);
      if (l) extra = ['   ✈️ ' + (l.voo || 'companhia não informada pela fonte')].concat(l.links.map((k) => '   🔗 ' + k.nome + ': ' + k.url));
    }
    return saida.concat(extra).join('\n');
  }

  return { links, voo, busca, noTexto, AVISO };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = LinkOferta;
