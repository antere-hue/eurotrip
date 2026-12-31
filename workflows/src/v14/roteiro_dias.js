// v14/roteiro_dias.js — o roteiro para qualquer duração (seção 13.6): noites por parada, datas, dia a dia e o mapa em SVG.
// A soma das noites é sempre dias − 1 (a ida é noturna). O dia 1 é o seguinte ao da saída; o último é o da volta.
// As distribuições e os textos ficam nas tabelas abaixo, e não na lógica. O texto da opção 1 vem da página
// roteiro-italia-roma-sul_10.html, que continua como registro da versão de 10 dias. Precisa de Periodo. Sem require.

const RoteiroDias = (function () {
  const { soma, ddmm } = Periodo;
  const OPCOES = {
    1: { nome: 'Roma e Sul', chave: 'roma_sul', paradas: ['Roma', 'Nápoles', 'Sorrento', 'Matera', 'Puglia'],
      // Até este número de dias o roteiro não chega à Puglia: a volta é por Roma ou Nápoles.
      sem_puglia_ate: 7, aeroportos: ['FCO', 'NAP', 'BRI', 'BDS'], aeroportos_curto: ['FCO', 'NAP'],
      noites: { 5: [3, 1, 0, 0, 0], 6: [2, 1, 2, 0, 0], 7: [3, 1, 2, 0, 0], 8: [2, 1, 2, 1, 1], 9: [3, 1, 2, 1, 1], 10: [3, 1, 3, 1, 1],
        11: [3, 1, 3, 1, 2], 12: [3, 2, 3, 1, 2], 13: [3, 2, 3, 1, 3], 14: [4, 2, 3, 1, 3], 15: [4, 2, 4, 1, 3] } },
    2: { nome: 'Roma, Veneza e Florença', chave: 'roma_veneza_florenca', paradas: ['Roma', 'Veneza', 'Florença', 'Roma'],
      sem_puglia_ate: 0, aeroportos: ['FCO'], aeroportos_curto: ['FCO'],
      noites: { 5: [2, 0, 1, 1], 6: [2, 0, 2, 1], 7: [2, 1, 2, 1], 8: [2, 2, 2, 1], 9: [3, 2, 2, 1], 10: [3, 2, 3, 1],
        11: [3, 3, 3, 1], 12: [3, 3, 3, 2], 13: [3, 3, 4, 2], 14: [4, 3, 4, 2], 15: [4, 3, 5, 2] } },
    // Seção 15 (pedido de 30/12/2026): chega em Milão e desce até Capri, com base em Sorrento.
    3: { nome: 'Milão a Capri', chave: 'milao_capri', paradas: ['Milão', 'Veneza', 'Florença', 'Roma', 'Sorrento'],
      sem_puglia_ate: 0, chegada: 'MXP', aeroportos: ['NAP', 'FCO'], aeroportos_curto: ['NAP', 'FCO'],
      noites: { 5: [1, 0, 0, 2, 1], 6: [1, 0, 0, 2, 2], 7: [1, 0, 1, 2, 2], 8: [1, 1, 1, 2, 2], 9: [1, 1, 1, 3, 2], 10: [2, 1, 1, 3, 2],
        11: [2, 1, 2, 3, 2], 12: [2, 2, 2, 3, 2], 13: [2, 2, 2, 3, 3], 14: [2, 2, 2, 4, 3], 15: [2, 2, 3, 4, 3] } },
  };
  const LIVRE = 'Dias livres';

  // Transporte entre paradas seguidas. Tempos aproximados, a conferir na compra.
  const TRECHO = {
    'Roma>Nápoles': 'trem, 1h10', 'Nápoles>Sorrento': 'trem por Pompeia, 1h10', 'Sorrento>Matera': 'ferry até Salerno e carro, 3h',
    'Matera>Puglia': 'carro, 1h30', 'Roma>Veneza': 'trem, cerca de 4h', 'Roma>Florença': 'trem, cerca de 1h30',
    'Milão>Veneza': 'trem, cerca de 2h30', 'Milão>Florença': 'trem, cerca de 2h', 'Milão>Roma': 'trem, cerca de 3h15',
    'Roma>Sorrento': 'trem até Nápoles e trem regional ou ferry, cerca de 3h',
    'Veneza>Florença': 'trem, cerca de 2h15', 'Florença>Roma': 'trem, cerca de 1h30',
  };

  // O que fazer em cada dia de cada parada, na ordem. O primeiro é sempre o dia da chegada.
  const CHEGADA_ROMA = ['Chegada e Trastevere', 'Leonardo Express do aeroporto até Termini (32 min). Check-in, descanso e fim de tarde em Trastevere.'];
  const ROMA = [CHEGADA_ROMA,
    ['Roma Antiga', 'Coliseu logo cedo (ingresso com horário marcado), Fórum e Palatino. À tarde, Pantheon, Piazza Navona e Fontana di Trevi.'],
    ['Vaticano e Borghese', 'Museus Vaticanos e Capela Sistina na primeira entrada, Basílica de São Pedro e Galeria Borghese (reserva obrigatória).'],
    ['Orvieto ou Tivoli', 'Bate-volta de trem: Orvieto (1h10) ou Tivoli, com Villa d’Este e Villa Adriana (1h).']];
  const DIAS = {
    1: {
      Roma: ROMA,
      'Nápoles': [['Nápoles de verdade', 'Trem pela manhã. Spaccanapoli, Via dei Tribunali, Cristo Velado e Napoli Sotterranea. Fim de tarde no Lungomare.'],
        ['Museu Arqueológico ou Procida', 'O museu guarda o que saiu de Pompeia. Procida é a ilha das casas coloridas, de ferry.']],
      Sorrento: [['Pompeia → Sorrento', 'Circumvesuviana até Pompei Scavi (40 min), meio dia nas ruínas e o mesmo trem até Sorrento.'],
        ['Ilha de Capri', 'Ferry de 20 a 30 min. Volta da ilha de barco, Anacapri e Monte Solaro.'],
        ['Positano, Amalfi e Ravello', 'Ferry ou ônibus SITA. Villa Rufolo e Villa Cimbrone em Ravello.'],
        ['Herculano ou Sentiero degli Dei', 'Ruínas mais preservadas que Pompeia, ou a trilha de Bomerano a Positano (cerca de 3h).']],
      Matera: [['Paestum e Matera', 'Ferry ou trem até Salerno e retirada do carro. Templos de Paestum e chegada a Matera ao entardecer.']],
      Puglia: [['Alberobello → Polignano a Mare', 'Manhã nos Sassi de Matera, trulli de Alberobello e fim de tarde em Polignano.'],
        ['Ostuni e Locorotondo', 'As cidades brancas do Valle d’Itria, de carro.'],
        ['Lecce', 'A cidade do barroco, no sul da Puglia.']],
    },
    2: {
      Roma: ROMA,
      Veneza: [['Chegada a Veneza', 'Trem pela manhã. Vaporetto pelo Grande Canal, Rialto e fim de tarde em San Marco.'],
        ['San Marco e Dorsoduro', 'Basílica e Palácio Ducal cedo (com hora marcada). À tarde, Accademia e Zattere.'],
        ['Murano e Burano', 'As ilhas do vidro e das casas coloridas, de vaporetto.']],
      'Florença': [['Chegada a Florença', 'Trem pela manhã. Duomo, Ponte Vecchio e pôr do sol no Piazzale Michelangelo.'],
        ['Uffizi e Accademia', 'Os dois museus com hora marcada. Oltrarno no fim do dia.'],
        ['Siena e San Gimignano', 'Bate-volta pela Toscana, de ônibus ou excursão.'],
        ['Pisa e Lucca', 'Bate-volta de trem pelas duas cidades.'],
        ['Chianti', 'Vinícolas e vilarejos entre Florença e Siena.']],
      'Roma#2': [['De volta a Roma', 'Trem pela manhã. Testaccio e o que ficou para trás na primeira passagem.'],
        ['Orvieto ou Tivoli', 'Bate-volta de trem: Orvieto (1h10) ou Tivoli (1h).']],
    },
    3: {
      'Milão': [['Chegada a Milão', 'Trem de Malpensa ao centro (cerca de 50 min). Duomo, Galleria Vittorio Emanuele e fim de tarde nos Navigli.'],
        ['Última Ceia e Brera', 'A Última Ceia de Leonardo (reserva com bastante antecedência), Castelo Sforzesco e o bairro de Brera.']],
      Veneza: [['Chegada a Veneza', 'Trem pela manhã. Vaporetto pelo Grande Canal, Rialto e fim de tarde em San Marco.'],
        ['San Marco e as ilhas', 'Basílica e Palácio Ducal cedo (com hora marcada). À tarde, Murano e Burano de vaporetto.']],
      'Florença': [['Chegada a Florença', 'Trem pela manhã. Duomo, Ponte Vecchio e pôr do sol no Piazzale Michelangelo.'],
        ['Uffizi e Accademia', 'Os dois museus com hora marcada. Oltrarno no fim do dia.'],
        ['Siena e San Gimignano', 'Bate-volta pela Toscana, de ônibus ou excursão.']],
      Roma: [['Chegada a Roma', 'Trem pela manhã. Pantheon, Piazza Navona, Fontana di Trevi e noite em Trastevere.'],
        ['Coliseu e Roma Antiga', 'Coliseu logo cedo (ingresso com horário marcado), Fórum e Palatino. À tarde, Capitólio.'],
        ['Vaticano', 'Museus Vaticanos e Capela Sistina na primeira entrada, e Basílica de São Pedro.'],
        ['Galeria Borghese e dia leve', 'Galeria Borghese (reserva obrigatória), os jardins e o que ficou para trás.']],
      Sorrento: [['Chegada a Sorrento', 'Trem até Nápoles e seguir para Sorrento. Se couber, parada em Pompeia no caminho.'],
        ['Ilha de Capri', 'Ferry de 20 a 30 min. Volta da ilha de barco, Anacapri e Monte Solaro.'],
        ['Positano e Amalfi', 'Costa Amalfitana de ferry ou ônibus.']],
    },
  };
  const DIA_LIVRE = ['Dia livre', 'Sem programa definido: fique mais numa cidade de que gostou ou descanse.'];

  // Posição aproximada (longitude, latitude) e lado do rótulo no mapa.
  const LUGAR = { Roma: [12.5, 41.9, 'e'], 'Nápoles': [14.27, 40.87, 'n'], Sorrento: [14.37, 40.6, 'o'], Matera: [16.6, 40.67, 's'], Puglia: [17.22, 41.0, 'n'],
    'Milão': [9.19, 45.46, 'n'], Veneza: [12.33, 45.44, 'n'], 'Florença': [11.26, 43.77, 'o'] };
  const AEROPORTO = { FCO: ['Roma Fiumicino', 12.24, 41.8, 'Roma'], NAP: ['Nápoles', 14.29, 40.88, 'Nápoles'], BRI: ['Bari', 16.76, 41.14, 'Puglia'], BDS: ['Brindisi', 17.95, 40.66, 'Puglia'] };
  const COSTA = [[7.5, 43.78], [8.2, 44], [8.75, 44.42], [9.3, 44.3], [9.85, 44.05], [10.2, 43.9], [10.3, 43.5], [10.55, 42.95], [11.1, 42.4], [11.75, 42.1], [12.23, 41.75],
    [12.6, 41.45], [13.05, 41.23], [13.55, 41.22], [14.05, 40.8], [14.3, 40.83], [14.45, 40.73], [14.33, 40.57], [14.77, 40.66], [15, 40.3], [15, 40.15], [15.3, 40.03], [15.65, 40],
    [15.85, 39.7], [16.1, 39], [16.2, 38.75], [15.85, 38.65], [15.65, 38.2], [15.7, 37.93], [16.1, 37.92], [16.55, 38.35], [16.6, 38.8], [17.15, 38.95], [17.1, 39.4], [16.55, 39.7],
    [16.65, 40.1], [16.95, 40.45], [17.3, 40.42], [17.95, 40.25], [18, 40], [18.35, 39.8], [18.5, 40.1], [18.1, 40.55], [17.95, 40.68], [17.3, 40.98], [16.85, 41.15], [16.3, 41.32],
    [15.95, 41.5], [16.2, 41.8], [15.9, 41.93], [15.3, 41.92], [14.75, 42.1], [14.2, 42.5], [13.9, 42.9], [13.6, 43.55], [13.2, 43.7], [12.6, 44.05], [12.3, 44.3], [12.3, 44.85],
    [12.5, 44.95], [12.3, 45.25], [12.6, 45.5], [13.1, 45.63], [13.75, 45.65], [13.6, 46.5], [12.4, 46.7], [12.15, 47], [10.5, 46.85], [10.1, 46.4], [9.3, 46.4], [9, 45.85], [8.4, 46.3],
    [7.9, 45.95], [7, 45.85], [6.7, 45.1], [7, 44.3]];
  const VISTA = { 1: [11.4, 18.9, 39.6, 42.6], 2: [7.6, 16.6, 41.2, 46], 3: [7.4, 16.8, 39.9, 46.4] };   // longitude de, até; latitude de, até

  const opcao = (o) => (OPCOES[o] ? Number(o) : 1);
  // Noites por parada: curto demais fica só em Roma; longo demais, a maior distribuição mais dias livres.
  function noitesPorParada(o, dias) {
    const O = OPCOES[opcao(o)], tab = Object.keys(O.noites).map(Number), menor = Math.min.apply(null, tab), maior = Math.max.apply(null, tab);
    if (dias < menor) return { noites: O.paradas.map((p, i) => (i === 0 ? dias - 1 : 0)), livres: 0 };
    return { noites: O.noites[Math.min(dias, maior)].slice(), livres: Math.max(0, dias - maior) };
  }
  const aeroportosDaOpcao = (o, dias) => { const O = OPCOES[opcao(o)]; return dias <= O.sem_puglia_ate ? O.aeroportos_curto : O.aeroportos; };
  // As rotas que servem ao roteiro nessa duração: { rota: aeroporto de volta }.
  function rotasDaOpcao(o, dias, cfg) {
    const ok = aeroportosDaOpcao(o, dias), chegada = OPCOES[opcao(o)].chegada || 'FCO', V = cfg.rotas_retorno, r = {};
    for (const k of Object.keys(V)) if (cfg.rotas_chegada[k] === chegada && ok.indexOf(V[k]) >= 0) r[k] = V[k];
    return r;
  }

  // ida: data da saída do Brasil. aeroporto: o da volta. Devolve paradas com check-in e check-out, e os dias com data.
  function montar(o, dias, ida, aeroporto) {
    const op = opcao(o), O = OPCOES[op], { noites, livres } = noitesPorParada(op, dias);
    const paradas = [], programa = [];
    let dia = 1;
    const parar = (cidade, n, textos) => {
      if (!n) return;
      paradas.push({ cidade, noites: n, checkin: soma(ida, dia), checkout: soma(ida, dia + n) });
      for (let i = 0; i < n; i++) { const t = textos[i] || DIA_LIVRE; programa.push({ dia, data: soma(ida, dia), cidade, titulo: t[0], texto: t[1] }); dia++; }
    };
    O.paradas.forEach((c, i) => parar(c, noites[i], DIAS[op][O.paradas.indexOf(c) < i ? c + '#2' : c]));
    parar(LIVRE, livres, []);
    const A = AEROPORTO[aeroporto] || AEROPORTO.FCO, ultima = paradas.filter((p) => p.cidade !== LIVRE).pop().cidade;
    programa.push({ dia, data: soma(ida, dia), cidade: A[0], titulo: 'Voo de volta por ' + A[0],
      texto: ultima === A[3] ? 'Manhã livre e aeroporto.' + (aeroporto === 'BRI' ? ' Bari Vecchia antes de devolver o carro.' : '')
        : 'A última parada é ' + ultima + ': conferir o deslocamento até ' + A[0] + ' e, se preciso, dormir lá na véspera.' });
    return { opcao: op, nome: O.nome, chave: O.chave, dias, ida, volta: soma(ida, dias), aeroporto, livres, paradas, programa };
  }

  // ------------------------------------------------------------------ mapa em SVG
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function mapa(r) {
    const [x0, x1, y0, y1] = VISTA[r.opcao], K = Math.cos(((y0 + y1) / 2) * Math.PI / 180), W = 640, esc1 = W / ((x1 - x0) * K), H = Math.round((y1 - y0) * esc1);
    const X = (lo) => ((lo - x0) * K * esc1).toFixed(1), Y = (la) => ((y1 - la) * esc1).toFixed(1);
    const pts = r.paradas.filter((p) => LUGAR[p.cidade]);
    let s = '<svg id="mapa-roteiro" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Mapa do roteiro: ' + esc(pts.map((p) => p.cidade + ', ' + p.noites + (p.noites === 1 ? ' noite' : ' noites')).join('; ')) + '">' +
      '<rect width="' + W + '" height="' + H + '" fill="#DCE9F2"/><polygon points="' + COSTA.map((c) => X(c[0]) + ',' + Y(c[1])).join(' ') + '" fill="#F4EFE3" stroke="#B9B09A"/>';
    for (let i = 1; i < pts.length; i++) {
      const a = LUGAR[pts[i - 1].cidade], b = LUGAR[pts[i].cidade], ax = +X(a[0]), ay = +Y(a[1]), bx = +X(b[0]), by = +Y(b[1]);
      // curva leve, para a ida e a volta entre as mesmas cidades não ficarem uma em cima da outra
      const mx = (ax + bx) / 2 + (by - ay) * 0.12, my = (ay + by) / 2 - (bx - ax) * 0.12;
      s += '<path d="M' + ax + ' ' + ay + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + bx + ' ' + by + '" fill="none" stroke="#3A34D6" stroke-width="2.5"><title>' +
        esc(pts[i - 1].cidade + ' → ' + pts[i].cidade + ': ' + (TRECHO[pts[i - 1].cidade + '>' + pts[i].cidade] || 'a definir')) + '</title></path>';
    }
    const A = AEROPORTO[r.aeroporto] || AEROPORTO.FCO, ult = pts[pts.length - 1] && LUGAR[pts[pts.length - 1].cidade];
    if (ult && (A[3] !== pts[pts.length - 1].cidade || A[3] === 'Puglia')) s += '<line x1="' + X(ult[0]) + '" y1="' + Y(ult[1]) + '" x2="' + X(A[1]) + '" y2="' + Y(A[2]) + '" stroke="#D9822B" stroke-width="2" stroke-dasharray="5 4"/>';
    const vistos = {};
    for (const p of pts) {
      if (vistos[p.cidade]) continue;
      vistos[p.cidade] = true;
      const L = LUGAR[p.cidade], x = +X(L[0]), y = +Y(L[1]), n = pts.filter((q) => q.cidade === p.cidade).map((q) => q.noites);
      const d = { n: [0, -18, 'middle'], s: [0, 28, 'middle'], e: [17, 5, 'start'], o: [-17, 5, 'end'] }[L[2]];
      s += '<circle cx="' + x + '" cy="' + y + '" r="12" fill="#3A34D6" stroke="#fff" stroke-width="2"/><text x="' + x + '" y="' + (y + 4.5) + '" text-anchor="middle" font-size="' + (n.length > 1 ? 10 : 13) + '" font-weight="700" fill="#fff">' + n.join('+') + '</text>' +
        '<text x="' + (x + d[0]) + '" y="' + (y + d[1]) + '" text-anchor="' + d[2] + '" font-size="15" font-weight="600" fill="#1B1E27" stroke="#fff" stroke-width="3.5" paint-order="stroke">' + esc(p.cidade) + '</text>';
    }
    s += '<text x="' + X(A[1]) + '" y="' + (+Y(A[2]) + (A[3] === 'Roma' ? 26 : A[3] === 'Nápoles' ? -36 : r.aeroporto === 'BRI' ? -6 : 20)) + '" text-anchor="' + (A[3] === 'Roma' || r.aeroporto === 'BRI' ? 'end' : 'middle') + '" font-size="14" fill="#A85A12" stroke="#fff" stroke-width="3" paint-order="stroke">✈ ' + esc(r.aeroporto) + '</text>';
    return s + '</svg>';
  }

  // A mesma sequência do mapa, em texto.
  function sequencia(r) {
    return r.paradas.map((p, i) => {
      const antes = i ? TRECHO[r.paradas[i - 1].cidade + '>' + p.cidade] : null;
      return { cidade: p.cidade, noites: p.noites, de: ddmm(p.checkin), ate: ddmm(p.checkout), como: antes || null };
    });
  }

  return { OPCOES, LIVRE, opcao, noitesPorParada, aeroportosDaOpcao, rotasDaOpcao, montar, mapa, sequencia };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = RoteiroDias;
