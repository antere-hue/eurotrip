// v14/roteiro_norte.js — aba "Roteiro norte" (pedido de 01/01/2027, seção 16): um rascunho para mexer nas cidades, nos
// trajetos e no voo. Tudo acontece no navegador: não grava no banco, não chama fonte nem gasta cota. O plano fica no
// endereço (?plano=) e, onde o navegador deixa, no aparelho. Os preços são os que a coleta já guardou (04l_ler_norte).
// nucleo() e tela() vão para a página como texto (toString): não podem usar nada de fora delas. Sem require.

const RoteiroNorte = (function () {
  // Dados e contas, sem tela. Testado no Node e usado igual no navegador.
  function nucleo() {
    // id: [nome, longitude, latitude, lado do rótulo, [dia da chegada, dias seguintes...], bate-volta ou parada]
    const C = {
      mil: ['Milão', 9.19, 45.46, 'o', ['Duomo, Galleria Vittorio Emanuele e fim de tarde nos Navigli.', 'Última Ceia (reserva com bastante antecedência), Castelo Sforzesco e Brera.', 'Dia livre em Milão, ou bate-volta ao Lago de Como.'], 'Duomo e a Galleria, entre um trem e outro.'],
      com: ['Lago de Como', 9.08, 45.81, 'n', ['Beira do lago em Como e funicular até Brunate.', 'Barco até Bellagio e Varenna.'], 'Como e barco até Bellagio.'],
      tur: ['Turim', 7.68, 45.07, 'n', ['Praças do centro e Mole Antonelliana.', 'Museu Egípcio.'], 'Centro histórico e Mole Antonelliana.'],
      gen: ['Gênova', 8.93, 44.41, 'n', ['Centro histórico e Porto Antico.', 'Boccadasse ou Camogli.'], 'Centro histórico e Porto Antico.'],
      ver: ['Verona', 10.99, 45.44, 'n', ['Arena, Piazza delle Erbe e Ponte Pietra.', 'Castelvecchio e Castel San Pietro.'], 'Arena, Piazza delle Erbe e almoço. Deixar as malas no guarda-volumes da estação.'],
      pad: ['Pádua', 11.88, 45.41, 's', ['Capela Scrovegni (com hora marcada) e Prato della Valle.'], 'Capela Scrovegni (com hora marcada) e Prato della Valle.'],
      vce: ['Veneza', 12.33, 45.44, 'n', ['Vaporetto pelo Grande Canal, Rialto e San Marco no fim da tarde, quando quem veio passar o dia já foi.', 'Palácio Ducal cedo, Accademia e Zattere.', 'Murano e Burano.'], 'Rialto e San Marco.'],
      bol: ['Bolonha', 11.34, 44.49, 'o', ['Piazza Maggiore, pórticos e Quadrilatero.', 'Santo Stefano e a subida a San Luca.'], 'Piazza Maggiore, pórticos e almoço no Quadrilatero.'],
      flo: ['Florença', 11.26, 43.77, 'e', ['Duomo, Ponte Vecchio e pôr do sol no Piazzale Michelangelo.', 'Uffizi e Accademia, com hora marcada.', 'Oltrarno, Palazzo Pitti e jardins de Boboli.', 'Dia livre, ou vinícolas do Chianti.'], 'Duomo e Ponte Vecchio.'],
      sie: ['Siena', 11.33, 43.32, 'e', ['Piazza del Campo e Duomo.', 'San Gimignano ou Chianti.'], 'Piazza del Campo e Duomo.'],
      luc: ['Lucca', 10.5, 43.84, 'n', ['Muralhas de bicicleta e Piazza dell’Anfiteatro.'], 'Volta pelas muralhas e Piazza dell’Anfiteatro.'],
      pis: ['Pisa', 10.4, 43.72, 's', ['Praça dos Milagres e a torre.'], 'A torre e a Praça dos Milagres: cerca de 2 horas bastam.'],
      spe: ['Cinque Terre', 9.82, 44.1, 'o', ['Check-in em La Spezia e fim de tarde em Riomaggiore, de trem.', 'As outras vilas de trem: Monterosso, Vernazza, Corniglia e Manarola.', 'Trilha entre as vilas (se estiver aberta) ou barco até Portovenere.'], 'Uma ou duas vilas de trem a partir de La Spezia.'],
      orv: ['Orvieto', 12.11, 42.72, 'n', ['Duomo, Poço de São Patrício e a cidade subterrânea.'], 'Duomo e Poço de São Patrício. Funicular da estação até o centro.'],
      rom: ['Roma', 12.5, 41.9, 'e', ['Pantheon, Piazza Navona, Fontana di Trevi e noite em Trastevere.', 'Coliseu logo cedo (com hora marcada), Fórum e Palatino.', 'Museus Vaticanos na primeira entrada e Basílica de São Pedro.', 'Galeria Borghese (reserva obrigatória) e o que ficou para trás.'], 'Pantheon e Fontana di Trevi.'],
      nap: ['Nápoles', 14.27, 40.87, 'n', ['Spaccanapoli, Cristo Velado e Lungomare.', 'Pompeia ou Museu Arqueológico.'], 'Spaccanapoli e pizza na Via dei Tribunali.'],
      sor: ['Sorrento', 14.37, 40.63, 'o', ['Centro e pôr do sol na Marina Grande.', 'Ilha de Capri, de ferry.', 'Positano e Amalfi.'], 'Centro e mirante sobre a baía.'],
    };
    // de, para: [trem em minutos, 1 se consultado em site de venda de passagem em 01/01/2027 (0 é estimativa), carro em minutos (sempre estimativa)]
    const T = {
      'mil-ver': [80, 1, 110], 'mil-vce': [135, 1, 180], 'ver-vce': [60, 1, 85], 'ver-bol': [52, 1, 95], 'vce-bol': [80, 1, 110], 'bol-flo': [37, 1, 85], 'vce-flo': [120, 1, 180],
      'flo-sie': [95, 1, 70], 'flo-spe': [130, 1, 110], 'spe-rom': [195, 1, 255], 'pis-spe': [70, 1, 60], 'flo-orv': [125, 1, 115], 'orv-rom': [75, 1, 90], 'mil-bol': [65, 1, 150], 'mil-flo': [135, 1, 220],
      'mil-rom': [180, 1, 360], 'vce-rom': [240, 0, 345], 'flo-rom': [95, 0, 195], 'mil-com': [40, 0, 60], 'mil-tur': [60, 0, 110], 'mil-gen': [100, 0, 120], 'gen-spe': [80, 0, 80], 'mil-spe': [190, 0, 160],
      'ver-pad': [50, 0, 60], 'pad-vce': [30, 0, 40], 'pad-bol': [65, 0, 80], 'flo-pis': [60, 0, 75], 'flo-luc': [85, 0, 60], 'luc-pis': [30, 0, 30], 'luc-spe': [80, 0, 60], 'pis-rom': [165, 0, 225],
      'sie-orv': [120, 0, 100], 'sie-rom': [195, 0, 170], 'rom-nap': [70, 0, 150], 'nap-sor': [70, 0, 70], 'rom-sor': [180, 0, 190],
    };
    const A = { MXP: ['Milão', 'mil'], VCE: ['Veneza', 'vce'], BLQ: ['Bolonha', 'bol'], FLR: ['Florença', 'flo'], PSA: ['Pisa', 'pis'], FCO: ['Roma', 'rom'], NAP: ['Nápoles', 'nap'] };
    const L = { ida_de: '2027-10-01', ida_ate: '2027-10-21', dias_max: 30, cidades: 20 };
    // t: 'd' dorme, 'p' parada no caminho, 'b' bate-volta da última cidade em que dorme. m: 't' trem ou 'c' carro para chegar lá.
    // Saída em 04/10 (segunda), chegada em Milão na terça: 13 noites, 14 dias.
    const PADRAO = '20271004.MXP.FCO.mil3t-ver0t-vce1t-bol0t-flo3t-sieBt-spe2t-rom4t';

    const soma = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const semana = (d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T00:00:00Z').getUTCDay()];
    const ddmm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
    const tempo = (m) => (m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : ''));

    function escrever(p) {
      return p.ida.replace(/-/g, '') + '.' + p.chega + '.' + p.volta + '.' + p.itens.map((x) => x.c + (x.t === 'b' ? 'B' : x.t === 'p' ? 0 : x.n) + x.m).join('-');
    }
    // Só aceita o formato exato, com cidades e aeroportos conhecidos; qualquer outra coisa devolve null.
    function ler(txt) {
      const m = /^(\d{4})(\d{2})(\d{2})\.([A-Z]{3})\.([A-Z]{3})\.([a-zB0-9-]+)$/.exec(String(txt || ''));
      if (!m || !A[m[4]] || !A[m[5]]) return null;
      const ida = m[1] + '-' + m[2] + '-' + m[3], itens = [];
      if (ida < L.ida_de || ida > L.ida_ate) return null;
      for (const s of m[6].split('-')) {
        const k = /^([a-z]{3})(B|\d{1,2})([tc])$/.exec(s);
        if (!k || !Object.prototype.hasOwnProperty.call(C, k[1])) return null;
        itens.push({ c: k[1], t: k[2] === 'B' ? 'b' : Number(k[2]) ? 'd' : 'p', n: k[2] === 'B' ? 0 : Number(k[2]), m: k[3] });
      }
      const p = { ida, chega: m[4], volta: m[5], itens };
      return itens.length > L.cidades || noites(p) < 1 || noites(p) >= L.dias_max ? null : p;
    }
    const noites = (p) => p.itens.reduce((s, x) => s + x.n, 0);
    const par = (a, b) => T[a + '-' + b] || T[b + '-' + a] || null;

    // Tempo entre duas cidades: o da tabela ou, sem trecho direto nela, o caminho mais curto (com 15 min por troca de trem).
    function trajeto(a, b, modo) {
      if (a === b) return { min: 0, via: [], conferido: true };
      const i = modo === 'c' ? 2 : 0, d = par(a, b);
      if (d) return { min: d[i], via: [], conferido: modo === 't' && d[1] === 1 };
      const dist = {}, antes = {}, feito = {};
      dist[a] = 0;
      for (;;) {
        const u = Object.keys(dist).filter((k) => !feito[k]).sort((x, y) => dist[x] - dist[y])[0];
        if (!u) return { min: null, via: [], conferido: false };
        if (u === b) break;
        feito[u] = true;
        for (const v of Object.keys(C)) {
          const e = par(u, v);
          if (!e || feito[v]) continue;
          const x = dist[u] + e[i] + (modo === 't' && u !== a ? 15 : 0);
          if (dist[v] === undefined || x < dist[v]) { dist[v] = x; antes[v] = u; }
        }
      }
      const via = [];
      for (let k = antes[b]; k !== a; k = antes[k]) via.unshift(k);
      return { min: dist[b], via, conferido: false };
    }

    // Cada item com a cidade anterior, o trajeto e as datas; e o dia a dia. O dia 1 é o seguinte ao da saída (voo noturno).
    function montar(p) {
      const itens = [], dias = [], avisos = [];
      let pos = A[p.chega][1], base = null, dia = 1, caminho = [], deslocamento = 0;
      const bates = {};
      p.itens.forEach((x, i) => { if (x.t === 'd') base = i; else if (x.t === 'b' && base !== null) (bates[base] = bates[base] || []).push(x); });
      base = null;
      p.itens.forEach((x, i) => {
        if (x.t === 'b') {
          const j = base === null ? null : trajeto(p.itens[base].c, x.c, x.m);
          if (base === null) avisos.push(C[x.c][0] + ' está como bate-volta, mas ainda não há cidade para dormir antes.');
          itens.push({ x, de: base === null ? null : p.itens[base].c, j });
          return;
        }
        const j = trajeto(pos, x.c, x.m), de = pos;
        deslocamento += j.min || 0;
        pos = x.c;
        const it = { x, de, j };
        itens.push(it);
        if (x.t === 'p') { caminho.push(x); return; }
        base = i;
        it.checkin = soma(p.ida, dia); it.checkout = soma(p.ida, dia + x.n);
        const textos = C[x.c][4], fora = (bates[i] || []).slice();
        // As bate-voltas entram do fim da estadia para trás; o dia da chegada fica sempre na cidade.
        const cabe = Math.max(0, x.n - 1), sobra = fora.splice(cabe);
        for (const s of sobra) avisos.push(C[s.c][0] + ' não coube: ' + C[x.c][0] + ' precisa de mais uma noite para esse bate-volta.');
        let t = 0;
        for (let k = 0; k < x.n; k++) {
          const b = k >= x.n - fora.length ? fora[k - (x.n - fora.length)] : null;
          let txt = b ? 'Bate-volta a ' + C[b.c][0] + '. ' + C[b.c][5] : textos[t++] || 'Dia livre.';
          if (k === 0 && caminho.length) txt = caminho.map((s) => 'Parada em ' + C[s.c][0] + ': ' + C[s.c][5]).join(' ') + ' Depois, ' + C[x.c][0] + ': ' + txt;
          dias.push({ dia, data: soma(p.ida, dia), c: x.c, txt });
          dia++;
        }
        if (caminho.length > 1) avisos.push('São ' + caminho.length + ' paradas no mesmo dia, a caminho de ' + C[x.c][0] + '. Fica corrido.');
        caminho = [];
      });
      const aero = A[p.volta], fim = trajeto(pos, aero[1], 't');
      deslocamento += fim.min || 0;
      dias.push({ dia, data: soma(p.ida, dia), c: aero[1], txt: (caminho.length ? caminho.map((s) => 'Parada em ' + C[s.c][0] + '.').join(' ') + ' ' : '') + 'Voo de volta por ' + aero[0] + ' (' + p.volta + ').' });
      if (fim.min > 120) avisos.push('A última cidade fica a cerca de ' + tempo(fim.min) + ' de ' + aero[0] + '. Melhor dormir perto do aeroporto na véspera ou mudar a volta.');
      const carros = p.itens.filter((x) => x.m === 'c' && x.t !== 'b').map((x) => x.c);
      if (p.itens.some((x) => x.m === 'c')) avisos.push('De carro: some pedágio, estacionamento e a taxa de devolver em outra cidade. Os centros históricos têm zona de tráfego limitado (ZTL), com multa.');
      if (carros.indexOf('vce') >= 0) avisos.push('Não se entra de carro em Veneza: ele fica em Mestre ou no Piazzale Roma.');
      if (p.itens.some((x) => x.c === 'spe' && x.m === 'c')) avisos.push('Em Cinque Terre, deixe o carro em La Spezia e faça as vilas de trem.');
      const ultimo = base === null ? null : itens[base];
      return { itens, dias, avisos, noites: noites(p), total: noites(p) + 1, chegada: soma(p.ida, 1), volta: soma(p.ida, noites(p) + 1), fim, pos, deslocamento, ultimo };
    }

    // Blocos: a cidade em que dorme e os bate-voltas dela andam juntos. Assim a ordem nunca solta um bate-volta da base.
    function blocos(itens) {
      const b = [];
      for (const x of itens) { if (x.t === 'b' && b.length && b[b.length - 1][0].t === 'd') b[b.length - 1].push(x); else b.push([x]); }
      return b;
    }
    const copia = (p) => JSON.parse(JSON.stringify(p));
    function mover(p, i, passo) {
      const q = copia(p), x = q.itens[i], b = blocos(q.itens);
      if (x.t === 'b') {
        const j = i + passo;
        if (j < 1 || j >= q.itens.length) return p;
        q.itens.splice(i, 1); q.itens.splice(j, 0, x);
        return q;
      }
      const k = b.findIndex((g) => g.indexOf(x) >= 0), j = k + passo;
      if (j < 0 || j >= b.length) return p;
      const g = b.splice(k, 1)[0]; b.splice(j, 0, g);
      q.itens = [].concat.apply([], b);
      return q;
    }
    // Entra no lugar que menos aumenta o deslocamento; o bate-volta, depois da base mais próxima.
    function incluir(p, c, t) {
      if (p.itens.length >= L.cidades) return p;
      const novo = { c, t, n: t === 'd' ? 1 : 0, m: 't' };
      let melhor = null;
      const b = blocos(p.itens);
      for (let k = 0; k <= b.length; k++) {
        let custo;
        const g = b.slice();
        if (t === 'b') {
          if (!k || b[k - 1][0].t !== 'd') continue;
          custo = trajeto(b[k - 1][0].c, c, 't').min;
          g[k - 1] = g[k - 1].concat([novo]);
        } else {
          g.splice(k, 0, [novo]);
          custo = montar(Object.assign({}, p, { itens: [].concat.apply([], g) })).deslocamento;
        }
        if (!melhor || custo < melhor.custo) melhor = { custo, itens: [].concat.apply([], g) };
      }
      const q = melhor ? copia(Object.assign({}, p, { itens: melhor.itens })) : p;
      return noites(q) >= L.dias_max ? p : q;
    }
    function inverter(p) {
      const q = copia(p);
      q.itens = [].concat.apply([], blocos(q.itens).reverse());
      q.chega = p.volta; q.volta = p.chega;
      return q;
    }

    // ofertas: [chegada, volta, data da ida, dias, preço para 2, companhia, data da leitura, bilhetes]
    function voos(p, ofertas) {
      const n = noites(p) + 1, doPar = ofertas.filter((o) => o[0] === p.chega && o[1] === p.volta);
      const ord = (a, b) => a[4] - b[4];
      return { exata: doPar.filter((o) => o[2] === p.ida && o[3] === n).sort(ord)[0] || null,
        datas: doPar.filter((o) => o[3] === n && o[2] !== p.ida).sort(ord).slice(0, 4),
        outros: ofertas.filter((o) => o[2] === p.ida && o[3] === n && (o[0] !== p.chega || o[1] !== p.volta)).sort(ord).slice(0, 4) };
    }
    // A mesma busca do LinkOferta (o teste confere que os dois dão o mesmo endereço).
    function busca(p) {
      const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', le = (t) => t.split('').map((c) => c.charCodeAt(0));
      const campo = (tag, x) => [tag, x.length].concat(x), aero = (a) => [8, 1].concat(campo(18, le(a)));
      let b = [8, 28, 16, 2];
      for (const t of [['GRU', p.chega, p.ida], [p.volta, 'GRU', soma(p.ida, noites(p) + 1)]]) b = b.concat(campo(26, campo(18, le(t[2])).concat([40, 1], campo(106, aero(t[0])), campo(114, aero(t[1])))));
      b = b.concat([64, 1, 64, 1, 72, 1, 112, 1, 152, 1, p.chega === p.volta ? 1 : 3]);
      let s = '';
      for (let i = 0; i < b.length; i += 3) {
        const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0);
        s += (B[n >> 18] + B[(n >> 12) & 63] + B[(n >> 6) & 63] + B[n & 63]).slice(0, 4 - Math.max(0, i + 3 - b.length));
      }
      return 'https://www.google.com/travel/flights?hl=pt&gl=br&curr=BRL&tfs=' + s;
    }
    return { C, T, A, L, PADRAO, soma, semana, ddmm, tempo, escrever, ler, noites, trajeto, montar, mover, incluir, inverter, voos, busca };
  }

  // A tela, no navegador. N: nucleo(); D: { ofertas, rotas: ['MXP/FCO', ...] }.
  function tela(N, D) {
    const C = N.C, $ = (id) => document.getElementById(id), CHAVE = 'roteiro-norte';
    const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const reais = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
    const un = (n, a, b) => n + ' ' + (n === 1 ? a : b);
    const COSTA = [[7.5, 43.78], [8.2, 44], [8.75, 44.42], [9.3, 44.3], [9.85, 44.05], [10.2, 43.9], [10.3, 43.5], [10.55, 42.95], [11.1, 42.4], [11.75, 42.1], [12.23, 41.75], [12.6, 41.45], [13.05, 41.23], [13.55, 41.22], [14.05, 40.8], [14.3, 40.83], [14.45, 40.73], [14.33, 40.57], [14.77, 40.66], [15, 40.3], [15.6, 40], [15.6, 41.92], [14.75, 42.1], [14.2, 42.5], [13.9, 42.9], [13.6, 43.55], [13.2, 43.7], [12.6, 44.05], [12.3, 44.3], [12.3, 44.85], [12.5, 44.95], [12.3, 45.25], [12.6, 45.5], [13.1, 45.63], [13.75, 45.65], [13.6, 46.5], [12.4, 46.7], [12.15, 47], [10.5, 46.85], [10.1, 46.4], [9.3, 46.4], [9, 45.85], [8.4, 46.3], [7.9, 45.95], [7, 45.85], [6.7, 45.1], [7, 44.3]];
    const daUrl = () => { try { return new URL(location.href).searchParams.get('plano'); } catch (e) { return null; } };
    const doAparelho = () => { try { return localStorage.getItem(CHAVE); } catch (e) { return null; } };
    let p = N.ler(daUrl()) || N.ler(doAparelho()) || N.ler(N.PADRAO);
    const passado = [];

    function guardar() {
      const t = N.escrever(p);
      try { const u = new URL(location.href); u.searchParams.set('plano', t); history.replaceState(null, '', u.toString()); } catch (e) { /* endereço fixo: segue sem guardar */ }
      try { localStorage.setItem(CHAVE, t); } catch (e) { /* navegador sem armazenamento */ }
    }
    function mudar(q) {
      if (!N.ler(N.escrever(q))) { $('rn-msg').textContent = 'Não deu para mudar: o roteiro precisa de 1 a ' + (N.L.dias_max - 1) + ' noites, no máximo ' + N.L.cidades + ' cidades e saída entre 01/10 e 21/10.'; desenhar(); return; }
      $('rn-msg').textContent = '';
      if (N.escrever(q) === N.escrever(p)) return;
      passado.push(p); p = q; guardar(); desenhar();
    }
    const copia = () => JSON.parse(JSON.stringify(p));

    function mapa(r) {
      const sul = p.itens.some((x) => x.c === 'nap' || x.c === 'sor') || p.volta === 'NAP' || p.chega === 'NAP';
      const x0 = 7.1, x1 = sul ? 15.2 : 14.2, y0 = sul ? 40.3 : 41.4, y1 = 46.3, K = Math.cos(43.5 * Math.PI / 180), W = 560, e = W / ((x1 - x0) * K), H = Math.round((y1 - y0) * e);
      const X = (c) => ((C[c][1] - x0) * K * e), Y = (c) => ((y1 - C[c][2]) * e);
      let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Mapa do roteiro"><rect width="' + W + '" height="' + H + '" fill="#DCE9F2"/><polygon fill="#F4EFE3" stroke="#B9B09A" points="' +
        COSTA.map((c) => ((c[0] - x0) * K * e).toFixed(1) + ',' + ((y1 - c[1]) * e).toFixed(1)).join(' ') + '"/>';
      const linha = (a, b, cor, tr) => {
        const ax = X(a), ay = Y(a), bx = X(b), by = Y(b);
        return '<path d="M' + ax.toFixed(1) + ' ' + ay.toFixed(1) + ' Q' + ((ax + bx) / 2 + (by - ay) * 0.1).toFixed(1) + ' ' + ((ay + by) / 2 - (bx - ax) * 0.1).toFixed(1) + ' ' + bx.toFixed(1) + ' ' + by.toFixed(1) + '" fill="none" stroke="' + cor + '" stroke-width="2.5"' + (tr ? ' stroke-dasharray="' + tr + '"' : '') + '/>';
      };
      for (const it of r.itens) if (it.de && it.de !== it.x.c) s += linha(it.de, it.x.c, it.x.m === 'c' ? '#D9822B' : '#3A34D6', it.x.t === 'b' ? '2 5' : '');
      if (r.pos !== N.A[p.volta][1]) s += linha(r.pos, N.A[p.volta][1], '#8A8F99', '6 5');
      const vistos = {};
      for (const x of p.itens) {
        if (vistos[x.c]) continue;
        vistos[x.c] = true;
        const n = p.itens.filter((q) => q.c === x.c && q.t === 'd').map((q) => q.n), cx = X(x.c), cy = Y(x.c), g = n.length > 0;
        const d = { n: [0, g ? -17 : -10, 'middle'], s: [0, g ? 27 : 20, 'middle'], e: [g ? 17 : 10, 5, 'start'], o: [g ? -17 : -10, 5, 'end'] }[C[x.c][3]];
        s += g ? '<circle cx="' + cx + '" cy="' + cy + '" r="12" fill="#3A34D6" stroke="#fff" stroke-width="2"/><text x="' + cx + '" y="' + (cy + 4.5) + '" text-anchor="middle" font-size="' + (n.length > 1 ? 10 : 13) + '" font-weight="700" fill="#fff">' + n.join('+') + '</text>'
          : '<circle cx="' + cx + '" cy="' + cy + '" r="5.5" fill="#fff" stroke="#3A34D6" stroke-width="2.5"/>';
        s += '<text x="' + (cx + d[0]) + '" y="' + (cy + d[1]) + '" text-anchor="' + d[2] + '" font-size="' + (g ? 15 : 13) + '" font-weight="' + (g ? 600 : 400) + '" fill="#1B1E27" stroke="#fff" stroke-width="3.5" paint-order="stroke">' + esc(C[x.c][0]) + '</text>';
      }
      return s + '</svg>';
    }

    const bt = (acao, i, txt, rotulo, fim) => '<button type="button" data-a="' + acao + '" data-i="' + i + '" aria-label="' + esc(rotulo) + '"' + (fim ? ' disabled' : '') + '>' + txt + '</button>';
    const tipo = (x, i) => '<select data-tipo="' + i + '" aria-label="Como fica ' + esc(C[x.c][0]) + '">' + [['d', 'Dormir'], ['p', 'Parada no caminho'], ['b', 'Bate-volta']].map((o) => '<option value="' + o[0] + '"' + (o[0] === x.t ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
    const sel = (id, atual) => '<select id="' + id + '">' + Object.keys(N.A).map((a) => '<option value="' + a + '"' + (a === atual ? ' selected' : '') + '>' + N.A[a][0] + ' (' + a + ')</option>').join('') + '</select>';

    function trecho(it, i) {
      if (!it.de || it.j.min === null) return '';
      if (it.de === it.x.c) return i === 0 ? '<div class="rn-trecho">Do aeroporto ao centro, de trem</div>' : '';
      const c = it.x.m === 'c', via = it.j.via.map((v) => C[v][0]);
      return '<div class="rn-trecho"><button type="button" data-a="modo" data-i="' + i + '" title="Trocar entre trem e carro">' + (c ? '🚗 Carro' : '🚆 Trem') + ' ⇄</button> ' + (it.x.t === 'b' ? 'cada perna, ' : i && p.itens[i - 1].t === 'b' ? 'de ' + esc(C[it.de][0]) + ', ' : '') + (it.j.conferido ? '' : '≈ ') + N.tempo(it.j.min) +
        (via.length ? ' <small>via ' + esc(via.join(', ')) + '</small>' : '') + '</div>';
    }
    function cidades(r) {
      const ult = p.itens.length - 1;
      return r.itens.map((it, i) => {
        const x = it.x, nome = C[x.c][0];
        return trecho(it, i) + '<div class="rn-cid rn-' + x.t + '"><div class="rn-nome"><b>' + esc(nome) + '</b>' + (x.c === 'spe' ? ' <small>dormindo em La Spezia</small>' : '') + (it.checkin ? '<br><small>' + N.semana(it.checkin) + ' ' + N.ddmm(it.checkin) + ' a ' + N.semana(it.checkout) + ' ' + N.ddmm(it.checkout) + '</small>' : '') + '</div>' +
          (x.t === 'd' ? '<div class="rn-n">' + bt('menos', i, '−', 'Uma noite a menos em ' + nome, x.n <= 1) + '<span>' + un(x.n, 'noite', 'noites') + '</span>' + bt('mais', i, '+', 'Uma noite a mais em ' + nome) + '</div>' : '') +
          '<div class="rn-ac">' + tipo(x, i) + bt('sobe', i, '↑', 'Subir ' + nome, i === 0) + bt('desce', i, '↓', 'Descer ' + nome, i === ult) + bt('tira', i, '✕', 'Tirar ' + nome) + '</div></div>';
      }).join('') + (r.pos !== N.A[p.volta][1] && r.fim.min !== null ? '<div class="rn-trecho">🚆 até ' + esc(N.A[p.volta][0]) + ', para o voo: ' + (r.fim.conferido ? '' : '≈ ') + N.tempo(r.fim.min) + '</div>' : '');
    }
    const vooTxt = (o) => '<b>' + reais(o[4]) + '</b> (' + reais(o[4] / 2) + '/pp)';
    function voo(r) {
      const v = N.voos(p, D.ofertas), rota = p.chega + '/' + p.volta, monitora = D.rotas.indexOf(rota) >= 0, naCol = r.total >= D.dias[0] && r.total <= D.dias[1];
      let h = v.exata ? '<p>' + vooTxt(v.exata) + ' para 2' + (v.exata[5] ? ' · ' + esc(v.exata[5]) : '') + ' · visto em ' + N.ddmm(v.exata[6]) + (v.exata[7] === 2 ? ' · 2 bilhetes separados' : '') + '</p>'
        : '<p class="aviso">Ainda sem preço guardado para este voo. ' + (!monitora ? 'A coleta não acompanha esta combinação de aeroportos.' : naCol ? 'A coleta já acompanha estes aeroportos; o preço entra aqui quando ela achar.' : 'A coleta acompanha estes aeroportos, mas só viagens de ' + D.dias[0] + ' a ' + D.dias[1] + ' dias.') + '</p>';
      h += '<a class="abrir" href="' + esc(N.busca(p)) + '" rel="noreferrer noopener" target="_blank">Ver no Google Voos</a>';
      if (v.datas.length) h += '<p class="nota">Mesmos aeroportos e ' + r.total + ' dias, em outra saída:</p><div class="opcoes">' + v.datas.map((o) => '<a href="#" data-ida="' + o[2] + '">' + N.semana(o[2]) + ' ' + N.ddmm(o[2]) + ' · ' + reais(o[4]) + '</a>').join('') + '</div>';
      if (v.outros.length) h += '<p class="nota">Mesmas datas, por outros aeroportos:</p><div class="opcoes">' + v.outros.map((o) => (N.A[o[0]] && N.A[o[1]] ? '<a href="#" data-aero="' + o[0] + '/' + o[1] + '">' : '<span>') + o[0] + ' → ' + o[1] + ' · ' + reais(o[4]) + (N.A[o[0]] && N.A[o[1]] ? '</a>' : '</span>')).join('') + '</div>';
      return h;
    }
    function desenhar() {
      const r = N.montar(p);
      $('rn-ida').value = p.ida;
      $('rn-aero').innerHTML = '<label>Chegar por ' + sel('rn-chega', p.chega) + '</label><label>Voltar por ' + sel('rn-volta', p.volta) + '</label>';
      $('rn-total').innerHTML = '<b>' + r.total + ' dias, ' + un(r.noites, 'noite', 'noites') + '</b> · chega ' + N.semana(r.chegada) + ' ' + N.ddmm(r.chegada) + ' · volta ' + N.semana(r.volta) + ' ' + N.ddmm(r.volta) + ' · cerca de ' + N.tempo(r.deslocamento) + ' de estrada e trilho, sem os bate-voltas';
      $('rn-voo').innerHTML = voo(r);
      $('rn-avisos').innerHTML = r.avisos.map((a) => '<p class="aviso">⚠️ ' + esc(a) + '</p>').join('');
      $('rn-cidades').innerHTML = cidades(r);
      $('rn-mapa').innerHTML = mapa(r);
      $('rn-dias').innerHTML = '<table><tr><th>Dia</th><th>Data</th><th>Onde</th><th>O que fazer</th></tr>' + r.dias.map((d) => '<tr><td>' + d.dia + '</td><td>' + N.semana(d.data) + ' ' + N.ddmm(d.data) + '</td><td>' + esc(C[d.c][0]) + '</td><td>' + esc(d.txt) + '</td></tr>').join('') + '</table>';
      $('rn-desfazer').disabled = !passado.length;
    }

    $('rn-nova').innerHTML = Object.keys(C).map((c) => '<option value="' + c + '">' + esc(C[c][0]) + '</option>').join('');
    $('rn-nova').value = 'pis';
    $('rn').addEventListener('click', (e) => {
      const b = e.target.closest('button,a');
      if (!b) return;
      if (b.dataset.ida || b.dataset.aero) {
        e.preventDefault();
        const q = copia();
        if (b.dataset.ida) q.ida = b.dataset.ida; else { q.chega = b.dataset.aero.slice(0, 3); q.volta = b.dataset.aero.slice(4); }
        return mudar(q);
      }
      const a = b.dataset.a, i = Number(b.dataset.i), q = copia();
      if (!a) return;
      if (a === 'mais') q.itens[i].n++;
      else if (a === 'menos') q.itens[i].n--;
      else if (a === 'modo') q.itens[i].m = q.itens[i].m === 't' ? 'c' : 't';
      else if (a === 'tira') q.itens.splice(i, 1);
      else if (a === 'sobe') return mudar(N.mover(p, i, -1));
      else if (a === 'desce') return mudar(N.mover(p, i, 1));
      else if (a === 'inverter') return mudar(N.inverter(p));
      else if (a === 'padrao') return mudar(N.ler(N.PADRAO));
      else if (a === 'trem' || a === 'carro') q.itens.forEach((x) => { x.m = a === 'trem' ? 't' : 'c'; });
      else if (a === 'incluir') return mudar(N.incluir(p, $('rn-nova').value, $('rn-nova-tipo').value));
      else if (a === 'desfazer') { if (passado.length) { p = passado.pop(); $('rn-msg').textContent = ''; guardar(); desenhar(); } return; }
      mudar(q);
    });
    $('rn').addEventListener('change', (e) => {
      const t = e.target, q = copia();
      if (t.id === 'rn-ida') q.ida = t.value;
      else if (t.id === 'rn-chega') q.chega = t.value;
      else if (t.id === 'rn-volta') q.volta = t.value;
      else if (t.dataset.tipo !== undefined) { const x = q.itens[Number(t.dataset.tipo)]; x.t = t.value; x.n = t.value === 'd' ? 1 : 0; } else return;
      mudar(q);
    });
    desenhar();
  }

  const ESTILO = '#rn label{margin-right:14px;display:inline-block}#rn select,#rn input{font:inherit;padding:6px;border:1px solid #bbb;border-radius:6px;background:#fff;color:inherit;max-width:100%}' +
    '#rn button{font:inherit;min-width:38px;min-height:38px;padding:4px 10px;border:1px solid #3A34D6;border-radius:8px;background:#fff;color:#3A34D6;cursor:pointer}#rn button:disabled{opacity:.35;cursor:default}' +
    '#rn .rn-linha{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}#rn .opcoes span{padding:6px 12px;border-radius:16px;border:1px solid #bbb}' +
    '.rn-cid{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border:1px solid #dcd8ee;border-left:5px solid #3A34D6;border-radius:8px;padding:8px 10px}.rn-cid.rn-p,.rn-cid.rn-b{border-left-color:#B9B6EE;background:#fafafe}.rn-cid.rn-b{margin-left:22px}' +
    '.rn-nome{flex:1 1 150px}.rn-n{display:flex;gap:6px;align-items:center}.rn-n span{min-width:62px;text-align:center}.rn-ac{display:flex;gap:6px;align-items:center}.rn-trecho{margin:4px 0 4px 16px;font-size:14px;color:#444}#rn .rn-trecho button{min-height:32px;padding:2px 9px;font-size:13px}' +
    '#rn .grade2{grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))}#rn-mapa svg{border-radius:8px}@media(max-width:480px){.rn-cid.rn-b{margin-left:10px}.rn-ac{width:100%}.rn-ac select{flex:1}}';

  // d: a linha do 04l: { ofertas: [[rota, ida, dias, preço, cias, lido em, bilhetes]] }; periodo: o salvo.
  function pagina(d, cfg, periodo) {
    const ofertas = (d.ofertas || []).filter((o) => cfg.rotas_chegada[o[0]]).map((o) => [cfg.rotas_chegada[o[0]], cfg.rotas_retorno[o[0]], String(o[1]).slice(0, 10), Number(o[2]), Number(o[3]), (o[4] || []).join(' + '), String(o[5]).slice(0, 10), Number(o[6])]);
    const dados = { ofertas, rotas: Object.keys(cfg.rotas_chegada).map((r) => cfg.rotas_chegada[r] + '/' + cfg.rotas_retorno[r]), dias: [periodo.noites_min, periodo.noites_max] };
    const L = cfg.limites_duros;
    return '<style>' + ESTILO + '</style><div id="rn"><section><h2>Roteiro norte: rascunho para mexer</h2><p class="nota">Mexa à vontade: nada aqui muda o roteiro atual, a coleta nem os avisos. O rascunho fica guardado no endereço desta página.</p>' +
      '<div class="rn-linha"><label>Saída do Brasil <input type="date" id="rn-ida" min="' + L.ida_de + '" max="' + L.ida_ate + '"></label><span id="rn-aero"></span></div><p id="rn-total"></p><div id="rn-voo"></div>' +
      '<div class="rn-linha"><button type="button" id="rn-desfazer" data-a="desfazer">Desfazer</button><button type="button" data-a="inverter">Inverter o sentido</button><button type="button" data-a="trem">Tudo de trem</button><button type="button" data-a="carro">Tudo de carro</button><button type="button" data-a="padrao">Voltar ao sugerido</button></div>' +
      '<p class="aviso" id="rn-msg" role="status"></p></section>' +
      '<section><div class="grade2"><div><h2>Cidades e trajetos</h2><div id="rn-cidades"></div><div class="rn-linha"><label>Incluir <select id="rn-nova"></select></label><select id="rn-nova-tipo" aria-label="Como incluir"><option value="p">Parada no caminho</option><option value="d">Dormir</option><option value="b">Bate-volta</option></select><button type="button" data-a="incluir">Incluir</button></div></div>' +
      '<div><h2>Mapa</h2><div id="rn-mapa"></div><p class="nota">Número: noites. Ponto branco: parada ou bate-volta. Azul: trem. Laranja: carro. Pontilhado: bate-volta. Tracejado cinza: até o aeroporto.</p><div id="rn-avisos"></div></div></div>' +
      '<p class="nota">Tempos de trem consultados em sites de passagem em 01/01/2027; os com ≈ e todos os de carro são estimativas. Os horários de outubro de 2027 ainda não saíram: confira na compra.</p></section>' +
      '<section><h2>Dia a dia</h2><div id="rn-dias"></div><p class="nota">Ao mudar as datas, confira os dias de fechamento: Uffizi e Accademia não abrem na segunda, e os Museus Vaticanos não abrem na maioria dos domingos.</p></section></div>' +
      '<script>(' + tela.toString() + ')((' + nucleo.toString() + ')(),' + JSON.stringify(dados).replace(/</g, '\\u003c') + ');</script>';
  }

  return { nucleo, pagina };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = RoteiroNorte;
